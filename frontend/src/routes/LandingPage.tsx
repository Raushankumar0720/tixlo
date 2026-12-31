import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Calendar, ChevronDown, MapPin, Plane } from 'lucide-react';
import { HeroInteractiveDemo } from '../components/HeroInteractiveDemo';
import { api, getStoredUser } from '../services/api';
import { formatEventTitle } from '../utils/format';

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Download pass list',
    detail: 'Volunteers open the gate scanner once before doors open to save all confirmed QR passes on their phone.',
  },
  {
    num: '02',
    title: 'Scan offline',
    detail: 'Even in aeroplane mode with zero Wi-Fi, valid passes check in immediately and duplicate screenshots are blocked.',
  },
  {
    num: '03',
    title: 'Sync on reconnect',
    detail: 'As soon as the phone reconnects, check-ins sync to the organiser dashboard automatically.',
  },
];

const CAPABILITY_ROWS = [
  {
    title: 'Guest UPI checkout',
    detail: 'Buyers book in seconds with just a name and email or phone — no account or password required.',
  },
  {
    title: 'Instant QR pass',
    detail: 'Signed QR passes arrive by email and download cleanly as PNG or PDF right after booking.',
  },
  {
    title: 'Duplicate blocking',
    detail: 'A second scan of the same pass flashes a clear duplicate warning with icon and text — even offline.',
  },
  {
    title: 'Excel audit export',
    detail: 'Download a 3-sheet .xlsx report covering summary, all transactions, and flagged mismatches.',
  },
  {
    title: 'Self-service lookup & transfer',
    detail: 'Attendees recover passes, transfer tickets (invalidating the old QR), or request refunds before check-in.',
  },
];

const FAQS = [
  {
    q: 'What if venue Wi-Fi drops at the gate?',
    a: 'Volunteers save the event pass list onto their phone before doors open so scanning keeps working with no internet at all. Once devices reconnect, check-ins sync automatically to the dashboard.',
  },
  {
    q: 'What happens if the same QR screenshot is used twice?',
    a: 'Every pass is uniquely signed. On the same device, any repeat scan immediately shows Already checked in. If two offline devices scan the same pass before syncing, the conflict is flagged as soon as both reconnect.',
  },
  {
    q: 'How much does Tixlo cost?',
    a: 'Free events cost ₹0 per ticket. Paid tickets have 0% Tixlo platform fee plus Razorpay’s standard domestic gateway fee (~2% + 18% GST).',
  },
  {
    q: 'What happens if two buyers try to buy the last pass?',
    a: 'Each pending checkout briefly reserves that pass while payment completes, preventing double bookings during busy ticket drops.',
  },
  {
    q: 'Do buyers need to create an account or password?',
    a: 'No. Guests book using only their name and email address or phone number.',
  },
  {
    q: 'How do organiser payouts work?',
    a: 'Paid ticket collections are held by Razorpay and settled T+2/T+3 business days after your event to verified college activity funds, registered societies, or official vendor accounts.',
  },
];

function getInitials(title: string): string {
  const words = formatEventTitle(title).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'EV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function getPriceBadgeLabel(lowestPrice: number): string {
  if (lowestPrice === 0) return 'Free';
  return `₹${lowestPrice.toLocaleString('en-IN')}`;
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
    <div>
      {/* 1. Hero (near-black, generous whitespace, working interactive demo) */}
      <section className="bg-bg">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-12 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-[40px] sm:text-[56px] lg:text-[62px] font-bold tracking-[-0.03em] text-ink leading-[1.04]">
                Sell passes. Scan at the gate.{' '}
                <span className="text-brand">Even offline.</span>
              </h1>

              <p className="text-[16px] sm:text-[18px] text-ink-muted leading-[1.6] max-w-[540px]">
                For college fests, workshops, open mics, drama, live shows and community events. Guests pay by UPI without an account, get a QR pass instantly, and your gate keeps scanning with no internet at all.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <Link to={primaryHref} className="btn-primary w-full sm:w-auto min-h-[48px] text-[15px]">
                  {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
                </Link>
                <a
                  href="#how-it-works"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="btn-secondary w-full sm:w-auto min-h-[48px] text-[15px]"
                >
                  See how gate scanning works
                </a>
              </div>

              <p className="text-[14px] text-ink-muted leading-[1.5]">
                Free events ₹0 · Paid tickets: 0% Tixlo fee + Razorpay ~2% + GST
              </p>
            </div>

            <div className="lg:col-span-6">
              <HeroInteractiveDemo />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Events (charcoal band) */}
      <section id="events" className="bg-surface border-y border-line scroll-mt-20">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-16 sm:py-24 space-y-8 min-h-[340px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-[30px] sm:text-[42px] font-bold text-ink tracking-[-0.02em] leading-[1.12]">
                Upcoming events
              </h2>
              <p className="text-[16px] text-ink-muted">
                Live events currently issuing QR passes on Tixlo.
              </p>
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
                  className="rounded-[20px] border border-line bg-bg h-[288px] p-6 flex items-end"
                >
                  <span className="font-mono text-[12px] text-ink-muted">Loading event…</span>
                </div>
              ))}
            </div>
          ) : liveEvents.length === 0 ? (
            <div className="rounded-[20px] border-2 border-dashed border-line bg-bg p-10 text-center space-y-4">
              <p className="text-[16px] text-ink-muted">No public events right now.</p>
              <Link to={primaryHref} className="btn-primary min-h-[44px] text-[14px]">
                {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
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
                const priceLabel = getPriceBadgeLabel(ev.lowestPrice);
                const cleanTitle = formatEventTitle(ev.title);
                return (
                  <Link
                    key={ev.id}
                    to={`/e/${ev.slug}`}
                    className="ticket-card-interactive overflow-hidden flex flex-col !bg-bg"
                  >
                    {ev.bannerUrl ? (
                      <div className="relative h-40 w-full border-b border-line bg-surface">
                        <img
                          src={ev.bannerUrl}
                          alt={cleanTitle}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute right-3 top-3 rounded-full border border-line bg-bg px-3 py-1 font-mono text-[11px] font-semibold text-ink tabular-nums">
                          {soldOut ? 'Sold out' : priceLabel}
                        </span>
                      </div>
                    ) : (
                      <div className="h-40 w-full border-b border-line bg-surface p-4">
                        <div className="h-full w-full rounded-[12px] border-2 border-dashed border-line bg-bg p-4 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                              Tixlo pass
                            </span>
                            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink tabular-nums">
                              {soldOut ? 'Sold out' : priceLabel}
                            </span>
                          </div>
                          <span className="font-mono text-[28px] font-semibold text-ink tracking-[-0.02em]">
                            {getInitials(cleanTitle)}
                          </span>
                          <span className="text-[12px] text-ink-muted truncate">{ev.orgName}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                      <div className="space-y-2">
                        <h3 className="text-[20px] font-semibold text-ink leading-[1.25]">
                          {cleanTitle}
                        </h3>
                        <div className="space-y-1 text-[14px] text-ink-muted">
                          <div className="flex items-center gap-2">
                            <Calendar size={15} strokeWidth={1.75} className="shrink-0" />
                            <span className="tabular-nums">
                              {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin size={15} strokeWidth={1.75} className="shrink-0" />
                            <span>{ev.venue}</span>
                          </div>
                        </div>
                      </div>
                      <div className="ticket-perforation flex items-center justify-between pt-4 text-[14px]">
                        <span className="text-ink-muted tabular-nums">
                          {soldOut ? 'Waitlist open' : `${ev.totalRemaining} left`}
                        </span>
                        <span className="font-semibold text-ink inline-flex items-center gap-1">
                          {soldOut ? 'Join waitlist' : 'Book pass'} <ArrowRight size={15} strokeWidth={1.75} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. How it works / offline flow (near-black band) */}
      <section id="how-it-works" className="bg-bg scroll-mt-20">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-16 sm:py-24 space-y-10">
          <div className="max-w-[680px] space-y-3">
            <h2 className="text-[30px] sm:text-[42px] font-bold text-ink tracking-[-0.02em] leading-[1.12]">
              How offline gate scanning works
            </h2>
            <p className="text-[16px] sm:text-[17px] text-ink-muted leading-[1.6]">
              Crowded venues lose signal. Tixlo keeps the entry queue moving in three steps.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((step, idx) => (
              <div
                key={step.num}
                className={`rounded-[20px] border p-6 space-y-3 ${
                  idx === 1 ? 'border-brand bg-surface' : 'border-line bg-surface'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-ink-muted">
                    Step {step.num}
                  </span>
                  {idx === 1 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-brand px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand">
                      <Plane size={11} strokeWidth={1.75} /> No signal
                    </span>
                  )}
                </div>
                <h3 className="text-[20px] font-semibold text-ink">{step.title}</h3>
                <p className="text-[15px] text-ink-muted leading-[1.6]">{step.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Capabilities as clean editorial rows (charcoal band) */}
      <section className="bg-surface border-y border-line">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-16 sm:py-24 space-y-8">
          <div className="max-w-[680px]">
            <h2 className="text-[30px] sm:text-[42px] font-bold text-ink tracking-[-0.02em] leading-[1.12]">
              Built for real organiser tasks
            </h2>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {CAPABILITY_ROWS.map((row) => (
              <div
                key={row.title}
                className="py-6 grid grid-cols-1 gap-2 sm:grid-cols-12 sm:gap-6 sm:items-baseline"
              >
                <h3 className="sm:col-span-4 text-[20px] font-semibold text-ink">
                  {row.title}
                </h3>
                <p className="sm:col-span-8 text-[16px] text-ink-muted leading-[1.6]">
                  {row.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. FAQ (near-black band, capped ~720px reading width) */}
      <section className="bg-bg">
        <div className="mx-auto max-w-[720px] px-4 sm:px-6 py-16 sm:py-24 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-[30px] sm:text-[42px] font-bold text-ink tracking-[-0.02em]">
              Quick answers
            </h2>
            <Link
              to="/pricing"
              className="tixlo-text-link text-[14px] font-medium text-ink underline underline-offset-4 whitespace-nowrap min-h-[44px] inline-flex items-center"
            >
              See pricing &amp; calculator →
            </Link>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full min-h-[56px] items-center justify-between gap-4 py-4 text-left text-[16px] font-semibold text-ink transition hover:text-brand"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={18}
                      strokeWidth={1.75}
                      className={`shrink-0 text-ink-muted transition ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 text-[15px] leading-[1.65] text-ink-muted">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Full-bleed Signal Lime Closing CTA Band */}
      <section className="w-full bg-brand text-brand-ink">
        <div className="mx-auto max-w-[1140px] px-4 sm:px-6 py-16 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl space-y-2">
            <h2 className="text-[30px] sm:text-[42px] font-bold text-brand-ink tracking-[-0.02em] leading-[1.1]">
              Your next gate does not need Wi-Fi.
            </h2>
            <p className="text-[15px] text-brand-ink/80">
              Free events ₹0 · Paid tickets: 0% Tixlo fee + Razorpay ~2% + GST
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Link
              to={primaryHref}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-bg px-6 py-3 text-[15px] font-bold text-ink transition hover:opacity-90"
            >
              {primaryLabel} <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
