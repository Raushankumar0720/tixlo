import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  MapPin,
  QrCode,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api, getStoredUser } from '../services/api';

const CAPABILITY_CARDS = [
  {
    id: 'locks',
    title: 'Zero Double Bookings',
    caption: 'Ticket capacity holds for 10 minutes at checkout so you never oversell a drop.',
    icon: ShieldCheck,
  },
  {
    id: 'payments',
    title: 'Instant UPI Tickets',
    caption: 'Payments verify automatically via Razorpay and email a QR pass in seconds.',
    icon: CreditCard,
  },
  {
    id: 'offline',
    title: 'Works Without Signal',
    caption: 'Cache the guest list once and scan passes in Airplane Mode at the gate.',
    icon: WifiOff,
  },
  {
    id: 'audit',
    title: '1-Click Excel Reports',
    caption: 'Track live ticket sales, gate check-ins, and download clean audit sheets.',
    icon: FileSpreadsheet,
  },
];

const FAQS = [
  {
    q: 'What if venue Wi-Fi drops at the gate?',
    a: 'Volunteers download the guest list onto their phone before doors open so scanning works even without signal. Once devices reconnect, scans sync automatically to the dashboard.',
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
    a: 'Yes. From Find Ticket, attendees can transfer a pass to a friend (immediately invalidating the old QR) or submit a refund request for organizer approval.',
  },
  {
    q: 'How do organizer payouts work?',
    a: 'Tixlo settles paid ticket collections to verified college activity funds, registered societies, or official vendor accounts rather than personal savings or UPI accounts.',
  },
];

function getPriceBadgeLabel(lowestPrice: number, hasPaidTier?: boolean): { label: string } {
  if (!hasPaidTier && lowestPrice === 0) return { label: 'Free' };
  if (hasPaidTier && lowestPrice === 0) return { label: 'From ₹0' };
  return { label: `From ₹${lowestPrice.toLocaleString('en-IN')}` };
}

function EventBanner({
  bannerUrl,
  title,
  eventDate,
  lowestPrice,
  hasPaidTier,
  soldOut,
}: {
  bannerUrl: string | null;
  title: string;
  eventDate: string;
  lowestPrice: number;
  hasPaidTier?: boolean;
  soldOut: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const dateObj = new Date(eventDate);
  const month = dateObj.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
  const day = dateObj.getDate();
  const badge = getPriceBadgeLabel(lowestPrice, hasPaidTier);

  return (
    <div className="relative h-40 w-full overflow-hidden border-b border-line bg-surface-2">
      {bannerUrl && !failed ? (
        <img
          src={bannerUrl}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-6 bg-surface">
          <span className="ticket-label text-ink-muted">ADMIT ONE</span>
          <div className="font-display text-[20px] font-bold tracking-[-0.02em] text-ink line-clamp-2">
            {title}
          </div>
          <div className="ticket-perforation" />
        </div>
      )}

      {/* Date stamp badge */}
      <div className="absolute left-3 top-3 flex min-w-[44px] flex-col items-center rounded-[8px] border border-line bg-bg px-2 py-1 text-center">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand leading-none">
          {month}
        </span>
        <span className="font-mono text-[14px] font-semibold text-ink leading-tight mt-0.5 tabular-nums">
          {day}
        </span>
      </div>

      {/* Price / Sold out badge */}
      <div className="absolute right-3 top-3">
        {soldOut ? (
          <span className="badge-warning bg-bg">Sold out</span>
        ) : (
          <span className="badge-brand bg-bg">{badge.label}</span>
        )}
      </div>
    </div>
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
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="mx-auto max-w-6xl px-4 py-12 sm:py-16 space-y-16 sm:space-y-24"
    >
      {/* Ticket Stub Hero */}
      <section className="ticket-card">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
              <span className="ticket-label text-ink-muted whitespace-nowrap">
                College Fests · Workshops · Live Shows
              </span>
            </div>

            <h1 className="font-display text-[40px] sm:text-[56px] font-bold tracking-[-0.02em] text-ink leading-[1.08]">
              Sell out faster.{' '}
              <span className="text-brand">Scan offline.</span>
            </h1>

            <p className="text-[16px] text-ink-muted leading-[1.6] max-w-md">
              Launch your event page in 60 seconds with capacity-locked checkout, instant QR passes, and live gate stats.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <Link to={primaryHref} className="btn-primary w-full sm:w-auto text-[14px]">
                {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
              {liveEvents.length > 0 ? (
                <a
                  href="#events"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="btn-secondary w-full sm:w-auto text-[14px]"
                >
                  Find an event
                </a>
              ) : (
                <Link to="/lookup" className="btn-secondary w-full sm:w-auto text-[14px]">
                  Find My Ticket
                </Link>
              )}
            </div>

            <div className="space-y-1">
              <p className="font-mono text-[12px] leading-[1.6] text-ink">
                0% Tixlo platform fee — pass the 2.36% gateway fee to buyers, or absorb it. Free events cost ₹0.
              </p>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                Payouts T+2/T+3 after your event · Secured by Razorpay
              </p>
            </div>

            <div className="ticket-perforation grid grid-cols-3 gap-4 pt-6 max-w-md">
              <div>
                <div className="font-mono text-[20px] font-semibold text-ink tabular-nums">60s</div>
                <div className="ticket-label text-ink-muted mt-1">Event launch</div>
              </div>
              <div>
                <div className="font-mono text-[20px] font-semibold text-brand tabular-nums">10 min</div>
                <div className="ticket-label text-ink-muted mt-1">Ticket hold</div>
              </div>
              <div>
                <div className="font-mono text-[20px] font-semibold text-brand tabular-nums">2.36%</div>
                <div className="ticket-label text-ink-muted mt-1">Paid gateway fee</div>
              </div>
            </div>
          </div>

          {/* Right: Ticket Stub Workflow Card */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md rounded-[12px] border border-line bg-bg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="ticket-label text-ink-muted">Sample Fest Workflow</span>
                <span className="badge-brand">Example</span>
              </div>

              {liveEvents[0] ? (
                <Link
                  to={`/e/${liveEvents[0].slug}`}
                  className="ticket-card-interactive block rounded-[12px] p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="ticket-label text-ink-muted">01 · Publish Event</div>
                    <div className="text-[16px] font-bold text-ink mt-1 truncate">
                      {liveEvents[0].title}
                    </div>
                  </div>
                  <span className="badge-brand shrink-0 tabular-nums">
                    {getPriceBadgeLabel(liveEvents[0].lowestPrice, liveEvents[0].hasPaidTier).label}
                  </span>
                </Link>
              ) : (
                <div className="rounded-[12px] border border-line bg-surface p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="ticket-label text-ink-muted">01 · Publish Event</div>
                    <div className="text-[16px] font-bold text-ink mt-1 truncate">Annual Fest 2026</div>
                  </div>
                  <span className="badge-brand shrink-0 tabular-nums">₹299</span>
                </div>
              )}

              <div className="flex justify-center text-ink-muted">
                <ArrowDown size={16} strokeWidth={1.75} />
              </div>

              <div className="rounded-[12px] border border-line bg-surface p-4 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-line bg-surface-2 text-ink">
                  <QrCode size={20} strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="ticket-label text-ink-muted">02 · Instant QR Pass</div>
                  <div className="text-[14px] font-bold text-ink truncate">Rohan Verma · VIP Pass</div>
                </div>
                <span className="badge-brand shrink-0">Paid</span>
              </div>

              <div className="ticket-perforation" />

              <div className="rounded-[12px] border border-brand bg-surface p-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brand text-brand-ink">
                    <ShieldCheck size={20} strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="ticket-label text-brand truncate">03 · ADMITTED ONE</div>
                    <div className="font-mono text-[11px] text-ink-muted truncate">
                      Verified offline · Syncs on reconnect
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[14px] font-semibold text-brand tabular-nums shrink-0">
                  342 / 400
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Upcoming Events Directory */}
      {(eventsLoading || liveEvents.length > 0) && (
        <section id="events" className="space-y-6 scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="ticket-label text-ink-muted">Live Directory</span>
              <h2 className="font-display text-[28px] font-bold text-ink mt-1">
                Upcoming Live Events
              </h2>
            </div>
            <Link
              to="/lookup"
              className="font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-brand hover:underline whitespace-nowrap"
            >
              Find existing pass →
            </Link>
          </div>

          {eventsLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {[0, 1, 2].map((i) => (
                <div key={i} className="ticket-card-interactive overflow-hidden flex flex-col">
                  <div className="h-40 w-full bg-surface-2" />
                  <div className="p-6 space-y-3">
                    <div className="h-3 w-24 rounded bg-surface-2" />
                    <div className="h-5 w-3/4 rounded bg-surface-2" />
                    <div className="h-3 w-32 rounded bg-surface-2" />
                  </div>
                </div>
              ))}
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
                return (
                  <Link
                    key={ev.id}
                    to={`/e/${ev.slug}`}
                    className="ticket-card-interactive overflow-hidden flex flex-col"
                  >
                    <EventBanner
                      bannerUrl={ev.bannerUrl}
                      title={ev.title}
                      eventDate={ev.eventDate}
                      lowestPrice={ev.lowestPrice}
                      hasPaidTier={ev.hasPaidTier}
                      soldOut={soldOut}
                    />
                    <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                      <div className="space-y-2">
                        <span className="ticket-label block text-ink-muted truncate">{ev.orgName}</span>
                        <h3 className="font-display text-[20px] font-bold text-ink line-clamp-1">
                          {ev.title}
                        </h3>
                        <div className="space-y-1 text-[14px] text-ink-muted">
                          <div className="flex items-center gap-2 truncate">
                            <Calendar size={16} strokeWidth={1.75} className="shrink-0 text-ink-muted" />
                            <span className="tabular-nums">
                              {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 truncate">
                            <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-ink-muted" />
                            <span>{ev.venue}</span>
                          </div>
                        </div>
                      </div>
                      <div className="ticket-perforation flex items-center justify-between pt-4 font-mono text-[12px]">
                        <span className="text-ink-muted tabular-nums uppercase tracking-[0.08em]">
                          {soldOut ? 'Waitlist open' : `${ev.totalRemaining} left`}
                        </span>
                        <span
                          className={`font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1 ${
                            soldOut ? 'text-warning' : 'text-brand'
                          }`}
                        >
                          {soldOut ? 'Waitlist' : 'Book'} <ArrowRight size={16} strokeWidth={1.75} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4-Card Capability Strip (uniform --surface, --line border) */}
      <section className="space-y-6">
        <div>
          <span className="ticket-label text-ink-muted">Capabilities</span>
          <h2 className="font-display text-[28px] font-bold text-ink mt-1">
            Built for real event chaos
          </h2>
          <p className="text-[16px] text-ink-muted mt-1">
            Everything you need for ticket drops, entry gates, and post-event accounts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITY_CARDS.map(({ id, title, caption, icon: Icon }) => (
            <div key={id} className="ticket-card flex flex-col gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-line bg-surface-2 text-ink-muted">
                <Icon size={20} strokeWidth={1.75} />
              </div>
              <div className="space-y-2">
                <h3 className="font-display text-[20px] font-bold text-ink">{title}</h3>
                <p className="text-[14px] leading-[1.6] text-ink-muted">{caption}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="ticket-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="font-display text-[28px] font-bold text-ink">Quick Answers</h2>
          <Link
            to="/pricing"
            className="font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-brand hover:underline whitespace-nowrap"
          >
            See pricing &amp; calculator →
          </Link>
        </div>
        {FAQS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={item.q} className="rounded-[8px] border border-line overflow-hidden">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-3 bg-surface-2 px-4 py-4 text-left text-[16px] font-medium text-ink transition hover:border-ink-muted"
              >
                <span>{item.q}</span>
                <ChevronDown
                  size={16}
                  strokeWidth={1.75}
                  className={`shrink-0 text-ink-muted transition ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {isOpen && (
                <div className="border-t border-line bg-bg px-4 py-4 text-[14px] leading-[1.6] text-ink-muted">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Final Action Band */}
      <section className="ticket-card flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 ticket-label text-ink-muted">
            <Users size={16} strokeWidth={1.75} className="shrink-0" /> For campus fests &amp; community events
          </div>
          <h2 className="mt-2 font-display text-[28px] font-bold text-ink">
            Ready to host your next event?
          </h2>
          <p className="mt-1 text-[16px] text-ink-muted">
            Publish your first free or paid event in under a minute — no card required.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <Link to={primaryHref} className="btn-primary w-full sm:w-auto text-[14px]">
            {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
          </Link>
          <Link to="/pricing" className="btn-secondary w-full sm:w-auto text-[14px]">
            Pricing
          </Link>
        </div>
      </section>
    </motion.div>
  );
}
