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

export async function enqueueTicketEmail(payload: TicketEmailJob) {
  await emailQueue.add('send-ticket', payload, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

export async function enqueueBroadcastEmail(payload: BroadcastEmailJob) {
  await emailQueue.add('send-broadcast', payload, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

export async function enqueueWaitlistEmail(payload: WaitlistEmailJob) {
  await emailQueue.add('send-waitlist', payload, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

export async function enqueuePasswordResetEmail(payload: PasswordResetEmailJob) {
  await emailQueue.add('send-password-reset', payload, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}
