import { Queue } from 'bullmq';
import { redis } from './redis';

export const HOLD_EXPIRY_QUEUE = 'hold-expiry';
export const EMAIL_QUEUE = 'email';
export const SETTLEMENT_QUEUE = 'settlement-sync';

export const holdExpiryQueue = new Queue(HOLD_EXPIRY_QUEUE, {
  connection: redis,
});

export const emailQueue = new Queue(EMAIL_QUEUE, {
  connection: redis,
});

export const settlementQueue = new Queue(SETTLEMENT_QUEUE, {
  connection: redis,
});

export async function scheduleHoldExpiry(bookingId: string, delayMs = 10 * 60 * 1000) {
  await holdExpiryQueue.add(
    'expire-booking',
    { bookingId },
    {
      jobId: `hold-${bookingId}`,
      delay: delayMs,
      removeOnComplete: true,
      removeOnFail: 100,
    },
  );
}

export async function cancelHoldExpiry(bookingId: string) {
  const job = await holdExpiryQueue.getJob(`hold-${bookingId}`);
  if (job) {
    await job.remove();
  }
}

export interface TicketEmailJob {
  bookingId: string;
  buyerName: string;
  buyerContact: string;
  eventTitle: string;
  ticketName: string;
  quantity: number;
  amount: string;
  qrPayload: string;
  eventDate?: string;
  venue?: string;
}

export interface BroadcastEmailJob {
  to: string;
  buyerName: string;
  eventTitle: string;
  subject: string;
  message: string;
}

export interface WaitlistEmailJob {
  to: string;
  buyerName: string;
  eventTitle: string;
  tierName: string;
  eventSlug: string;
}

export interface PasswordResetEmailJob {
  to: string;
  name: string;
  resetUrl: string;
}

import { prisma } from '../lib/prisma';
import { kickOutbox, recordEmail } from '../services/emailOutbox';

export async function enqueueTicketEmail(payload: TicketEmailJob) {
  const row = await recordEmail(prisma, 'TICKET', payload.buyerContact, payload, payload.bookingId);
  await kickOutbox(row.id);
  return row;
}

export async function enqueueBroadcastEmail(payload: BroadcastEmailJob) {
  const row = await recordEmail(prisma, 'BROADCAST', payload.to, payload);
  await kickOutbox(row.id);
  return row;
}

export async function enqueueWaitlistEmail(payload: WaitlistEmailJob) {
  const row = await recordEmail(prisma, 'WAITLIST', payload.to, payload);
  await kickOutbox(row.id);
  return row;
}

export async function enqueuePasswordResetEmail(payload: PasswordResetEmailJob) {
  const row = await recordEmail(prisma, 'PASSWORD_RESET', payload.to, payload);
  await kickOutbox(row.id);
  return row;
}
