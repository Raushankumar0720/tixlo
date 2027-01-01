process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/ticketforge';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test_secret_key_at_least_8_chars';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_placeholder';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_placeholder';

import {
  BACKOFF_MS,
  getBackoffMs,
  kickOutbox,
  recordEmail,
  recoverStuckOutboxRows,
  sweepOutboxOnce,
} from '../src/services/emailOutbox';
import { deliverOutboxRow } from '../src/workers/email';

interface MockRow {
  id: string;
  kind: 'TICKET' | 'BROADCAST' | 'WAITLIST' | 'PASSWORD_RESET';
  status: 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';
  to: string;
  payload: any;
  bookingId: string | null;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: Date;
  lastError: string | null;
  deliveredVia: string | null;
  messageId: string | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function makeMockPrisma(initialRows: MockRow[] = []) {
  const rows = new Map<string, MockRow>(initialRows.map((r) => [r.id, { ...r }]));
  let seq = 1;

  const client: any = {
    rows,
    emailOutbox: {
      create: async ({ data }: any) => {
        const id = data.id ?? `outbox-${seq++}`;
        const now = new Date();
        const row: MockRow = {
          id,
          kind: data.kind,
          status: data.status ?? 'PENDING',
          to: data.to,
          payload: data.payload,
          bookingId: data.bookingId ?? null,
          attempts: data.attempts ?? 0,
          maxAttempts: data.maxAttempts ?? 8,
          nextRetryAt: data.nextRetryAt ?? now,
          lastError: data.lastError ?? null,
          deliveredVia: null,
          messageId: null,
          sentAt: null,
          createdAt: now,
          updatedAt: now,
        };
        rows.set(id, row);
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of rows.values()) {
          if (where.id && row.id !== where.id) continue;
          if (where.status?.in && !where.status.in.includes(row.status)) continue;
          if (typeof where.status === 'string' && row.status !== where.status) continue;
          if (where.nextRetryAt?.lte && row.nextRetryAt > where.nextRetryAt.lte) continue;
          if (where.updatedAt?.lt && !(row.updatedAt < where.updatedAt.lt)) continue;

          if (data.status !== undefined) row.status = data.status;
          if (data.attempts?.increment) row.attempts += data.attempts.increment;
          row.updatedAt = new Date();
          count++;
        }
        return { count };
      },
      findUnique: async ({ where }: any) => {
        const r = rows.get(where.id);
        return r ? { ...r } : null;
      },
      findMany: async ({ where, take }: any) => {
        const matched = Array.from(rows.values()).filter((row) => {
          if (where?.status?.in && !where.status.in.includes(row.status)) return false;
          if (where?.nextRetryAt?.lte && row.nextRetryAt > where.nextRetryAt.lte) return false;
          return true;
        });
        matched.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        return matched.slice(0, take ?? 20).map((r) => ({ ...r }));
      },
      update: async ({ where, data }: any) => {
        const row = rows.get(where.id);
        if (!row) throw new Error('Row not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return { ...row };
      },
    },
  };

  return client;
}

describe('EmailOutbox transactional reliability', () => {
  it('recordEmail inserts PENDING row and kickOutbox never throws', async () => {
    const mockDb = makeMockPrisma();
    const row = await recordEmail(
      mockDb,
      'TICKET',
      'buyer@example.com',
      { bookingId: 'b-1', buyerContact: 'buyer@example.com' },
      'b-1',
    );
    expect(row.status).toBe('PENDING');
    expect(row.bookingId).toBe('b-1');

    // Even when Redis/delivery is unavailable, kickOutbox must not throw
    await expect(kickOutbox('non-existent-id')).resolves.toBeUndefined();
  });

  it('atomic claim prevents double-send under concurrent calls', async () => {
    const now = new Date('2027-01-01T12:00:00Z');
    const mockDb = makeMockPrisma([
      {
        id: 'o-race',
        kind: 'TICKET',
        status: 'PENDING',
        to: 'buyer@example.com',
        payload: { bookingId: 'b-1', buyerContact: 'buyer@example.com' },
        bookingId: 'b-1',
        attempts: 0,
        maxAttempts: 8,
        nextRetryAt: new Date(now.getTime() - 1000),
        lastError: null,
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    let sendCalls = 0;
    const sender = async () => {
      sendCalls++;
      return { deliveredVia: 'gmail-webhook', messageId: 'msg-1' };
    };

    const [r1, r2] = await Promise.all([
      deliverOutboxRow('o-race', { client: mockDb, senders: { TICKET: sender }, now }),
      deliverOutboxRow('o-race', { client: mockDb, senders: { TICKET: sender }, now }),
    ]);

    expect(sendCalls).toBe(1);
    const results = [r1, r2];
    expect(results.filter((r) => r.skipped)).toHaveLength(1);
    expect(results.filter((r) => !r.skipped && r.status === 'SENT')).toHaveLength(1);

    // Calling again on already-SENT row must skip
    const r3 = await deliverOutboxRow('o-race', { client: mockDb, senders: { TICKET: sender }, now });
    expect(r3.skipped).toBe(true);
    expect(sendCalls).toBe(1);
  });

  it('records exponential retry backoff (1m, 5m, 15m, 1h, 3h, 6h, 12h) and lastError', async () => {
    expect(BACKOFF_MS).toEqual([60_000, 300_000, 900_000, 3_600_000, 10_800_000, 21_600_000, 43_200_000]);
    expect(getBackoffMs(1)).toBe(60_000);
    expect(getBackoffMs(2)).toBe(300_000);
    expect(getBackoffMs(7)).toBe(43_200_000);
    expect(getBackoffMs(99)).toBe(43_200_000);

    const now = new Date('2027-01-01T12:00:00Z');
    const mockDb = makeMockPrisma([
      {
        id: 'o-retry',
        kind: 'TICKET',
        status: 'PENDING',
        to: 'buyer@example.com',
        payload: { bookingId: 'b-2', buyerContact: 'buyer@example.com' },
        bookingId: 'b-2',
        attempts: 0,
        maxAttempts: 8,
        nextRetryAt: new Date(now.getTime() - 1000),
        lastError: null,
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await deliverOutboxRow('o-retry', {
      client: mockDb,
      senders: {
        TICKET: async () => {
          throw new Error('Webhook HTTP 500');
        },
      },
      now,
    });

    expect(res.skipped).toBe(false);
    if (!res.skipped) expect(res.status).toBe('PENDING');

    const stored = mockDb.rows.get('o-retry')!;
    expect(stored.attempts).toBe(1);
    expect(stored.lastError).toBe('Webhook HTTP 500');
    expect(stored.nextRetryAt.getTime()).toBe(now.getTime() + 60_000);
  });

  it('marks row FAILED after maxAttempts is exhausted', async () => {
    const now = new Date('2027-01-01T12:00:00Z');
    const mockDb = makeMockPrisma([
      {
        id: 'o-fail',
        kind: 'TICKET',
        status: 'PENDING',
        to: 'buyer@example.com',
        payload: { bookingId: 'b-3', buyerContact: 'buyer@example.com' },
        bookingId: 'b-3',
        attempts: 7,
        maxAttempts: 8,
        nextRetryAt: new Date(now.getTime() - 1000),
        lastError: 'Prev error',
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await deliverOutboxRow('o-fail', {
      client: mockDb,
      senders: {
        TICKET: async () => {
          throw new Error('Final 500 error');
        },
      },
      now,
    });

    expect(res.skipped).toBe(false);
    if (!res.skipped) expect(res.status).toBe('FAILED');
    const stored = mockDb.rows.get('o-fail')!;
    expect(stored.attempts).toBe(8);
    expect(stored.status).toBe('FAILED');
    expect(stored.lastError).toBe('Final 500 error');
  });

  it('recovers rows stuck in SENDING for more than 10 minutes', async () => {
    const now = new Date('2027-01-01T12:20:00Z');
    const elevenMinAgo = new Date(now.getTime() - 11 * 60 * 1000);
    const twoMinAgo = new Date(now.getTime() - 2 * 60 * 1000);

    const mockDb = makeMockPrisma([
      {
        id: 'o-stuck',
        kind: 'TICKET',
        status: 'SENDING',
        to: 'a@example.com',
        payload: {},
        bookingId: 'b-4',
        attempts: 1,
        maxAttempts: 8,
        nextRetryAt: elevenMinAgo,
        lastError: null,
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: elevenMinAgo,
        updatedAt: elevenMinAgo,
      },
      {
        id: 'o-active',
        kind: 'TICKET',
        status: 'SENDING',
        to: 'b@example.com',
        payload: {},
        bookingId: 'b-5',
        attempts: 1,
        maxAttempts: 8,
        nextRetryAt: twoMinAgo,
        lastError: null,
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: twoMinAgo,
        updatedAt: twoMinAgo,
      },
    ]);

    const recovered = await recoverStuckOutboxRows(mockDb, now);
    expect(recovered).toBe(1);
    expect(mockDb.rows.get('o-stuck')!.status).toBe('PENDING');
    expect(mockDb.rows.get('o-active')!.status).toBe('SENDING');
  });

  it('sweeper picks up due PENDING rows without Redis', async () => {
    const now = new Date('2027-01-01T12:00:00Z');
    const mockDb = makeMockPrisma([
      {
        id: 'o-due',
        kind: 'TICKET',
        status: 'PENDING',
        to: 'buyer@example.com',
        payload: {},
        bookingId: 'b-6',
        attempts: 0,
        maxAttempts: 8,
        nextRetryAt: new Date(now.getTime() - 5000),
        lastError: null,
        deliveredVia: null,
        messageId: null,
        sentAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const delivered: string[] = [];
    const summary = await sweepOutboxOnce(
      mockDb,
      async (id) => {
        delivered.push(id);
      },
      now,
    );

    expect(summary.attempted).toBe(1);
    expect(delivered).toEqual(['o-due']);
  });
});
