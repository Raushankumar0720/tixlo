import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { TixloLogo } from './TixloLogo';
import { getStoredUser } from '../services/api';

export function Footer() {
  useLocation(); // Re-read auth state on route changes
  const user = getStoredUser();
  return (
    <footer className="mt-16 border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center">
              <TixloLogo />
            </Link>

            <p className="max-w-xs text-sm leading-relaxed text-slate-600">
              Zero-oversell event ticketing and offline-ready QR gate scanning for college fests, workshops, and live
              shows.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href="https://wa.me/919431654508?text=Hi%20Tixlo%20Support%2C%20I%20need%20help"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                WhatsApp Support
              </a>
              <a
                href="mailto:team.coreops@gmail.com"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-600"
              >
                Email Support
              </a>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
                <ShieldCheck size={12} className="text-violet-600" /> Secured by Razorpay
              </span>
            </div>
          </div>

          {/* Link Columns */}
          <div className="md:col-span-7 grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Product</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link to="/" className="transition hover:text-violet-600">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/pricing" className="transition hover:text-violet-600">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link to="/lookup" className="transition hover:text-violet-600">
                    Find My Ticket
                  </Link>
                </li>
                <li>
                  <Link to="/gate" className="transition hover:text-violet-600">
                    Gate Scanner
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Organizers</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link to="/events/new" className="transition hover:text-violet-600">
                    Create Event
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="transition hover:text-violet-600">
                    Organiser Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="transition hover:text-violet-600">
                    Contact Support
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Legal</h3>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li>
                  <Link to="/privacy-policy" className="transition hover:text-violet-600">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="transition hover:text-violet-600">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/refund-policy" className="transition hover:text-violet-600">
                    Refund Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 border-t border-slate-100 pt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
          <span>© {new Date().getFullYear()} Tixlo. All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-400">
            <span>UPI · Cards · Netbanking</span>
            <span>•</span>
            <span>Offline QR Ready</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
