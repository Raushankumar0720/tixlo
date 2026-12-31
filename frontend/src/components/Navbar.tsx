import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, PlusCircle, ShieldCheck, UserCog, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { TixloLogo } from './TixloLogo';
import { ProfileSettingsModal } from './ProfileSettingsModal';
import { clearAuth, getStoredUser } from '../services/api';
import { getAvatarInitial, getDisplayName } from '../utils/format';

const prefetched = new Set<string>();
function prefetchRoute(path: string) {
  if (prefetched.has(path)) return;
  prefetched.add(path);
  if (path === '/dashboard') import('../routes/DashboardPage');
  else if (path === '/gate') import('../routes/CheckInPage');
  else if (path === '/events/new') import('../routes/EventCreatePage');
  else if (path === '/lookup') import('../routes/LookupPage');
  else if (path === '/pricing') import('../routes/PricingPage');
  else if (path === '/auth') import('../routes/AuthPage');
}

export function Navbar() {
  const [user, setUser] = useState(() => getStoredUser());
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncUser = () => setUser(getStoredUser());
    window.addEventListener('tixlo:user-updated', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('tixlo:user-updated', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  const openProfileModal = () => {
    setAccountOpen(false);
    setMobileOpen(false);
    setProfileOpen(true);
  };

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!confirmOpen && !accountOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmOpen(false);
        setAccountOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    if (accountOpen) document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [confirmOpen, accountOpen]);

  const handleConfirmLogout = () => {
    clearAuth();
    setConfirmOpen(false);
    toast.success('Logged out');
    navigate('/auth');
  };

  const handleEventsClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileOpen(false);
    if (pathname === '/') {
      e.preventDefault();
      document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isMarketingPage = ['/', '/pricing', '/contact', '/privacy-policy', '/terms', '/refund-policy'].includes(pathname);
  const isEventsActive = pathname === '/' && hash === '#events';

  const navLinkClass = (active: boolean, mobile = false) =>
    `tixlo-nav-link inline-flex items-center rounded-full px-3 text-[14px] font-medium whitespace-nowrap ${
      mobile ? 'w-full min-h-[44px] py-2.5' : 'h-9 py-1.5'
    } ${active ? 'is-active font-semibold' : ''}`;

  const avatarInitial = getAvatarInitial(user);
  const displayName = getDisplayName(user);

  if (isMarketingPage) {
    return (
      <>
        <header className="sticky top-0 z-30 px-4 pt-3 pb-2 bg-bg">
          <nav className="tixlo-floating-nav mx-auto flex h-14 max-w-[1140px] items-center justify-between gap-4 px-4 sm:px-5">
            <Link to="/" className="flex shrink-0 items-center">
              <TixloLogo size="sm" />
            </Link>

            <div className="hidden md:flex items-center gap-1">
              <Link to="/#events" className={navLinkClass(isEventsActive)} onClick={handleEventsClick}>
                Events
              </Link>
              <Link
                to="/pricing"
                className={navLinkClass(pathname === '/pricing')}
                onMouseEnter={() => prefetchRoute('/pricing')}
                onFocus={() => prefetchRoute('/pricing')}
              >
                Pricing
              </Link>
              <Link
                to="/lookup"
                className={navLinkClass(pathname === '/lookup')}
                onMouseEnter={() => prefetchRoute('/lookup')}
                onFocus={() => prefetchRoute('/lookup')}
              >
                Find Ticket
              </Link>
            </div>

            <div className="hidden md:flex shrink-0 items-center justify-end gap-2 min-w-[140px]">
              {user && user.role === 'owner' ? (
                <Link
                  to="/dashboard"
                  className="btn-secondary !h-9 !py-0 !px-3.5 text-[13px] whitespace-nowrap"
                >
                  Dashboard
                </Link>
              ) : null}
              <Link
                to={user?.role === 'volunteer' ? '/gate' : user ? '/events/new' : '/auth?next=/events/new'}
                className="btn-primary !h-9 !py-0 !px-4 text-[13px] whitespace-nowrap"
              >
                {user?.role === 'volunteer' ? 'Gate Scanner' : 'Create event'}
              </Link>
            </div>

            <div className="flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-surface-2 p-2 text-ink"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </nav>

          <AnimatePresence>
            {mobileOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="mx-auto mt-2 max-w-[1140px] overflow-hidden rounded-[20px] border border-line bg-surface md:hidden"
              >
                <div className="space-y-1 p-3">
                  <Link to="/#events" className={navLinkClass(isEventsActive, true)} onClick={handleEventsClick}>
                    Events
                  </Link>
                  <Link to="/pricing" className={navLinkClass(pathname === '/pricing', true)}>
                    Pricing
                  </Link>
                  <Link to="/lookup" className={navLinkClass(pathname === '/lookup', true)}>
                    Find Ticket
                  </Link>
                  <div className="my-2 border-t border-line" />
                  <Link
                    to={user?.role === 'volunteer' ? '/gate' : user ? '/events/new' : '/auth?next=/events/new'}
                    className="btn-primary w-full min-h-[44px] text-[14px]"
                  >
                    {user?.role === 'volunteer' ? 'Gate Scanner' : 'Create your event — free'}
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>
        <ProfileSettingsModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      </>
    );
  }

  return (
    <>
      <nav className="tixlo-navbar sticky top-0 z-30">
        <div className="mx-auto flex h-14 max-w-[1140px] items-center justify-between gap-4 px-4">
          <Link to="/" className="flex shrink-0 items-center">
            <TixloLogo />
          </Link>

          {/* Desktop Center Navigation (clean text links, zero icon clutter) */}
          <div className="hidden md:flex items-center gap-1">
            <Link to="/#events" className={navLinkClass(isEventsActive)} onClick={handleEventsClick}>
              Events
            </Link>
            <Link
              to="/pricing"
              className={navLinkClass(pathname === '/pricing')}
              onMouseEnter={() => prefetchRoute('/pricing')}
              onFocus={() => prefetchRoute('/pricing')}
            >
              Pricing
            </Link>
            <Link
              to="/lookup"
              className={navLinkClass(pathname === '/lookup')}
              onMouseEnter={() => prefetchRoute('/lookup')}
              onFocus={() => prefetchRoute('/lookup')}
            >
              Find Ticket
            </Link>
          </div>

          {/* Desktop Right Actions */}
          <div className="hidden md:flex shrink-0 items-center gap-2">
            {user ? (
              <>
                <Link
                  to={user.role === 'owner' ? '/dashboard' : '/gate'}
                  onMouseEnter={() => prefetchRoute(user.role === 'owner' ? '/dashboard' : '/gate')}
                  onFocus={() => prefetchRoute(user.role === 'owner' ? '/dashboard' : '/gate')}
                  className="btn-secondary !h-9 !py-0 !px-3.5 text-[14px] whitespace-nowrap"
                >
                  {user.role === 'owner' ? 'Dashboard' : 'Gate Scanner'}
                </Link>

                <div ref={accountRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={accountOpen}
                    title={displayName}
                    className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] font-medium text-ink transition hover:border-ink-muted"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-line bg-surface-2 text-[11px] font-mono font-semibold text-ink">
                      {avatarInitial}
                    </span>
                    <span className="hidden lg:inline max-w-[120px] truncate">{displayName}</span>
                    <ChevronDown size={13} className={`shrink-0 text-ink-muted transition ${accountOpen ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {accountOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        role="menu"
                        className="tixlo-surface-menu absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl p-1.5 shadow-xl shadow-black/20"
                      >
                        <div className="border-b border-slate-100 px-2.5 py-2 mb-1">
                          <div className="truncate text-xs font-bold text-slate-900">{displayName}</div>
                          <div className="truncate text-[11px] text-slate-500" title={user.email}>
                            {user.email}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={openProfileModal}
                          className="tixlo-nav-link flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <UserCog size={14} className="text-slate-400" /> Profile &amp; Settings
                        </button>

                        {user.role === 'owner' && (
                          <>
                            <Link
                              to="/dashboard"
                              role="menuitem"
                              onMouseEnter={() => prefetchRoute('/dashboard')}
                              className="tixlo-nav-link flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <LayoutDashboard size={14} className="text-slate-400" /> Dashboard
                            </Link>
                            <Link
                              to="/events/new"
                              role="menuitem"
                              onMouseEnter={() => prefetchRoute('/events/new')}
                              className="tixlo-nav-link flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <PlusCircle size={14} className="text-slate-400" /> New Event
                            </Link>
                          </>
                        )}
                        <Link
                          to="/gate"
                          role="menuitem"
                          onMouseEnter={() => prefetchRoute('/gate')}
                          className="tixlo-nav-link flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <ShieldCheck size={14} className="text-slate-400" /> Gate Scanner
                        </Link>

                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountOpen(false);
                            setConfirmOpen(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                        >
                          <LogOut size={14} /> Logout
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <Link
                to="/auth"
                onMouseEnter={() => prefetchRoute('/auth')}
                onFocus={() => prefetchRoute('/auth')}
                className="btn-secondary !h-9 !py-0 !px-4 text-[14px] whitespace-nowrap"
              >
                Organiser Login
              </Link>
            )}
          </div>

          {/* Mobile Actions */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-50"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer (full parity with desktop + 44px touch targets) */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="tixlo-drawer overflow-hidden md:hidden"
            >
              <div className="space-y-1 px-4 py-3">
                <Link to="/#events" className={navLinkClass(isEventsActive, true)} onClick={handleEventsClick}>
                  Events
                </Link>
                <Link to="/pricing" className={navLinkClass(pathname === '/pricing', true)}>
                  Pricing
                </Link>
                <Link to="/lookup" className={navLinkClass(pathname === '/lookup', true)}>
                  Find Ticket
                </Link>

                <div className="my-2 border-t border-slate-200/70" />

                {user ? (
                  <>
                    {user.role === 'owner' && (
                      <>
                        <Link to="/dashboard" className={navLinkClass(pathname === '/dashboard', true)}>
                          Dashboard
                        </Link>
                        <Link to="/events/new" className={navLinkClass(pathname === '/events/new', true)}>
                          New Event
                        </Link>
                      </>
                    )}
                    <Link to="/gate" className={navLinkClass(pathname === '/gate', true)}>
                      Gate Scanner
                    </Link>
                    <button
                      type="button"
                      onClick={openProfileModal}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 mt-1 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <UserCog size={16} /> Profile &amp; Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        setConfirmOpen(true);
                      }}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 mt-1 text-sm font-semibold text-rose-600 transition hover:bg-rose-100"
                    >
                      <LogOut size={16} /> Logout
                    </button>
                  </>
                ) : (
                  <Link
                    to="/auth"
                    className="flex w-full min-h-[44px] items-center justify-center rounded-xl bg-brand text-brand-ink px-3.5 py-2.5 text-sm font-semibold transition hover:brightness-90"
                  >
                    Organiser Login
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <AnimatePresence>
        {confirmOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
            onClick={() => setConfirmOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="tixlo-surface-menu w-full max-w-sm rounded-2xl p-6 shadow-2xl text-slate-900"
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-dialog-title"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface-2">
                    <LogOut size={18} className="text-brand" />
                  </div>
                  <h3 id="logout-dialog-title" className="text-base font-bold text-slate-900">
                    Sign out?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="mt-3 text-sm text-slate-600">
                You&apos;ll be signed out of{' '}
                <span
                  title={user?.email || ''}
                  className="inline-block max-w-full align-bottom truncate font-semibold text-slate-900"
                >
                  {user?.email}
                </span>
                . You can sign back in anytime.
              </p>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmLogout}
                  className="rounded-xl bg-brand text-brand-ink px-4 py-2 text-sm font-semibold transition hover:brightness-90"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProfileSettingsModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
