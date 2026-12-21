import { ChangeEvent, FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Clock, Copy, Eye, EyeOff, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { ApiError, api } from '../services/api';
import { FieldErrors, validateEvent } from '../utils/validation';
import { formatInr } from '../utils/format';

interface TierDraft {
  name: string;
  price: string;
  quantityCap: string;
  maxPerUser: string;
  unlockCode?: string;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function EventCreatePage() {
  const navigate = useNavigate();
  const today = new Date();
  const defaultEvent = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [customQuestions, setCustomQuestions] = useState<Array<{ label: string; required: boolean }>>([]);
  const [day, setDay] = useState(String(defaultEvent.getDate()).padStart(2, '0'));
  const [month, setMonth] = useState(String(defaultEvent.getMonth() + 1).padStart(2, '0'));
  const [year, setYear] = useState(String(defaultEvent.getFullYear()));
  const [hour12, setHour12] = useState('06');
  const [minute, setMinute] = useState('00');
  const [meridiem, setMeridiem] = useState<'AM' | 'PM'>('PM');
  const [tiers, setTiers] = useState<TierDraft[]>([
    { name: 'Day 1 Pass', price: '199', quantityCap: '200', maxPerUser: '10' },
  ]);
  const [revealedCodes, setRevealedCodes] = useState<Record<number, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  const handleBannerUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a PNG, JPG, or WebP image');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Poster image must be under 4 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        if (compressed.length > 92_000) {
          toast.error('Compressed poster is still too large — try a simpler image or paste an image URL');
          return;
        }
        setBannerUrl(compressed);
        toast.success('Poster compressed & ready for preview');
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const addTier = () => setTiers([...tiers, { name: '', price: '0', quantityCap: '100', maxPerUser: '10' }]);
  const removeTier = (idx: number) => setTiers(tiers.filter((_, i) => i !== idx));

  const updateTier = (idx: number, field: keyof TierDraft, raw: string) => {
    let value = raw;
    if (field === 'price' || field === 'quantityCap' || field === 'maxPerUser') {
      value = raw.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1');
    }
    setTiers(tiers.map((t, i) => (i === idx ? { ...t, [field]: value } : t)));
  };

  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  const clampedDay = String(Math.min(Number(day), daysInMonth)).padStart(2, '0');
  const datePart = `${year}-${month}-${clampedDay}`;

  const buildEventIsoDate = () => {
    let h = Number(hour12);
    if (meridiem === 'PM' && h < 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    const hh = String(h).padStart(2, '0');
    const mm = String(Number(minute)).padStart(2, '0');
    return new Date(`${datePart}T${hh}:${mm}:00`).toISOString();
  };

  const submitEvent = async (status: 'live' | 'draft') => {
    const localErrors = validateEvent({ title, venue, datePart, tiers });
    const eventIso = buildEventIsoDate();
    if (status === 'live' && new Date(eventIso).getTime() <= Date.now()) {
      localErrors.eventDate = 'Event date & time must be in the future.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      toast.error('Please fix the highlighted fields');
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const { event } = await api.createEvent({
        title,
        venue,
        description: description.trim() || undefined,
        bannerUrl: bannerUrl.trim() || undefined,
        eventDate: eventIso,
        customQuestions: customQuestions
          .map((q) => ({ label: q.label.trim(), required: q.required }))
          .filter((q) => q.label.length > 0),
        status,
        ticketTypes: tiers.map((t) => ({
          name: t.name,
          price: Number(t.price || 0),
          quantityCap: Math.max(1, Number(t.quantityCap || 1)),
          maxPerUser: Math.min(50, Math.max(1, Number(t.maxPerUser || 10))),
          unlockCode: t.unlockCode?.trim() ? t.unlockCode.trim().toUpperCase() : undefined,
        })),
      });
      if (status === 'draft') {
        toast.success('Event saved as draft.');
        navigate('/dashboard');
      } else {
        toast.success('Event published! Share link is ready.');
        navigate(`/e/${event.slug}`);
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      toast.error(err.message || 'Failed to create event');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitEvent('live');
  };

  const hasPaidTier = tiers.some((t) => Number(t.price || 0) > 0);
  const samplePaidPrice = Math.max(0, ...tiers.map((t) => Number(t.price || 0)));
  const sampleGatewayFee = Math.round(samplePaidPrice * 0.02 * 1.18 * 100) / 100;

  const days = Array.from({ length: daysInMonth }, (_, i) => String(i + 1).padStart(2, '0'));
  const years = Array.from({ length: 5 }, (_, i) => String(today.getFullYear() + i));
  const hours = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
  const minutes = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-3xl px-4 py-8"
    >
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 mb-5">Create Fest / Event</h2>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <label>
            Event Title
            <input className="mt-1" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Synapse Pro Night 2026" />
            {fieldErrors.title && <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>}
          </label>
          <label>
            Venue
            <input className="mt-1" value={venue} onChange={(e) => setVenue(e.target.value)} required placeholder="Main Auditorium" />
            {fieldErrors.venue && <p className="mt-1 text-xs text-rose-600">{fieldErrors.venue}</p>}
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>
              Event Description (Optional)
              <textarea
                className="mt-1 min-h-[76px]"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Doors open 6 PM. Carry college ID for entry."
                maxLength={2000}
              />
            </label>
            <div className="space-y-2">
              <label>
                Poster Image (Upload or URL — Optional)
                <input
                  className="mt-1"
                  type="url"
                  value={bannerUrl.startsWith('data:') ? '' : bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="!inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                  <ImagePlus size={14} /> Upload Image
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleBannerUpload} />
                </label>
                <span className="text-[11px] text-slate-500">PNG/JPG/WebP, max 2 MB (16:9 recommended)</span>
              </div>
              {bannerUrl && (
                <div className="relative overflow-hidden rounded-xl border border-slate-200">
                  <img src={bannerUrl} alt="Poster preview" className="h-28 w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove poster image"
                    onClick={() => setBannerUrl('')}
                    className="absolute right-2 top-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
              {fieldErrors.bannerUrl && <p className="mt-1 text-xs text-rose-600">{fieldErrors.bannerUrl}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Calendar size={14} /> Event Date (Day / Month / Year)
              </span>
              <div className="mt-1 grid grid-cols-3 gap-2">
                <select value={clampedDay} onChange={(e) => setDay(e.target.value)} aria-label="Day">
                  {days.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
                  {MONTHS.map((label, idx) => {
                    const val = String(idx + 1).padStart(2, '0');
                    return (
                      <option key={val} value={val}>{label}</option>
                    );
                  })}
                </select>
                <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              {fieldErrors.eventDate && <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDate}</p>}
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Clock size={14} /> Event Time (AM / PM)
              </span>
              <div className="mt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                <select value={hour12} onChange={(e) => setHour12(e.target.value)} aria-label="Hour">
                  {hours.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
                <select value={minute} onChange={(e) => setMinute(e.target.value)} aria-label="Minute">
                  {minutes.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <div className="col-span-2 sm:col-span-1 flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 min-h-[42px]">
                  {(['AM', 'PM'] as const).map((period) => (
                    <button
                      key={period}
                      type="button"
                      className={`flex-1 rounded-lg text-xs font-semibold transition ${
                        meridiem === period ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                      onClick={() => setMeridiem(period)}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <h4 className="text-sm font-semibold text-slate-800">Ticket Tiers (₹0 = instant free QR)</h4>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100"
                onClick={() =>
                  setTiers([
                    { name: 'Free Entry', price: '0', quantityCap: '300', maxPerUser: '2' },
                    { name: 'Day Pass', price: '199', quantityCap: '200', maxPerUser: '5' },
                    { name: 'VIP Pass', price: '499', quantityCap: '50', maxPerUser: '4' },
                  ])
                }
              >
                Fest Preset
              </button>
              <button
                type="button"
                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100"
                onClick={() =>
                  setTiers([
                    { name: 'Workshop Seat', price: '299', quantityCap: '60', maxPerUser: '1' },
                  ])
                }
              >
                Workshop Preset
              </button>
              <button
                type="button"
                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100"
                onClick={() =>
                  setTiers([
                    { name: 'Regular', price: '249', quantityCap: '120', maxPerUser: '6' },
                    { name: 'Front Row VIP', price: '499', quantityCap: '30', maxPerUser: '4' },
                  ])
                }
              >
                Comedy Preset
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                onClick={addTier}
              >
                <Plus size={14} /> Add Tier
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {tiers.map((tier, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end">
                  <label>
                    Tier Name
                    <input
                      className="mt-1"
                      value={tier.name}
                      onChange={(e) => updateTier(idx, 'name', e.target.value)}
                      required
                      placeholder="VIP Pass"
                    />
                    {fieldErrors[`ticketTypes.${idx}.name`] && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors[`ticketTypes.${idx}.name`]}</p>
                    )}
                  </label>
                  <label>
                    Price (₹)
                    <input
                      className="mt-1 tabular-nums"
                      type="text"
                      inputMode="numeric"
                      value={tier.price}
                      onChange={(e) => updateTier(idx, 'price', e.target.value)}
                      onBlur={() => {
                        if (tier.price === '') updateTier(idx, 'price', '0');
                      }}
                      placeholder="0"
                      required
                    />
                    {fieldErrors[`ticketTypes.${idx}.price`] && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors[`ticketTypes.${idx}.price`]}</p>
                    )}
                  </label>
                  <label>
                    Quantity Cap
                    <input
                      className="mt-1 tabular-nums"
                      type="text"
                      inputMode="numeric"
                      value={tier.quantityCap}
                      onChange={(e) => updateTier(idx, 'quantityCap', e.target.value)}
                      onBlur={() => {
                        if (tier.quantityCap === '' || tier.quantityCap === '0') updateTier(idx, 'quantityCap', '1');
                      }}
                      placeholder="100"
                      required
                    />
                    {fieldErrors[`ticketTypes.${idx}.quantityCap`] && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors[`ticketTypes.${idx}.quantityCap`]}</p>
                    )}
                  </label>
                  <label>
                    Max / User
                    <input
                      className="mt-1 tabular-nums"
                      type="text"
                      inputMode="numeric"
                      value={tier.maxPerUser}
                      onChange={(e) => updateTier(idx, 'maxPerUser', e.target.value)}
                      onBlur={() => {
                        if (tier.maxPerUser === '' || tier.maxPerUser === '0') updateTier(idx, 'maxPerUser', '1');
                      }}
                      placeholder="10"
                      required
                    />
                    {fieldErrors[`ticketTypes.${idx}.maxPerUser`] && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors[`ticketTypes.${idx}.maxPerUser`]}</p>
                    )}
                  </label>
                  <div>
                    {tiers.length > 1 && (
                      <button
                        type="button"
                        className="inline-flex h-[42px] items-center justify-center rounded-xl bg-rose-50 border border-rose-200 px-3 text-rose-600 hover:bg-rose-100"
                        onClick={() => removeTier(idx)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2.5">
                  <label htmlFor={`tier-unlock-${idx}`}>
                    Secret Unlock Code (Optional — hides tier until entered)
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      id={`tier-unlock-${idx}`}
                      type={revealedCodes[idx] ? 'text' : 'password'}
                      className="flex-1 font-mono text-xs uppercase"
                      value={tier.unlockCode || ''}
                      onChange={(e) => updateTier(idx, 'unlockCode' as keyof TierDraft, e.target.value.toUpperCase())}
                      placeholder="e.g. VIP2026 (leave blank for public tier)"
                    />
                    {tier.unlockCode && (
                      <>
                        <button
                          type="button"
                          aria-label={revealedCodes[idx] ? 'Hide unlock code' : 'Reveal unlock code'}
                          onClick={() => setRevealedCodes((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                          className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        >
                          {revealedCodes[idx] ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                        <button
                          type="button"
                          aria-label="Copy unlock code"
                          onClick={async () => {
                            await navigator.clipboard.writeText(tier.unlockCode || '');
                            toast.success('Unlock code copied!');
                          }}
                          className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        >
                          <Copy size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Optional Custom Checkout Questions */}
          <div className="border-t border-slate-200/80 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Attendee Questions (Optional)</h3>
              {customQuestions.length < 5 && (
                <div className="flex flex-wrap gap-1.5">
                  {['College Name', 'Roll No / Student ID', 'T-Shirt Size'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={customQuestions.some((q) => q.label.toLowerCase() === preset.toLowerCase())}
                      onClick={() => setCustomQuestions((prev) => [...prev, { label: preset, required: true }])}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      + {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCustomQuestions((prev) => [...prev, { label: '', required: false }])}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    <Plus size={12} /> Custom
                  </button>
                </div>
              )}
            </div>
            {customQuestions.map((q, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <input
                  className="flex-1 min-w-[180px]"
                  value={q.label}
                  onChange={(e) =>
                    setCustomQuestions((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                  }
                  placeholder="Question label (e.g. Department or Team Name)"
                  maxLength={80}
                />
                <label className="!flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    className="h-4 w-4 w-auto accent-violet-600"
                    checked={q.required}
                    onChange={(e) =>
                      setCustomQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x)),
                      )
                    }
                  />
                  Required
                </label>
                <button
                  type="button"
                  onClick={() => setCustomQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {hasPaidTier && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-3.5 text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-violet-800">Paid event fee preview</div>
              <p>
                On a {formatInr(samplePaidPrice)} ticket: Razorpay fee is ~{formatInr(sampleGatewayFee)} (2.36%
                effective including GST). Tixlo charges <strong>₹0</strong> platform fee. Ensure your payout account is
                verified (college activity fund, society, or vendor account) before going live with paid sales.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => submitEvent('draft')}
              className="sm:w-44 min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              Save as Draft
            </button>
            <button
              className="flex-1 min-h-[46px] rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition hover:bg-violet-500 disabled:opacity-50"
              type="submit"
              disabled={saving}
            >
              {saving ? 'Publishing...' : 'Publish Event & Get Share Link'}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}
