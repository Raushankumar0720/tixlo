import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { validate } from '../middleware/validate';
import { bookingLimiter } from '../middleware/rateLimiter';
import { AppError } from '../middleware/errorHandler';
import { createOrder, verifyCheckoutSignature, verifyWebhookSignature } from '../services/payment';
import { signQrPayload } from '../lib/qrSigner';
import { cancelHoldExpiry, enqueueTicketEmail } from '../config/queue';
import { logAudit } from '../services/auditService';
import { logger } from '../config/logger';

const router = Router();

const createOrderSchema = z.object({
  bookingId: z.string().uuid(),
});

// Create or fetch Razorpay order for a pending booking
router.post(
  '/payments/razorpay/order',
  bookingLimiter,
  validate(createOrderSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.body;
      const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new AppError(404, 'Booking not found');
      if (booking.status !== 'pending') {
        throw new AppError(400, `Cannot create payment order for ${booking.status} booking`);
      }
      if (booking.expiresAt && booking.expiresAt < new Date()) {
        throw new AppError(400, 'Booking hold has expired; please book again');
      }

      const existingPayment = await prisma.payment.findFirst({
        where: { bookingId, status: 'created' },
      });

      if (existingPayment?.razorpayOrderId) {
        return res.json({
          orderId: existingPayment.razorpayOrderId,
          amount: Math.round(Number(booking.amount) * 100),
          currency: 'INR',
        });
      }

      const order = await createOrder(booking);
      res.status(201).json({
        orderId: order.orderId,
        amount: order.amount,
        currency: order.currency,
        keyId: order.keyId,
      });
    } catch (err) {
      next(err);
    }
  },
);

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

async function confirmCapturedPayment(
  paymentId: string,
  existingRazorpayPaymentId: string | null,
  razorpayOrderId: string,
  razorpayPaymentId: string | undefined,
  booking: any,
  actor: string,
) {
  if (booking.status === 'confirmed') {
    return { status: 'already_confirmed' as const, booking };
  }

  const exp = Math.floor(booking.ticketType.event.eventDate.getTime() / 1000) + 24 * 3600;
  const qrPayload =
    booking.qrPayload ||
    signQrPayload({
      bookingId: booking.id,
      ticketTypeId: booking.ticketTypeId,
      eventId: booking.ticketType.eventId,
      quantity: booking.quantity,
      exp,
    });

  // Single atomic transaction prevents oversell on expired holds AND prevents duplicate emails on concurrent webhooks
  const txOutcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ticket_types WHERE id = ${booking.ticketTypeId} FOR UPDATE`;
    const latest = await tx.booking.findUnique({ where: { id: booking.id } });
    if (!latest || latest.status === 'confirmed') {
      return { kind: 'already_confirmed' as const, booking: latest ?? booking };
    }

    if (latest.status !== 'pending') {
      let canReclaim = false;
      if (latest.status === 'expired') {
        const agg = await tx.booking.aggregate({
          where: {
            ticketTypeId: booking.ticketTypeId,
            status: { in: ['pending', 'confirmed', 'refund_requested'] },
          },
          _sum: { quantity: true },
        });
        canReclaim = (agg._sum.quantity ?? 0) + booking.quantity <= booking.ticketType.quantityCap;
      }

      if (!canReclaim) {
        await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: 'captured',
            razorpayPaymentId: razorpayPaymentId ?? existingRazorpayPaymentId,
          },
        });
        return { kind: 'conflict' as const, booking: latest };
      }
    }

    const claim = await tx.booking.updateMany({
      where: { id: booking.id, status: { in: ['pending', 'expired'] } },
      data: { status: 'confirmed', qrPayload },
    });
    if (claim.count === 0) {
      return { kind: 'already_confirmed' as const, booking: latest };
    }

    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: 'captured',
        razorpayPaymentId: razorpayPaymentId ?? existingRazorpayPaymentId,
      },
    });

    const updatedBooking = await tx.booking.findUnique({ where: { id: booking.id } });
    return { kind: 'confirmed' as const, booking: updatedBooking ?? { ...latest, status: 'confirmed', qrPayload } };
  });

  if (txOutcome.kind === 'already_confirmed') {
    return { status: 'already_confirmed' as const, booking: txOutcome.booking };
  }

  if (txOutcome.kind === 'conflict') {
    await logAudit({
      orgId: booking.ticketType.event.orgId,
      actor,
      action: 'payment.captured_late_conflict',
      entity: 'Booking',
      entityId: booking.id,
      metadata: { bookingStatus: txOutcome.booking.status, razorpayOrderId, razorpayPaymentId },
    });
    return { status: 'conflict' as const, booking: txOutcome.booking };
  }

  const updatedBooking = txOutcome.booking;

  await cancelHoldExpiry(booking.id);
  await enqueueTicketEmail({
    bookingId: booking.id,
    buyerName: booking.buyerName,
    buyerContact: booking.buyerContact,
    eventTitle: booking.ticketType.event.title,
    ticketName: booking.ticketType.name,
    quantity: booking.quantity,
    amount: booking.amount.toString(),
    qrPayload,
    eventDate: booking.ticketType.event.eventDate?.toISOString(),
    venue: booking.ticketType.event.venue,
  });

  await logAudit({
    orgId: booking.ticketType.event.orgId,
    actor,
    action: 'payment.captured',
    entity: 'Booking',
    entityId: booking.id,
    metadata: { razorpayOrderId, razorpayPaymentId },
  });

  return { status: 'confirmed' as const, booking: updatedBooking };
}

// Verify Razorpay Checkout signature immediately after payment so buyer sees QR right away
router.post(
  '/payments/razorpay/verify',
  bookingLimiter,
  validate(verifyPaymentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as z.infer<
        typeof verifyPaymentSchema
      >;

      if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
        throw new AppError(400, 'Invalid Razorpay payment signature');
      }

      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: razorpay_order_id },
        include: {
          booking: {
            include: {
              ticketType: { include: { event: true } },
            },
          },
        },
      });

      if (!payment) throw new AppError(404, 'Payment order not found');

      const result = await confirmCapturedPayment(
        payment.id,
        payment.razorpayPaymentId,
        razorpay_order_id,
        razorpay_payment_id,
        payment.booking,
        'razorpay_checkout_verify',
      );

      if (result.status === 'conflict') {
        throw new AppError(409, 'Booking hold expired before payment completed. Organizer has been notified for refund.');
      }

      res.json({ verified: true, booking: result.booking });
    } catch (err) {
      next(err);
    }
  },
);

// Razorpay signed webhook: POST /api/webhooks/razorpay
router.post('/webhooks/razorpay', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.header('x-razorpay-signature');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));

    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            status?: string;
          };
        };
      };
    };

    const paymentEntity = event.payload?.payment?.entity;
    const razorpayOrderId = paymentEntity?.order_id;
    const razorpayPaymentId = paymentEntity?.id;

    if (!razorpayOrderId) {
      logger.warn({ event: event.event }, 'Webhook missing order_id');
      return res.status(200).json({ received: true });
    }

    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId },
      include: {
        booking: {
          include: {
            ticketType: { include: { event: true } },
          },
        },
      },
    });

    if (!payment) {
      logger.warn({ razorpayOrderId }, 'Webhook received for unknown order');
      return res.status(200).json({ received: true });
    }

    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const booking = payment.booking;
      if (payment.status === 'captured' || booking.status === 'confirmed') {
        return res.status(200).json({ received: true, duplicate: true });
      }

      // Verify paid amount & currency from Razorpay payload to prevent amount tampering
      const expectedPaise = Math.round(Number(payment.amount) * 100);
      if (
        typeof paymentEntity?.amount === 'number' &&
        (paymentEntity.amount < expectedPaise ||
          ((paymentEntity as any).currency && (paymentEntity as any).currency !== 'INR'))
      ) {
        await logAudit({
          orgId: booking.ticketType.event.orgId,
          actor: 'razorpay_webhook',
          action: 'payment.amount_mismatch',
          entity: 'Booking',
          entityId: booking.id,
          metadata: {
            expectedPaise,
            receivedPaise: paymentEntity.amount,
            currency: (paymentEntity as any).currency,
            razorpayOrderId,
            razorpayPaymentId,
          },
        });
        return res.status(200).json({ received: true, amountMismatch: true });
      }

      const result = await confirmCapturedPayment(
        payment.id,
        payment.razorpayPaymentId,
        razorpayOrderId,
        razorpayPaymentId,
        booking,
        'razorpay_webhook',
      );

      if (result.status === 'conflict') {
        return res.status(200).json({ received: true, conflict: true });
      }
    } else if (event.event === 'payment.failed') {
      await prisma.$transaction([
        prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: 'failed',
            razorpayPaymentId: razorpayPaymentId ?? payment.razorpayPaymentId,
          },
        }),
        prisma.booking.update({
          where: { id: payment.bookingId },
          data: {
            status: 'failed',
            expiresAt: new Date(),
          },
        }),
      ]);

      await cancelHoldExpiry(payment.bookingId);
      await logAudit({
        actor: 'razorpay_webhook',
        action: 'payment.failed',
        entity: 'Booking',
        entityId: payment.bookingId,
        metadata: { razorpayOrderId, razorpayPaymentId },
      });
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
});

export default router;
