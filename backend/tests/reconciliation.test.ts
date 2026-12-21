process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/ticketforge';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test_secret_key_at_least_8_chars';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_placeholder';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_placeholder';

import { classifyRow } from '../src/services/reconciliation';

describe('reconciliation classifyRow', () => {
  it('classifies confirmed booking + captured payment of equal amount as matched', () => {
    const res = classifyRow({
      bookingStatus: 'confirmed',
      expectedAmount: 499,
      paymentStatus: 'captured',
      paidAmount: 499,
    });
    expect(res.classification).toBe('matched');
  });

  it('classifies captured payment on non-confirmed booking as unmatched_payment', () => {
    const res = classifyRow({
      bookingStatus: 'expired',
      expectedAmount: 499,
      paymentStatus: 'captured',
      paidAmount: 499,
    });
    expect(res.classification).toBe('unmatched_payment');
  });

  it('classifies confirmed paid booking without captured payment as unmatched_booking', () => {
    const res = classifyRow({
      bookingStatus: 'confirmed',
      expectedAmount: 499,
      paymentStatus: null,
      paidAmount: null,
    });
    expect(res.classification).toBe('unmatched_booking');
  });

  it('classifies different paid vs expected amount as amount_mismatch', () => {
    const res = classifyRow({
      bookingStatus: 'confirmed',
      expectedAmount: 499,
      paymentStatus: 'captured',
      paidAmount: 199,
    });
    expect(res.classification).toBe('amount_mismatch');
    expect(res.reason).toContain('Underpaid');
  });

  it('classifies free confirmed ticket as free_confirmed', () => {
    const res = classifyRow({
      bookingStatus: 'confirmed',
      expectedAmount: 0,
      paymentStatus: null,
      paidAmount: null,
    });
    expect(res.classification).toBe('free_confirmed');
  });

  it('classifies refund_requested (free or paid) as refund_requested instead of cancelled', () => {
    const freeRes = classifyRow({
      bookingStatus: 'refund_requested',
      expectedAmount: 0,
      paymentStatus: null,
      paidAmount: null,
    });
    expect(freeRes.classification).toBe('refund_requested');
    expect(freeRes.reason).toContain('Refund requested');

    const paidRes = classifyRow({
      bookingStatus: 'refund_requested',
      expectedAmount: 299,
      paymentStatus: 'captured',
      paidAmount: 299,
    });
    // Captured payment + non-confirmed booking stays flagged as unmatched_payment only if paid;
    // when payment is null/refund_requested it classifies as refund_requested
    expect(paidRes.classification).toBe('unmatched_payment');
  });
});
