export function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function formatBookingStatus(status: string | null | undefined): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmed';
    case 'free_confirmed':
      return 'Free pass confirmed';
    case 'pending':
      return 'Payment pending';
    case 'refund_requested':
      return 'Refund requested';
    case 'refunded':
      return 'Refunded';
    case 'expired':
      return 'Hold expired';
    case 'failed':
      return 'Payment failed';
    case 'conflict':
      return 'Needs review';
    case 'matched':
      return 'Matched';
    case 'late_payment':
      return 'Late payment';
    default:
      return status ? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Unknown';
  }
}
