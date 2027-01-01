import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import QRCode from 'qrcode';
import { prisma } from '../lib/prisma';
import { verifyQrPayload } from '../lib/qrSigner';
import { validate } from '../middleware/validate';
import { bookingLimiter, lookupLimiter } from '../middleware/rateLimiter';
import { AppError } from '../middleware/errorHandler';
import { calculatePromoDiscount, createBooking, transferBookingTicket } from '../services/bookingService';
import { logAudit } from '../services/auditService';

const router = Router();

// Signed inline QR image for emails (works reliably in Gmail, Outlook, Brevo, Apps Script)
router.get('/qr.png', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) {
      throw new AppError(400, 'QR token is required');
    }
    const verified = verifyQrPayload(token);
    if (!verified.valid) {
      throw new AppError(400, 'Invalid QR token');
    }

    const png = await QRCode.toBuffer(token, {
      width: 260,
      margin: 2,
      color: { dark: '#000000', light: '#FFFFFF' },
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(png);
  } catch (err) {
    next(err);
  }
});

const createBookingSchema = z.object({
  ticketTypeId: z.string().uuid('Please select a valid ticket tier'),
  buyerName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  buyerContact: z
    .string()
    .trim()
    .refine(
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^\+?[0-9]{10,15}$/.test(v),
      'Enter a valid email address or 10-digit phone number',
    ),
  quantity: z.coerce.number().int().min(1, 'Minimum 1 ticket').max(50, 'Maximum 50 tickets per booking').default(1),
  promoCode: z.string().trim().max(40).optional(),
  unlockCode: z.string().trim().max(40).optional(),
  customAnswers: z.record(z.string().trim().max(300)).optional(),
});

// Public promo code check before checkout
router.get('/promos/validate', lookupLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ticketTypeId = String(req.query.ticketTypeId || '').trim();
    const code = String(req.query.code || '').trim().toUpperCase();
    const quantity = Math.max(1, Number(req.query.quantity || 1));
    if (!ticketTypeId || !code) {
      throw new AppError(400, 'ticketTypeId and code are required');
    }

    const ticketType = await prisma.ticketType.findUnique({ where: { id: ticketTypeId } });
    if (!ticketType) throw new AppError(404, 'Ticket tier not found');

    const promo = await prisma.promoCode.findUnique({
      where: { eventId_code: { eventId: ticketType.eventId, code } },
    });
    if (!promo || !promo.isActive) {
      throw new AppError(400, 'Invalid or inactive promo code');
    }
    if (promo.expiresAt && promo.expiresAt < new Date()) {
      throw new AppError(400, 'Promo code has expired');
    }
    if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      throw new AppError(400, 'Promo code limit reached');
    }

    const baseAmount = Number(ticketType.price) * quantity;
    const { discountAmount, finalAmount } = calculatePromoDiscount(baseAmount, promo.discountType, promo.discountValue);

    res.json({
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      ambassadorName: promo.ambassadorName,
      discountAmount,
      finalAmount,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  bookingLimiter,
  validate(createBookingSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey = req.header('Idempotency-Key') || req.header('idempotency-key');
      if (!idempotencyKey) {
        throw new AppError(400, 'Idempotency-Key header is required');
      }

      const result = await createBooking(req.body, idempotencyKey);
      res.status(result.replayed ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  },
);

// Recover bookings by buyer contact (rate-limited; QR only returned for confirmed bookings)
router.get('/lookup', lookupLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const contact = String(req.query.contact || '').trim();
    if (contact.length < 5) {
      throw new AppError(400, 'contact query param must be at least 5 characters');
    }

    const bookings = await prisma.booking.findMany({
      where: { buyerContact: { equals: contact, mode: 'insensitive' } },
      include: {
        ticketType: {
          include: { event: { select: { title: true, slug: true, venue: true, eventDate: true } } },
        },
        checkins: {
          where: { syncStatus: 'synced' },
          orderBy: { scannedAt: 'asc' },
          select: { scannedAt: true, gateLabel: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const safeBookings = bookings.map((b) => ({
      ...b,
      isCheckedIn: b.checkins.length > 0,
      checkedInCount: b.checkins.length,
      firstCheckedInAt: b.checkins[0]?.scannedAt ?? null,
      qrPayload: b.status === 'confirmed' ? b.qrPayload : null,
    }));

    res.json({ bookings: safeBookings });
  } catch (err) {
    next(err);
  }
});

const requestRefundSchema = z.object({
  buyerContact: z.string().trim().min(5, 'Contact is required'),
  reason: z.string().trim().min(5, 'Please provide a brief reason (min 5 characters)').max(300),
});

// Attendee requests a refund (Model B: goes to organizer queue; blocked if already checked in)
router.post(
  '/:bookingId/request-refund',
  lookupLimiter,
  validate(requestRefundSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { buyerContact, reason } = req.body as z.infer<typeof requestRefundSchema>;
      const booking = await prisma.booking.findUnique({
        where: { id: req.params.bookingId },
        include: {
          ticketType: { include: { event: true } },
          checkins: { where: { syncStatus: 'synced' }, take: 1 },
        },
      });

      if (!booking || booking.buyerContact.trim().toLowerCase() !== buyerContact.toLowerCase()) {
        throw new AppError(404, 'Booking not found for this contact');
      }

      if (booking.status !== 'confirmed') {
        throw new AppError(400, `Cannot request refund for a booking with status '${booking.status}'`);
      }

      if (booking.checkins.length > 0) {
        throw new AppError(400, 'Ticket has already been scanned at the gate and cannot be refunded');
      }

      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          status: 'refund_requested',
          refundReason: reason,
          refundRequestedAt: new Date(),
        },
      });

      await logAudit({
        orgId: booking.ticketType.event.orgId,
        actor: buyerContact,
        action: 'booking.refund_requested',
        entity: 'Booking',
        entityId: booking.id,
        metadata: { reason },
      });

      res.json({ booking: updated });
    } catch (err) {
      next(err);
    }
  },
);

const waitlistSchema = z.object({
  ticketTypeId: z.string().uuid(),
  buyerName: z.string().trim().min(2).max(120),
  buyerContact: z
    .string()
    .trim()
    .refine(
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^\+?[0-9]{10,15}$/.test(v),
      'Enter a valid email address or 10-digit phone number',
    ),
});

// Join waitlist when a tier is sold out
router.post('/waitlist', lookupLimiter, validate(waitlistSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { ticketTypeId, buyerName, buyerContact } = req.body as z.infer<typeof waitlistSchema>;
    const ticketType = await prisma.ticketType.findUnique({ where: { id: ticketTypeId } });
    if (!ticketType) throw new AppError(404, 'Ticket tier not found');

    const normalizedContact = buyerContact.trim().toLowerCase();
    const entry = await (prisma as any).waitlistEntry.upsert({
      where: { ticketTypeId_buyerContact: { ticketTypeId, buyerContact: normalizedContact } },
      update: { buyerName: buyerName.trim(), notifiedAt: null },
      create: { ticketTypeId, buyerName: buyerName.trim(), buyerContact: normalizedContact },
    });

    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

const transferSchema = z.object({
  buyerContact: z.string().trim().min(5),
  newBuyerName: z.string().trim().min(2).max(120),
  newBuyerContact: z
    .string()
    .trim()
    .refine(
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^\+?[0-9]{10,15}$/.test(v),
      'Enter a valid email address or 10-digit phone number',
    ),
});

// Buyer self-serve ticket transfer (invalidates old QR, generates fresh QR)
router.post('/:bookingId/transfer', lookupLimiter, validate(transferSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { buyerContact, newBuyerName, newBuyerContact } = req.body as z.infer<typeof transferSchema>;
    const updated = await transferBookingTicket({
      bookingId: req.params.bookingId,
      expectedCurrentContact: buyerContact,
      newBuyerName,
      newBuyerContact,
      actor: buyerContact,
    });
    res.json({ transferred: true, booking: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
