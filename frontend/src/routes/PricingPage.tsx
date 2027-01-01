import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

type FeeBearer = 'absorb' | 'pass';

const PRESETS = [
  { label: 'Workshop', price: '149', count: '60' },
  { label: 'Open Mic', price: '199', count: '80' },
  { label: 'College Fest', price: '299', count: '300' },
  { label: 'Live Show', price: '499', count: '500' },
];

export function PricingPage() {
  const [ticketPrice, setTicketPrice] = useState('299');
  const [ticketCount, setTicketCount] = useState('250');
  const [feeBearer, setFeeBearer] = useState<FeeBearer>('absorb');
  const [copied, setCopied] = useState(false);

  const numericPrice = Math.max(0, Number(ticketPrice || 0));
  const numericCount = Math.max(0, Number(ticketCount || 0));

  const gross = numericPrice * numericCount;
  const razorpayBaseFee = Math.round(gross * 0.02);
  const gstOnFee = Math.round(razorpayBaseFee * 0.18);
  const totalGatewayFee = razorpayBaseFee + gstOnFee;

  const isPassToBuyer = feeBearer === 'pass';
  const buyerTotal = isPassToBuyer ? gross + totalGatewayFee : gross;
  const netPayout = isPassToBuyer ? gross : Math.max(0, gross - totalGatewayFee);

  const perTicketBuyer = numericCount > 0 ? Math.round((buyerTotal / numericCount) * 100) / 100 : numericPrice;
  const perTicketFee = numericCount > 0 ? Math.round((totalGatewayFee / numericCount) * 100) / 100 : 0;
  const perTicketNet = numericCount > 0 ? Math.round((netPayout / numericCount) * 100) / 100 : 0;

  const fmt = (n: number) =>
    n.toLocaleString('en-IN', {
      minimumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0,
      maximumFractionDigits: Math.abs(n % 1) > 0.001 ? 2 : 0,
    });

  const handleCopyEstimate = async () => {
    const modeLabel = isPassToBuyer ? 'Buyer pays fee' : 'Organiser absorbs fee';
    const text = [
      `Tixlo Payout Estimate (${modeLabel})`,
      `• Ticket price: ₹${fmt(numericPrice)} × ${numericCount} tickets`,
      `• Gross ticket sales: ₹${fmt(gross)}`,
      `• Tixlo platform fee: ₹0`,
      `• Razorpay fee (2%): ₹${fmt(razorpayBaseFee)}`,
      `• GST (18% on fee only): ₹${fmt(gstOnFee)}`,
      `• Net payout (T+2/T+3 after event): ₹${fmt(netPayout)}`,
      `• Per ticket: Buyer pays ₹${fmt(perTicketBuyer)} | You receive ₹${fmt(perTicketNet)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Estimate copied — ready to share with your team');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy estimate');
    }
  };

  return (
    <div>
      <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        <div className="max-w-2xl">
          <span className="ticket-label text-ink-muted">Pricing</span>
          <h1 className="mt-2 font-display text-[40px] font-bold tracking-[-0.02em] text-ink leading-[1.1]">
            Transparent Pricing
          </h1>
          <p className="mt-3 text-[16px] text-ink-muted leading-[1.6]">
            Pay only when you sell paid tickets. Zero monthly fees, zero setup charges.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="ticket-card flex flex-col justify-between">
            <div>
              <span className="ticket-label inline-block rounded-full border border-line bg-surface-2 px-3 py-1 text-ink-muted">
                Free Events
              </span>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-mono text-[40px] font-semibold text-ink tabular-nums">₹0</span>
                <span className="font-mono text-[12px] text-ink-muted">/ ticket</span>
              </div>
              <p className="mt-3 text-[14px] text-ink-muted leading-[1.6]">
                Free events cost ₹0 per ticket. Ideal for seminars, orientations, and RSVP-only events.
              </p>
              <ul className="mt-6 space-y-3 text-[14px] text-ink">
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  Instant signed QR pass + PNG/PDF download
                </li>
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  Offline gate scanner (works in Aeroplane Mode)
                </li>
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  Volunteer accounts &amp; scan tracking
                </li>
              </ul>
            </div>
            <Link to="/auth?next=/events/new" className="btn-secondary mt-8 w-full text-[14px] min-h-[44px]">
              Create Free Event
            </Link>
          </div>

          <div className="rounded-[20px] border-[1.5px] border-brand bg-surface p-6 flex flex-col justify-between">
            <div>
              <span className="ticket-label inline-block rounded-full border border-line bg-surface-2 px-3 py-1 text-ink">
                Paid Events
              </span>
              <div className="mt-4 flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-[40px] font-semibold text-ink tabular-nums">2.36%</span>
                <span className="font-mono text-[12px] text-ink-muted">
                  effective gateway fee (2% + 18% GST included)
                </span>
              </div>
              <p className="mt-3 text-[14px] text-ink-muted leading-[1.6]">
                Paid tickets: 0% Tixlo platform fee. Razorpay charges ~2% + GST (UPI, Cards, Netbanking, Wallets).
              </p>
              <ul className="mt-6 space-y-3 text-[14px] text-ink">
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  Everything in Free Events
                </li>
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  10-minute unpaid ticket hold + zero-oversell lock
                </li>
                <li className="flex items-center gap-2.5">
                  <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                  Scan-protected refunds &amp; .xlsx audit export
                </li>
              </ul>
            </div>
            <Link to="/auth?next=/events/new" className="btn-primary mt-8 w-full text-[14px] min-h-[44px]">
              Create your event — free
            </Link>
          </div>
        </div>

        {/* Interactive Payout Calculator */}
        <div className="ticket-card space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-display text-[24px] sm:text-[28px] font-bold text-ink">
                Event Payout Calculator
              </h2>
              <p className="mt-1 text-[14px] text-ink-muted">
                Compare absorbing vs passing Razorpay&apos;s fee. GST (18%) applies only to the 2% fee, not the full ticket.
              </p>
            </div>

            {/* #1: Who pays the fee toggle */}
            <div
              role="group"
              aria-label="Who pays the gateway fee"
              className="inline-flex self-start rounded-full border border-line bg-bg p-1 shrink-0"
            >
              <button
                type="button"
                aria-pressed={feeBearer === 'absorb'}
                onClick={() => setFeeBearer('absorb')}
                className={`min-h-[38px] rounded-full px-3.5 text-[12px] font-semibold transition whitespace-nowrap ${
                  feeBearer === 'absorb'
                    ? 'bg-brand text-brand-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Organiser absorbs
              </button>
              <button
                type="button"
                aria-pressed={feeBearer === 'pass'}
                onClick={() => setFeeBearer('pass')}
                className={`min-h-[38px] rounded-full px-3.5 text-[12px] font-semibold transition whitespace-nowrap ${
                  feeBearer === 'pass'
                    ? 'bg-brand text-brand-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Buyer pays fee
              </button>
            </div>
          </div>

          {/* #3: Quick 1-click event presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="ticket-label text-ink-muted mr-1">Presets:</span>
            {PRESETS.map((p) => {
              const active = ticketPrice === p.price && ticketCount === p.count;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setTicketPrice(p.price);
                    setTicketCount(p.count);
                  }}
                  className={`min-h-[36px] rounded-full border px-3 py-1 text-[12px] font-medium transition ${
                    active
                      ? 'border-ink-muted bg-surface-2 text-ink'
                      : 'border-line bg-bg text-ink-muted hover:border-ink-muted hover:text-ink'
                  }`}
                >
                  {p.label} · ₹{p.price} × {p.count}
                </button>
              );
            })}
          </div>

          {/* #4: Numeric inputs paired with range sliders */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="calc-price">Ticket Price (₹)</label>
              <input
                id="calc-price"
                type="text"
                inputMode="numeric"
                className="min-h-[44px] tabular-nums font-mono"
                value={ticketPrice}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1');
                  setTicketPrice(val);
                }}
                onBlur={() => {
                  if (ticketPrice === '') setTicketPrice('0');
                }}
                placeholder="299"
              />
              <input
                type="range"
                aria-label="Ticket price slider"
                min={0}
                max={2000}
                step={10}
                value={Math.min(2000, numericPrice)}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="w-full !p-0 !border-0 !bg-transparent cursor-pointer"
                style={{ accentColor: '#C6F135' }}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="calc-count">Expected Tickets Sold</label>
              <input
                id="calc-count"
                type="text"
                inputMode="numeric"
                className="min-h-[44px] tabular-nums font-mono"
                value={ticketCount}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1');
                  setTicketCount(val);
                }}
                onBlur={() => {
                  if (ticketCount === '' || ticketCount === '0') setTicketCount('1');
                }}
                placeholder="250"
              />
              <input
                type="range"
                aria-label="Tickets sold slider"
                min={1}
                max={2000}
                step={10}
                value={Math.max(1, Math.min(2000, numericCount || 1))}
                onChange={(e) => setTicketCount(e.target.value)}
                className="w-full !p-0 !border-0 !bg-transparent cursor-pointer"
                style={{ accentColor: '#C6F135' }}
              />
            </div>
          </div>

          {/* #2: Clear separated fee breakdown */}
          <div className="ticket-perforation pt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[12px] border border-line bg-surface-2 p-4">
              <div className="ticket-label text-ink-muted">Gross Sales</div>
              <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
                ₹{fmt(gross)}
              </div>
            </div>
            <div className="rounded-[12px] border border-line bg-surface-2 p-4">
              <div className="ticket-label text-ink-muted">Tixlo Fee</div>
              <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
                ₹0
              </div>
            </div>
            <div className="rounded-[12px] border border-line bg-surface-2 p-4">
              <div className="ticket-label text-ink-muted">Razorpay (2%)</div>
              <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink-muted">
                {isPassToBuyer ? `₹${fmt(razorpayBaseFee)}` : `−₹${fmt(razorpayBaseFee)}`}
              </div>
            </div>
            <div className="rounded-[12px] border border-line bg-surface-2 p-4">
              <div className="ticket-label text-ink-muted">GST (18% on fee)</div>
              <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink-muted">
                {isPassToBuyer ? `₹${fmt(gstOnFee)}` : `−₹${fmt(gstOnFee)}`}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-2 lg:col-span-1 rounded-[12px] border border-brand bg-bg p-4">
              <div className="ticket-label text-ink-muted">Net Payout</div>
              <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-brand">
                ₹{fmt(netPayout)}
              </div>
            </div>
          </div>

          {/* #5: Per-ticket summary + #6: Copy estimate */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-[12px] border border-line bg-bg px-4 py-3.5">
            <p className="text-[13px] text-ink-muted tabular-nums">
              <span className="text-ink font-semibold">Per ticket:</span> Buyer pays{' '}
              <span className="text-ink font-mono font-semibold">₹{fmt(perTicketBuyer)}</span> · Gateway fee{' '}
              <span className="text-ink font-mono">₹{fmt(perTicketFee)}</span> · You receive{' '}
              <span className="text-ink font-mono font-semibold">₹{fmt(perTicketNet)}</span> · Settled T+2/T+3 after event
            </p>
            <button
              type="button"
              onClick={handleCopyEstimate}
              className="btn-secondary shrink-0 min-h-[40px] !py-2 !px-4 text-[13px]"
            >
              {copied ? <Check size={15} strokeWidth={2} /> : <Copy size={15} strokeWidth={1.75} />}
              {copied ? 'Copied' : 'Copy estimate'}
            </button>
          </div>
        </div>
      </div>

      {/* Closing lime band */}
      <section className="w-full bg-brand text-brand-ink">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-14 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="text-[28px] sm:text-[36px] font-bold text-brand-ink tracking-[-0.02em] leading-[1.1]">
              Your next gate does not need Wi-Fi.
            </h2>
            <p className="text-[15px] text-brand-ink/80">
              Free events ₹0 · Paid tickets: 0% Tixlo fee + Razorpay ~2% + GST
            </p>
          </div>
          <Link
            to="/auth?next=/events/new"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-bg px-6 py-3 text-[15px] font-bold text-ink transition hover:opacity-90 shrink-0"
          >
            Create your event — free
          </Link>
        </div>
      </section>
    </div>
  );
}
