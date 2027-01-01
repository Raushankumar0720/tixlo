import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { redis, KEYS } from '../config/redis';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { scheduleHoldExpiry, enqueueTicketEmail, enqueueWaitlistEmail } from '../config/queue';
import { createOrder } from './payment';
import { signQrPayload } from '../lib/qrSigner';
import { logAudit } from './auditService';

export interface CreateBookingInput {
  ticketTypeId: string;
  buyerName: string;
  buyerContact: string;
  quantity: number;
  promoCode?: string;
  unlockCode?: string;
  customAnswers?: Record<string, string>;
}

export async function notifyNextWaitlist(ticketTypeId: string) {
  const nextEntry = await (prisma as any).waitlistEntry?.findFirst({
    where: { ticketTypeId, notifiedAt: null },
    include: { ticketType: { include: { event: true } } },
    orderBy: { createdAt: 'asc' },
  });
  if (!nextEntry) return null;

  await (prisma as any).waitlistEntry.update({
    where: { id: nextEntry.id },
    data: { notifiedAt: new Date() },
  });

  if (nextEntry.buyerContact.includes('@')) {
    await enqueueWaitlistEmail({
      to: nextEntry.buyerContact,
      buyerName: nextEntry.buyerName,
      eventTitle: nextEntry.ticketType.event.title,
      tierName: nextEntry.ticketType.name,
      eventSlug: nextEntry.ticketType.event.slug,
    });
  }
  return nextEntry;
}

export async function transferBookingTicket(params: {
  bookingId: string;
  expectedCurrentContact?: string;
  newBuyerName: string;
  newBuyerContact: string;
  actor: string;
}) {
  const booking = await prisma.booking.findUnique({
    where: { id: params.bookingId },
    include: {
      ticketType: { include: { event: true } },
      checkins: { where: { syncStatus: 'synced' }, take: 1 },
    },
  });
  if (!booking) throw new AppError(404, 'Booking not found');
  if (
    params.expectedCurrentContact &&
    booking.buyerContact.trim().toLowerCase() !== params.expectedCurrentContact.trim().toLowerCase()
  ) {
    throw new AppError(404, 'Booking not found for this contact');
  }
  if (booking.status !== 'confirmed') {
    throw new AppError(400, `Only confirmed bookings can be transferred (current: ${booking.status})`);
  }
  if (booking.checkins.length > 0) {
    throw new AppError(400, 'Ticket has already been scanned at the gate and cannot be transferred');
  }

  const normalizedNewContact = params.newBuyerContact.trim().toLowerCase();
  const normalizedNewName = params.newBuyerName.trim();
  const exp = Math.floor(booking.ticketType.event.eventDate.getTime() / 1000) + 24 * 3600;
  const freshQrPayload = signQrPayload({
    bookingId: booking.id,
    ticketTypeId: booking.ticketTypeId,
    eventId: booking.ticketType.eventId,
    quantity: booking.quantity,
    nonce: crypto.randomBytes(4).toString('hex'),
    exp,
  });

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      buyerName: normalizedNewName,
      buyerContact: normalizedNewContact,
      qrPayload: freshQrPayload,
    },
  });

  await enqueueTicketEmail({
    bookingId: updated.id,
    buyerName: updated.buyerName,
    buyerContact: updated.buyerContact,
    eventTitle: booking.ticketType.event.title,
    ticketName: booking.ticketType.name,
    quantity: updated.quantity,
    amount: updated.amount.toString(),
    qrPayload: freshQrPayload,
    eventDate: booking.ticketType.event.eventDate?.toISOString(),
    venue: booking.ticketType.event.venue,
  });

  await logAudit({
    orgId: booking.ticketType.event.orgId,
    actor: params.actor,
    action: 'booking.transferred',
    entity: 'Booking',
    entityId: booking.id,
    metadata: { from: booking.buyerContact, to: normalizedNewContact },
  });

  return updated;
}

export function calculatePromoDiscount(
  baseAmount: number,
  discountType: string,
  discountValue: number,
): { discountAmount: number; finalAmount: number } {
  if (baseAmount <= 0 || discountValue <= 0) {
    return { discountAmount: 0, finalAmount: Math.max(0, baseAmount) };
  }
  const rawDiscount =
    discountType === 'percent'
      ? (baseAmount * Math.min(100, discountValue)) / 100
      : Math.min(baseAmount, discountValue);
  const discountAmount = Math.min(baseAmount, Math.round(rawDiscount * 100) / 100);
  const finalAmount = Math.max(0, Math.round((baseAmount - discountAmount) * 100) / 100);
  return { discountAmount, finalAmount };
}

function hashBookingInput(input: CreateBookingInput): string {
  const normalizedPromo = input.promoCode?.trim().toUpperCase();
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        ticketTypeId: input.ticketTypeId,
        buyerName: input.buyerName.trim(),
        buyerContact: input.buyerContact.trim().toLowerCase(),
        quantity: input.quantity,
        ...(normalizedPromo ? { promoCode: normalizedPromo } : {}),
      }),
    )
    .digest('hex');
}

/**
 * FR-2 core flow:
 *  1. Idempotency check (Redis) + payload fingerprint verification
 *  2. Capacity check + booking insert inside ONE Postgres transaction
 *     with a row lock (SELECT ... FOR UPDATE) on the ticket type (togglable via LOCK_MODE)
 *  3. Free tickets (price == 0) confirm immediately with signed QR
 *  4. Paid tickets create Razorpay order + schedule 10-min hold-expiry job
 *  5. Invalidate public event cache & store response under idempotency key
 */
export async function createBooking(input: CreateBookingInput, idempotencyKey: string) {
  const normalizedContact = input.buyerContact.trim().toLowerCase();
  const normalizedName = input.buyerName.trim();
  const requestHash = hashBookingInput(input);

  // 1. Idempotency: seen this key before? Verify payload matches, then replay.
  //    Falls back gracefully to Postgres if Redis is momentarily unavailable.
  try {
    const cached = await redis.get(KEYS.idempotency(idempotencyKey));
    if (cached) {
      const parsed = JSON.parse(cached) as { booking: any; payment: any; requestHash?: string };
      if (parsed.requestHash && parsed.requestHash !== requestHash) {
        throw new AppError(422, 'Idempotency-Key reused with different request payload');
      }
      return { booking: parsed.booking, payment: parsed.payment, replayed: true };
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }

  if (typeof (prisma as any).booking?.findUnique === 'function') {
    const existingByKey = await prisma.booking.findUnique({ where: { idempotencyKey } });
    if (existingByKey) {
      return { booking: existingByKey, payment: null, replayed: true };
    }
  }

  const ticketType = await prisma.ticketType.findUnique({
    where: { id: input.ticketTypeId },
    include: { event: true },
  });
  if (!ticketType) throw new AppError(404, 'Ticket type not found');
  if (ticketType.event.status !== 'live') {
    throw new AppError(400, 'Event is not open for ticket sales');
  }

  const requiredUnlock = (ticketType as any).unlockCode as string | null | undefined;
  if (requiredUnlock && input.unlockCode?.trim().toUpperCase() !== requiredUnlock.trim().toUpperCase()) {
    throw new AppError(403, 'A valid unlock code is required for this ticket tier', {
      unlockCode: 'Valid unlock code required',
    });
  }

  const now = new Date();
  if (now < ticketType.saleStart || now > ticketType.saleEnd) {
    throw new AppError(400, 'Ticket sales window is closed');
  }

  const maxPerUser = ticketType.maxPerUser ?? 10;
  if (input.quantity > maxPerUser) {
    throw new AppError(400, `Maximum ${maxPerUser} ticket(s) allowed per user for ${ticketType.name}`, {
      quantity: `Maximum ${maxPerUser} ticket(s) allowed per user for this tier`,
    });
  }

  const questions = Array.isArray((ticketType.event as any).customQuestions)
    ? ((ticketType.event as any).customQuestions as Array<{ label: string; required?: boolean }>)
    : [];
  const sanitizedAnswers: Record<string, string> = {};
  for (const q of questions) {
    const val = String(input.customAnswers?.[q.label] || '').trim();
    if (q.required && !val) {
      throw new AppError(400, `Please answer "${q.label}"`, { [`custom_${q.label}`]: `${q.label} is required` });
    }
    if (val) sanitizedAnswers[q.label] = val.slice(0, 300);
  }

  const normalizedPromo = input.promoCode?.trim().toUpperCase() || '';
  const baseAmountNum = Number(ticketType.price) * input.quantity;

  // 2. Transaction with pessimistic row locking (when LOCK_MODE=on)
  const booking = await prisma.$transaction(async (tx) => {
    if (env.LOCK_MODE !== 'off') {
      await tx.$queryRaw`SELECT id FROM ticket_types WHERE id = ${input.ticketTypeId} FOR UPDATE`;
    }

    // Per-user allotment check for this tier (case-insensitive)
    const userAgg = await tx.booking.aggregate({
      where: {
        ticketTypeId: input.ticketTypeId,
        buyerContact: { equals: normalizedContact, mode: 'insensitive' },
        status: { in: ['pending', 'confirmed', 'refund_requested'] },
      },
      _sum: { quantity: true },
    });
    const userAlreadyBooked = userAgg._sum.quantity ?? 0;
    if (userAlreadyBooked + input.quantity > maxPerUser) {
      const remainingForUser = Math.max(0, maxPerUser - userAlreadyBooked);
      throw new AppError(
        400,
        `Limit reached: max ${maxPerUser} ticket(s) per user for ${ticketType.name} (${remainingForUser} remaining for your contact)`,
        {
          quantity: `Max ${maxPerUser} per user (${remainingForUser} remaining for this email/phone)`,
        },
      );
    }

    const agg = await tx.booking.aggregate({
      where: {
        ticketTypeId: input.ticketTypeId,
        status: { in: ['pending', 'confirmed', 'refund_requested'] },
      },
      _sum: { quantity: true },
    });
    const activeCount = agg._sum.quantity ?? 0;

    if (activeCount + input.quantity > ticketType.quantityCap) {
      throw new AppError(409, 'Sold out');
    }

    let promoCodeId: string | null = null;
    let discountNum = 0;
    let finalNum = baseAmountNum;

    if (normalizedPromo) {
      const promo = await tx.promoCode.findUnique({
        where: { eventId_code: { eventId: ticketType.eventId, code: normalizedPromo } },
      });
      if (!promo || !promo.isActive) {
        throw new AppError(400, 'Invalid or inactive promo code', { promoCode: 'Invalid or inactive promo code' });
      }
      if (promo.expiresAt && promo.expiresAt < new Date()) {
        throw new AppError(400, 'Promo code has expired', { promoCode: 'Promo code has expired' });
      }
      if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
        throw new AppError(400, 'Promo code redemption limit reached', { promoCode: 'Promo code limit reached' });
      }

      if (env.LOCK_MODE !== 'off') {
        await tx.$queryRaw`SELECT id FROM promo_codes WHERE id = ${promo.id} FOR UPDATE`;
      }
      const freshPromo = await tx.promoCode.findUnique({ where: { id: promo.id } });
      if (!freshPromo || (freshPromo.maxUses !== null && freshPromo.usedCount >= freshPromo.maxUses)) {
        throw new AppError(400, 'Promo code redemption limit reached', { promoCode: 'Promo code limit reached' });
      }

      const calc = calculatePromoDiscount(baseAmountNum, freshPromo.discountType, freshPromo.discountValue);
      discountNum = calc.discountAmount;
      finalNum = calc.finalAmount;
      promoCodeId = freshPromo.id;

      await tx.promoCode.update({
        where: { id: freshPromo.id },
        data: { usedCount: { increment: 1 } },
      });
    }

    const isFree = finalNum === 0;
    const totalAmount = new Prisma.Decimal(finalNum.toFixed(2));
    const discountAmount = new Prisma.Decimal(discountNum.toFixed(2));

    const created = await tx.booking.create({
      data: {
        ticketTypeId: input.ticketTypeId,
        buyerName: normalizedName,
        buyerContact: normalizedContact,
        quantity: input.quantity,
        amount: totalAmount,
        discountAmount,
        promoCodeId,
        ...(isFree ? ({ paymentMethod: 'free' } as any) : {}),
        ...(Object.keys(sanitizedAnswers).length > 0 ? ({ customAnswers: sanitizedAnswers } as any) : {}),
        status: isFree ? 'confirmed' : 'pending',
        idempotencyKey,
        expiresAt: isFree ? null : new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    if (isFree) {
      const exp = Math.floor(ticketType.event.eventDate.getTime() / 1000) + 24 * 3600;
      const qrPayload = signQrPayload({
        bookingId: created.id,
        ticketTypeId: ticketType.id,
        eventId: ticketType.eventId,
        quantity: created.quantity,
        exp,
      });

      return tx.booking.update({
        where: { id: created.id },
        data: { qrPayload },
      });
    }

    return created;
  });

  const isFree = Number(booking.amount) === 0;

  let paymentParams: {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
  } | null = null;

  if (isFree) {
    try {
      await enqueueTicketEmail({
        bookingId: booking.id,
        buyerName: booking.buyerName,
        buyerContact: booking.buyerContact,
        eventTitle: ticketType.event.title,
        ticketName: ticketType.name,
        quantity: booking.quantity,
        amount: booking.amount.toString(),
        qrPayload: booking.qrPayload!,
        eventDate: ticketType.event.eventDate?.toISOString(),
        venue: ticketType.event.venue,
      });
    } catch {
      // Non-fatal queue failure: buyer still receives QR directly in response & /lookup
    }
  } else {
    const order = await createOrder(booking);
    paymentParams = {
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      keyId: order.keyId,
    };
    try {
      await scheduleHoldExpiry(booking.id);
    } catch {
      // Non-fatal queue failure
    }
  }

  await logAudit({
    orgId: ticketType.event.orgId,
    actor: booking.buyerContact,
    action: isFree ? 'booking.confirmed_free' : 'booking.created_pending',
    entity: 'Booking',
    entityId: booking.id,
    metadata: { ticketTypeId: input.ticketTypeId, quantity: input.quantity },
  });

  // Invalidate public event cache so remaining count reflects new reservation
  try {
    if (ticketType.event.slug) {
      await redis.del(KEYS.eventSlug(ticketType.event.slug));
    }
  } catch {
    // Non-fatal cache invalidation failure
  }

  const response = {
    booking,
    payment: paymentParams,
    replayed: false,
  };

  try {
    await redis.set(
      KEYS.idempotency(idempotencyKey),
      JSON.stringify({ ...response, requestHash }),
      'EX',
      24 * 3600,
    );
  } catch {
    // Non-fatal cache write failure (Postgres unique idempotencyKey still protects against duplicates)
  }
  return response;
}
