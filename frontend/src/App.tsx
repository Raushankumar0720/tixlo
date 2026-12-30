import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './routes/LandingPage';
import { API_BASE, getStoredUser } from './services/api';
import { ThemeProvider, useTheme } from './utils/theme';

const AuthPage = lazy(() =>
  import('./routes/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const EventCreatePage = lazy(() =>
  import('./routes/EventCreatePage').then((m) => ({ default: m.EventCreatePage })),
);
const TicketPurchasePage = lazy(() =>
  import('./routes/TicketPurchasePage').then((m) => ({ default: m.TicketPurchasePage })),
);
const LookupPage = lazy(() =>
  import('./routes/LookupPage').then((m) => ({ default: m.LookupPage })),
);
const PricingPage = lazy(() =>
  import('./routes/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('./routes/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const TermsPage = lazy(() =>
  import('./routes/LegalPages').then((m) => ({ default: m.TermsPage })),
);
const RefundPolicyPage = lazy(() =>
  import('./routes/LegalPages').then((m) => ({ default: m.RefundPolicyPage })),
);
const ContactPage = lazy(() =>
  import('./routes/LegalPages').then((m) => ({ default: m.ContactPage })),
);
const NotFoundPage = lazy(() =>
  import('./routes/LegalPages').then((m) => ({ default: m.NotFoundPage })),
);
const DashboardPage = lazy(() =>
  import('./routes/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const CheckInPage = lazy(() =>
  import('./routes/CheckInPage').then((m) => ({ default: m.CheckInPage })),
);

function ProtectedRoute({
  roles,
  children,
}: {
  roles: Array<'owner' | 'volunteer'>;
  children: JSX.Element;
}) {
  const user = getStoredUser();
  if (!user) return <Navigate to="/auth" replace />;
  if (!roles.includes(user.role)) {
    return <Navigate to={user.role === 'volunteer' ? '/gate' : '/dashboard'} replace />;
  }
  return children;
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6 animate-pulse">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 space-y-3 shadow-sm">
        <div className="h-4 w-28 rounded-full bg-slate-200" />
        <div className="h-7 w-64 rounded-lg bg-slate-200" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3 shadow-sm">
            <div className="h-4 w-20 rounded-full bg-slate-200" />
            <div className="h-5 w-40 rounded bg-slate-200" />
            <div className="h-3.5 w-32 rounded bg-slate-100" />
            <div className="h-3.5 w-24 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Tixlo — Event Ticketing & Offline Gate',
  '/pricing': 'Pricing — Tixlo',
  '/auth': 'Sign in — Tixlo',
  '/lookup': 'Find Ticket — Tixlo',
  '/dashboard': 'Dashboard — Tixlo',
  '/gate': 'Gate Scanner — Tixlo',
  '/events/new': 'Create Event — Tixlo',
  '/contact': 'Contact — Tixlo',
  '/privacy-policy': 'Privacy Policy — Tixlo',
  '/terms': 'Terms — Tixlo',
  '/refund-policy': 'Refund Policy — Tixlo',
};

function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/e/')) return; // Dynamic event title handled by TicketPurchasePage
    document.title = ROUTE_TITLES[pathname] || 'Tixlo — Event Ticketing & Offline Gate';
  }, [pathname]);
  return null;
}

function AppShell() {
  const { pathname } = useLocation();
  const hideTopNav = pathname.startsWith('/dashboard');

  return (
    <div className="min-h-screen flex flex-col">
      {!hideTopNav && <Navbar />}
      <div className="flex-1">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/refund-policy" element={<RefundPolicyPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute roles={['owner']}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events/new"
              element={
                <ProtectedRoute roles={['owner']}>
                  <EventCreatePage />
                </ProtectedRoute>
              }
            />
            <Route path="/e/:slug" element={<TicketPurchasePage />} />
            <Route path="/lookup" element={<LookupPage />} />
            <Route
              path="/gate"
              element={
                <ProtectedRoute roles={['owner', 'volunteer']}>
                  <CheckInPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
      {!hideTopNav && <Footer />}
    </div>
  );
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster richColors position="top-right" theme={resolvedTheme} />;
}

export function App() {
  useEffect(() => {
    // Wake Render free-tier backend early in the background without blocking UI
    fetch(`${API_BASE}/health`).catch(() => {});
  }, []);

  return (
    <ThemeProvider>
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        <ThemedToaster />
        <AppShell />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
