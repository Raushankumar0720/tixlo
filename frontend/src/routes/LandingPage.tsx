import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  ChevronDown,
  CreditCard,
  Database,
  FileSpreadsheet,
  Lock,
  MailCheck,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { api, getStoredUser } from '../services/api';

const CAPABILITY_CARDS = [
  {
    id: 'locks',
    title: 'Zero-Oversell Locks',
    caption: 'PostgreSQL FOR UPDATE locks + 10-min seat holds stop double bookings.',
    accent: 'from-violet-500 via-indigo-400 to-cyan-300',
    glow: 'radial-gradient(circle at 85% 90%, rgba(124, 58, 237, 0.42), transparent 58%), radial-gradient(circle at 12% 14%, rgba(67, 56, 202, 0.30), transparent 52%)',
    arcStroke: 'rgba(139, 92, 246, 0.42)',
    icon: ShieldCheck,
  },
  {
    id: 'payments',
    title: 'UPI & Webhooks',
    caption: 'Idempotent Razorpay verification with instant signed QR delivery.',
    accent: 'from-fuchsia-400 via-violet-400 to-indigo-300',
    glow: 'radial-gradient(circle at 85% 88%, rgba(217, 70, 239, 0.34), transparent 58%), radial-gradient(circle at 12% 14%, rgba(124, 58, 237, 0.28), transparent 52%)',
    arcStroke: 'rgba(217, 70, 239, 0.40)',
    icon: CreditCard,
  },
  {
    id: 'offline',
    title: 'Offline QR Gate',
    caption: 'IndexedDB-cached manifest works in Airplane Mode with duplicate alerts.',
    accent: 'from-cyan-300 via-sky-400 to-indigo-400',
    glow: 'radial-gradient(circle at 85% 88%, rgba(6, 182, 212, 0.38), transparent 58%), radial-gradient(circle at 12% 14%, rgba(67, 56, 202, 0.28), transparent 52%)',
    arcStroke: 'rgba(34, 211, 238, 0.40)',
    icon: WifiOff,
  },
  {
    id: 'audit',
    title: 'Live Ops & Audit',
    caption: 'Real-time SSE sales stats, volunteer counts, and 1-click Excel export.',
    accent: 'from-emerald-300 via-cyan-300 to-violet-400',
    glow: 'radial-gradient(circle at 85% 88%, rgba(16, 185, 129, 0.32), transparent 58%), radial-gradient(circle at 12% 14%, rgba(6, 182, 212, 0.24), transparent 52%)',
    arcStroke: 'rgba(52, 211, 153, 0.38)',
    icon: FileSpreadsheet,
  },
];

const FLOW_PART_A = [
  { label: 'Event Link', sub: '/e/:slug', tone: 'core', icon: Zap },
  { label: 'Seat Lock', sub: 'FOR UPDATE', tone: 'engine', icon: Lock },
  { label: 'Razorpay Webhook', sub: 'HMAC-SHA256', tone: 'engine', icon: CreditCard },
  { label: 'Signed QR Pass', sub: 'Email + PDF/PNG', tone: 'core', icon: MailCheck },
];

const FLOW_PART_B = [
  { label: 'Cache Manifest', sub: 'IndexedDB', tone: 'core', icon: Database },
  { label: 'Offline Scan', sub: 'Airplane Mode', tone: 'engine', icon: QrCode },
  { label: 'Duplicate Block', sub: 'Zone + Qty Check', tone: 'engine', icon: ShieldCheck },
  { label: 'Batch Sync', sub: '/api/gate/sync', tone: 'core', icon: RefreshCw },
];

const TRUST_ITEMS = [
  { label: 'Razorpay', sub: 'Signed webhooks', icon: ShieldCheck },
  { label: 'UPI & Cards', sub: 'Zero-signup checkout', icon: CreditCard },
  { label: 'Offline PWA', sub: 'Any phone browser', icon: Smartphone },
  { label: 'Excel Audit', sub: '1-click .xlsx sheet', icon: FileSpreadsheet },
];

const FAQS = [
  {
    q: 'What if venue Wi-Fi drops at the gate?',
    a: 'Volunteers cache the ticket list in IndexedDB once before doors open. QR scanning keeps working completely offline and syncs automatically later.',
  },
  {
    q: 'Can someone reuse a screenshot of a QR code?',
    a: 'No. Every pass uses an HMAC-SHA256 signed token. The first scan admits the guest; every repeat scan flashes a red DUPLICATE alert.',
  },
  {
    q: 'Does it cost anything to set up?',
    a: '₹0 setup and ₹0 for free events. Paid tickets only carry standard Razorpay gateway fees (typically ~2% + GST).',
  },
  {
    q: 'What happens if two buyers click checkout on the last ticket?',
    a: 'PostgreSQL row-level locks reserve inventory atomically and hold the ticket for 10 minutes while payment completes—preventing overselling.',
  },
  {
    q: 'How do attendees receive their QR tickets?',
    a: 'Passes appear immediately after payment with 1-click Save PNG and Save PDF buttons, arrive via email with an inline QR image, and can be recovered anytime on /lookup.',
  },
  {
    q: 'Do buyers need to create an account or password?',
    a: 'No. Guests book in seconds using only their Name and Email or Phone Number.',
  },
  {
    q: 'Can tickets be transferred or refunded?',
    a: 'Yes. On /lookup, attendees can transfer a pass to a friend (which invalidates the old QR immediately) or submit a refund request for organizer approval.',
  },
  {
    q: 'How do organizer payouts & RBI KYC compliance work?',
    a: 'Ticket collections route through verified College Activity Funds, Registered Societies, or Official Vendor Accounts—never personal savings or UPI accounts.',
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

function HeroBrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="heroStubA" x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="55%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#D946EF" />
        </linearGradient>
        <linearGradient id="heroStubB" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="50%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <path d="M11 45 L45 11 L53 19 L19 53 Z" fill="url(#heroStubA)" opacity="0.92" />
      <path d="M19 11 L53 45 L45 53 L11 19 Z" fill="url(#heroStubB)" opacity="0.90" />
      <circle cx="14.5" cy="14.5" r="3.2" fill="#0B0D23" />
      <circle cx="49.5" cy="14.5" r="3.2" fill="#0B0D23" />
      <circle cx="14.5" cy="49.5" r="3.2" fill="#0B0D23" />
      <circle cx="49.5" cy="49.5" r="3.2" fill="#0B0D23" />
      <path d="M32 23 L41 32 L32 41 L23 32 Z" fill="#06B6D4" opacity="0.55" />
      <path d="M32 26 L38 32 L32 38 L26 32 Z" fill="#FFFFFF" />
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
    : 'Launch an event free';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="mx-auto max-w-6xl px-4 py-8 sm:py-10 space-y-12"
    >
      {/* Blueprint Hero Banner (Rein-inspired dark #0B0D23 centerpiece) */}
      <section className="tixlo-blueprint relative overflow-hidden rounded-3xl border border-white/10 p-7 sm:p-12 shadow-2xl shadow-indigo-950/20">
        <BlueprintDecor variant="hero" />

        <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 backdrop-blur-sm">
              <HeroBrandMark />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                College Fests · Workshops · Live Shows
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06]">
              Sell out faster.{' '}
              <span className="bg-gradient-to-r from-violet-300 via-cyan-300 to-fuchsia-300 bg-clip-text text-transparent">
                Scan offline.
              </span>
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-md">
              Launch your event page in 60 seconds with zero-oversell checkout, instant signed QR passes, and live gate
              stats.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={primaryHref}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/35 transition hover:bg-violet-500"
              >
                {primaryLabel} <ArrowRight size={16} />
              </Link>
              {liveEvents[0] ? (
                <Link
                  to={`/e/${liveEvents[0].slug}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.07] px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/[0.14]"
                >
                  Try Live Event <ArrowRight size={15} />
                </Link>
              ) : (
                <Link
                  to="/lookup"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.07] px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/[0.14]"
                >
                  Find My Ticket
                </Link>
              )}
            </div>

            <p className="font-mono text-[11px] text-slate-400">
              ₹0 setup fee · works on any phone · Razorpay UPI &amp; cards
            </p>

            <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 max-w-md">
              <div>
                <div className="text-lg font-extrabold text-white">0%</div>
                <div className="font-mono text-[11px] text-slate-400">Oversell risk</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-cyan-300">Offline</div>
                <div className="font-mono text-[11px] text-slate-400">Gate scanner</div>
              </div>
              <div>
                <div className="text-lg font-extrabold text-violet-300">₹0</div>
                <div className="font-mono text-[11px] text-slate-400">Setup fee</div>
              </div>
            </div>
          </div>

          {/* Right: Dark Glass 3-Step Live Fest Workflow */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-md rounded-2xl border border-white/15 bg-[#111536]/80 p-4 sm:p-5 shadow-2xl shadow-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between mb-3 px-0.5">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Live Fest Workflow
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                  Preview
                </span>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.05] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                    01 · Publish Event
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">Synapse Fest 2026</div>
                </div>
                <span className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white shrink-0">
                  ₹299 · Buy
                </span>
              </div>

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
                      Verified offline · No duplicates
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
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Upcoming Live Events</h2>
              <p className="text-xs text-slate-500 mt-0.5">Browse published events and test instant QR checkout</p>
            </div>
            <Link to="/lookup" className="text-xs font-semibold text-violet-600 hover:underline">
              Find existing pass →
            </Link>
          </div>
          {eventsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-24 rounded bg-slate-200" />
                      <div className="h-5 w-16 rounded-full bg-slate-100" />
                    </div>
                    <div className="h-5 w-3/4 rounded bg-slate-200" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 rounded bg-slate-100" />
                      <div className="h-3.5 w-44 rounded bg-slate-100" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="h-3.5 w-20 rounded bg-slate-100" />
                    <div className="h-3.5 w-12 rounded bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {liveEvents.slice(0, 6).map((ev) => (
                <Link
                  key={ev.id}
                  to={`/e/${ev.slug}`}
                  className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 truncate">
                        {ev.orgName}
                      </span>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 shrink-0">
                        {ev.lowestPrice === 0 ? 'Free' : `From ₹${ev.lowestPrice}`}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-violet-700 transition line-clamp-1">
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
                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500 tabular-nums">{ev.totalRemaining} passes left</span>
                    <span className="font-semibold text-violet-600 inline-flex items-center gap-1">
                      Book <ArrowRight size={13} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4-Card Dark Blueprint Capability Strip (Rein Input-strip inspired) */}
      <section className="space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Built for real event chaos
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Four core guarantees covering drops, payments, entry gates, and post-event audits.
            </p>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
            Core Platform Guarantees
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITY_CARDS.map(({ id, title, caption, accent, glow, arcStroke, icon: Icon }) => (
            <div key={id} className="flex flex-col gap-2.5">
              <div
                className="tixlo-feature-card group rounded-2xl p-6 h-44 flex flex-col items-center justify-between shadow-lg shadow-indigo-950/15 transition hover:-translate-y-0.5"
                style={{ backgroundImage: glow }}
              >
                {/* Decorative corner arcs */}
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 240 176"
                  fill="none"
                >
                  <circle cx="226" cy="18" r="56" stroke={arcStroke} strokeWidth="1" fill="none" />
                  <circle cx="14" cy="166" r="52" stroke={arcStroke} strokeWidth="1" fill="none" opacity="0.65" />
                </svg>

                <div
                  className={`relative mt-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${accent} text-[#0B0D23] shadow-lg transition group-hover:scale-105`}
                >
                  <Icon size={28} strokeWidth={2.2} />
                </div>

                <h3 className="relative text-center text-base font-extrabold tracking-tight text-white">
                  {title}
                </h3>
              </div>
              <p className="px-1 text-xs leading-relaxed text-slate-600">{caption}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Part A / Part B Architecture Flow (Rein Architecture-diagram inspired) */}
      <section className="tixlo-blueprint relative overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-10 shadow-xl shadow-indigo-950/15 space-y-8">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              System Architecture
            </span>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-white">
              How Tixlo handles a flash drop &amp; offline gate
            </h2>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Zero client signing secrets · Atomic locks
          </span>
        </div>

        {/* Part A: Drop & Payment */}
        <div className="space-y-3">
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            Part A · Booking &amp; Payment Setup
          </div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-2">
            {FLOW_PART_A.map(({ label, sub, tone, icon: Icon }, idx) => (
              <div key={label} className="flex flex-col items-center gap-2 lg:flex-1 lg:flex-row">
                <div
                  className={`w-full rounded-xl px-4 py-3 flex items-center gap-3 border ${
                    tone === 'core'
                      ? 'bg-[#4338CA]/35 border-indigo-400/45 text-white'
                      : 'bg-[#7C3AED]/25 border-fuchsia-400/40 text-white'
                  }`}
                >
                  <Icon size={17} className={tone === 'core' ? 'text-cyan-300 shrink-0' : 'text-fuchsia-300 shrink-0'} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{label}</div>
                    <div className="font-mono text-[10px] text-slate-300 truncate">{sub}</div>
                  </div>
                </div>
                {idx < FLOW_PART_A.length - 1 && (
                  <>
                    <ArrowDown size={14} className="text-slate-500 lg:hidden shrink-0" />
                    <ArrowRight size={14} className="hidden lg:block text-slate-500 shrink-0" />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Part B: Offline Gate Runtime */}
        <div className="space-y-3 pt-1">
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            Part B · Offline Gate Runtime
          </div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-2">
            {FLOW_PART_B.map(({ label, sub, tone, icon: Icon }, idx) => (
              <div key={label} className="flex flex-col items-center gap-2 lg:flex-1 lg:flex-row">
                <div
                  className={`w-full rounded-xl px-4 py-3 flex items-center gap-3 border ${
                    tone === 'core'
                      ? 'bg-[#4338CA]/35 border-indigo-400/45 text-white'
                      : 'bg-[#06B6D4]/20 border-cyan-400/40 text-white'
                  }`}
                >
                  <Icon size={17} className={tone === 'core' ? 'text-violet-300 shrink-0' : 'text-cyan-300 shrink-0'} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{label}</div>
                    <div className="font-mono text-[10px] text-slate-300 truncate">{sub}</div>
                  </div>
                </div>
                {idx < FLOW_PART_B.length - 1 && (
                  <>
                    <ArrowDown size={14} className="text-slate-500 lg:hidden shrink-0" />
                    <ArrowRight size={14} className="hidden lg:block text-slate-500 shrink-0" />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Trust / Platform Row (Rein Tech Stack strip inspired) */}
        <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 sm:grid-cols-4">
          {TRUST_ITEMS.map(({ label, sub, icon: Icon }) => (
            <div key={label} className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-white/10 text-cyan-300">
                <Icon size={17} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{label}</div>
                <div className="font-mono text-[10px] text-slate-400 truncate">{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Compact FAQ */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-3">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-slate-900">Quick Answers</h2>
          <Link to="/pricing" className="text-xs font-semibold text-violet-600 hover:underline">
            See pricing &amp; calculator →
          </Link>
        </div>
        {FAQS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={item.q} className="rounded-xl border border-slate-200/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-3 bg-slate-50/60 px-4 py-3 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <span>{item.q}</span>
                <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <div className="px-4 py-3 text-xs sm:text-sm text-slate-600 bg-white">{item.a}</div>}
            </div>
          );
        })}
      </section>

      {/* Final Action Band (Matching dark blueprint finish) */}
      <section className="tixlo-blueprint relative overflow-hidden rounded-3xl border border-white/10 p-7 sm:p-10 text-white shadow-xl shadow-indigo-950/15 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <BlueprintDecor variant="cta" />
        <div className="relative">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            <Users size={13} /> Built for fast campus &amp; community launches
          </div>
          <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-white">
            Ready to host your next event?
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">
            Go live in 60 seconds with ₹0 setup and offline-ready QR passes.
          </p>
        </div>
        <div className="relative flex flex-wrap gap-3 shrink-0">
          <Link
            to={primaryHref}
            className="tixlo-cta-light-btn inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold shadow-sm transition"
          >
            {primaryLabel} <ArrowRight size={15} />
          </Link>
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.08] px-5 py-3 text-sm font-semibold text-white hover:bg-white/[0.15] transition"
          >
            Pricing
          </Link>
        </div>
      </section>
    </motion.div>
  );
}
