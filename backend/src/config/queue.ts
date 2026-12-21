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

import { logger } from './logger';

function useEmailQueue(): boolean {
  return process.env.RUN_WORKERS_IN_PROCESS === 'true' || process.env.USE_EMAIL_QUEUE === 'true';
}

export async function enqueueTicketEmail(payload: TicketEmailJob) {
  if (useEmailQueue()) {
    try {
      await emailQueue.add('send-ticket', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      return;
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Email queue unavailable; sending ticket email directly');
    }
  }
  const { sendTicketEmailDirect } = await import('../workers/email');
  sendTicketEmailDirect(payload).catch((err: any) =>
    logger.error({ err: err?.message, bookingId: payload.bookingId }, 'Direct ticket email failed'),
  );
}

export async function enqueueBroadcastEmail(payload: BroadcastEmailJob) {
  if (useEmailQueue()) {
    try {
      await emailQueue.add('send-broadcast', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      return;
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Email queue unavailable; sending broadcast directly');
    }
  }
  const { sendBroadcastEmailDirect } = await import('../workers/email');
  sendBroadcastEmailDirect(payload).catch((err: any) =>
    logger.error({ err: err?.message, to: payload.to }, 'Direct broadcast email failed'),
  );
}

export async function enqueueWaitlistEmail(payload: WaitlistEmailJob) {
  if (useEmailQueue()) {
    try {
      await emailQueue.add('send-waitlist', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      return;
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Email queue unavailable; sending waitlist email directly');
    }
  }
  const { sendWaitlistEmailDirect } = await import('../workers/email');
  sendWaitlistEmailDirect(payload).catch((err: any) =>
    logger.error({ err: err?.message, to: payload.to }, 'Direct waitlist email failed'),
  );
}

export async function enqueuePasswordResetEmail(payload: PasswordResetEmailJob) {
  if (useEmailQueue()) {
    try {
      await emailQueue.add('send-password-reset', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      return;
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Email queue unavailable; sending reset email directly');
    }
  }
  const { sendPasswordResetEmailDirect } = await import('../workers/email');
  sendPasswordResetEmailDirect(payload).catch((err: any) =>
    logger.error({ err: err?.message, to: payload.to }, 'Direct password reset email failed'),
  );
}
