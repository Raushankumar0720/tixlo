import { Link, useLocation } from 'react-router-dom';
import { TixloLogo } from './TixloLogo';

export function Footer() {
  useLocation();
  return (
    <footer className="mt-16 border-t border-line bg-bg">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center">
              <TixloLogo />
            </Link>

            <p className="max-w-xs text-[14px] leading-[1.6] text-ink-muted">
              Paid ticket funds are held by Razorpay and settled T+2/T+3 business days after your event to verified organiser accounts.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href="https://wa.me/919431654508?text=Hi%20Tixlo%20Support%2C%20I%20need%20help"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium text-ink transition hover:border-ink-muted"
              >
                WhatsApp Support
              </a>
              <a
                href="mailto:team.coreops@gmail.com"
                className="inline-flex min-h-[36px] items-center rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium text-ink transition hover:border-ink-muted"
              >
                Email Support
              </a>
              <span className="inline-flex min-h-[36px] items-center rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium text-ink-muted">
                Secured by Razorpay
              </span>
            </div>
          </div>

          {/* Link Columns (normal-case sans headings, consistent "Organiser") */}
          <div className="md:col-span-7 grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div className="space-y-3">
              <h3 className="text-[14px] font-bold text-ink">Product</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li>
                  <Link to="/" className="transition hover:text-ink">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/pricing" className="transition hover:text-ink">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link to="/lookup" className="transition hover:text-ink">
                    Find My Ticket
                  </Link>
                </li>
                <li>
                  <Link to="/gate" className="transition hover:text-ink">
                    Gate Scanner
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-[14px] font-bold text-ink">Organisers</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li>
                  <Link to="/events/new" className="transition hover:text-ink">
                    Create Event
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="transition hover:text-ink">
                    Organiser Dashboard
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="transition hover:text-ink">
                    Contact Support
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-[14px] font-bold text-ink">Legal</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li>
                  <Link to="/privacy-policy" className="transition hover:text-ink">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="transition hover:text-ink">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/refund-policy" className="transition hover:text-ink">
                    Refund Policy
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 border-t border-line pt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-[12px] text-ink-muted">
          <span>© {new Date().getFullYear()} Tixlo · Ahmedabad, India. All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-muted">
            <span>UPI · Cards · Netbanking</span>
            <span>·</span>
            <span>Offline QR Ready</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
