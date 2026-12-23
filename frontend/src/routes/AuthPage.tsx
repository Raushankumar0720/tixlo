import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Eye, EyeOff, KeyRound } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { ApiError, api, getStoredUser, setAuth } from '../services/api';
import { FieldErrors, validateLogin, validateRegister } from '../utils/validation';

const ACCOUNT_GUIDES = {
  activity_fund: {
    title: 'College Activity / Cultural Fund Account',
    docs: [
      'Official college bank account letter / passbook copy',
      'Authorization letter signed by Dean / Faculty Advisor',
      'College PAN card & registration certificate',
    ],
  },
  society: {
    title: 'Registered Student Society / Club Account',
    docs: [
      'Society Registration Certificate (under Societies Registration Act)',
      'Society PAN Card & current bank account cancelled cheque',
      'Board resolution authorizing the Fest Treasurer',
    ],
  },
  vendor_route: {
    title: 'Registered Vendor / Partner Route',
    docs: [
      'Vendor GST / Udyam registration certificate',
      'Vendor current account details & PAN',
      'Written MoU with the college fest committee',
    ],
  },
};

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const resetToken = searchParams.get('reset') || '';
  const currentUser = getStoredUser();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [accountType, setAccountType] = useState<'activity_fund' | 'society' | 'vendor_route'>('activity_fund');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotMessage, setForgotMessage] = useState('');
  const [showPayoutGuide, setShowPayoutGuide] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  const handleForgotSubmit = async () => {
    const targetEmail = (forgotEmail || email).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      toast.error('Enter a valid email address first');
      return;
    }
    setForgotSending(true);
    setForgotMessage('');
    try {
      const res = await api.forgotPassword(targetEmail);
      setForgotMessage(res.message);
      toast.success('Check your inbox for the reset link');
    } catch (err: any) {
      toast.error(err.message || 'Could not send reset link');
    } finally {
      setForgotSending(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPassword({ token: resetToken, password: newPassword });
      toast.success(res.message);
      setNewPassword('');
      setConfirmNewPassword('');
      setSearchParams({});
      setMode('login');
    } catch (err: any) {
      toast.error(err.message || 'Could not reset password');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const localErrors =
      mode === 'login'
        ? validateLogin({ email, password })
        : validateRegister({ name, organizationName, email, password });

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, organizationName, accountType });

      setAuth(res.token, {
        ...res.user,
        orgName: res.user?.orgName ?? res.organization?.name ?? null,
      });
      toast.success(mode === 'login' ? `Welcome back, ${res.user.name}` : 'Organizer account created!');
      const requestedNext = searchParams.get('next');
      const safeNext =
        requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//')
          ? requestedNext
          : null;
      navigate(res.user.role === 'volunteer' ? '/gate' : safeNext || '/dashboard');
    } catch (err: any) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      toast.error(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const guide = ACCOUNT_GUIDES[accountType];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-5xl px-4 py-8 space-y-5"
    >
      {currentUser && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-5 py-3.5 text-sm">
          <span className="text-slate-800">
            Signed in as <strong>{currentUser.name}</strong> ({currentUser.email})
          </span>
          <Link
            to={currentUser.role === 'volunteer' ? '/gate' : '/dashboard'}
            className="rounded-xl bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
          >
            {currentUser.role === 'volunteer' ? 'Go to Gate Scanner' : 'Go to Dashboard'}
          </Link>
        </div>
      )}
      <div className="mx-auto max-w-md space-y-4">
        {resetToken ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-sm space-y-4">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Set New Password</h1>
              <p className="mt-1 text-xs text-slate-500">Choose a new password (at least 6 characters) for your organiser account.</p>
            </div>
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <label>
                New Password <span className="text-rose-500">*</span>
                <input
                  className="mt-1"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Enter new password"
                />
              </label>
              <label>
                Confirm New Password <span className="text-rose-500">*</span>
                <input
                  className="mt-1"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Re-enter new password"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:opacity-50"
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="w-full text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                Back to login
              </button>
            </form>
          </div>
        ) : (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-sm">
          <div className="mb-5">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              {mode === 'login' ? 'Organiser Login' : 'Create Organiser Account'}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'login'
                ? 'Manage your events, ticket tiers, and gate check-ins.'
                : 'Start with free events in 60 seconds — add payout details only when you sell paid tickets.'}
            </p>
          </div>

          <div className="mb-5 flex gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              onClick={() => {
                setMode('login');
                setFieldErrors({});
                setShowForgotHelp(false);
              }}
            >
              Login
            </button>
            <button
              type="button"
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              onClick={() => {
                setMode('register');
                setFieldErrors({});
                setShowForgotHelp(false);
              }}
            >
              Register Fest / Org
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <>
                <label>
                  Your Name <span className="text-rose-500">*</span>
                  <input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Aarav Sharma" />
                  {fieldErrors.name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>}
                </label>
                <label>
                  Fest / Organisation Name <span className="text-rose-500">*</span>
                  <input
                    className="mt-1"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    required
                    placeholder="e.g. Synapse TechFest 2026"
                  />
                  {fieldErrors.organizationName && <p className="mt-1 text-xs text-rose-600">{fieldErrors.organizationName}</p>}
                </label>
              </>
            )}

            <label>
              Email <span className="text-rose-500">*</span>
              <input className="mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="e.g. treasurer@college.edu" />
              {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
            </label>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password">
                  Password <span className="text-rose-500">*</span>
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="text-xs font-medium text-violet-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative mt-1">
                <input
                  id="auth-password"
                  className="pr-10"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'register' && (
                <p className="mt-1 text-[11px] text-slate-500">Minimum 6 characters.</p>
              )}
              {fieldErrors.password && <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>}
            </div>

            {showForgotHelp && mode === 'login' && (
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-3.5 text-xs text-slate-700 space-y-2.5">
                <div className="flex items-center gap-1.5 font-semibold text-violet-800">
                  <KeyRound size={13} /> Reset your password
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={forgotEmail || email}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Enter your account email"
                    className="flex-1 text-xs"
                  />
                  <button
                    type="button"
                    disabled={forgotSending}
                    onClick={handleForgotSubmit}
                    className="shrink-0 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    {forgotSending ? 'Sending...' : 'Send Link'}
                  </button>
                </div>
                {forgotMessage && (
                  <p className="font-medium text-emerald-700">{forgotMessage}</p>
                )}
              </div>
            )}

            <button
              className="w-full min-h-[44px] rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition hover:bg-violet-500 disabled:opacity-50"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Organiser Account'}
            </button>

            {mode === 'register' && (
              <p className="text-center text-[11px] text-slate-500">
                By creating an account, you agree to our{' '}
                <Link to="/terms" className="text-violet-600 hover:underline">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy-policy" className="text-violet-600 hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </form>
        </div>
        )}

        {/* Compact Collapsible Payout Guide (deferred friction — doesn't dominate login) */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <button
            type="button"
            aria-expanded={showPayoutGuide}
            onClick={() => setShowPayoutGuide((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <span>Selling paid tickets? View payout account requirements</span>
            <ChevronDown size={15} className={`shrink-0 text-slate-400 transition ${showPayoutGuide ? 'rotate-180' : ''}`} />
          </button>

          {showPayoutGuide && (
            <div className="border-t border-slate-100 px-5 py-4 space-y-3 text-xs text-slate-600">
              <p>
                <strong className="text-slate-900">No payout setup needed for free events.</strong> For paid ticket
                collections, Tixlo settles to verified college activity funds, registered societies, or official vendor
                accounts rather than personal savings/UPI accounts.
              </p>
              <label>
                Preview requirements for:
                <select
                  className="mt-1 text-xs"
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as typeof accountType)}
                >
                  <option value="activity_fund">College Activity Fund</option>
                  <option value="society">Registered Society Account</option>
                  <option value="vendor_route">Registered Vendor Route</option>
                </select>
              </label>
              <h4 className="font-semibold text-slate-800 pt-1">{guide.title}</h4>
              <ul className="space-y-1.5">
                {guide.docs.map((doc) => (
                  <li key={doc} className="flex items-start gap-2">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600 mt-0.5" />
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
              <a
                href="https://wa.me/919431654508?text=Hi%20Tixlo%20team%2C%20I%20need%20help%20with%20fest%20payout%20onboarding"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                WhatsApp Support
              </a>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
