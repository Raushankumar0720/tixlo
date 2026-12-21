import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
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
  const currentUser = getStoredUser();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [accountType, setAccountType] = useState<'activity_fund' | 'society' | 'vendor_route'>('activity_fund');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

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

      setAuth(res.token, res.user);
      toast.success(mode === 'login' ? `Welcome back, ${res.user.name}` : 'Organizer account created!');
      navigate(res.user.role === 'volunteer' ? '/gate' : '/dashboard');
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
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 items-start">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="mb-5 flex gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              onClick={() => {
                setMode('login');
                setFieldErrors({});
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
              }}
            >
              Register Fest / Org
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <>
                <label>
                  Your Name
                  <input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Aarav Sharma" />
                  {fieldErrors.name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>}
                </label>
                <label>
                  Fest / Organization Name
                  <input
                    className="mt-1"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    required
                    placeholder="Synapse TechFest 2026"
                  />
                  {fieldErrors.organizationName && <p className="mt-1 text-xs text-rose-600">{fieldErrors.organizationName}</p>}
                </label>
                <label>
                  What account can you receive money in? (FR-6)
                  <select
                    className="mt-1"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as typeof accountType)}
                  >
                    <option value="activity_fund">College Activity Fund</option>
                    <option value="society">Registered Society Account</option>
                    <option value="vendor_route">Registered Vendor Route</option>
                  </select>
                </label>
              </>
            )}

            <label>
              Email
              <input className="mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="treasurer@college.edu" />
              {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
            </label>

            <label>
              Password
              <div className="relative mt-1">
                <input
                  className="pr-10"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="••••••"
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
              {fieldErrors.password && <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>}
            </label>

            <button
              className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition hover:bg-violet-500 disabled:opacity-50"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Organizer Account'}
            </button>
          </form>
        </div>

        {/* FR-6 Onboarding Decision Tree */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900">Legal Payout Account Guide</h3>
          <div className="mt-3 flex gap-3 rounded-xl border border-amber-300 bg-amber-100 p-3.5 text-xs text-slate-900">
            <AlertTriangle size={18} className="shrink-0 text-amber-700 mt-0.5" />
            <div className="text-slate-900">
              <strong className="font-bold text-amber-900">Payout requirement:</strong> Tixlo routes paid ticket
              collections to verified college activity funds, registered societies, or official vendor accounts rather
              than personal savings/UPI accounts. Pick the option that fits your event—or message us if you&apos;re
              unsure.
            </div>
          </div>

          <h4 className="mt-5 text-sm font-semibold text-slate-800">{guide.title}</h4>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            {guide.docs.map((doc) => (
              <li key={doc} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 text-emerald-600 mt-0.5" />
                <span>{doc}</span>
              </li>
            ))}
          </ul>

          <a
            href="https://wa.me/919431654508?text=Hi%20Tixlo%20team%2C%20I%20need%20help%20with%20fest%20KYC%20onboarding"
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-[#25D366]" aria-hidden="true">
              <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.87 9.87 0 0 1-1.51-5.26c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.9-9.9 9.9Zm5.43-7.42c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.02-1.05 2.5s1.07 2.9 1.22 3.1c.15.2 2.11 3.22 5.11 4.52.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
            </svg>
            WhatsApp Support
          </a>
        </div>
      </div>
    </motion.div>
  );
}
