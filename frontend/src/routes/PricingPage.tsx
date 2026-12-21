import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Check } from 'lucide-react';
import { motion } from 'motion/react';

export function PricingPage() {
  const [ticketPrice, setTicketPrice] = useState('299');
  const [ticketCount, setTicketCount] = useState('250');

  const numericPrice = Math.max(0, Number(ticketPrice || 0));
  const numericCount = Math.max(0, Number(ticketCount || 0));
  const gross = numericPrice * numericCount;
  const gatewayFee = Math.round(gross * 0.02 * 1.18); // 2% + 18% GST on fee
  const netPayout = Math.max(0, gross - gatewayFee);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-5xl px-4 py-10 space-y-8"
    >
      <div className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Transparent Pricing</h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600">
          Pay only when you sell paid tickets. Zero monthly fees, zero setup charges.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
              Free Events
            </span>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-slate-900">₹0</span>
              <span className="text-xs text-slate-500">/ ticket</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Ideal for free college seminars, society orientations, and RSVP-only events.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check size={15} className="text-emerald-600 shrink-0" /> Instant signed QR pass + PNG download
              </li>
              <li className="flex items-center gap-2">
                <Check size={15} className="text-emerald-600 shrink-0" /> Offline gate scanner (works in Airplane Mode)
              </li>
              <li className="flex items-center gap-2">
                <Check size={15} className="text-emerald-600 shrink-0" /> Volunteer accounts &amp; scan tracking
              </li>
            </ul>
          </div>
          <Link
            to="/auth"
            className="mt-6 block rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-center text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            Create Free Event
          </Link>
        </div>

        <div className="rounded-2xl border-2 border-violet-600 bg-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <span className="inline-block rounded-full border border-violet-200 bg-violet-50 px-3 py-0.5 text-xs font-semibold text-violet-700">
              Paid Events
            </span>
            <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
              <span className="text-3xl font-extrabold text-slate-900">2.36%</span>
              <span className="text-xs text-slate-500">effective gateway fee (2% + 18% GST included)</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              ₹0 Tixlo platform fee. Paid tickets only pass through Razorpay&apos;s standard domestic fee (UPI, Cards,
              Netbanking, Wallets).
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check size={15} className="text-violet-600 shrink-0" /> Everything in Free Events
              </li>
              <li className="flex items-center gap-2">
                <Check size={15} className="text-violet-600 shrink-0" /> 10-minute unpaid seat hold + anti-oversell lock
              </li>
              <li className="flex items-center gap-2">
                <Check size={15} className="text-violet-600 shrink-0" /> Scan-protected refunds &amp; .xlsx audit export
              </li>
            </ul>
          </div>
          <Link
            to="/auth"
            className="mt-6 block rounded-xl bg-violet-600 py-2.5 text-center text-sm font-semibold text-white hover:bg-violet-500"
          >
            Get Started
          </Link>
        </div>
      </div>

      {/* Interactive Payout Calculator */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Calculator size={18} className="text-violet-600" /> Event Payout Calculator
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Estimate your payout after Razorpay&apos;s 2.36% effective fee (2% + 18% GST included). Tixlo charges ₹0 extra.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label>
            Ticket Price (₹)
            <input
              type="text"
              inputMode="numeric"
              className="mt-1 tabular-nums"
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
              className="mt-1 tabular-nums"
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

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Gross Ticket Sales</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">
              ₹{gross.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Gateway Fee (2.36%)</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-amber-700">
              -₹{gatewayFee.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-medium text-emerald-700">Net Payout You Receive</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-emerald-900">
              ₹{netPayout.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
