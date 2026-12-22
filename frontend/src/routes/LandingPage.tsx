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
    caption: 'Seats lock for 10 minutes at checkout so you never oversell a drop.',
    glow: 'radial-gradient(circle at 90% 10%, rgba(124, 58, 237, 0.24), transparent 58%)',
    iconTone: 'text-violet-300 bg-violet-500/15 ring-violet-400/25',
    icon: ShieldCheck,
  },
  {
    id: 'payments',
    title: 'Instant UPI Tickets',
    caption: 'Payments verify automatically via Razorpay and email a QR pass in seconds.',
    glow: 'radial-gradient(circle at 90% 10%, rgba(6, 182, 212, 0.20), transparent 58%)',
    iconTone: 'text-cyan-300 bg-cyan-500/15 ring-cyan-400/25',
    icon: CreditCard,
  },
  {
    id: 'offline',
    title: 'Works Without Signal',
    caption: 'Cache the guest list once and scan passes in Airplane Mode at the gate.',
    glow: 'radial-gradient(circle at 90% 10%, rgba(124, 58, 237, 0.22), transparent 58%)',
    iconTone: 'text-violet-300 bg-violet-500/15 ring-violet-400/25',
    icon: WifiOff,
  },
  {
    id: 'audit',
    title: '1-Click Excel Reports',
    caption: 'Track live ticket sales, gate check-ins, and download clean audit sheets.',
    glow: 'radial-gradient(circle at 90% 10%, rgba(6, 182, 212, 0.20), transparent 58%)',
    iconTone: 'text-cyan-300 bg-cyan-500/15 ring-cyan-400/25',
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
    a: 'Every pass is uniquely signed. On the same device, any repeat scan immediately flashes a red DUPLICATE alert. If two offline devices scan the same ticket before syncing, the second entry is flagged as a conflict as soon as both devices reconnect.',
  },
  {
    q: 'Does it cost anything to set up?',
    a: '₹0 setup fee, ₹0 monthly fee, and ₹0 on free events. Paid tickets carry only Razorpay’s standard 2.36% effective gateway fee (2% + 18% GST included).',
  },
  {
    q: 'What happens if two buyers check out on the last ticket?',
    a: 'Each pending checkout locks the seat and holds it for 10 minutes while payment completes, preventing double bookings during normal ticket drops.',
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

function BlueprintDecor({ variant = 'hero' }: { variant?: 'hero' | 'cta' }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Corner soft gradient blocks (Rein-inspired depth geometry) */}
      <div className="absolute -bottom-24 -left-20 h-64 w-64 rounded-[3rem] bg-gradient-to-tr from-[#4338CA]/35 via-[#7C3AED]/20 to-transparent blur-[1px] ring-1 ring-white/10" />
      <div className="absolute -top-20 -right-16 h-64 w-64 rounded-[3rem] bg-gradient-to-bl from-[#7C3AED]/30 via-[#06B6D4]/15 to-transparent ring-1 ring-white/10" />
      {variant === 'hero' && (
        <>
          <div className="absolute top-6 left-[34%] h-24 w-24 rounded-full bg-white/[0.03] ring-1 ring-white/[0.06]" />
          <div className="absolute -bottom-16 right-[26%] h-40 w-40 rounded-full bg-white/[0.025] ring-1 ring-white/[0.06]" />
          {/* Registration crosshairs */}
          <span className="absolute top-14 left-12 font-mono text-xs text-violet-400/70">+</span>
          <span className="absolute top-28 right-[42%] font-mono text-xs text-slate-400/35">+</span>
          <span className="absolute bottom-16 left-[38%] font-mono text-xs text-cyan-300/45">+</span>
          <span className="absolute bottom-24 right-14 font-mono text-xs text-slate-400/35">+</span>
        </>
      )}

      {/* Single sweeping spline curve with glowing node dots */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 520"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient id={`tixloSpline-${variant}`} x1="0" y1="260" x2="1200" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.15" />
            <stop offset="35%" stopColor="#8B5CF6" stopOpacity="0.65" />
            <stop offset="72%" stopColor="#06B6D4" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#D946EF" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path
          d={
            variant === 'hero'
              ? 'M -20 310 C 210 250, 320 490, 560 470 C 830 448, 960 220, 1220 120'
              : 'M -20 180 C 260 280, 540 -40, 860 210 C 1020 330, 1110 210, 1220 140'
          }
          stroke={`url(#tixloSpline-${variant})`}
          strokeWidth="1.5"
        />
        {variant === 'hero' && (
          <>
            <circle cx="290" cy="396" r="4.5" fill="#A78BFA" />
            <circle cx="290" cy="396" r="10" fill="#A78BFA" opacity="0.2" />
            <circle cx="1098" cy="184" r="4" fill="#22D3EE" />
            <circle cx="1098" cy="184" r="9" fill="#22D3EE" opacity="0.2" />
          </>
        )}
      </svg>
    </div>
  );
}

function EventBanner({
  bannerUrl,
  title,
  eventDate,
  lowestPrice,
  soldOut,
}: {
  bannerUrl: string | null;
  title: string;
  eventDate: string;
  lowestPrice: number;
  soldOut: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const dateObj = new Date(eventDate);
  const month = dateObj.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
  const day = dateObj.getDate();

  return (
    <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-[#0B0D23] via-[#1E1B4B] to-[#0F172A]">
      {bannerUrl && !failed ? (
        <img
          src={bannerUrl}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_80%_20%,rgba(6,182,212,0.28),transparent_55%),radial-gradient(circle_at_20%_80%,rgba(124,58,237,0.38),transparent_55%)]">
          <QrCode size={36} className="text-white/30" />
        </div>
      )}

      {/* Subtle top/bottom vignette for badge legibility over any image */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/25"
      />

      {/* Date stamp badge */}
      <div className="absolute left-3 top-3 flex min-w-[44px] flex-col items-center rounded-xl bg-[#0B0D23]/85 px-2 py-1 text-center backdrop-blur-sm ring-1 ring-white/15">
        <span className="font-mono text-[9px] font-bold tracking-wider text-cyan-300 leading-none">{month}</span>
        <span className="text-sm font-extrabold text-white leading-tight mt-0.5 tabular-nums">{day}</span>
      </div>

      {/* Price / Sold out badge */}
      <div className="absolute right-3 top-3">
        {soldOut ? (
          <span className="inline-flex items-center rounded-full bg-amber-500/90 px-2.5 py-1 text-[11px] font-bold text-[#0B0D23] shadow-sm backdrop-blur-sm">
            Sold out
          </span>
        ) : lowestPrice === 0 ? (
          <span className="inline-flex items-center rounded-full bg-emerald-500/90 px-2.5 py-1 text-[11px] font-bold text-[#052e16] shadow-sm backdrop-blur-sm">
            Free
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-[#0B0D23]/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm ring-1 ring-white/15 backdrop-blur-sm tabular-nums">
            From ₹{lowestPrice}
          </span>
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

  const primaryHref = user ? (user.role === 'volunteer' ? '/gate' : '/dashboard') : '/auth';
  const primaryLabel = user
    ? user.role === 'volunteer'
      ? 'Open Gate Scanner'
      : 'Go to Dashboard'
    : 'Organize an event';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="mx-auto max-w-6xl px-4 py-8 sm:py-10 space-y-12"
    >
      {/* Blueprint Hero Banner (consistent high-contrast centerpiece in all themes) */}
      <section className="tixlo-blueprint tixlo-hero-surface relative overflow-hidden rounded-3xl p-6 sm:p-11 lg:p-12">
        <BlueprintDecor variant="hero" />

        <div className="relative grid grid-cols-1 gap-9 lg:grid-cols-12 lg:items-center lg:gap-10">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shrink-0" />
              <span className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-200 whitespace-nowrap">
                College Fests · Workshops · Live Shows
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
              Sell out faster.{' '}
              <span className="text-cyan-300">Scan offline.</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
              Launch your event page in 60 seconds with seat-locked checkout, instant QR passes, and live gate stats.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                to={primaryHref}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:bg-violet-500"
              >
                {primaryLabel} <ArrowRight size={16} />
              </Link>
              {liveEvents.length > 0 ? (
                <a
                  href="#events"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-white/20 bg-white/[0.07] px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/[0.14]"
                >
                  Find an event
                </a>
              ) : (
                <Link
                  to="/lookup"
                  className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-white/20 bg-white/[0.07] px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/[0.14]"
                >
                  Find My Ticket
                </Link>
              )}
            </div>

            <p className="pl-0.5 font-mono text-[11px] leading-relaxed text-slate-400">
              ₹0 setup fee · works on any phone · Razorpay UPI &amp; cards
            </p>

            <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 max-w-md">
              <div>
                <div className="text-lg font-extrabold text-white">60s</div>
                <div className="font-mono text-[11px] text-slate-400">Event launch</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-cyan-300">10 min</div>
                <div className="font-mono text-[11px] text-slate-400">Seat hold lock</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-violet-300">2.36%</div>
                <div className="font-mono text-[11px] text-slate-400">Paid gateway fee</div>
              </div>
            </div>
          </div>

          {/* Right: Live Fest Workflow Card (wired to real liveEvents[0] when available) */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md rounded-2xl border border-white/15 bg-[#111536]/85 p-4 sm:p-5 shadow-2xl shadow-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between mb-3 px-0.5">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Live Fest Workflow
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                  {liveEvents[0] ? 'Live' : 'Preview'}
                </span>
              </div>

              {liveEvents[0] ? (
                <Link
                  to={`/e/${liveEvents[0].slug}`}
                  className="group rounded-xl border border-white/10 bg-white/[0.05] p-3.5 flex items-center justify-between gap-3 transition hover:border-violet-400/50 hover:bg-white/[0.08]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                      01 · Live Event
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 truncate group-hover:text-cyan-200 transition">
                      {liveEvents[0].title}
                    </div>
                  </div>
                  <span className="rounded-lg border border-violet-400/35 bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200 shrink-0">
                    {liveEvents[0].lowestPrice === 0 ? 'Free' : `₹${liveEvents[0].lowestPrice}`}
                  </span>
                </Link>
              ) : (
                <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                      01 · Publish Event
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 truncate">Annual Fest 2026</div>
                  </div>
                  <span className="rounded-lg border border-violet-400/35 bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200 shrink-0">
                    ₹299
                  </span>
                </div>
              )}

              <div className="flex justify-center py-1.5 text-slate-500">
                <ArrowDown size={15} />
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3.5 flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-sm">
                  <QrCode size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    02 · Instant QR Pass
                  </div>
                  <div className="text-sm font-bold text-white truncate">Rohan Verma · VIP Pass</div>
                </div>
                <span className="rounded-full border border-emerald-400/35 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 shrink-0">
                  Paid
                </span>
              </div>

              <div className="flex justify-center py-1.5 text-slate-500">
                <ArrowDown size={15} />
              </div>

              <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-emerald-200 truncate">03 · ADMITTED AT GATE</div>
                    <div className="font-mono text-[10px] text-emerald-100/80 truncate">
                      Verified offline · Syncs on reconnect
                    </div>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-emerald-300 tabular-nums shrink-0">342 / 400</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Upcoming Events Directory */}
      {(eventsLoading || liveEvents.length > 0) && (
        <section id="events" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Upcoming Live Events</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Published events accepting instant QR bookings
              </p>
            </div>
            <Link
              to="/lookup"
              className="text-xs font-semibold text-violet-600 hover:underline whitespace-nowrap"
            >
              Find existing pass →
            </Link>
          </div>
          {eventsLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="tixlo-event-card overflow-hidden rounded-2xl flex flex-col"
                >
                  <div className="tixlo-skeleton-strong h-40 w-full" />
                  <div className="p-5 space-y-3">
                    <div className="tixlo-skeleton-soft h-3 w-24 rounded" />
                    <div className="tixlo-skeleton-strong h-5 w-3/4 rounded" />
                    <div className="space-y-1.5">
                      <div className="tixlo-skeleton-soft h-3.5 w-32 rounded" />
                      <div className="tixlo-skeleton-soft h-3.5 w-44 rounded" />
                    </div>
                    <div className="tixlo-event-divider flex items-center justify-between pt-3">
                      <div className="tixlo-skeleton-soft h-3.5 w-20 rounded" />
                      <div className="tixlo-skeleton-strong h-3.5 w-14 rounded" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-5 ${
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
                    className="tixlo-event-card group overflow-hidden rounded-2xl flex flex-col"
                  >
                    <EventBanner
                      bannerUrl={ev.bannerUrl}
                      title={ev.title}
                      eventDate={ev.eventDate}
                      lowestPrice={ev.lowestPrice}
                      soldOut={soldOut}
                    />
                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <div className="space-y-2">
                        <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-600 truncate">
                          {ev.orgName}
                        </span>
                        <h3 className="tixlo-event-title text-base font-extrabold line-clamp-1">
                          {ev.title}
                        </h3>
                        <div className="space-y-1 text-xs text-slate-500">
                          <div className="flex items-center gap-1.5 truncate">
                            <Calendar size={12} className="shrink-0 text-slate-400" />
                            {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                          <div className="flex items-center gap-1.5 truncate">
                            <MapPin size={12} className="shrink-0 text-slate-400" />
                            {ev.venue}
                          </div>
                        </div>
                      </div>
                      <div className="tixlo-event-divider flex items-center justify-between pt-3 text-xs">
                        <span className="text-slate-500 tabular-nums">
                          {soldOut ? 'Waitlist open' : `${ev.totalRemaining} passes left`}
                        </span>
                        <span
                          className={`font-semibold inline-flex items-center gap-1 ${
                            soldOut ? 'text-amber-600' : 'text-violet-600'
                          }`}
                        >
                          {soldOut ? 'Join waitlist' : 'Book'} <ArrowRight size={13} />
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

      {/* 4-Card Capability Strip (self-contained, plain organizer copy, restrained palette) */}
      <section className="space-y-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Built for real event chaos
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Everything you need for ticket drops, entry gates, and post-event accounts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITY_CARDS.map(({ id, title, caption, glow, iconTone, icon: Icon }) => (
            <div
              key={id}
              className="tixlo-feature-card rounded-2xl p-5 flex flex-col gap-4 shadow-lg shadow-indigo-950/10"
              style={{ backgroundImage: glow }}
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${iconTone}`}>
                <Icon size={21} strokeWidth={2.1} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold tracking-tight text-white">{title}</h3>
                <p className="text-xs leading-relaxed text-slate-300">{caption}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Compact FAQ */}
      <section className="tixlo-faq-card rounded-2xl p-6 sm:p-8 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h2 className="text-lg font-bold text-slate-900">Quick Answers</h2>
          <Link to="/pricing" className="text-xs font-semibold text-violet-600 hover:underline whitespace-nowrap">
            See pricing &amp; calculator →
          </Link>
        </div>
        {FAQS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={item.q} className="tixlo-faq-item rounded-xl overflow-hidden">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="tixlo-faq-trigger flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-semibold"
              >
                <span>{item.q}</span>
                <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <div className="tixlo-faq-body px-4 py-3.5 text-xs sm:text-sm leading-relaxed">{item.a}</div>}
            </div>
          );
        })}
      </section>

      {/* Final Action Band (Matching dark blueprint finish) */}
      <section className="tixlo-blueprint tixlo-hero-surface relative overflow-hidden rounded-3xl p-6 sm:p-10 text-white flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <BlueprintDecor variant="cta" />
        <div className="relative">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            <Users size={13} className="shrink-0" /> For campus fests &amp; community events
          </div>
          <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
            Ready to host your next event?
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">
            Publish your first free or paid event in under a minute — no card required.
          </p>
        </div>
        <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <Link
            to={primaryHref}
            className="tixlo-cta-light-btn inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold shadow-sm transition"
          >
            {primaryLabel} <ArrowRight size={15} />
          </Link>
          <Link
            to="/pricing"
            className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] px-5 py-3 text-sm font-semibold text-white hover:bg-white/[0.15] transition"
          >
            Pricing
          </Link>
        </div>
      </section>
    </motion.div>
  );
}
