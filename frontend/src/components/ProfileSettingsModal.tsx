import { FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { api, getStoredUser, setStoredUser } from '../services/api';

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileSettingsModal({ open, onClose }: ProfileSettingsModalProps) {
  const [user, setUser] = useState(() => getStoredUser());
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const dirtyNameRef = useRef(false);
  const dirtyOrgRef = useRef(false);
  const initialNameRef = useRef('');
  const initialOrgRef = useRef('');

  useEffect(() => {
    const syncUser = () => {
      const next = getStoredUser();
      setUser(next);
      if (open && next) {
        if (!dirtyNameRef.current && next.name) setName(next.name);
        if (!dirtyOrgRef.current && next.orgName) setOrgName(next.orgName);
      }
    };
    window.addEventListener('tixlo:user-updated', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('tixlo:user-updated', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const cached = getStoredUser();
    setUser(cached);
    dirtyNameRef.current = false;
    dirtyOrgRef.current = false;
    const seedName = cached?.name || '';
    const seedOrg = cached?.orgName || '';
    initialNameRef.current = seedName;
    initialOrgRef.current = seedOrg;
    setName(seedName);
    setOrgName(seedOrg);

    setLoading(true);
    api
      .getMe()
      .then((res) => {
        if (cancelled || !res?.user) return;
        const freshName = res.user.name || '';
        const freshOrg = res.user.orgName ?? res.user.org?.name ?? '';
        initialNameRef.current = freshName;
        initialOrgRef.current = freshOrg;
        if (!dirtyNameRef.current) setName(freshName);
        if (!dirtyOrgRef.current) setOrgName(freshOrg);

        const merged = {
          id: res.user.id,
          name: freshName,
          email: res.user.email,
          role: res.user.role,
          orgId: res.user.orgId,
          orgName: freshOrg || null,
        };
        setUser(merged);
        setStoredUser(merged);
      })
      .catch(() => {
        // Keep cached values if /auth/me fails transiently
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedOrg = orgName.trim();

    const payload: { name?: string; organizationName?: string } = {};
    if (dirtyNameRef.current && trimmedName && trimmedName !== initialNameRef.current.trim()) {
      payload.name = trimmedName;
    }
    if (
      user?.role === 'owner' &&
      dirtyOrgRef.current &&
      trimmedOrg &&
      trimmedOrg !== initialOrgRef.current.trim()
    ) {
      payload.organizationName = trimmedOrg;
    }

    if (user?.role === 'owner' && dirtyOrgRef.current && !trimmedOrg) {
      toast.error('Organisation name cannot be empty.');
      return;
    }

    if (payload.name === undefined && payload.organizationName === undefined) {
      toast.success('No changes to save');
      onClose();
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateProfile(payload);
      const updatedUser = {
        ...res.user,
        orgName: res.user?.orgName ?? res.organization?.name ?? initialOrgRef.current ?? null,
      };
      setStoredUser(updatedUser);
      setUser(updatedUser);
      toast.success('Profile updated');
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
          onClick={() => !saving && onClose()}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => e.stopPropagation()}
            className="tixlo-surface-menu w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl text-slate-900"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-dialog-title"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 id="profile-dialog-title" className="text-base font-bold text-slate-900">
                Profile &amp; Settings
              </h3>
              <button
                type="button"
                onClick={() => !saving && onClose()}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="block text-xs font-medium text-slate-600">
                Display Name
                <input
                  className="mt-1"
                  value={name}
                  onChange={(e) => {
                    dirtyNameRef.current = true;
                    setName(e.target.value);
                  }}
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Your name"
                />
              </label>
              {user?.role === 'owner' && (
                <label className="block text-xs font-medium text-slate-600">
                  Organisation / College Name
                  <input
                    className="mt-1"
                    value={orgName}
                    onChange={(e) => {
                      dirtyOrgRef.current = true;
                      setOrgName(e.target.value);
                    }}
                    minLength={2}
                    maxLength={120}
                    placeholder={loading ? 'Loading organisation...' : 'College society / club name'}
                  />
                </label>
              )}
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Email: <span className="font-medium text-slate-700">{user?.email}</span>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-brand text-brand-ink px-4 py-2 text-sm font-semibold text-white hover:brightness-90 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
