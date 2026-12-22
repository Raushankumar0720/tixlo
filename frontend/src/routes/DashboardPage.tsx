import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ThemeToggle, useTheme } from '../utils/theme';
import { formatBookingStatus, formatInr, getAvatarInitial, getDisplayName } from '../utils/format';
import {
  Download,
  ExternalLink,
  RefreshCw,
  UserPlus,
  AlertCircle,
  Search,
  RotateCcw,
  X,
  Pencil,
  Plus,
  Ticket,
  Trash2,
  Copy,
  QrCode,
  BarChart3,
  Users,
  ShieldCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Bell,
  FileSpreadsheet,
  Menu,
  UserCog,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';
import { toast } from 'sonner';
import { API_BASE, api, clearAuth, getStoredUser, getToken, setStoredUser } from '../services/api';
import { downloadEventPosterPng } from '../utils/ticketPng';

function ProgressRing({ percent, color }: { percent: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60">
        <circle cx="30" cy="30" r={r} fill="none" stroke="#EDE9FE" strokeWidth="5" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-xs font-bold tabular-nums text-slate-700">{clamped}%</span>
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [user, setUser] = useState(() => getStoredUser());

  useEffect(() => {
    const syncUser = () => setUser(getStoredUser());
    window.addEventListener('tixlo:user-updated', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('tixlo:user-updated', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  const displayName = getDisplayName(user);
  const avatarInitial = getAvatarInitial(user);

  const [events, setEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [reconciliation, setReconciliation] = useState<any>(null);
  const [settlement, setSettlement] = useState<{ settledToday: number; pendingSettlement: number; totalSettled: number } | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'tiers' | 'team'>('overview');
  const [leftOpen, setLeftOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true));
  const [rightOpen, setRightOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true));
  const [logoutOpen, setLogoutOpen] = useState(false);

  const [filter, setFilter] = useState<'all' | 'flagged' | 'refund_requested' | 'refunded'>('all');
  const [groupByBuyer, setGroupByBuyer] = useState(false);
  const [expandedBuyer, setExpandedBuyer] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllTx, setShowAllTx] = useState(false);
  const [refundTarget, setRefundTarget] = useState<any>(null);
  const [refundReasonInput, setRefundReasonInput] = useState('');
  const [tierModal, setTierModal] = useState<{
    mode: 'add' | 'edit';
    id?: string;
    name: string;
    price: string;
    quantityCap: string;
    maxPerUser: string;
  } | null>(null);
  const [volName, setVolName] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volPass, setVolPass] = useState('');
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [promos, setPromos] = useState<any[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'flat'>('percent');
  const [promoValue, setPromoValue] = useState('20');
  const [promoMaxUses, setPromoMaxUses] = useState('50');
  const [promoAmbassador, setPromoAmbassador] = useState('');
  const [promoSaving, setPromoSaving] = useState(false);
  const [broadcastModal, setBroadcastModal] = useState<{ subject: string; message: string } | null>(null);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [editEventModal, setEditEventModal] = useState<{
    id: string;
    title: string;
    venue: string;
    description: string;
    bannerUrl: string;
    eventDate: string; // YYYY-MM-DD in IST
    eventTime: string; // HH:mm in IST
    originalIso: string;
  } | null>(null);
  const [editEventSaving, setEditEventSaving] = useState(false);
  const [editDateError, setEditDateError] = useState('');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileOrg, setProfileOrg] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [deleteEventTarget, setDeleteEventTarget] = useState<any>(null);
  const [deletingEvent, setDeletingEvent] = useState(false);
  const loadSeqRef = useRef(0);
  const [analytics, setAnalytics] = useState<{
    hourlyEntries: Array<{ hour: string; count: number }>;
    gateBreakdown?: Array<{ gateLabel: string; count: number }>;
    paymentBreakdown: Record<string, { bookings: number; tickets: number; revenue: number }>;
    waitlistCount: number;
  } | null>(null);
  const [liveStats, setLiveStats] = useState<{
    confirmedBookings: number;
    ticketsSold: number;
    revenue: number;
    checkedInCount: number;
    gateBreakdown: Array<{ gateLabel: string; count: number }>;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const loadVolunteers = async () => {
    const res = await api.getVolunteers();
    setVolunteers(res.volunteers);
  };

  const loadEvents = async () => {
    const res = await api.getEvents();
    setEvents(res.events);
    if (res.events.length && !selectedEventId) {
      setSelectedEventId(res.events[0].id);
    }
  };

  const loadEventDetails = async (eventId: string, showToast = false) => {
    if (!eventId) return;
    const reqSeq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const [rec, setl, promoRes, analyticsRes] = await Promise.all([
        api.getReconciliation(eventId),
        api.getSettlement(eventId),
        api.getEventPromos(eventId).catch(() => ({ promos: [] })),
        api.getAnalytics(eventId).catch(() => null),
      ]);
      // Ignore stale responses if the user switched events mid-request
      if (reqSeq !== loadSeqRef.current) return;
      setReconciliation(rec);
      setSettlement(setl);
      setPromos(promoRes.promos);
      setAnalytics(analyticsRes);
      if (showToast) toast.success('Reconciliation data refreshed');
    } catch (err: any) {
      if (reqSeq !== loadSeqRef.current) return;
      toast.error(err.message || 'Failed to load dashboard');
    } finally {
      if (reqSeq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadEvents().catch((e) => toast.error(e.message));
    loadVolunteers().catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      // Clear previous event's stale data immediately so switching events never flashes old numbers
      setLiveStats(null);
      setReconciliation(null);
      setSettlement(null);
      setAnalytics(null);
      setPromos([]);
      setExpandedBuyer(null);
      setShowAllTx(false);
      loadEventDetails(selectedEventId);
    }
  }, [selectedEventId]);

  // Real-time SSE live sales & gate check-in stream
  useEffect(() => {
    const token = getToken();
    if (!selectedEventId || !token) return;
    const url = `${API_BASE}/organizer/live-stream?eventId=${encodeURIComponent(selectedEventId)}&token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      try {
        setLiveStats(JSON.parse(ev.data));
      } catch {
        // Ignore malformed frame
      }
    };
    return () => es.close();
  }, [selectedEventId]);

  const toIstDateAndTime = (iso: string) => {
    const d = new Date(iso);
    const istDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    const istTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return { istDate, istTime };
  };

  const openProfileModal = async () => {
    setProfileName(user?.name || '');
    setProfileOrg(user?.orgName || '');
    setProfileModalOpen(true);
    try {
      const res = await api.getMe();
      if (res?.user) {
        setProfileName(res.user.name || '');
        setProfileOrg(res.user.org?.name || '');
      }
    } catch {
      // Keep local values
    }
  };

  const handleToggleEventStatus = async (evId?: string, currentStatus?: string) => {
    const targetId = evId || reconciliation?.event?.id;
    const statusNow = currentStatus || reconciliation?.event?.status;
    if (!targetId) return;
    const nextStatus = statusNow === 'live' ? 'closed' : 'live';
    const targetEvent = events.find((e) => e.id === targetId) || reconciliation?.event;
    if (nextStatus === 'live' && targetEvent?.eventDate && new Date(targetEvent.eventDate).getTime() <= Date.now()) {
      toast.error('Event date & time must be in the future.');
      return;
    }
    try {
      await api.updateEventStatus(targetId, nextStatus);
      // Immediately sync UI state so toast and button label never lag
      setEvents((prev) => prev.map((ev) => (ev.id === targetId ? { ...ev, status: nextStatus } : ev)));
      setReconciliation((prev: any) =>
        prev?.event?.id === targetId ? { ...prev, event: { ...prev.event, status: nextStatus } } : prev,
      );
      toast.success(nextStatus === 'live' ? 'Event is now LIVE' : 'Event sales PAUSED');
      await Promise.all([loadEvents(), loadEventDetails(selectedEventId)]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteEventTarget) return;
    setDeletingEvent(true);
    try {
      await api.deleteEvent(deleteEventTarget.id);
      toast.success(`Deleted "${deleteEventTarget.title}"`);
      const remaining = events.filter((ev) => ev.id !== deleteEventTarget.id);
      setEvents(remaining);
      setDeleteEventTarget(null);
      if (remaining.length > 0) {
        setSelectedEventId(remaining[0].id);
      } else {
        setSelectedEventId('');
        setReconciliation(null);
        setSettlement(null);
        setAnalytics(null);
        setPromos([]);
        setLiveStats(null);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete event');
    } finally {
      setDeletingEvent(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundTarget) return;
    if (refundReasonInput.trim().length < 3) {
      toast.error('Please enter a refund reason for the audit log');
      return;
    }
    try {
      await api.refundBooking(refundTarget.bookingId, refundReasonInput.trim());
      toast.success(`Refunded booking for ${refundTarget.buyerName}`);
      setRefundTarget(null);
      setRefundReasonInput('');
      await loadEventDetails(selectedEventId);
    } catch (err: any) {
      toast.error(err.message || 'Refund failed');
    }
  };

  const handleRejectRefund = async (row: any) => {
    try {
      await api.rejectRefund(row.bookingId);
      toast.success(`Rejected refund request for ${row.buyerName}`);
      await loadEventDetails(selectedEventId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject refund');
    }
  };

  const handleExport = async () => {
    if (!selectedEventId) return;
    try {
      const res = await fetch(`${API_BASE}/organizer/reconciliation/export?eventId=${selectedEventId}&format=xlsx`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reconciliation?.event?.slug || 'reconciliation'}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Downloaded 3-sheet Excel audit report');
    } catch {
      toast.error('Export failed');
    }
  };

  const handleSaveTier = async (e: FormEvent) => {
    e.preventDefault();
    if (!tierModal || !selectedEventId) return;
    const price = Number(tierModal.price || 0);
    const quantityCap = Math.max(1, Number(tierModal.quantityCap || 1));
    const maxPerUser = Math.min(50, Math.max(1, Number(tierModal.maxPerUser || 10)));
    try {
      if (tierModal.mode === 'add') {
        await api.createTicketType({
          eventId: selectedEventId,
          name: tierModal.name,
          price,
          quantityCap,
          maxPerUser,
        });
        toast.success(`Added tier "${tierModal.name}"`);
      } else if (tierModal.id) {
        await api.updateTicketType(tierModal.id, {
          name: tierModal.name,
          price,
          quantityCap,
          maxPerUser,
        });
        toast.success(`Updated tier "${tierModal.name}"`);
      }
      setTierModal(null);
      await loadEventDetails(selectedEventId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save tier');
    }
  };

  const handleDeleteTier = async (tt: any) => {
    try {
      await api.deleteTicketType(tt.id);
      toast.success(`Removed tier "${tt.name}"`);
      await loadEventDetails(selectedEventId);
    } catch (err: any) {
      toast.error(err.message || 'Cannot remove tier');
    }
  };

  const handleCreateVolunteer = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createVolunteer({ name: volName, email: volEmail, password: volPass });
      toast.success(`Gate volunteer ${volName} created!`);
      setVolName('');
      setVolEmail('');
      setVolPass('');
      await loadVolunteers();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemoveVolunteer = async (vol: any) => {
    try {
      await api.deleteVolunteer(vol.id);
      toast.success(`Removed volunteer ${vol.name}`);
      await loadVolunteers();
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove volunteer');
    }
  };

  const baseRows =
    filter === 'flagged'
      ? reconciliation?.flaggedRows ?? []
      : filter === 'refund_requested'
        ? reconciliation?.refundRequestRows ?? []
        : filter === 'refunded'
          ? reconciliation?.refundedRows ?? []
          : reconciliation?.rows ?? [];

  const q = searchQuery.trim().toLowerCase();
  const rowsToShow = q
    ? baseRows.filter(
        (r: any) =>
          r.buyerName?.toLowerCase().includes(q) ||
          r.buyerContact?.toLowerCase().includes(q) ||
          r.bookingId?.toLowerCase().includes(q),
      )
    : baseRows;

  const visibleRows = showAllTx ? rowsToShow : rowsToShow.slice(0, 3);

  interface BuyerGroup {
    key: string;
    buyerName: string;
    buyerContact: string;
    totalQty: number;
    totalAmount: number;
    latestAt: string;
    orders: any[];
  }

  const buyerMap = new Map<string, BuyerGroup>();
  for (const row of rowsToShow as any[]) {
    const key = String(row.buyerContact || '').trim().toLowerCase() || row.bookingId;
    let group = buyerMap.get(key);
    if (!group) {
      group = {
        key,
        buyerName: row.buyerName,
        buyerContact: row.buyerContact,
        totalQty: 0,
        totalAmount: 0,
        latestAt: row.createdAt,
        orders: [],
      };
      buyerMap.set(key, group);
    }
    group.orders.push(row);
    if (['pending', 'confirmed', 'refund_requested'].includes(row.bookingStatus)) {
      group.totalQty += row.quantity ?? 1;
      group.totalAmount += Number(row.expectedAmount || 0);
    }
  }
  const groupedBuyers = Array.from(buyerMap.values());

  const visibleBuyers = showAllTx ? groupedBuyers : groupedBuyers.slice(0, 3);

  const chartData = reconciliation
    ? [
        { name: 'Matched', count: reconciliation.summary.matched, color: '#7C3AED' },
        { name: 'Pending', count: reconciliation.summary.pending, color: '#F59E0B' },
        { name: 'Refunded', count: reconciliation.summary.refunded, color: '#FB923C' },
        { name: 'Flags', count: reconciliation.flaggedRows.length, color: '#EF4444' },
      ]
    : [];

  const totalCap =
    reconciliation?.event?.ticketTypes?.reduce((s: number, t: any) => s + t.quantityCap, 0) ?? 0;
  const totalSold =
    reconciliation?.event?.ticketTypes?.reduce((s: number, t: any) => s + (t.reserved ?? 0), 0) ?? 0;
  const soldPct = totalCap > 0 ? (totalSold / totalCap) * 100 : 0;
  const matchPct =
    reconciliation?.summary?.totalRows > 0
      ? (reconciliation.summary.matched / reconciliation.summary.totalRows) * 100
      : 0;
  const checkinPct =
    reconciliation?.summary?.matched > 0
      ? (reconciliation.summary.checkedIn / reconciliation.summary.matched) * 100
      : 0;

  const lightInputCls =
    'bg-white text-slate-900 border-slate-200 placeholder-slate-400 focus:border-violet-500 focus:ring-violet-500/20';

  const chartTooltipStyle = {
    backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#ffffff',
    border: resolvedTheme === 'dark' ? '1px solid #334155' : '1px solid #e2e8f0',
    borderRadius: 12,
    color: resolvedTheme === 'dark' ? '#f8fafc' : '#0f172a',
  };

  const sidebarNavItem = (
    active: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    label: string,
  ) => (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
        active
          ? 'bg-violet-50 text-violet-700 font-semibold border-r-2 border-violet-600'
          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#F5F6FA] text-slate-900 flex">
      {/* Mobile / 1024px Backdrop when either drawer is open */}
      {(leftOpen || rightOpen) && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] xl:hidden"
          onClick={() => {
            setLeftOpen(false);
            setRightOpen(false);
          }}
        />
      )}

      {/* LEFT SIDEBAR (Collapsible SaaS Rail) */}
      <AnimatePresence initial={false}>
        {leftOpen && (
          <motion.aside
            initial={{ x: -240, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -240, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col justify-between overflow-y-auto border-r border-slate-200/80 bg-white p-4 shadow-xl xl:static xl:h-full xl:w-56 xl:shadow-none"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between px-1">
                <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
                    <Ticket size={16} />
                  </div>
                  <span>Tixlo</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setLeftOpen(false)}
                  aria-label="Close sidebar"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 xl:hidden"
                >
                  <X size={18} />
                </button>
              </div>

              <nav className="space-y-1">
                {sidebarNavItem(activeTab === 'overview', () => setActiveTab('overview'), <BarChart3 size={17} />, 'Dashboard')}
                {sidebarNavItem(activeTab === 'tiers', () => setActiveTab('tiers'), <Ticket size={17} />, 'Ticket Tiers')}
                {sidebarNavItem(activeTab === 'team', () => setActiveTab('team'), <Users size={17} />, 'Gate Team')}
                <Link
                  to="/events/new"
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <Plus size={17} /> <span>New Event</span>
                </Link>
                <Link
                  to="/gate"
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <ShieldCheck size={17} /> <span>Gate Scanner</span>
                </Link>
                <button
                  type="button"
                  onClick={openProfileModal}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <UserCog size={17} /> <span>Profile &amp; Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLogoutOpen(true)}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-rose-500 transition hover:bg-rose-50"
                >
                  <LogOut size={17} /> <span>Logout</span>
                </button>
              </nav>
            </div>

            {/* Bottom Promo/Audit Card (Applify style) */}
            <div className="rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 p-4 text-white shadow-lg shadow-violet-600/20">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 mb-2.5">
                <FileSpreadsheet size={16} />
              </div>
              <div className="text-sm font-bold">Faculty Audit</div>
              <p className="mt-0.5 text-[11px] text-violet-100">
                1-click 3-sheet Excel report ready for college sign-off.
              </p>
              <button
                type="button"
                onClick={handleExport}
                disabled={!selectedEventId}
                className="mt-3 w-full rounded-xl bg-white py-2 text-xs font-bold text-violet-700 shadow-sm transition hover:bg-violet-50 disabled:opacity-50"
              >
                Export Excel
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* CENTER MAIN CANVAS */}
      <main className="flex-1 min-w-0 lg:h-full lg:overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Top SaaS Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              aria-label={leftOpen ? 'Hide left sidebar' : 'Show left sidebar'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              title={leftOpen ? 'Hide left sidebar' : 'Show left sidebar'}
            >
              <span className="xl:hidden"><Menu size={17} /></span>
              <span className="hidden xl:inline">
                {leftOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
              </span>
            </button>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
              {liveStats && (
                <span
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums"
                  title="Live SSE stream — updates every 8s"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live · {liveStats.ticketsSold} sold · {liveStats.checkedInCount} in
                </span>
              )}
            </div>
          </div>

          {/* Search Bar + Controls */}
          <div className="flex flex-1 sm:flex-initial flex-wrap items-center justify-end gap-2">
            <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm w-full sm:w-72">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search buyer, contact, ID..."
                className="!border-0 !bg-transparent text-slate-800 placeholder-slate-400 !ring-0 py-2 px-3 text-xs flex-1"
              />
              <span className="flex h-9 w-10 items-center justify-center bg-violet-600 text-white">
                <Search size={15} />
              </span>
            </div>

            {events.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  className={`w-full sm:w-48 text-xs font-medium shadow-sm ${lightInputCls}`}
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
                {reconciliation?.event && (
                  <button
                    type="button"
                    onClick={() => handleToggleEventStatus(reconciliation.event.id, reconciliation.event.status)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-sm transition ${
                      reconciliation.event.status === 'live'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                    title={
                      reconciliation.event.status === 'live'
                        ? 'Ticket sales are LIVE — click to pause'
                        : 'Ticket sales are PAUSED — click to resume'
                    }
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        reconciliation.event.status === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {reconciliation.event.status === 'live' ? 'Live' : 'Paused'}
                  </button>
                )}
              </div>
            )}

            <ThemeToggle compact />

            <button
              type="button"
              onClick={openProfileModal}
              title={displayName}
              className="hidden sm:inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-violet-600 text-[11px] font-bold text-white">
                {avatarInitial}
              </span>
              <span className="max-w-[110px] truncate">{displayName}</span>
            </button>

            <button
              type="button"
              onClick={() => loadEventDetails(selectedEventId, true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              title="Refresh data"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>

            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              title={rightOpen ? 'Hide right panel' : 'Show right panel'}
            >
              {rightOpen ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
            </button>
          </div>
        </header>

        {events.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
            <h2 className="text-xl font-bold text-slate-900">Welcome to Tixlo — Get Started in 3 Steps</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
                <div className="text-xs font-bold uppercase text-violet-700">Step 1</div>
                <div className="mt-1 font-semibold text-slate-900">Create Event & Tiers</div>
                <p className="mt-1 text-xs text-slate-600">Add ₹0 free passes or paid tiers with per-user caps.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Step 2</div>
                <div className="mt-1 font-semibold text-slate-900">Share Link & QR Poster</div>
                <p className="mt-1 text-xs text-slate-600">Post your link on WhatsApp, Instagram & notice boards.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Step 3</div>
                <div className="mt-1 font-semibold text-slate-900">Cache Gate Manifest</div>
                <p className="mt-1 text-xs text-slate-600">Download offline passes on /gate before campus Wi-Fi drops.</p>
              </div>
            </div>
            <Link
              to="/events/new"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-500"
            >
              <Plus size={16} /> Create Your First Event
            </Link>
          </div>
        ) : !reconciliation && loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 rounded-2xl bg-white border border-slate-200/80" />
              ))}
            </div>
            <div className="h-64 rounded-2xl bg-white border border-slate-200/80" />
          </div>
        ) : activeTab === 'overview' && reconciliation ? (
          <div className="space-y-5">
            {/* Row 1: 3 KPI Cards with Circular Progress Rings (Applify Style) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500">Tickets Sold</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                    {totalSold} <span className="text-sm font-normal text-slate-400">/ {totalCap}</span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-violet-600 tabular-nums">
                    {formatInr(reconciliation.summary.receivedRevenue)} collected
                  </div>
                </div>
                <ProgressRing percent={soldPct} color="#7C3AED" />
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500">Matched Orders</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                    {reconciliation.summary.matched}
                  </div>
                  <div className="mt-1 text-xs font-medium text-amber-600 tabular-nums">
                    {reconciliation.flaggedRows.length} flagged · {reconciliation.summary.refundRequests ?? 0} pending
                  </div>
                </div>
                <ProgressRing percent={matchPct} color="#F59E0B" />
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500">Gate Check-Ins</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                    {reconciliation.summary.checkedIn}
                  </div>
                  <div className="mt-1 text-xs font-medium text-orange-500 tabular-nums">
                    {reconciliation.summary.refunded} refunded (₹{reconciliation.summary.refundedAmount ?? 0})
                  </div>
                </div>
                <ProgressRing percent={checkinPct} color="#FB923C" />
              </div>
            </div>

            {/* Row 2: 2/3 Chart + 1/3 Tier Sales Progress Bars (Applify Style) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-slate-800">Reconciliation Overview</h3>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    Live Event
                  </span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                      <XAxis dataKey="name" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={chartTooltipStyle} />
                      <Bar dataKey="count" radius={[8, 8, 8, 8]} barSize={28}>
                        {chartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-800">Tier Sales</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tiers')}
                      className="text-xs font-semibold text-violet-600 hover:underline"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="space-y-3.5">
                    {reconciliation.event.ticketTypes.map((tt: any, idx: number) => {
                      const pct = tt.quantityCap > 0 ? Math.min(100, Math.round(((tt.reserved ?? 0) / tt.quantityCap) * 100)) : 0;
                      const barColors = ['bg-violet-600', 'bg-amber-400', 'bg-orange-400', 'bg-emerald-500'];
                      return (
                        <div key={tt.id}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-medium text-slate-700 truncate">{tt.name}</span>
                            <span className="font-semibold tabular-nums text-slate-500">{pct}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Hourly Gate Entry Velocity & Channel Split */}
            {analytics && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-800">Hourly Gate Check-Ins</h3>
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Waitlist: {analytics.waitlistCount}
                    </span>
                  </div>
                  {analytics.hourlyEntries.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      No synced gate entries yet — hourly rush chart will populate as attendees check in.
                    </p>
                  ) : (
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.hourlyEntries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                          <XAxis dataKey="hour" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                          <Tooltip contentStyle={chartTooltipStyle} />
                          <Bar dataKey="count" fill="#10B981" radius={[6, 6, 6, 6]} barSize={24} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
                  <h3 className="text-sm font-bold text-slate-800">Sales Channels (Online vs Box Office)</h3>
                  <div className="space-y-2 text-xs">
                    {Object.entries(analytics.paymentBreakdown).length === 0 ? (
                      <p className="text-slate-400">No confirmed sales yet.</p>
                    ) : (
                      Object.entries(analytics.paymentBreakdown).map(([method, stats]) => (
                        <div
                          key={method}
                          className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <span className="font-semibold uppercase text-slate-700">{method.replace('_', ' ')}</span>
                          <span className="tabular-nums font-bold text-slate-900">
                            {stats.tickets} tkt · ₹{stats.revenue}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Row 3: Recent Transactions */}
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-bold text-slate-800">
                    {groupByBuyer ? `Buyers (${groupedBuyers.length})` : `Recent Transactions (${rowsToShow.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setGroupByBuyer((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      groupByBuyer
                        ? 'border-violet-600 bg-violet-50 text-violet-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {groupByBuyer ? 'Grouped: By Buyer' : 'Group by Buyer'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', `All (${reconciliation.rows.length})`],
                      ['flagged', `Flags (${reconciliation.flaggedRows.length})`],
                      ['refund_requested', `Requests (${reconciliation.summary.refundRequests ?? 0})`],
                      ['refunded', `Refunds (${reconciliation.summary.refunded})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        filter === key
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {groupByBuyer ? (
                <div className="divide-y divide-slate-100">
                  {visibleBuyers.length === 0 && (
                    <div className="p-6 text-center text-sm text-slate-500">No matching buyers.</div>
                  )}
                  {visibleBuyers.map((buyer) => {
                    const isExpanded = expandedBuyer === buyer.key;
                    return (
                      <div key={buyer.key} className="p-4">
                        <button
                          type="button"
                          onClick={() => setExpandedBuyer(isExpanded ? null : buyer.key)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{buyer.buyerName}</div>
                            <div className="text-xs text-slate-500 break-all">{buyer.buyerContact}</div>
                          </div>
                          <div className="flex items-center gap-3 text-xs">
                            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 font-semibold text-violet-700 tabular-nums">
                              {buyer.totalQty} ticket{buyer.totalQty !== 1 ? 's' : ''} · {buyer.orders.length} order{buyer.orders.length !== 1 ? 's' : ''}
                            </span>
                            <span className="font-bold tabular-nums text-slate-900">₹{buyer.totalAmount}</span>
                            <span className="text-slate-400">{isExpanded ? '▲' : '▼'}</span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                            {buyer.orders.map((ord) => (
                              <div
                                key={ord.bookingId}
                                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2 last:border-0 last:pb-0 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-slate-800">{ord.ticketTypeName}</span>{' '}
                                  <span className="text-slate-500">× {ord.quantity ?? 1}</span>
                                  <div className="text-[11px] text-slate-400">
                                    {new Date(ord.createdAt).toLocaleString()} · {ord.bookingStatus}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold tabular-nums text-slate-900">₹{ord.expectedAmount}</span>
                                  {(['confirmed', 'refund_requested'].includes(ord.bookingStatus) ||
                                    ord.classification === 'unmatched_payment') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRefundTarget(ord);
                                        setRefundReasonInput(ord.refundReason || '');
                                      }}
                                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                                    >
                                      {ord.bookingStatus === 'refund_requested' ? 'Approve' : 'Refund'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Mobile Card View */}
                  <div className="divide-y divide-slate-100 md:hidden">
                {visibleRows.length === 0 && (
                  <div className="p-6 text-center text-sm text-slate-500">No matching transactions.</div>
                )}
                {visibleRows.map((row: any) => (
                  <div key={row.bookingId} className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{row.buyerName}</div>
                        <div className="text-xs text-slate-500 break-all">{row.buyerContact}</div>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {row.bookingStatus}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>{row.ticketTypeName} · Qty {row.quantity ?? 1}</span>
                      <span className="font-bold tabular-nums text-slate-900">₹{row.expectedAmount}</span>
                    </div>
                    {(['confirmed', 'refund_requested'].includes(row.bookingStatus) ||
                      row.classification === 'unmatched_payment') && (
                      <div className="pt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTarget(row);
                            setRefundReasonInput(row.refundReason || '');
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          {row.bookingStatus === 'refund_requested' ? 'Approve Refund' : 'Refund'}
                        </button>
                        {row.bookingStatus === 'refund_requested' && (
                          <button
                            type="button"
                            onClick={() => handleRejectRefund(row)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Buyer</th>
                      <th className="px-4 py-3">Tier</th>
                      <th className="px-4 py-3">Qty</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                          No matching transactions.
                        </td>
                      </tr>
                    )}
                    {visibleRows.map((row: any) => {
                      const isFlag = ['unmatched_payment', 'unmatched_booking', 'amount_mismatch'].includes(
                        row.classification,
                      );
                      return (
                        <tr key={row.bookingId} className="hover:bg-slate-50/80 transition">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{row.buyerName}</div>
                            <div className="text-slate-500">{row.buyerContact}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{row.ticketTypeName}</td>
                          <td className="px-4 py-3 tabular-nums font-medium text-slate-800">{row.quantity ?? 1}</td>
                          <td className="px-4 py-3 tabular-nums font-semibold text-slate-900">₹{row.expectedAmount}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                isFlag
                                  ? 'bg-rose-50 text-rose-600'
                                  : row.bookingStatus === 'confirmed'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : row.bookingStatus === 'refund_requested'
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {row.classification === 'unmatched_payment'
                                ? 'Late Payment — Refund Needed'
                                : formatBookingStatus(row.classification)}
                            </span>
                          </td>
                          <td className={`px-4 py-3 ${isFlag ? 'text-rose-600' : 'text-slate-500'}`}>
                            {row.reason}{row.refundReason ? ` — "${row.refundReason}"` : ''}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {(['confirmed', 'refund_requested'].includes(row.bookingStatus) ||
                              row.classification === 'unmatched_payment') && (
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRefundTarget(row);
                                    setRefundReasonInput(row.refundReason || '');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-rose-600 hover:bg-rose-50"
                                >
                                  <RotateCcw size={11} /> {row.bookingStatus === 'refund_requested' ? 'Approve' : 'Refund'}
                                </button>
                                {row.bookingStatus === 'refund_requested' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRejectRefund(row)}
                                    className="rounded-lg border border-slate-200 px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
                </>
              )}

              {(groupByBuyer ? groupedBuyers.length : rowsToShow.length) > 3 && (
                <div className="border-t border-slate-100 px-4 py-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllTx((v) => !v)}
                    className="rounded-lg bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {showAllTx
                      ? 'Show Less (Top 3)'
                      : `See More (${(groupByBuyer ? groupedBuyers.length : rowsToShow.length) - 3} more)`}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'tiers' && reconciliation?.event ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Ticket Tiers — {reconciliation.event.title}</h3>
                  <p className="text-xs text-slate-500">Edit prices, caps, or max tickets per user anytime.</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setTierModal({ mode: 'add', name: '', price: '0', quantityCap: '100', maxPerUser: '10' })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Plus size={14} /> Add New Tier
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {reconciliation.event.ticketTypes.map((tt: any) => (
                  <div
                    key={tt.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{tt.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {Number(tt.price) === 0 ? 'FREE' : `₹${tt.price}`} · {tt.remaining ?? tt.quantityCap} left of {tt.quantityCap} · Max {tt.maxPerUser ?? 10}/user
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setTierModal({
                            mode: 'edit',
                            id: tt.id,
                            name: tt.name,
                            price: String(Number(tt.price)),
                            quantityCap: String(tt.quantityCap),
                            maxPerUser: String(tt.maxPerUser ?? 10),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTier(tt)}
                        className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        title="Remove tier"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Promo & Campus Ambassador Codes */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Promo &amp; Ambassador Codes</h3>
                <p className="text-xs text-slate-500">
                  Create discount codes for early birds, clubs, or campus ambassadors and track redemptions.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selectedEventId || !promoCodeInput.trim()) return;
                  setPromoSaving(true);
                  try {
                    const res = await api.createEventPromo(selectedEventId, {
                      code: promoCodeInput.trim().toUpperCase(),
                      discountType: promoType,
                      discountValue: Math.max(1, Number(promoValue || 1)),
                      maxUses: promoMaxUses.trim() ? Math.max(1, Number(promoMaxUses)) : null,
                      ambassadorName: promoAmbassador.trim() || undefined,
                    });
                    setPromos((prev) => [res.promo, ...prev]);
                    setPromoCodeInput('');
                    setPromoAmbassador('');
                    toast.success(`Created promo ${res.promo.code}`);
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to create promo code');
                  } finally {
                    setPromoSaving(false);
                  }
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end"
              >
                <label>
                  Code
                  <input
                    className={`mt-1 font-mono uppercase ${lightInputCls}`}
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    placeholder="EARLY20"
                    required
                  />
                </label>
                <label>
                  Type
                  <select
                    className={`mt-1 ${lightInputCls}`}
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'percent' | 'flat')}
                  >
                    <option value="percent">% Off</option>
                    <option value="flat">₹ Flat Off</option>
                  </select>
                </label>
                <label>
                  Discount ({promoType === 'percent' ? '%' : '₹'})
                  <input
                    className={`mt-1 tabular-nums ${lightInputCls}`}
                    type="text"
                    inputMode="numeric"
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1'))}
                    onBlur={() => {
                      if (promoValue === '' || promoValue === '0') setPromoValue('1');
                    }}
                    required
                  />
                </label>
                <label>
                  Max Uses (opt)
                  <input
                    className={`mt-1 tabular-nums ${lightInputCls}`}
                    type="text"
                    inputMode="numeric"
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1'))}
                    placeholder="50"
                  />
                </label>
                <label>
                  Ambassador (opt)
                  <input
                    className={`mt-1 ${lightInputCls}`}
                    value={promoAmbassador}
                    onChange={(e) => setPromoAmbassador(e.target.value)}
                    placeholder="Rohan / IEEE Club"
                  />
                </label>
                <div className="sm:col-span-5 flex justify-end">
                  <button
                    type="submit"
                    disabled={promoSaving || !promoCodeInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    <Plus size={14} /> {promoSaving ? 'Creating...' : 'Create Promo Code'}
                  </button>
                </div>
              </form>

              {promos.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-2">
                  {promos.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-violet-700">{p.code}</span>
                          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {p.discountType === 'percent' ? `${p.discountValue}% off` : `₹${p.discountValue} off`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Used: {p.usedCount}
                          {p.maxUses ? ` / ${p.maxUses}` : ' (unlimited)'}
                          {p.ambassadorName ? ` · ${p.ambassadorName}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.togglePromo(p.id);
                            setPromos((prev) => prev.map((x) => (x.id === p.id ? res.promo : x)));
                          } catch (err: any) {
                            toast.error(err.message || 'Failed to toggle promo');
                          }
                        }}
                        className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          p.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {p.isActive ? 'Active' : 'Paused'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeTab === 'team' ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Gate Volunteers</h3>
                <p className="text-xs text-slate-500">Volunteers can scan tickets on /gate without viewing revenue data.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/auth`);
                  toast.success('Volunteer login link copied!');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Copy size={13} /> Copy Gate Login Link
              </button>
            </div>
            {(liveStats?.gateBreakdown?.length || analytics?.gateBreakdown?.length) ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Live Gate Scans:
                </span>
                {(liveStats?.gateBreakdown || analytics?.gateBreakdown || []).map((g) => (
                  <span
                    key={g.gateLabel}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums"
                  >
                    {g.gateLabel}: {g.count}
                  </span>
                ))}
              </div>
            ) : null}
            <form onSubmit={handleCreateVolunteer} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
              <label className="!text-slate-600">
                Name
                <input className={`mt-1 ${lightInputCls}`} value={volName} onChange={(e) => setVolName(e.target.value)} required placeholder="Volunteer Name" />
              </label>
              <label className="!text-slate-600">
                Email
                <input className={`mt-1 ${lightInputCls}`} type="email" value={volEmail} onChange={(e) => setVolEmail(e.target.value)} required placeholder="gate1@college.edu" />
              </label>
              <label className="!text-slate-600">
                Password
                <input className={`mt-1 ${lightInputCls}`} type="password" value={volPass} onChange={(e) => setVolPass(e.target.value)} required minLength={6} placeholder="••••••" />
              </label>
              <button
                className="h-[42px] rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500"
                type="submit"
              >
                Add Volunteer
              </button>
            </form>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {volunteers.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{v.name}</div>
                    <div className="text-slate-500 truncate">{v.email}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        {v.admittedCount ?? 0} admitted
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          (v.conflictCount ?? 0) > 0
                            ? 'bg-rose-50 text-rose-600'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {v.conflictCount ?? 0} conflicts
                      </span>
                      <span className="text-slate-400">
                        {v.lastScanAt ? `Last: ${new Date(v.lastScanAt).toLocaleTimeString()}` : 'No scans yet'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveVolunteer(v)}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </main>

      {/* RIGHT RAIL (Collapsible Profile, Events & Alerts — Applify Style) */}
      <AnimatePresence initial={false}>
        {rightOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 300, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-y-0 right-0 z-40 flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-l border-slate-200/80 bg-white p-5 shadow-lg xl:static xl:h-full xl:shadow-none"
          >
            <div className="flex items-center justify-between xl:hidden">
              <span className="text-xs font-bold uppercase text-slate-400">Organizer Panel</span>
              <button
                type="button"
                onClick={() => setRightOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            {/* Organizer Profile Card */}
            <div className="flex flex-col items-center text-center pt-1">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-orange-400 text-xl font-extrabold text-white shadow-md">
                {avatarInitial}
              </div>
              <div className="mt-3 max-w-full truncate font-bold text-slate-900" title={displayName}>
                {displayName}
              </div>
              <div className="max-w-full truncate text-xs text-slate-500" title={user?.email || ''}>
                {user?.email}
              </div>
            </div>

            {/* Events Posted (Applify Coral + Violet Cards with Toggle) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">Your Events</h3>
                <Link
                  to="/events/new"
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Plus size={12} /> Add
                </Link>
              </div>

              {events.map((ev) => {
                const isLive = ev.status === 'live';
                const isSelected = selectedEventId === ev.id;
                return (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedEventId(ev.id)}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                      isLive
                        ? 'border-violet-500/40 bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                        : 'border-slate-300 bg-slate-100 text-slate-800'
                    } ${isSelected ? 'ring-2 ring-offset-2 ring-cyan-400' : 'opacity-90 hover:opacity-100'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              isLive ? 'bg-emerald-400/25 text-emerald-100' : 'bg-amber-200 text-amber-900'
                            }`}
                          >
                            {isLive ? 'Live' : 'Paused'}
                          </span>
                          <span className={`text-[11px] truncate ${isLive ? 'text-white/80' : 'text-slate-500'}`}>
                            {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        </div>
                        <div className="font-bold text-sm truncate">{ev.title}</div>
                        <div className={`text-[11px] truncate ${isLive ? 'text-white/80' : 'text-slate-500'}`}>
                          {ev.venue}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleEventStatus(ev.id, ev.status);
                        }}
                        className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
                          isLive ? 'bg-white/30 justify-end' : 'bg-black/25 justify-start'
                        }`}
                        title={isLive ? 'Live — click to pause' : 'Paused — click to resume'}
                      >
                        <span className="h-4 w-4 rounded-full bg-white shadow" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {reconciliation?.event && (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}/e/${reconciliation.event.slug}`;
                      await navigator.clipboard.writeText(url);
                      toast.success('Event link copied!');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Copy size={12} /> Copy Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/e/${reconciliation.event.slug}`;
                      downloadEventPosterPng({
                        eventTitle: reconciliation.event.title,
                        venue: reconciliation.event.venue,
                        eventDate: reconciliation.event.eventDate,
                        shareUrl: url,
                        slug: reconciliation.event.slug,
                      }).then(() => toast.success('QR Poster downloaded!'));
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <QrCode size={12} /> Poster
                  </button>
                  <Link
                    to={`/e/${reconciliation.event.slug}`}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                    title="Open public page"
                  >
                    <ExternalLink size={13} />
                  </Link>
                </div>
              )}
              {reconciliation?.event && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const { istDate, istTime } = toIstDateAndTime(reconciliation.event.eventDate);
                      setEditDateError('');
                      setEditEventModal({
                        id: reconciliation.event.id,
                        title: reconciliation.event.title || '',
                        venue: reconciliation.event.venue || '',
                        description: reconciliation.event.description || '',
                        bannerUrl: reconciliation.event.bannerUrl || '',
                        eventDate: istDate,
                        eventTime: istTime,
                        originalIso: reconciliation.event.eventDate,
                      });
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil size={12} /> Edit Event / Date
                  </button>
                  <button
                    type="button"
                    onClick={() => setBroadcastModal({ subject: '', message: '' })}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    Message All Attendees
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteEventTarget(reconciliation.event)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 size={12} /> Delete Event
                  </button>
                </div>
              )}
            </div>

            {/* Reminders / Alerts Feed (Applify Style) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">Alerts</h3>
                <Bell size={15} className="text-slate-400" />
              </div>

              <div className="space-y-2.5 text-xs">
                {(reconciliation?.summary?.refundRequests ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('overview');
                      setFilter('refund_requested');
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl bg-amber-50 p-3 text-left hover:bg-amber-100/70"
                  >
                    <RotateCcw size={15} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        {reconciliation.summary.refundRequests} Refund Request(s)
                      </div>
                      <div className="text-amber-700">Click to review & approve</div>
                    </div>
                  </button>
                )}

                {(reconciliation?.flaggedRows?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('overview');
                      setFilter('flagged');
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl bg-rose-50 p-3 text-left hover:bg-rose-100/70"
                  >
                    <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        {reconciliation.flaggedRows.length} Flagged Mismatch(es)
                      </div>
                      <div className="text-rose-700">Click to inspect</div>
                    </div>
                  </button>
                )}

                <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <IndianRupeeIcon />
                  <div>
                    <div className="font-semibold text-slate-900">Daily Settlement</div>
                    <div className="text-slate-500">
                      Settled: ₹{settlement?.settledToday ?? 0} · Pending: ₹{settlement?.pendingSettlement ?? 0}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Modals (Tier, Refund, Logout) */}
      <AnimatePresence>
        {tierModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setTierModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between mb-4">
                <h3 className="text-base font-bold">
                  {tierModal.mode === 'add' ? 'Add New Ticket Tier' : 'Edit Ticket Tier'}
                </h3>
                <button type="button" onClick={() => setTierModal(null)} className="text-slate-400 hover:text-slate-700">
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSaveTier} className="space-y-3">
                <label className="!text-slate-600">
                  Tier Name
                  <input className={`mt-1 ${lightInputCls}`} value={tierModal.name} onChange={(e) => setTierModal({ ...tierModal, name: e.target.value })} required />
                </label>
                <label className="!text-slate-600">
                  Price (₹)
                  <input
                    className={`mt-1 tabular-nums ${lightInputCls}`}
                    type="text"
                    inputMode="numeric"
                    value={tierModal.price}
                    onChange={(e) => setTierModal({ ...tierModal, price: e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1') })}
                    onBlur={() => { if (tierModal.price === '') setTierModal({ ...tierModal, price: '0' }); }}
                    required
                  />
                </label>
                <label className="!text-slate-600">
                  Quantity Cap
                  <input
                    className={`mt-1 tabular-nums ${lightInputCls}`}
                    type="text"
                    inputMode="numeric"
                    value={tierModal.quantityCap}
                    onChange={(e) => setTierModal({ ...tierModal, quantityCap: e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1') })}
                    onBlur={() => { if (tierModal.quantityCap === '' || tierModal.quantityCap === '0') setTierModal({ ...tierModal, quantityCap: '1' }); }}
                    required
                  />
                </label>
                <label className="!text-slate-600">
                  Max Tickets / User (1–50)
                  <input
                    className={`mt-1 tabular-nums ${lightInputCls}`}
                    type="text"
                    inputMode="numeric"
                    value={tierModal.maxPerUser}
                    onChange={(e) => setTierModal({ ...tierModal, maxPerUser: e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1') })}
                    onBlur={() => { if (tierModal.maxPerUser === '' || tierModal.maxPerUser === '0') setTierModal({ ...tierModal, maxPerUser: '1' }); }}
                    required
                  />
                </label>
                <div className="pt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setTierModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    Cancel
                  </button>
                  <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
                    Save
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {refundTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setRefundTarget(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between">
                <h3 className="text-base font-bold">Confirm Refund</h3>
                <button type="button" onClick={() => setRefundTarget(null)} className="text-slate-400 hover:text-slate-700">
                  <X size={16} />
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Refund <span className="font-semibold text-slate-900">{refundTarget.buyerName}</span> (₹{refundTarget.expectedAmount})?
              </p>
              <label className="mt-3 !text-slate-600">
                Refund Reason (required for audit)
                <input
                  className={`mt-1 ${lightInputCls}`}
                  value={refundReasonInput}
                  onChange={(e) => setRefundReasonInput(e.target.value)}
                  placeholder="e.g. Attendee requested"
                  required
                />
              </label>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setRefundTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="button" onClick={handleConfirmRefund} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500">
                  Confirm Refund
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {deleteEventTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => !deletingEvent && setDeleteEventTarget(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between">
                <h3 className="text-base font-bold text-rose-700">Delete Event?</h3>
                <button
                  type="button"
                  onClick={() => !deletingEvent && setDeleteEventTarget(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                This will permanently delete{' '}
                <span className="font-semibold text-slate-900">{deleteEventTarget.title}</span>, including its ticket tiers, promo codes, waitlist, bookings, payment records, and check-ins.
              </p>
              {deleteEventTarget.status === 'live' && (reconciliation?.summary?.totalRows ?? 0) > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  This event is currently live with bookings. Pause sales first using the event toggle before deleting it.
                </div>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingEvent}
                  onClick={() => setDeleteEventTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingEvent}
                  onClick={handleDeleteEvent}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {deletingEvent ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {logoutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setLogoutOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <h3 className="text-base font-bold">Sign out?</h3>
              <p className="mt-2 text-sm text-slate-600">
                Sign out of{' '}
                <span
                  title={user?.email || ''}
                  className="inline-block max-w-full align-bottom truncate font-medium text-slate-900"
                >
                  {user?.email}
                </span>
                ?
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setLogoutOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAuth();
                    setLogoutOpen(false);
                    toast.success('Signed out');
                    navigate('/auth');
                  }}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Broadcast Email Modal */}
      <AnimatePresence>
        {broadcastModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setBroadcastModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold">Message Confirmed Attendees</h3>
                  <p className="text-xs text-slate-500">
                    Queues an email announcement to all confirmed email buyers for {reconciliation?.event?.title}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBroadcastModal(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selectedEventId || !broadcastModal) return;
                  setBroadcastSending(true);
                  try {
                    const res = await api.broadcastEventEmail(selectedEventId, broadcastModal);
                    toast.success(`Announcement queued for ${res.queuedCount} attendee(s)!`);
                    setBroadcastModal(null);
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to send announcement');
                  } finally {
                    setBroadcastSending(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() =>
                      setBroadcastModal({
                        subject: `Thank you for attending ${reconciliation?.event?.title || 'our event'}!`,
                        message:
                          'Thank you for being part of the event! We would love your quick feedback and hope to see you at our next edition.',
                      })
                    }
                    className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    Use Post-Event Thank You Template
                  </button>
                </div>
                <label className="!text-slate-600">
                  Subject
                  <input
                    className={`mt-1 ${lightInputCls}`}
                    value={broadcastModal.subject}
                    onChange={(e) => setBroadcastModal({ ...broadcastModal, subject: e.target.value })}
                    placeholder="Gate opens at 5:30 PM — bring College ID"
                    required
                    minLength={3}
                  />
                </label>
                <label className="!text-slate-600">
                  Message
                  <textarea
                    className={`mt-1 min-h-[110px] ${lightInputCls}`}
                    value={broadcastModal.message}
                    onChange={(e) => setBroadcastModal({ ...broadcastModal, message: e.target.value })}
                    placeholder="Hi everyone, entry starts at 5:30 PM from Main Gate..."
                    required
                    minLength={5}
                  />
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBroadcastModal(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={broadcastSending}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {broadcastSending ? 'Sending...' : 'Send Announcement'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Event / Banner Modal */}
      <AnimatePresence>
        {editEventModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => setEditEventModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between mb-4">
                <h3 className="text-base font-bold">Edit Event &amp; Poster Banner</h3>
                <button
                  type="button"
                  onClick={() => setEditEventModal(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editEventModal) return;
                  const newIso = new Date(`${editEventModal.eventDate}T${editEventModal.eventTime || '18:00'}:00+05:30`).toISOString();
                  if (Number.isNaN(new Date(newIso).getTime()) || new Date(newIso).getTime() <= Date.now()) {
                    setEditDateError('Event date & time must be in the future.');
                    toast.error('Event date & time must be in the future.');
                    return;
                  }
                  setEditDateError('');
                  setEditEventSaving(true);
                  try {
                    await api.updateEvent(editEventModal.id, {
                      title: editEventModal.title,
                      venue: editEventModal.venue,
                      description: editEventModal.description.trim() || null,
                      bannerUrl: editEventModal.bannerUrl.trim() || null,
                      eventDate: newIso,
                    });
                    toast.success('Event details & date updated!');
                    setEditEventModal(null);
                    await Promise.all([loadEvents(), loadEventDetails(selectedEventId)]);
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to update event');
                  } finally {
                    setEditEventSaving(false);
                  }
                }}
                className="space-y-3"
              >
                <label className="!text-slate-600">
                  Event Title
                  <input
                    className={`mt-1 ${lightInputCls}`}
                    value={editEventModal.title}
                    onChange={(e) => setEditEventModal({ ...editEventModal, title: e.target.value })}
                    required
                    minLength={2}
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="!text-slate-600">
                    Event Date (IST)
                    <input
                      type="date"
                      className={`mt-1 ${lightInputCls}`}
                      value={editEventModal.eventDate}
                      onChange={(e) => {
                        setEditDateError('');
                        setEditEventModal({ ...editEventModal, eventDate: e.target.value });
                      }}
                      required
                    />
                  </label>
                  <label className="!text-slate-600">
                    Start Time (IST)
                    <input
                      type="time"
                      className={`mt-1 ${lightInputCls}`}
                      value={editEventModal.eventTime}
                      onChange={(e) => {
                        setEditDateError('');
                        setEditEventModal({ ...editEventModal, eventTime: e.target.value });
                      }}
                      required
                    />
                  </label>
                </div>
                {editDateError && <p className="text-xs font-medium text-rose-600">{editDateError}</p>}
                {(reconciliation?.summary?.totalRows ?? 0) > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {reconciliation.summary.totalRows} booking(s) already exist. Existing QR passes stay valid, but remember to notify attendees if you change the date or time.
                  </div>
                )}
                <label className="!text-slate-600">
                  Venue
                  <input
                    className={`mt-1 ${lightInputCls}`}
                    value={editEventModal.venue}
                    onChange={(e) => setEditEventModal({ ...editEventModal, venue: e.target.value })}
                    required
                    minLength={2}
                  />
                </label>
                <label className="!text-slate-600">
                  Banner / Poster Image URL (Optional)
                  <input
                    type="url"
                    className={`mt-1 ${lightInputCls}`}
                    value={editEventModal.bannerUrl}
                    onChange={(e) => setEditEventModal({ ...editEventModal, bannerUrl: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                  />
                </label>
                {editEventModal.bannerUrl.trim() && (
                  <img
                    src={editEventModal.bannerUrl}
                    alt="Banner preview"
                    className="h-28 w-full rounded-xl object-cover border border-slate-200"
                  />
                )}
                <label className="!text-slate-600">
                  Description (Optional)
                  <textarea
                    className={`mt-1 min-h-[80px] ${lightInputCls}`}
                    value={editEventModal.description}
                    onChange={(e) => setEditEventModal({ ...editEventModal, description: e.target.value })}
                  />
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditEventModal(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editEventSaving}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {editEventSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile & Settings Modal */}
      <AnimatePresence>
        {profileModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4 backdrop-blur-sm"
            onClick={() => !profileSaving && setProfileModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            >
              <div className="flex items-start justify-between mb-4">
                <h3 className="text-base font-bold">Profile &amp; Settings</h3>
                <button
                  type="button"
                  onClick={() => !profileSaving && setProfileModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setProfileSaving(true);
                  try {
                    const res = await api.updateProfile({
                      name: profileName.trim(),
                      ...(user?.role === 'owner' && profileOrg.trim()
                        ? { organizationName: profileOrg.trim() }
                        : {}),
                    });
                    setStoredUser(res.user);
                    toast.success('Profile updated');
                    setProfileModalOpen(false);
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to update profile');
                  } finally {
                    setProfileSaving(false);
                  }
                }}
                className="space-y-3"
              >
                <label className="!text-slate-600">
                  Display Name
                  <input
                    className={`mt-1 ${lightInputCls}`}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Your name"
                  />
                </label>
                {user?.role === 'owner' && (
                  <label className="!text-slate-600">
                    Organisation Name
                    <input
                      className={`mt-1 ${lightInputCls}`}
                      value={profileOrg}
                      onChange={(e) => setProfileOrg(e.target.value)}
                      minLength={2}
                      maxLength={120}
                      placeholder="College society / club name"
                    />
                  </label>
                )}
                <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  Email: <span className="font-medium text-slate-700">{user?.email}</span>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={profileSaving}
                    onClick={() => setProfileModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {profileSaving ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function IndianRupeeIcon() {
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 text-xs font-bold">
      ₹
    </div>
  );
}
