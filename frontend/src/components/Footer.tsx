import { Link, useLocation } from 'react-router-dom';
import { TixloLogo } from './TixloLogo';

export function Footer() {
  useLocation();
  return (
    <footer className="border-t border-line bg-bg">
      <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-3">
            <Link to="/" className="inline-flex items-center">
              <TixloLogo />
            </Link>
            <p className="text-[15px] font-medium text-ink">
              No internet. Gate still scanning.
            </p>
            <p className="max-w-xs text-[13px] leading-[1.6] text-ink-muted">
              Paid ticket funds are held by Razorpay and settled T+2/T+3 business days after your event to verified organiser accounts.
            </p>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div className="space-y-3">
              <h3 className="text-[13px] font-semibold text-ink">Product</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li><Link to="/" className="tixlo-text-link">Home</Link></li>
                <li><Link to="/pricing" className="tixlo-text-link">Pricing</Link></li>
                <li><Link to="/lookup" className="tixlo-text-link">Find My Ticket</Link></li>
                <li><Link to="/gate" className="tixlo-text-link">Gate Scanner</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-[13px] font-semibold text-ink">Company</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li><Link to="/events/new" className="tixlo-text-link">Create Event</Link></li>
                <li><Link to="/dashboard" className="tixlo-text-link">Organiser Dashboard</Link></li>
                <li><Link to="/privacy-policy" className="tixlo-text-link">Privacy Policy</Link></li>
                <li><Link to="/terms" className="tixlo-text-link">Terms</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-[13px] font-semibold text-ink">Help</h3>
              <ul className="space-y-2.5 text-[14px] text-ink-muted">
                <li><Link to="/contact" className="tixlo-text-link">Contact</Link></li>
                <li><Link to="/refund-policy" className="tixlo-text-link">Refund Policy</Link></li>
                <li>
                  <a
                    href="https://wa.me/919431654508?text=Hi%20Tixlo%20Support%2C%20I%20need%20help"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tixlo-text-link"
                  >
                    WhatsApp Support
                  </a>
                </li>
                <li>
                  <a href="mailto:team.coreops@gmail.com" className="tixlo-text-link">
                    Email Support
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-line pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[13px] text-ink-muted">
          <span>© {new Date().getFullYear()} Tixlo · Ahmedabad, India. All rights reserved.</span>
          <span>Secured by Razorpay</span>
        </div>
      </div>
    </footer>
  );
}
