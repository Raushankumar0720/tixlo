import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { redis, KEYS } from '../config/redis';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../services/auditService';

const router = Router();

const ticketTypeInputSchema = z.object({
  name: z.string().trim().min(1, 'Tier name is required').max(100),
  price: z.coerce.number().min(0, 'Price cannot be negative'),
  quantityCap: z.coerce.number().int().positive('Quantity cap must be at least 1'),
  maxPerUser: z.coerce.number().int().min(1, 'Max per user must be at least 1').max(50, 'Max per user cannot exceed 50').default(10),
  unlockCode: z.string().trim().toUpperCase().max(30).nullable().optional(),
  saleStart: z.coerce.date().optional(),
  saleEnd: z.coerce.date().optional(),
});

const createEventSchema = z.object({
  title: z.string().trim().min(2, 'Event title must be at least 2 characters').max(150),
  venue: z.string().trim().min(2, 'Venue must be at least 2 characters').max(200),
  description: z.string().trim().max(2000).optional(),
  bannerUrl: z
    .string()
    .trim()
    .max(95_000, 'Poster image is too large — use a smaller image or URL')
    .refine(
      (v) => v === '' || /^https?:\/\//i.test(v) || /^data:image\/(png|jpeg|webp);base64,/i.test(v),
      'Enter a valid image URL or upload PNG/JPG/WebP',
    )
    .optional(),
  eventDate: z.coerce.date({ invalid_type_error: 'Please choose a valid event date and time' }),
  customQuestions: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        required: z.boolean().default(false),
      }),
    )
    .max(5)
    .optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .optional(),
  status: z.enum(['draft', 'live', 'closed']).default('live'),
  ticketTypes: z.array(ticketTypeInputSchema).min(1, 'Add at least one ticket tier').optional(),
});

const createTicketTypeSchema = ticketTypeInputSchema.extend({
  eventId: z.string().uuid(),
});

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'event'}-${suffix}`;
}

export async function invalidateEventCaches(slug?: string) {
  try {
    const keys = ['events:public:list'];
    if (slug) keys.push(KEYS.eventSlug(slug));
    await redis.del(...keys);
  } catch {
    // Non-fatal cache invalidation
  }
}

// Create event (optionally with ticketTypes in one call)
router.post(
  '/events',
  authenticate,
  requireRole('owner'),
  validate(createEventSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organization required');
      const { title, venue, description, bannerUrl, eventDate, customQuestions, slug, status, ticketTypes } = req.body;
      if (new Date(eventDate).getTime() <= Date.now()) {
        throw new AppError(400, 'Event date & time must be in the future.');
      }
      const finalSlug = slug || makeSlug(title);

      const existingSlug = await prisma.event.findUnique({ where: { slug: finalSlug } });
      if (existingSlug) throw new AppError(409, 'Event slug already exists');

      const now = new Date();
      const event = await prisma.event.create({
        data: {
          orgId: req.orgId,
          title,
          slug: finalSlug,
          venue,
          description: description || null,
          bannerUrl: bannerUrl || null,
          eventDate,
          ...(customQuestions?.length ? ({ customQuestions } as any) : {}),
          status,
          ticketTypes: ticketTypes?.length
            ? {
                create: ticketTypes.map((tt: z.infer<typeof ticketTypeInputSchema>) => ({
                  name: tt.name,
                  price: tt.price,
                  quantityCap: tt.quantityCap,
                  maxPerUser: tt.maxPerUser,
                  ...(tt.unlockCode ? ({ unlockCode: tt.unlockCode } as any) : {}),
                  saleStart: tt.saleStart ?? now,
                  saleEnd: tt.saleEnd ?? eventDate,
                })),
              }
            : undefined,
        },
        include: { ticketTypes: true },
      });

      await invalidateEventCaches(event.slug);

      await logAudit({
        actor: req.userId!,
        action: 'event.created',
        entity: 'Event',
        entityId: event.id,
        metadata: { slug: event.slug },
      });

      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  },
);

// List organizer's events
router.get(
  '/events',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organization required');
      const events = await prisma.event.findMany({
        where: { orgId: req.orgId },
        include: {
          ticketTypes: {
            include: {
              _count: {
                select: {
                  bookings: { where: { status: { in: ['pending', 'confirmed'] } } },
                },
              },
            },
          },
        },
        orderBy: { eventDate: 'asc' },
      });

      res.json({ events });
    } catch (err) {
      next(err);
    }
  },
);

// Add ticket type to an existing event
router.post(
  '/ticket-types',
  authenticate,
  requireRole('owner'),
  validate(createTicketTypeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { eventId, name, price, quantityCap, maxPerUser, saleStart, saleEnd } = req.body;
      const event = await prisma.event.findUnique({ where: { id: eventId } });
      if (!event || event.orgId !== req.orgId) {
        throw new AppError(404, 'Event not found');
      }

      const ticketType = await prisma.ticketType.create({
        data: {
          eventId,
          name,
          price,
          quantityCap,
          maxPerUser,
          ...(req.body.unlockCode ? ({ unlockCode: req.body.unlockCode } as any) : {}),
          saleStart: saleStart ?? new Date(),
          saleEnd: saleEnd ?? event.eventDate,
        },
      });

      await invalidateEventCaches(event.slug);

      res.status(201).json({ ticketType });
    } catch (err) {
      next(err);
    }
  },
);

// Update an existing ticket tier (name, price, quantityCap) after publishing
const updateTicketTypeSchema = z.object({
  name: z.string().trim().min(1, 'Tier name is required').max(100).optional(),
  price: z.coerce.number().min(0, 'Price cannot be negative').optional(),
  quantityCap: z.coerce.number().int().positive('Quantity cap must be at least 1').optional(),
  maxPerUser: z.coerce.number().int().min(1, 'Max per user must be at least 1').max(50, 'Max per user cannot exceed 50').optional(),
  unlockCode: z.string().trim().toUpperCase().max(30).nullable().optional(),
  saleStart: z.coerce.date().optional(),
  saleEnd: z.coerce.date().optional(),
});

router.patch(
  '/ticket-types/:ticketTypeId',
  authenticate,
  requireRole('owner'),
  validate(updateTicketTypeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.ticketType.findUnique({
        where: { id: req.params.ticketTypeId },
        include: { event: true },
      });
      if (!existing || existing.event.orgId !== req.orgId) {
        throw new AppError(404, 'Ticket type not found');
      }

      if (req.body.quantityCap !== undefined) {
        const agg = await prisma.booking.aggregate({
          where: {
            ticketTypeId: existing.id,
            status: { in: ['pending', 'confirmed', 'refund_requested'] },
          },
          _sum: { quantity: true },
        });
        const activeQty = agg._sum.quantity ?? 0;
        if (req.body.quantityCap < activeQty) {
          throw new AppError(
            400,
            `Quantity cap cannot be less than ${activeQty} already booked/held tickets`,
          );
        }
      }

      const updated = await prisma.ticketType.update({
        where: { id: existing.id },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name } : {}),
          ...(req.body.price !== undefined ? { price: req.body.price } : {}),
          ...(req.body.quantityCap !== undefined ? { quantityCap: req.body.quantityCap } : {}),
          ...(req.body.maxPerUser !== undefined ? { maxPerUser: req.body.maxPerUser } : {}),
          ...(req.body.unlockCode !== undefined ? ({ unlockCode: req.body.unlockCode || null } as any) : {}),
          ...(req.body.saleStart !== undefined ? { saleStart: req.body.saleStart } : {}),
          ...(req.body.saleEnd !== undefined ? { saleEnd: req.body.saleEnd } : {}),
        },
      });

      await invalidateEventCaches(existing.event.slug);

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'ticket_type.updated',
        entity: 'TicketType',
        entityId: updated.id,
        metadata: req.body,
      });

      res.json({ ticketType: updated });
    } catch (err) {
      next(err);
    }
  },
);

// Delete a ticket tier (only if no bookings exist for it yet)
router.delete(
  '/ticket-types/:ticketTypeId',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.ticketType.findUnique({
        where: { id: req.params.ticketTypeId },
        include: { event: true },
      });
      if (!existing || existing.event.orgId !== req.orgId) {
        throw new AppError(404, 'Ticket type not found');
      }

      const bookingCount = await prisma.booking.count({
        where: { ticketTypeId: existing.id },
      });
      if (bookingCount > 0) {
        throw new AppError(
          409,
          `Cannot remove "${existing.name}" because it already has ${bookingCount} booking(s). Set its cap or pause the event instead.`,
        );
      }

      await prisma.ticketType.delete({ where: { id: existing.id } });

      await invalidateEventCaches(existing.event.slug);

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'ticket_type.deleted',
        entity: 'TicketType',
        entityId: existing.id,
        metadata: { name: existing.name },
      });

      res.json({ deleted: true, id: existing.id });
    } catch (err) {
      next(err);
    }
  },
);

// Update event status (draft | live | closed)
const updateStatusSchema = z.object({
  status: z.enum(['draft', 'live', 'closed']),
});

const updateEventSchema = z.object({
  title: z.string().trim().min(2, 'Event title must be at least 2 characters').max(150).optional(),
  venue: z.string().trim().min(2, 'Venue must be at least 2 characters').max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  bannerUrl: z.string().trim().url('Enter a valid image URL').max(500).nullable().optional().or(z.literal('')),
  eventDate: z.coerce.date({ invalid_type_error: 'Please choose a valid event date and time' }).optional(),
});

// Update event details / banner image / date after publishing
router.patch(
  '/events/:eventId',
  authenticate,
  requireRole('owner'),
  validate(updateEventSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
      if (!event || event.orgId !== req.orgId) {
        throw new AppError(404, 'Event not found');
      }

      const { title, venue, description, bannerUrl, eventDate } = req.body as z.infer<typeof updateEventSchema>;
      if (eventDate !== undefined && new Date(eventDate).getTime() <= Date.now()) {
        throw new AppError(400, 'Event date & time must be in the future.');
      }
      const updated = await prisma.event.update({
        where: { id: event.id },
        data: {
          ...(title !== undefined ? { title } : {}),
          ...(venue !== undefined ? { venue } : {}),
          ...(description !== undefined ? { description: description || null } : {}),
          ...(bannerUrl !== undefined ? { bannerUrl: bannerUrl || null } : {}),
          ...(eventDate !== undefined ? { eventDate } : {}),
        },
      });

      await invalidateEventCaches(event.slug);

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'event.updated',
        entity: 'Event',
        entityId: event.id,
        metadata: { updatedFields: Object.keys(req.body) },
      });

      res.json({ event: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/events/:eventId/status',
  authenticate,
  requireRole('owner'),
  validate(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
      if (!event || event.orgId !== req.orgId) {
        throw new AppError(404, 'Event not found');
      }

      if (req.body.status === 'live' && new Date(event.eventDate).getTime() <= Date.now()) {
        throw new AppError(400, 'Event date & time must be in the future.');
      }

      const updated = await prisma.event.update({
        where: { id: event.id },
        data: { status: req.body.status },
      });

      await invalidateEventCaches(event.slug);

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'event.status_updated',
        entity: 'Event',
        entityId: event.id,
        metadata: { status: req.body.status },
      });

      res.json({ event: updated });
    } catch (err) {
      next(err);
    }
  },
);

// Safely delete/archive a draft or paused event (block live events with active bookings)
router.delete(
  '/events/:eventId',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.event.findUnique({
        where: { id: req.params.eventId },
        include: { ticketTypes: { select: { id: true } } },
      });
      if (!event || event.orgId !== req.orgId) {
        throw new AppError(404, 'Event not found');
      }

      const ticketTypeIds = event.ticketTypes.map((t) => t.id);
      const activeBookings = ticketTypeIds.length
        ? await prisma.booking.count({
            where: {
              ticketTypeId: { in: ticketTypeIds },
              status: { in: ['confirmed', 'pending', 'refund_requested'] },
            },
          })
        : 0;

      if (event.status === 'live' && activeBookings > 0) {
        throw new AppError(
          409,
          `Pause sales first before deleting "${event.title}" (${activeBookings} active booking(s) exist).`,
        );
      }

      await prisma.$transaction(async (tx) => {
        if (ticketTypeIds.length > 0) {
          const bookings = await tx.booking.findMany({
            where: { ticketTypeId: { in: ticketTypeIds } },
            select: { id: true },
          });
          const bookingIds = bookings.map((b) => b.id);
          if (bookingIds.length > 0) {
            await tx.checkin.deleteMany({ where: { bookingId: { in: bookingIds } } });
            await tx.payment.deleteMany({ where: { bookingId: { in: bookingIds } } });
            await tx.booking.deleteMany({ where: { id: { in: bookingIds } } });
          }
          await tx.waitlistEntry.deleteMany({ where: { ticketTypeId: { in: ticketTypeIds } } });
        }
        await tx.promoCode.deleteMany({ where: { eventId: event.id } });
        await tx.ticketType.deleteMany({ where: { eventId: event.id } });
        await tx.event.delete({ where: { id: event.id } });
      });

      await invalidateEventCaches(event.slug);

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'event.deleted',
        entity: 'Event',
        entityId: event.id,
        metadata: { title: event.title, slug: event.slug, activeBookings },
      });

      res.json({ deleted: true, id: event.id });
    } catch (err) {
      next(err);
    }
  },
);

const createPromoSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Code must be at least 2 characters')
    .max(30)
    .regex(/^[A-Z0-9_-]+$/, 'Only letters, numbers, - and _ allowed'),
  discountType: z.enum(['percent', 'flat']),
  discountValue: z.coerce.number().int().min(1, 'Discount must be at least 1'),
  maxUses: z.coerce.number().int().positive().nullable().optional(),
  ambassadorName: z.string().trim().max(80).optional(),
});

// List promo codes for an organizer's event
router.get(
  '/events/:eventId/promos',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
      if (!event || event.orgId !== req.orgId) throw new AppError(404, 'Event not found');

      const promos = await prisma.promoCode.findMany({
        where: { eventId: event.id },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ promos });
    } catch (err) {
      next(err);
    }
  },
);

// Create promo / campus ambassador code
router.post(
  '/events/:eventId/promos',
  authenticate,
  requireRole('owner'),
  validate(createPromoSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
      if (!event || event.orgId !== req.orgId) throw new AppError(404, 'Event not found');

      const { code, discountType, discountValue, maxUses, ambassadorName } = req.body as z.infer<
        typeof createPromoSchema
      >;
      if (discountType === 'percent' && discountValue > 100) {
        throw new AppError(400, 'Percentage discount cannot exceed 100%');
      }

      const existing = await prisma.promoCode.findUnique({
        where: { eventId_code: { eventId: event.id, code } },
      });
      if (existing) throw new AppError(409, `Promo code ${code} already exists for this event`);

      const promo = await prisma.promoCode.create({
        data: {
          eventId: event.id,
          code,
          discountType,
          discountValue,
          maxUses: maxUses ?? null,
          ambassadorName: ambassadorName || null,
        },
      });

      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'promo.created',
        entity: 'PromoCode',
        entityId: promo.id,
        metadata: { code: promo.code, discountType, discountValue, ambassadorName },
      });

      res.status(201).json({ promo });
    } catch (err) {
      next(err);
    }
  },
);

// Toggle promo active/paused
router.patch(
  '/promos/:promoId/toggle',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const promo = await prisma.promoCode.findUnique({
        where: { id: req.params.promoId },
        include: { event: true },
      });
      if (!promo || promo.event.orgId !== req.orgId) throw new AppError(404, 'Promo code not found');

      const updated = await prisma.promoCode.update({
        where: { id: promo.id },
        data: { isActive: !promo.isActive },
      });
      res.json({ promo: updated });
    } catch (err) {
      next(err);
    }
  },
);

// Public event page by slug: GET /api/e/:slug (Redis-cached for 10s for peak-load resilience)
// Public directory of live events (for LandingPage discovery)
router.get('/e', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const cacheKey = 'events:public:list';
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        return res.json(JSON.parse(cached));
      }
    } catch {
      // Fall back to DB if Redis is unavailable
    }

    const events = await prisma.event.findMany({
      where: {
        status: 'live',
        eventDate: { gte: new Date() },
      },
      orderBy: { eventDate: 'asc' },
      take: 12,
      include: {
        org: { select: { name: true } },
        ticketTypes: {
          where: { unlockCode: null },
          select: { id: true, price: true, quantityCap: true },
        },
      },
    });

    const tierIds = events.flatMap((e) => e.ticketTypes.map((t) => t.id));
    const counts = tierIds.length
      ? await prisma.booking.groupBy({
          by: ['ticketTypeId'],
          where: {
            ticketTypeId: { in: tierIds },
            status: { in: ['pending', 'confirmed', 'refund_requested'] },
          },
          _sum: { quantity: true },
        })
      : [];
    const reservedMap = new Map(counts.map((c) => [c.ticketTypeId, c._sum.quantity ?? 0]));

    const payload = {
      events: events.map((ev) => {
        const prices = ev.ticketTypes.map((t) => Number(t.price));
        const totalRemaining = ev.ticketTypes.reduce(
          (sum, t) => sum + Math.max(0, t.quantityCap - (reservedMap.get(t.id) ?? 0)),
          0,
        );
        return {
          id: ev.id,
          slug: ev.slug,
          title: ev.title,
          venue: ev.venue,
          bannerUrl: ev.bannerUrl,
          eventDate: ev.eventDate,
          orgName: ev.org.name,
          lowestPrice: prices.length ? Math.min(...prices) : 0,
          highestPrice: prices.length ? Math.max(...prices) : 0,
          hasPaidTier: prices.some((p) => p > 0),
          totalRemaining,
        };
      }),
    };

    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    try {
      await redis.set(cacheKey, JSON.stringify(payload), 'EX', 20);
    } catch {
      // Non-fatal
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get('/e/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slug = req.params.slug;
    const unlockParam = String(req.query.unlock || '').trim().toUpperCase();
    if (!unlockParam) {
      try {
        const cached = await redis.get(KEYS.eventSlug(slug));
        if (cached) {
          res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
          return res.json(JSON.parse(cached));
        }
      } catch {
        // Fall back to DB if Redis is momentarily unavailable
      }
    }

    const event = await prisma.event.findUnique({
      where: { slug },
      include: {
        org: { select: { name: true, accountType: true } },
        ticketTypes: true,
      },
    });

    if (!event || event.status === 'draft') {
      throw new AppError(404, 'Event not found');
    }

    const hasLockedTiers = event.ticketTypes.some((tt: any) => Boolean(tt.unlockCode));
    const visibleTiers = event.ticketTypes.filter((tt: any) => {
      if (!tt.unlockCode) return true;
      return unlockParam && tt.unlockCode.toUpperCase() === unlockParam;
    });

    // Compute remaining inventory per ticket type (sum of ticket quantities)
    const counts = await prisma.booking.groupBy({
      by: ['ticketTypeId'],
      where: {
        ticketTypeId: { in: visibleTiers.map((t) => t.id) },
        status: { in: ['pending', 'confirmed', 'refund_requested'] },
      },
      _sum: { quantity: true },
    });

    const soldMap = new Map(counts.map((c) => [c.ticketTypeId, c._sum.quantity ?? 0]));
    const ticketTypesWithAvailability = visibleTiers.map((tt: any) => {
      const reserved = soldMap.get(tt.id) ?? 0;
      const { unlockCode: _secret, ...safeTier } = tt;
      return {
        ...safeTier,
        isUnlocked: Boolean(tt.unlockCode),
        reserved,
        remaining: Math.max(0, tt.quantityCap - reserved),
      };
    });

    const responsePayload = {
      event: {
        ...event,
        hasLockedTiers,
        ticketTypes: ticketTypesWithAvailability,
      },
    };

    if (!unlockParam) {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      try {
        await redis.set(KEYS.eventSlug(slug), JSON.stringify(responsePayload), 'EX', 10);
      } catch {
        // Non-fatal cache write failure
      }
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }

    res.json(responsePayload);
  } catch (err) {
    next(err);
  }
});

export default router;
