import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

export function PricingPage() {
  const [ticketPrice, setTicketPrice] = useState('299');
  const [ticketCount, setTicketCount] = useState('250');

  const numericPrice = Math.max(0, Number(ticketPrice || 0));
  const numericCount = Math.max(0, Number(ticketCount || 0));
  const gross = numericPrice * numericCount;
  const gatewayFee = Math.round(gross * 0.02 * 1.18); // 2% + 18% GST on fee
  const netPayout = Math.max(0, gross - gatewayFee);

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
              Ideal for free college seminars, society orientations, and RSVP-only events.
            </p>
            <ul className="mt-6 space-y-3 text-[14px] text-ink">
              <li className="flex items-center gap-2.5">
                <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                Instant signed QR pass + PNG download
              </li>
              <li className="flex items-center gap-2.5">
                <Check size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" />
                Offline gate scanner (works in Airplane Mode)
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

        <div className="rounded-[12px] border-[1.5px] border-brand bg-surface p-6 flex flex-col justify-between">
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
              0% Tixlo platform fee. Paid tickets only pass through Razorpay&apos;s standard domestic fee (UPI, Cards,
              Netbanking, Wallets).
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
        <div>
          <h2 className="font-display text-[24px] font-bold text-ink">Event Payout Calculator</h2>
          <p className="mt-1 text-[14px] text-ink-muted">
            Estimate your payout after Razorpay&apos;s 2.36% effective fee (2% + 18% GST included). Tixlo charges ₹0 extra.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label>
            Ticket Price (₹)
            <input
              type="text"
              inputMode="numeric"
              className="mt-2 min-h-[44px] tabular-nums font-mono"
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
          </label>
          <label>
            Expected Tickets Sold
            <input
              type="text"
              inputMode="numeric"
              className="mt-2 min-h-[44px] tabular-nums font-mono"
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
          </label>
        </div>

        <div className="ticket-perforation pt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-[8px] border border-line bg-surface-2 p-4">
            <div className="ticket-label text-ink-muted">Gross Ticket Sales</div>
            <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
              ₹{gross.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-[8px] border border-line bg-surface-2 p-4">
            <div className="ticket-label text-ink-muted">Gateway Fee (2.36%)</div>
            <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
              −₹{gatewayFee.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-[8px] border border-line bg-bg p-4">
            <div className="ticket-label text-ink-muted">Net Payout You Receive</div>
            <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
              ₹{netPayout.toLocaleString('en-IN')}
            </div>
          </div>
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
