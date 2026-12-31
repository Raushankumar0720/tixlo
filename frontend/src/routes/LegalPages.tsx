import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { motion } from 'motion/react';

function LegalShell({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[720px] px-4 sm:px-6 py-12 sm:py-16">
      <div className="mb-4 text-[13px] text-ink-muted">
        <Link to="/" className="tixlo-text-link hover:text-brand">Home</Link>
        <span className="mx-2">/</span>
        <span className="text-ink">{title}</span>
      </div>
      <div className="ticket-card space-y-5">
        <div className="border-b border-line pb-5">
          <h1 className="text-[32px] sm:text-[38px] font-bold text-ink tracking-[-0.02em] leading-[1.1]">{title}</h1>
          {updated && <p className="mt-2 text-[13px] text-ink-muted">Last updated: {updated}</p>}
        </div>
        <div className="space-y-4 text-[15px] leading-[1.65] text-ink-muted">{children}</div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalShell title="Privacy Policy" updated="December 2026">
      <p>
        Tixlo collects only the information needed to issue event tickets, verify entry at the venue gate, and
        process organiser refunds.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">1. Information We Collect</h2>
      <p>
        When you book a ticket, we collect your full name and email address or phone number. Organisers who register an
        account provide their name, email address, and organization/payout details.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">2. Payments</h2>
      <p>
        Online payments are processed securely by Razorpay. Tixlo does not store your card numbers, UPI PINs, or
        bank passwords on our servers.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">3. Gate Check-In &amp; Offline Manifest</h2>
      <p>
        Confirmed ticket details and signed QR tokens are cached temporarily on authorized gate volunteer devices to
        support offline entry verification and prevent duplicate ticket usage.
      </p>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms & Conditions" updated="December 2026">
      <p>By using Tixlo to organize an event or purchase tickets, you agree to the following terms:</p>
      <h2 className="text-base font-bold text-slate-900 pt-2">1. Ticket Validity &amp; Entry</h2>
      <p>
        Each QR pass is valid for single-entry verification up to the quantity printed on the booking. Duplicate or
        tampered QR codes are automatically rejected at the gate.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">2. Organiser Responsibility</h2>
      <p>
        Event organisers are solely responsible for event execution, venue access, schedule changes, and approving
        eligible refund requests.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">3. Unpaid Holds</h2>
      <p>
        Pending paid bookings are held for 10 minutes. Unpaid holds expire automatically and release seats back to public
        inventory.
      </p>
    </LegalShell>
  );
}

export function RefundPolicyPage() {
  return (
    <LegalShell title="Refund & Cancellation Policy" updated="December 2026">
      <h2 className="text-base font-bold text-slate-900">1. Requesting a Refund</h2>
      <p>
        Attendees can request a refund anytime before gate check-in via the{' '}
        <Link to="/lookup" className="font-semibold text-brand hover:underline">
          Find My Ticket
        </Link>{' '}
        page using their booking email or phone number.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">2. Organiser Approval &amp; Gate-Scan Protection</h2>
      <p>
        Refund requests are reviewed by the event organiser. Tickets that have already been scanned and admitted at the
        event gate are non-refundable.
      </p>
      <h2 className="text-base font-bold text-slate-900 pt-2">3. Settlement Timeline</h2>
      <p>
        Once approved by the organiser, refunds are initiated via Razorpay to the original payment method and typically
        reflect in 5–7 business days depending on your bank.
      </p>
    </LegalShell>
  );
}

export function ContactPage() {
  return (
    <LegalShell title="Contact Us">
      <p>
        Need help with a ticket booking, refund status, or setting up Tixlo for your fest or event? Reach out to
        us:
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Mail size={15} className="text-brand" /> Support Email
          </div>
          <a href="mailto:team.coreops@gmail.com" className="inline-block text-xs font-medium text-brand hover:underline">
            team.coreops@gmail.com
          </a>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Phone size={15} className="text-brand" /> Phone / WhatsApp
          </div>
          <a
            href="https://wa.me/919431654508?text=Hi%20Tixlo%20Support%2C%20I%20need%20help"
            target="_blank"
            rel="noreferrer"
            className="inline-block text-xs font-medium text-brand hover:underline"
          >
            +91 94316 54508 (Mon–Sat, 10 AM – 6 PM IST)
          </a>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <MapPin size={15} className="text-brand" /> Operating Address
        </div>
        <p className="text-xs text-slate-600">Tixlo Events Tech, Ahmedabad, Gujarat, India</p>
      </div>
    </LegalShell>
  );
}

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-4">
        <span className="inline-block rounded-full bg-surface-2 border border-line px-3 py-1 text-xs font-bold text-brand">
          404
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900">Page not found</h1>
        <p className="text-sm text-slate-600">
          The page or event link you opened does not exist or may have been moved.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/"
            className="rounded-xl bg-brand text-brand-ink px-5 py-2.5 text-sm font-semibold text-white hover:brightness-90"
          >
            Back Home
          </Link>
          <Link
            to="/lookup"
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Find My Ticket
          </Link>
        </div>
      </div>
    </div>
  );
}
