import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { redis, KEYS } from '../config/redis';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { getEventReconciliation, buildReconciliationWorkbook } from '../services/reconciliation';
import { issueRazorpayRefund } from '../services/payment';
import { notifyNextWaitlist, transferBookingTicket } from '../services/bookingService';
import { enqueueBroadcastEmail } from '../config/queue';
import { logAudit } from '../services/auditService';

const router = Router();

// All organizer routes require authenticated owner (EventSource passes ?token= so normalize it first)
router.use((req, _res, next) => {
  if (!req.headers.authorization && typeof req.query.token === 'string' && req.query.token) {
    req.headers.authorization = `Bearer ${req.query.token}`;
  }
  next();
}, authenticate, requireRole('owner'));

// GET /api/organizer/reconciliation?eventId=...
router.get('/reconciliation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!eventId) throw new AppError(400, 'eventId query parameter is required');
    if (!req.orgId) throw new AppError(400, 'Organization required');

    const result = await getEventReconciliation(eventId, req.orgId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/organizer/reconciliation/export?eventId=...&format=xlsx
router.get('/reconciliation/export', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!eventId) throw new AppError(400, 'eventId query parameter is required');
    if (!req.orgId) throw new AppError(400, 'Organization required');

    const { workbook, filename } = await buildReconciliationWorkbook(eventId, req.orgId);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

// GET /api/organizer/settlement?eventId=...
router.get('/settlement', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!req.orgId) throw new AppError(400, 'Organization required');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const whereBase = {
      status: 'captured' as const,
      booking: {
        ticketType: {
          event: {
            orgId: req.orgId,
            ...(eventId ? { id: eventId } : {}),
          },
        },
      },
    };

    const [settledTodayAgg, pendingAgg, totalSettledAgg] = await Promise.all([
      prisma.payment.aggregate({
        where: { ...whereBase, settledAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { ...whereBase, settledAt: null },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { ...whereBase, settledAt: { not: null } },
        _sum: { amount: true },
      }),
    ]);

    res.json({
      settledToday: Number(settledTodayAgg._sum.amount ?? 0),
      pendingSettlement: Number(pendingAgg._sum.amount ?? 0),
      totalSettled: Number(totalSettledAgg._sum.amount ?? 0),
    });
  } catch (err) {
    next(err);
  }
});

// Approve or issue refund (Model B: checks gate scan, calls Razorpay refund if captured, logs reason)
router.post('/bookings/:bookingId/refund', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.bookingId },
      include: {
        ticketType: { include: { event: true } },
        payments: { where: { status: 'captured' }, take: 1 },
        checkins: { where: { syncStatus: 'synced' }, take: 1 },
      },
    });
    if (!booking || booking.ticketType.event.orgId !== req.orgId) {
      throw new AppError(404, 'Booking not found');
    }

    const hasCapturedPayment = booking.payments.length > 0;
    if (!['confirmed', 'refund_requested'].includes(booking.status) && !(booking.status === 'expired' && hasCapturedPayment)) {
      throw new AppError(400, `Cannot refund booking in '${booking.status}' status`);
    }

    if (booking.checkins.length > 0) {
      throw new AppError(400, 'Attendee already checked in at the gate; refund blocked');
    }

    const finalReason = reason || booking.refundReason || 'Organizer approved refund';
    let razorpayRefundId: string | null = null;
    const capturedPayment = booking.payments[0];
    if (capturedPayment?.razorpayPaymentId) {
      const rf = await issueRazorpayRefund(
        capturedPayment.razorpayPaymentId,
        Math.round(Number(capturedPayment.amount) * 100),
        finalReason,
      );
      razorpayRefundId = rf.refundId;
    }

    await prisma.$transaction([
      prisma.booking.update({
        where: { id: booking.id },
        data: { status: 'refunded', refundReason: finalReason },
      }),
      prisma.payment.updateMany({
        where: { bookingId: booking.id, status: 'captured' },
        data: { status: 'refunded' },
      }),
    ]);

    try {
      await redis.del(KEYS.eventSlug(booking.ticketType.event.slug));
    } catch {
      // Non-fatal cache invalidation
    }

    try {
      await notifyNextWaitlist(booking.ticketTypeId);
    } catch {
      // Non-fatal waitlist notification
    }

    await logAudit({
      orgId: req.orgId,
      actor: req.userId!,
      action: 'booking.refunded',
      entity: 'Booking',
      entityId: booking.id,
      metadata: { reason: finalReason, razorpayRefundId },
    });

    res.json({ refunded: true, bookingId: booking.id, razorpayRefundId });
  } catch (err) {
    next(err);
  }
});

// Reject a buyer's refund request -> restores booking to confirmed
router.post('/bookings/:bookingId/reject-refund', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.bookingId },
      include: { ticketType: { include: { event: true } } },
    });
    if (!booking || booking.ticketType.event.orgId !== req.orgId) {
      throw new AppError(404, 'Booking not found');
    }
    if (booking.status !== 'refund_requested') {
      throw new AppError(400, 'Booking does not have a pending refund request');
    }

    const updatedReason = booking.refundReason
      ? booking.refundReason.startsWith('Rejected:')
        ? booking.refundReason
        : `Rejected: ${booking.refundReason}`
      : 'Rejected by organiser';

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'confirmed', refundReason: updatedReason },
    });

    await logAudit({
      orgId: req.orgId,
      actor: req.userId!,
      action: 'booking.refund_rejected',
      entity: 'Booking',
      entityId: booking.id,
    });

    res.json({ rejected: true, bookingId: booking.id });
  } catch (err) {
    next(err);
  }
});

// Audit log viewer (FR-7, strictly scoped to organizer's orgId)
router.get('/audit', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.orgId) throw new AppError(400, 'Organization required');
    const logs = await prisma.auditLog.findMany({
      where: { orgId: req.orgId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

const broadcastSchema = z.object({
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(120),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(2000),
});

// Send announcement email to all confirmed email attendees for an event
router.post('/events/:eventId/broadcast', validate(broadcastSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.orgId) throw new AppError(400, 'Organization required');
    const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
    if (!event || event.orgId !== req.orgId) {
      throw new AppError(404, 'Event not found');
    }

    const { subject, message } = req.body as z.infer<typeof broadcastSchema>;
    const bookings = await prisma.booking.findMany({
      where: {
        status: 'confirmed',
        ticketType: { eventId: event.id },
      },
      select: { buyerName: true, buyerContact: true },
    });

    const uniqueRecipients = new Map<string, string>();
    for (const b of bookings) {
      const email = b.buyerContact.trim().toLowerCase();
      if (email.includes('@') && !uniqueRecipients.has(email)) {
        uniqueRecipients.set(email, b.buyerName);
      }
    }

    await Promise.all(
      Array.from(uniqueRecipients.entries()).map(([to, buyerName]) =>
        enqueueBroadcastEmail({ to, buyerName, eventTitle: event.title, subject, message }),
      ),
    );

    await logAudit({
      orgId: req.orgId,
      actor: req.userId!,
      action: 'event.broadcast_sent',
      entity: 'Event',
      entityId: event.id,
      metadata: { subject, queuedCount: uniqueRecipients.size },
    });

    res.json({ queuedCount: uniqueRecipients.size });
  } catch (err) {
    next(err);
  }
});

// Organizer-assisted ticket transfer
const orgTransferSchema = z.object({
  newBuyerName: z.string().trim().min(2).max(120),
  newBuyerContact: z.string().trim().min(5).max(120),
});

router.post('/bookings/:bookingId/transfer', validate(orgTransferSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.booking.findUnique({
      where: { id: req.params.bookingId },
      include: { ticketType: { include: { event: true } } },
    });
    if (!existing || existing.ticketType.event.orgId !== req.orgId) {
      throw new AppError(404, 'Booking not found');
    }
    const { newBuyerName, newBuyerContact } = req.body as z.infer<typeof orgTransferSchema>;
    const updated = await transferBookingTicket({
      bookingId: existing.id,
      newBuyerName,
      newBuyerContact,
      actor: req.userId!,
    });
    res.json({ transferred: true, booking: updated });
  } catch (err) {
    next(err);
  }
});

// Hourly gate entry analytics, payment method split, and waitlist count
router.get('/analytics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!eventId) throw new AppError(400, 'eventId query parameter is required');
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.orgId !== req.orgId) throw new AppError(404, 'Event not found');

    const [checkins, confirmedBookings, waitlistCount] = await Promise.all([
      prisma.checkin.findMany({
        where: { syncStatus: 'synced', booking: { ticketType: { eventId } } },
        select: { scannedAt: true, gateLabel: true },
        orderBy: { scannedAt: 'asc' },
      }),
      prisma.booking.findMany({
        where: { status: 'confirmed', ticketType: { eventId } },
        select: { amount: true, quantity: true, paymentMethod: true } as any,
      }),
      (prisma as any).waitlistEntry.count({
        where: { ticketType: { eventId }, notifiedAt: null },
      }),
    ]);

    const hourBuckets = new Map<string, number>();
    const gateBuckets = new Map<string, number>();
    for (const c of checkins) {
      const d = new Date(c.scannedAt);
      const label = `${String(d.getHours()).padStart(2, '0')}:00`;
      hourBuckets.set(label, (hourBuckets.get(label) || 0) + 1);
      const gate = c.gateLabel?.trim() || 'Main Gate';
      gateBuckets.set(gate, (gateBuckets.get(gate) || 0) + 1);
    }

    const paymentBreakdown: Record<string, { bookings: number; tickets: number; revenue: number }> = {};
    for (const b of confirmedBookings as any[]) {
      const method = b.paymentMethod || 'razorpay';
      if (!paymentBreakdown[method]) paymentBreakdown[method] = { bookings: 0, tickets: 0, revenue: 0 };
      paymentBreakdown[method].bookings += 1;
      paymentBreakdown[method].tickets += Number(b.quantity || 1);
      paymentBreakdown[method].revenue += Number(b.amount || 0);
    }

    res.json({
      hourlyEntries: Array.from(hourBuckets.entries()).map(([hour, count]) => ({ hour, count })),
      gateBreakdown: Array.from(gateBuckets.entries())
        .map(([gateLabel, count]) => ({ gateLabel, count }))
        .sort((a, b) => b.count - a.count),
      paymentBreakdown,
      waitlistCount,
    });
  } catch (err) {
    next(err);
  }
});

// Real-time Server-Sent Events (SSE) stream for live sales & gate check-ins
router.get('/live-stream', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!eventId) throw new AppError(400, 'eventId query parameter is required');
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.orgId !== req.orgId) throw new AppError(404, 'Event not found');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSnapshot = async () => {
      const [agg, checkedInCount, gateGroups] = await Promise.all([
        prisma.booking.aggregate({
          where: { status: 'confirmed', ticketType: { eventId } },
          _sum: { quantity: true, amount: true },
          _count: { _all: true },
        }),
        prisma.checkin.count({
          where: { syncStatus: 'synced', booking: { ticketType: { eventId } } },
        }),
        prisma.checkin.groupBy({
          by: ['gateLabel'],
          where: { syncStatus: 'synced', booking: { ticketType: { eventId } } },
          _count: { _all: true },
        }),
      ]);

      const payload = {
        confirmedBookings: agg._count._all,
        ticketsSold: agg._sum.quantity ?? 0,
        revenue: Number(agg._sum.amount ?? 0),
        checkedInCount,
        gateBreakdown: gateGroups
          .map((g) => ({ gateLabel: g.gateLabel || 'Main Gate', count: g._count._all }))
          .sort((a, b) => b.count - a.count),
        updatedAt: new Date().toISOString(),
      };
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    await sendSnapshot();
    const interval = setInterval(() => {
      sendSnapshot().catch(() => {
        if (!res.writableEnded) res.write(': keep-alive\n\n');
      });
    }, 8000);

    req.on('close', () => {
      clearInterval(interval);
    });
  } catch (err) {
    next(err);
  }
});

export default router;
