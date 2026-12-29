import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { motion } from 'motion/react';

function LegalShell({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-3xl px-4 py-10"
    >
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-4">
          <h1 className="text-2xl font-extrabold text-slate-900">{title}</h1>
          {updated && <p className="mt-1 text-xs text-slate-500">Last updated: {updated}</p>}
        </div>
        <div className="space-y-4 text-sm leading-relaxed text-slate-600">{children}</div>
      </div>
    </motion.div>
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
        <Link to="/lookup" className="font-semibold text-violet-600 hover:underline">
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
            <Mail size={15} className="text-violet-600" /> Support Email
          </div>
          <a href="mailto:team.coreops@gmail.com" className="inline-block text-xs font-medium text-violet-600 hover:underline">
            team.coreops@gmail.com
          </a>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Phone size={15} className="text-violet-600" /> Phone / WhatsApp
          </div>
          <a
            href="https://wa.me/919431654508?text=Hi%20Tixlo%20Support%2C%20I%20need%20help"
            target="_blank"
            rel="noreferrer"
            className="inline-block text-xs font-medium text-violet-600 hover:underline"
          >
            +91 94316 54508 (Mon–Sat, 10 AM – 6 PM IST)
          </a>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <MapPin size={15} className="text-violet-600" /> Operating Address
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
        <span className="inline-block rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-xs font-bold text-violet-700">
          404
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900">Page not found</h1>
        <p className="text-sm text-slate-600">
          The page or event link you opened does not exist or may have been moved.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/"
            className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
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
