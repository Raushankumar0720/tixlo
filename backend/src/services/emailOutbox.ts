import { EmailKind, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../config/logger';

// Exponential retry backoff schedule: 1m, 5m, 15m, 1h, 3h, 6h, 12h
export const BACKOFF_MS = [
  1 * 60 * 1000,
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
  3 * 60 * 60 * 1000,
  6 * 60 * 60 * 1000,
  12 * 60 * 60 * 1000,
];

export function getBackoffMs(attempts: number): number {
  const idx = Math.max(0, Math.min(attempts - 1, BACKOFF_MS.length - 1));
  return BACKOFF_MS[idx];
}

export type OutboxDbClient = Prisma.TransactionClient | typeof prisma;

/**
 * Record an email in the PostgreSQL outbox as PENDING.
 * Accepts a Prisma transaction client so callers inside a transaction can write atomically.
 */
export async function recordEmail(
  tx: OutboxDbClient,
  kind: EmailKind,
  to: string,
  payload: unknown,
  bookingId?: string | null,
) {
  const row = await tx.emailOutbox.create({
    data: {
      kind,
      status: 'PENDING',
      to,
      payload: payload as Prisma.InputJsonValue,
      bookingId: bookingId ?? null,
    },
    select: {
      id: true,
      kind: true,
      status: true,
      bookingId: true,
      attempts: true,
    },
  });

  logger.info(
    { outboxId: row.id, kind: row.kind, bookingId: row.bookingId, attempts: row.attempts, status: 'PENDING' },
    'Email outbox recorded',
  );
  return row;
}

function useEmailQueue(): boolean {
  return process.env.RUN_WORKERS_IN_PROCESS === 'true' || process.env.USE_EMAIL_QUEUE === 'true';
}

/**
 * Best-effort immediate delivery attempt.
 * MUST NEVER throw to the caller — on any error, the row stays PENDING for the sweeper.
 */
export async function kickOutbox(id: string): Promise<void> {
  try {
    if (useEmailQueue()) {
      try {
        const { emailQueue } = await import('../config/queue');
        await emailQueue.add(
          'deliver-outbox',
          { outboxId: id },
          {
            jobId: `outbox-${id}`,
            attempts: 1, // Outbox sweeper owns retries & backoff
            removeOnComplete: true,
            removeOnFail: 100,
          },
        );
        return;
      } catch (err: any) {
        logger.warn(
          { outboxId: id, err: err?.message },
          'Email queue unavailable during kick; falling back to direct outbox delivery',
        );
      }
    }
    const { deliverOutboxRow } = await import('../workers/email');
    deliverOutboxRow(id).catch((err: any) => {
      logger.warn({ outboxId: id, err: err?.message }, 'Direct outbox kick failed; row remains PENDING for sweeper');
    });
  } catch (err: any) {
    logger.warn({ outboxId: id, err: err?.message }, 'kickOutbox error suppressed; row remains PENDING for sweeper');
  }
}

/**
 * Recover rows stuck in SENDING for > 10 minutes (e.g. process crashed mid-send).
 */
export async function recoverStuckOutboxRows(client: typeof prisma = prisma, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 10 * 60 * 1000);
  const res = await client.emailOutbox.updateMany({
    where: {
      status: 'SENDING',
      updatedAt: { lt: cutoff },
    },
    data: {
      status: 'PENDING',
    },
  });
  if (res.count > 0) {
    logger.warn({ recoveredCount: res.count }, 'Recovered stuck SENDING email outbox rows');
  }
  return res.count;
}

/**
 * Run a single sweep pass: recover stuck rows, then attempt up to 20 due rows (oldest first).
 * Works completely independently of Redis/BullMQ.
 */
export async function sweepOutboxOnce(
  client: typeof prisma = prisma,
  deliverFn?: (id: string) => Promise<unknown>,
  now = new Date(),
): Promise<{ recovered: number; attempted: number }> {
  const recovered = await recoverStuckOutboxRows(client, now);

  const dueRows = await client.emailOutbox.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      nextRetryAt: { lte: now },
      // Filter attempts < maxAttempts in JS as well in case Prisma doesn't support col-to-col compare
    },
    orderBy: { createdAt: 'asc' },
    take: 40,
    select: { id: true, attempts: true, maxAttempts: true },
  });

  const eligible = dueRows.filter((r) => r.attempts < r.maxAttempts).slice(0, 20);
  if (eligible.length === 0) return { recovered, attempted: 0 };

  const deliver = deliverFn ?? (await import('../workers/email')).deliverOutboxRow;
  for (const row of eligible) {
    try {
      await deliver(row.id);
    } catch (err: any) {
      logger.warn({ outboxId: row.id, err: err?.message }, 'Sweeper delivery error');
    }
  }
  return { recovered, attempted: eligible.length };
}

let sweeperTimer: NodeJS.Timeout | null = null;
let sweeperRunning = false;

export function startOutboxSweeper(intervalMs = 60_000): { close: () => Promise<void> } {
  if (sweeperTimer) {
    return {
      close: async () => {
        if (sweeperTimer) {
          clearInterval(sweeperTimer);
          sweeperTimer = null;
        }
      },
    };
  }

  const tick = async () => {
    if (sweeperRunning) return;
    sweeperRunning = true;
    try {
      await sweepOutboxOnce();
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Email outbox sweeper tick failed');
    } finally {
      sweeperRunning = false;
    }
  };

  // Run first sweep shortly after boot, then every intervalMs
  sweeperTimer = setInterval(tick, intervalMs);
  if (typeof sweeperTimer.unref === 'function') sweeperTimer.unref();
  logger.info({ intervalMs }, 'Email outbox sweeper started (Redis-independent)');

  return {
    close: async () => {
      if (sweeperTimer) {
        clearInterval(sweeperTimer);
        sweeperTimer = null;
      }
    },
  };
}
