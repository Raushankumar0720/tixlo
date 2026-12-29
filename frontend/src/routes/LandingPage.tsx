import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Calendar, ChevronDown, MapPin } from 'lucide-react';
import { api, getStoredUser } from '../services/api';
import { formatEventTitle } from '../utils/format';

const OTHER_CAPABILITIES = [
  {
    title: 'Zero-oversell inventory',
    detail: 'Pending checkouts hold ticket capacity for 10 minutes so two buyers cannot claim the last pass.',
  },
  {
    title: 'Signed QR tickets',
    detail: 'Every pass carries a unique signed QR token delivered by email and saved as PNG or PDF.',
  },
  {
    title: 'Organiser payouts',
    detail: 'Paid ticket funds settle T+2/T+3 business days after your event with automated reconciliation and 1-click Excel audit export.',
  },
];

const FAQS = [
  {
    q: 'What if venue Wi-Fi drops at the gate?',
    a: 'Volunteers download the manifest onto their phone before doors open so scanning works even without signal. Once devices reconnect, scans sync automatically to the dashboard.',
  },
  {
    q: 'What happens if the same QR screenshot is used twice?',
    a: 'Every pass is uniquely signed. On the same device, any repeat scan immediately flashes a DUPLICATE alert. If two offline devices scan the same ticket before syncing, the second entry is flagged as a conflict as soon as both devices reconnect.',
  },
  {
    q: 'Does it cost anything to set up?',
    a: '0% Tixlo platform fee, ₹0 setup fee, and ₹0 on free events. On paid tickets, only Razorpay’s standard 2.36% effective gateway fee (2% + 18% GST included) applies — pass it to buyers or absorb it.',
  },
  {
    q: 'What happens if two buyers check out on the last ticket?',
    a: 'Each pending checkout reserves the ticket capacity and holds it for 10 minutes while payment completes, preventing double bookings during normal ticket drops.',
  },
  {
    q: 'How do attendees receive their QR tickets?',
    a: 'Passes appear immediately after payment with 1-click Save PNG and Save PDF buttons, arrive via email with an embedded QR image, and can be recovered anytime from Find Ticket.',
  },
  {
    q: 'Do buyers need to create an account or password?',
    a: 'No. Guests book in seconds using only their Name and Email or Phone Number.',
  },
  {
    q: 'Can tickets be transferred or refunded?',
    a: 'Yes. From Find Ticket, attendees can transfer a pass to a friend (immediately invalidating the old QR) or submit a refund request for organiser approval.',
  },
  {
    q: 'How do organiser payouts work?',
    a: 'Tixlo settles paid ticket collections to verified college activity funds, registered societies, or official vendor accounts rather than personal savings or UPI accounts.',
  },
];

function getInitials(title: string): string {
  const words = formatEventTitle(title).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'EV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function getPriceBadgeLabel(lowestPrice: number, hasPaidTier?: boolean): string {
  if (lowestPrice === 0 && !hasPaidTier) return 'Free';
  if (lowestPrice === 0 && hasPaidTier) return 'Free';
  return `₹${lowestPrice.toLocaleString('en-IN')}`;
}

/**
 * Illustration 1 — Hero gate-scene (inline SVG, tightened 4:3 composition, 3 colours: #C6F135, #FAFAF7, #0A0A0A).
 * Objects-only: perforated QR stub with real mono micro-text + ADMITTED outline stamp + scan line + phone with clear no-signal icon.
 */
function HeroGateIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <svg
        viewBox="0 0 400 280"
        className="w-full h-auto block rounded-[12px] border border-line bg-bg"
        role="img"
        aria-label="Offline smartphone with slashed signal icon checking in a perforated QR ticket stub with an ADMITTED stamp"
      >
        {/* Subtle fest-gate arch tucked tightly behind foreground */}
        <g aria-hidden="true" opacity="0.14" stroke="#FAFAF7" fill="none" strokeWidth="1.5">
          <path d="M 28 262 L 28 84 A 172 72 0 0 1 372 84 L 372 262" />
          <line x1="16" y1="262" x2="384" y2="262" />
        </g>

        {/* Perforated QR Ticket Stub (scaled up, tighter spacing) */}
        <g transform="translate(22, 32)">
          <rect width="156" height="214" rx="10" fill="#141412" stroke="#FAFAF7" strokeWidth="1.5" />
          {/* Dashed perforation line + notches */}
          <line x1="0" y1="146" x2="156" y2="146" stroke="#FAFAF7" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.55" />
          <circle cx="0" cy="146" r="6" fill="#0A0A0A" stroke="#FAFAF7" strokeWidth="1.2" />
          <circle cx="156" cy="146" r="6" fill="#0A0A0A" stroke="#FAFAF7" strokeWidth="1.2" />

          {/* Black-on-white QR block with quiet zone */}
          <rect x="28" y="20" width="100" height="100" rx="4" fill="#FAFAF7" />
          <g fill="#0A0A0A">
            <rect x="36" y="28" width="24" height="24" />
            <rect x="40" y="32" width="16" height="16" fill="#FAFAF7" />
            <rect x="45" y="37" width="6" height="6" />

            <rect x="96" y="28" width="24" height="24" />
            <rect x="100" y="32" width="16" height="16" fill="#FAFAF7" />
            <rect x="105" y="37" width="6" height="6" />

            <rect x="36" y="88" width="24" height="24" />
            <rect x="40" y="92" width="16" height="16" fill="#FAFAF7" />
            <rect x="45" y="97" width="6" height="6" />

            <rect x="66" y="28" width="6" height="6" />
            <rect x="80" y="28" width="6" height="6" />
            <rect x="66" y="42" width="14" height="6" />
            <rect x="66" y="58" width="6" height="6" />
            <rect x="80" y="58" width="14" height="6" />
            <rect x="100" y="58" width="12" height="6" />
            <rect x="36" y="60" width="6" height="6" />
            <rect x="48" y="60" width="12" height="6" />
            <rect x="66" y="72" width="20" height="6" />
            <rect x="94" y="72" width="6" height="14" />
            <rect x="106" y="78" width="12" height="6" />
            <rect x="66" y="88" width="6" height="16" />
            <rect x="80" y="92" width="6" height="18" />
            <rect x="94" y="96" width="12" height="6" />
            <rect x="106" y="96" width="12" height="14" />
          </g>

          {/* Real mono micro-text (clearly separated from ADMITTED stamp) */}
          <text
            x="14"
            y="165"
            fill="#FAFAF7"
            fontFamily="'IBM Plex Mono', monospace"
            fontSize="9.5"
            fontWeight="600"
            letterSpacing="0.6"
          >
            GENERAL PASS
          </text>
          <text
            x="14"
            y="182"
            fill="#FAFAF7"
            opacity="0.65"
            fontFamily="'IBM Plex Mono', monospace"
            fontSize="9"
            letterSpacing="1"
          >
            GATE A
          </text>

          {/* Rotated lime outline ADMITTED stamp (shifted down-right so zero text overlap) */}
          <g transform="translate(106, 194) rotate(-10)">
            <rect x="-36" y="-10" width="72" height="20" rx="4" fill="#141412" stroke="#C6F135" strokeWidth="1.8" />
            <text
              x="0"
              y="3.5"
              textAnchor="middle"
              fill="#C6F135"
              fontFamily="'IBM Plex Mono', monospace"
              fontSize="9.5"
              fontWeight="600"
              letterSpacing="1"
              className="hidden sm:block"
            >
              ADMITTED
            </text>
          </g>
        </g>

        {/* Single thin lime scan line with corner brackets */}
        <g stroke="#C6F135" fill="none" strokeWidth="2">
          <line x1="176" y1="138" x2="226" y2="138" />
          <path d="M 188 120 L 181 120 L 181 127" />
          <path d="M 188 156 L 181 156 L 181 149" />
          <path d="M 214 120 L 221 120 L 221 127" />
          <path d="M 214 156 L 221 156 L 221 149" />
        </g>

        {/* Foreground Right: Smartphone with crisp slashed signal bars + OFFLINE label */}
        <g transform="translate(226, 20)">
          <rect width="152" height="240" rx="18" fill="#141412" stroke="#FAFAF7" strokeWidth="2" />
          <rect x="8" y="14" width="136" height="212" rx="10" fill="#0A0A0A" stroke="#FAFAF7" strokeOpacity="0.22" strokeWidth="1" />
          {/* Top speaker pill */}
          <rect x="58" y="6" width="36" height="4" rx="2" fill="#FAFAF7" opacity="0.35" />

          {/* Clear OFFLINE status pill + slashed signal bars */}
          <g transform="translate(20, 26)">
            <text
              x="0"
              y="12"
              fill="#FAFAF7"
              opacity="0.8"
              fontFamily="'IBM Plex Mono', monospace"
              fontSize="9"
              fontWeight="600"
              letterSpacing="1"
            >
              OFFLINE
            </text>
            {/* 4 signal bars + bold diagonal slash */}
            <g transform="translate(88, 0)">
              <rect x="0" y="9" width="3" height="5" fill="#FAFAF7" opacity="0.45" />
              <rect x="5" y="6" width="3" height="8" fill="#FAFAF7" opacity="0.45" />
              <rect x="10" y="3" width="3" height="11" fill="#FAFAF7" opacity="0.45" />
              <rect x="15" y="0" width="3" height="14" fill="#FAFAF7" opacity="0.45" />
              <line x1="-2" y1="15" x2="20" y2="-1" stroke="#C6F135" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          </g>

          {/* Large lime tick inside circle */}
          <circle cx="76" cy="108" r="34" fill="none" stroke="#C6F135" strokeWidth="3" />
          <path d="M 60 108 L 71 119 L 92 96" fill="none" stroke="#C6F135" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

          {/* Real labels */}
          <text
            x="76"
            y="168"
            textAnchor="middle"
            fill="#FAFAF7"
            fontFamily="'Space Grotesk', sans-serif"
            fontSize="15"
            fontWeight="700"
            className="hidden sm:block"
          >
            Checked in
          </text>
          <text
            x="76"
            y="188"
            textAnchor="middle"
            fill="#FAFAF7"
            opacity="0.65"
            fontFamily="'IBM Plex Mono', monospace"
            fontSize="9"
            letterSpacing="0.8"
          >
            Gate A · 342 in
          </text>
        </g>
      </svg>

      {/* HTML overlay chip (outside SVG) */}
      <div className="mt-3 sm:mt-0 sm:absolute sm:-bottom-4 sm:-left-4 inline-flex items-center rounded-[8px] border border-brand bg-bg px-3 py-2 text-[12px] font-mono text-ink">
        <span>Duplicate scan blocked · Already checked in</span>
      </div>
    </div>
  );
}

/**
 * Illustration 2 — Offline-flow diagram (inline SVG, 3 colours: #C6F135, #FAFAF7, #0A0A0A).
 */
function OfflineFlowDiagram() {
  return (
    <svg
      viewBox="0 0 640 132"
      className="w-full h-auto block"
      role="img"
      aria-label="Offline scanning flow: Download manifest, Scan offline with no Wi-Fi, Sync on reconnect"
    >
      {/* Crossed-out Wi-Fi icon above middle box */}
      <g transform="translate(306, 8)" stroke="#C6F135" fill="none" strokeWidth="2" strokeLinecap="round">
        <path d="M 2 14 Q 14 2 26 14" />
        <path d="M 7 19 Q 14 12 21 19" />
        <circle cx="14" cy="24" r="1.5" fill="#C6F135" stroke="none" />
        <line x1="2" y1="2" x2="26" y2="26" />
      </g>

      <rect x="8" y="48" width="180" height="68" rx="8" fill="#0A0A0A" stroke="#FAFAF7" strokeOpacity="0.35" strokeWidth="1.5" />
      <text x="98" y="79" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        DOWNLOAD
      </text>
      <text x="98" y="96" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        MANIFEST
      </text>

      <g stroke="#FAFAF7" strokeOpacity="0.6" strokeWidth="1.5" fill="none">
        <line x1="196" y1="82" x2="222" y2="82" />
        <path d="M 216 76 L 222 82 L 216 88" />
      </g>

      <rect x="230" y="48" width="180" height="68" rx="8" fill="#0A0A0A" stroke="#C6F135" strokeWidth="2" />
      <text x="320" y="79" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        SCAN
      </text>
      <text x="320" y="96" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        OFFLINE
      </text>

      <g stroke="#FAFAF7" strokeOpacity="0.6" strokeWidth="1.5" fill="none">
        <line x1="418" y1="82" x2="444" y2="82" />
        <path d="M 438 76 L 444 82 L 438 88" />
      </g>

      <rect x="452" y="48" width="180" height="68" rx="8" fill="#0A0A0A" stroke="#FAFAF7" strokeOpacity="0.35" strokeWidth="1.5" />
      <text x="542" y="79" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        SYNC ON
      </text>
      <text x="542" y="96" textAnchor="middle" fill="#FAFAF7" fontFamily="'IBM Plex Mono', monospace" fontSize="11" fontWeight="600" letterSpacing="1.2">
        RECONNECT
      </text>
    </svg>
  );
}

export function LandingPage() {
  const user = getStoredUser();
  const { hash } = useLocation();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [liveEvents, setLiveEvents] = useState<
    Array<{
      id: string;
      slug: string;
      title: string;
      venue: string;
      bannerUrl: string | null;
      eventDate: string;
      orgName: string;
      lowestPrice: number;
      highestPrice?: number;
      hasPaidTier?: boolean;
      totalRemaining: number;
    }>
  >([]);

  useEffect(() => {
    api
      .listPublicEvents()
      .then((res) =>
        setLiveEvents(
          (res.events || []).filter((ev) => new Date(ev.eventDate).getTime() >= Date.now()),
        ),
      )
      .catch(() => {})
      .finally(() => setEventsLoading(false));
  }, []);

  useEffect(() => {
    if (hash === '#events') {
      setTimeout(() => {
        document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, [hash, liveEvents.length]);

  const primaryHref = user
    ? user.role === 'volunteer'
      ? '/gate'
      : '/events/new'
    : '/auth?next=/events/new';
  const primaryLabel =
    user?.role === 'volunteer' ? 'Open Gate Scanner' : 'Create your event — free';

  return (
    <div className="space-y-16 sm:space-y-24">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12 space-y-16 sm:space-y-24">
        {/* Hero Panel */}
        <section className="ticket-card">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="lg:col-span-6 space-y-6">
              <span className="ticket-label inline-block text-ink-muted">
                College Fests · Workshops · Live Shows
              </span>

              <h1 className="font-display text-[36px] sm:text-[52px] font-bold tracking-[-0.02em] text-ink leading-[1.08]">
                Sell passes. Scan at the gate.{' '}
                <span className="text-brand">Even offline.</span>
              </h1>

              <p className="text-[16px] text-ink-muted leading-[1.6] max-w-md">
                Publish your event page in 60 seconds with capacity-locked checkout, signed QR passes, and an offline manifest for the gate.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                <Link to={primaryHref} className="btn-primary w-full sm:w-auto min-h-[44px] text-[14px]">
                  {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
                </Link>
                <a
                  href="#events"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="btn-secondary w-full sm:w-auto min-h-[44px] text-[14px]"
                >
                  Find an event
                </a>
              </div>

              <div className="ticket-perforation pt-5 space-y-1">
                <p className="text-[13px] text-ink leading-[1.5]">
                  0% Tixlo platform fee — pass the 2.36% gateway fee to buyers, or absorb it. Free events cost ₹0.
                </p>
                <p className="text-[12px] text-ink-muted">
                  Payouts T+2/T+3 after your event · Secured by Razorpay
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 pb-2 sm:pb-6">
              <HeroGateIllustration />
            </div>
          </div>
        </section>

        {/* Live Upcoming Events (always rendered to prevent layout shift) */}
        <section id="events" className="space-y-6 scroll-mt-20 min-h-[300px]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="ticket-label text-ink-muted">Live Directory</span>
              <h2 className="font-display text-[32px] sm:text-[36px] font-bold text-ink mt-1">
                Upcoming Live Events
              </h2>
            </div>
            <Link
              to="/lookup"
              className="tixlo-text-link text-[14px] font-medium text-ink underline underline-offset-4 whitespace-nowrap min-h-[44px] inline-flex items-center"
            >
              Find existing pass →
            </Link>
          </div>

          {eventsLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="rounded-[12px] border border-line bg-surface h-[292px] p-6 flex items-end"
                >
                  <span className="ticket-label text-ink-muted">Loading event…</span>
                </div>
              ))}
            </div>
          ) : liveEvents.length === 0 ? (
            <div className="rounded-[12px] border-2 border-dashed border-line bg-surface p-8 text-center">
              <p className="text-[15px] text-ink-muted">No live events right now. Check back soon or create your own.</p>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-6 ${
                liveEvents.length === 1
                  ? 'max-w-md'
                  : liveEvents.length === 2
                    ? 'sm:grid-cols-2'
                    : 'sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {liveEvents.slice(0, 6).map((ev) => {
                const soldOut = ev.totalRemaining <= 0;
                const priceLabel = getPriceBadgeLabel(ev.lowestPrice, ev.hasPaidTier);
                const cleanTitle = formatEventTitle(ev.title);
                return (
                  <Link
                    key={ev.id}
                    to={`/e/${ev.slug}`}
                    className="ticket-card-interactive overflow-hidden flex flex-col"
                  >
                    {/* Designed dashed ticket-stub placeholder (no stock photos, no lime) */}
                    <div className="relative h-40 w-full border-b border-line bg-bg p-4">
                      <div className="h-full w-full rounded-[8px] border-2 border-dashed border-line bg-surface p-4 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <span className="ticket-label text-ink-muted">TIXLO PASS</span>
                          <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink tabular-nums">
                            {soldOut ? 'Sold out' : priceLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-[28px] font-semibold text-ink tracking-[-0.02em]">
                            {getInitials(cleanTitle)}
                          </span>
                          {/* Subtle off-white scan-line accent */}
                          <div aria-hidden="true" className="h-[1px] flex-1 bg-ink/25 max-w-[120px]" />
                        </div>
                        <div className="text-[12px] text-ink-muted font-sans truncate">
                          {ev.orgName}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                      <div className="space-y-2">
                        <h3 className="font-display text-[18px] font-bold text-ink">
                          {cleanTitle}
                        </h3>
                        <div className="space-y-1 text-[14px] text-ink-muted font-sans">
                          <div className="flex items-center gap-2">
                            <Calendar size={15} strokeWidth={1.75} className="shrink-0 text-ink-muted" />
                            <span className="tabular-nums">
                              {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin size={15} strokeWidth={1.75} className="shrink-0 text-ink-muted" />
                            <span>{ev.venue}</span>
                          </div>
                        </div>
                      </div>
                      <div className="ticket-perforation flex items-center justify-between pt-4 text-[13px]">
                        <span className="text-ink-muted tabular-nums">
                          {soldOut ? 'Waitlist open' : `${ev.totalRemaining} left`}
                        </span>
                        <span className="font-medium text-ink inline-flex items-center gap-1">
                          {soldOut ? 'Join waitlist' : 'Book pass'} <ArrowRight size={15} strokeWidth={1.75} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Capabilities */}
        <section className="space-y-8">
          <div>
            <span className="ticket-label text-ink-muted">Capabilities</span>
            <h2 className="font-display text-[32px] sm:text-[36px] font-bold text-ink mt-1">
              Built for entry gates
            </h2>
          </div>

          <div className="ticket-card space-y-6">
            <div className="max-w-xl">
              <h3 className="font-display text-[20px] font-bold text-ink">
                Offline gate scanning
              </h3>
              <p className="mt-2 text-[14px] leading-[1.6] text-ink-muted">
                Cache the guest manifest once before doors open. Scan tickets in Airplane Mode with instant duplicate alerts, and sync automatically when signal returns.
              </p>
            </div>
            <OfflineFlowDiagram />
          </div>

          <div className="divide-y divide-line border-y border-line">
            {OTHER_CAPABILITIES.map((cap) => (
              <div
                key={cap.title}
                className="py-6 grid grid-cols-1 gap-2 sm:grid-cols-12 sm:gap-6 sm:items-baseline"
              >
                <h3 className="sm:col-span-4 font-display text-[18px] font-bold text-ink">
                  {cap.title}
                </h3>
                <p className="sm:col-span-8 text-[14px] leading-[1.6] text-ink-muted">
                  {cap.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ (compact 2-column grid on desktop so expanded answers never leave a large empty void) */}
        <section className="ticket-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[32px] font-bold text-ink">Quick Answers</h2>
            <Link
              to="/pricing"
              className="tixlo-text-link text-[14px] font-medium text-ink underline underline-offset-4 whitespace-nowrap min-h-[44px] inline-flex items-center"
            >
              See pricing &amp; calculator →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="rounded-[8px] border border-line overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full min-h-[48px] items-center justify-between gap-3 bg-surface-2 px-4 py-3.5 text-left text-[15px] font-medium text-ink transition hover:border-ink-muted"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={16}
                      strokeWidth={1.75}
                      className={`shrink-0 text-ink-muted transition ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-line bg-bg px-4 py-4 text-[14px] leading-[1.6] text-ink-muted max-w-[75ch]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Closing CTA: Full-bleed Signal Lime band with black text */}
      <section className="w-full bg-brand text-brand-ink">
        <div className="mx-auto max-w-6xl px-4 py-14 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-[32px] sm:text-[36px] font-bold text-brand-ink leading-[1.1]">
              Create your event in under 60 seconds.
            </h2>
            <p className="mt-2 text-[16px] text-brand-ink/80">
              Free events cost ₹0. Paid tickets settle T+2/T+3 after your event.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Link
              to={primaryHref}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-bg px-5 py-3 text-[14px] font-bold text-ink transition hover:opacity-90"
            >
              {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-brand-ink/30 px-5 py-3 text-[14px] font-semibold text-brand-ink transition hover:border-brand-ink"
            >
              Pricing
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
