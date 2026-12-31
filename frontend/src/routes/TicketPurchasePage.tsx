import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Calendar, Check, Copy, Download, MapPin, Minus, Plus, Share2, ShieldCheck, Sparkles, Ticket } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { ApiError, api } from '../services/api';
import { FieldErrors, validateBooking } from '../utils/validation';
import { downloadTicketPdf, downloadTicketPng } from '../utils/ticketPng';
import { formatEventTitle, formatInr } from '../utils/format';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function TicketPurchasePage() {
  const { slug } = useParams<{ slug: string }>();
  const [event, setEvent] = useState<any>(null);
  const [selectedTierId, setSelectedTierId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerContact, setBuyerContact] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState<{ booking: any; payment: any } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountType: 'percent' | 'flat';
    discountValue: number;
    ambassadorName: string | null;
  } | null>(null);
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [unlockInput, setUnlockInput] = useState('');
  const [appliedUnlock, setAppliedUnlock] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [waitlistSaving, setWaitlistSaving] = useState(false);
  const [waitlistJoined, setWaitlistJoined] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let saved: { selectedTierId?: string; buyerName?: string; buyerContact?: string; quantity?: string } = {};
    try {
      const raw = sessionStorage.getItem(`tixlo_checkout_${slug}`);
      if (raw) saved = JSON.parse(raw);
    } catch {
      // Ignore storage read errors
    }
    if (saved.buyerName) setBuyerName(saved.buyerName);
    if (saved.buyerContact) setBuyerContact(saved.buyerContact);
    if (saved.quantity) setQuantity(saved.quantity);

    api
      .getPublicEvent(slug)
      .then((res) => {
        setEvent(res.event);
        if (res.event.ticketTypes?.length) {
          const matched = saved.selectedTierId && res.event.ticketTypes.some((t: any) => t.id === saved.selectedTierId);
          setSelectedTierId(matched ? saved.selectedTierId! : res.event.ticketTypes[0].id);
        }
      })
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => {
    if (event?.title) {
      document.title = `${formatEventTitle(event.title)} — Tixlo`;
    }
  }, [event?.title]);

  useEffect(() => {
    if (!slug || result) return;
    try {
      sessionStorage.setItem(
        `tixlo_checkout_${slug}`,
        JSON.stringify({ selectedTierId, buyerName, buyerContact, quantity }),
      );
    } catch {
      // Ignore storage write errors
    }
  }, [slug, selectedTierId, buyerName, buyerContact, quantity, result]);

  useEffect(() => {
    if (result?.booking?.qrPayload) {
      QRCode.toDataURL(result.booking.qrPayload, { width: 240 }).then(setQrDataUrl).catch(console.error);
    }
  }, [result]);

  const selectedTier = event?.ticketTypes?.find((t: any) => t.id === selectedTierId);
  const maxPerUser = selectedTier?.maxPerUser ?? 10;
  const tierRemaining = selectedTier?.remaining ?? 0;
  const effectiveMax = Math.max(0, Math.min(maxPerUser, tierRemaining > 0 ? tierRemaining : maxPerUser));
  const numericQty = Math.max(0, Number(quantity || 0));
  const isQtyOverMax = quantity !== '' && numericQty > maxPerUser;
  const isQtyOverStock = Boolean(selectedTier && tierRemaining > 0 && quantity !== '' && numericQty > tierRemaining);
  const isQtyInvalid = quantity === '' || numericQty < 1 || isQtyOverMax || isQtyOverStock;
  const unitPrice = Number(selectedTier?.price ?? 0);
  const basePrice = unitPrice * numericQty;
  const discountAmount = appliedPromo
    ? Math.min(
        basePrice,
        Math.round(
          (appliedPromo.discountType === 'percent'
            ? (basePrice * Math.min(100, appliedPromo.discountValue)) / 100
            : appliedPromo.discountValue) * 100,
        ) / 100,
      )
    : 0;
  const totalPrice = Math.max(0, Math.round((basePrice - discountAmount) * 100) / 100);

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code || !selectedTierId) return;
    setPromoLoading(true);
    setPromoError('');
    try {
      const res = await api.validatePromo(selectedTierId, numericQty || 1, code);
      setAppliedPromo({
        code: res.code,
        discountType: res.discountType,
        discountValue: res.discountValue,
        ambassadorName: res.ambassadorName,
      });
      toast.success(`Promo ${res.code} applied!`);
    } catch (err: any) {
      setAppliedPromo(null);
      setPromoError(err.message || 'Invalid promo code');
    } finally {
      setPromoLoading(false);
    }
  };

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    const numericQuantity = Number(quantity || 0);
    const localErrors = validateBooking({
      ticketTypeId: selectedTierId,
      buyerName,
      buyerContact,
      quantity: numericQuantity,
      maxPerUser,
    });
    const questions = Array.isArray(event?.customQuestions)
      ? (event.customQuestions as Array<{ label: string; required?: boolean }>)
      : [];
    for (const q of questions) {
      if (q.required && !String(customAnswers[q.label] || '').trim()) {
        localErrors[`custom_${q.label}`] = `${q.label} is required`;
      }
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setFieldErrors({});
    setError('');
    setLoading(true);
    try {
      const res = await api.createBooking(
        {
          ticketTypeId: selectedTierId,
          buyerName,
          buyerContact,
          quantity: numericQuantity,
          promoCode: unitPrice > 0 ? appliedPromo?.code : undefined,
          unlockCode: selectedTier?.isUnlocked ? appliedUnlock : undefined,
          customAnswers: Object.keys(customAnswers).length > 0 ? customAnswers : undefined,
        },
        idempotencyKey,
      );
      setResult(res);
      toast.success(res.booking.status === 'confirmed' ? 'Ticket confirmed!' : '10-minute ticket hold reserved');
    } catch (err: any) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setError(err.message || 'Booking failed');
      toast.error(err.message || 'Booking failed');
    } finally {
      setLoading(false);
    }
  };

  if (error && !event) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700">{error}</div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 scroll-mt-20">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="ticket-card lg:col-span-6 space-y-4 min-h-[520px]">
            <div className="h-48 sm:h-56 w-full rounded-[12px] border border-dashed border-line bg-bg flex items-center justify-center">
              <span className="ticket-label text-ink-muted">Event Banner</span>
            </div>
            <span className="ticket-label text-ink-muted block">Event Details</span>
            <h1 className="font-display text-[28px] font-bold text-ink">Loading event…</h1>
            <p className="text-[14px] text-ink-muted">Fetching pass availability and pricing.</p>
          </div>
          <div className="ticket-card lg:col-span-6 space-y-4 min-h-[760px]">
            <span className="ticket-label text-ink-muted">Checkout</span>
            <h2 className="font-display text-[20px] font-bold text-ink">Select a Pass</h2>
            <p className="text-[14px] text-ink-muted">Ticket tiers and booking form will appear here in a moment.</p>
          </div>
        </div>
      </div>
    );
  }

  const eventDateObj = new Date(event.eventDate);
  const fromWaitlist = new URLSearchParams(window.location.search).get('waitlist') === 'true';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-5xl px-4 pt-10 pb-12 space-y-5 scroll-mt-20"
    >
      {fromWaitlist && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-800 flex items-center gap-2">
          <Sparkles size={16} className="shrink-0 text-emerald-600" />
          Waitlist spot opened! Complete your booking below before it sells out.
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Event Hero Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-6">
        {event.bannerUrl ? (
          <img
            src={event.bannerUrl}
            alt={formatEventTitle(event.title)}
            className="h-48 sm:h-56 w-full object-cover border-b border-slate-100"
          />
        ) : (
          <div className="relative flex items-center justify-between bg-surface-2 px-6 py-5 text-white">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {event.org?.name || 'Featured Event'}
              </div>
              <div className="text-sm font-bold text-white/95 mt-0.5">{event.venue}</div>
            </div>
            <div className="flex flex-col items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm border border-white/25 px-3 py-1.5 text-center">
              <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {eventDateObj.toLocaleString(undefined, { month: 'short' })}
              </span>
              <span className="text-lg font-extrabold leading-none">{eventDateObj.getDate()}</span>
            </div>
          </div>
        )}
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-0.5 text-xs font-semibold text-brand">
              <Sparkles size={12} /> {event.org?.name}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const url = window.location.href;
                  if (navigator.share) {
                    try {
                      await navigator.share({ title: event.title, url });
                      return;
                    } catch {
                      // Fall back to clipboard copy
                    }
                  }
                  await navigator.clipboard.writeText(url);
                  toast.success('Event link copied!');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                <Share2 size={11} /> Share Event
              </button>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                  event.status === 'live'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {event.status === 'live' ? 'Tickets Available' : 'Sales Paused'}
              </span>
            </div>
          </div>

          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">{formatEventTitle(event.title)}</h1>
          {event.description && (
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">{event.description}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-3 text-xs sm:text-sm text-slate-600">
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Calendar size={14} className="text-brand" />
              <span>
                {eventDateObj.toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}{' '}
                IST
              </span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <MapPin size={14} className="text-brand" />
              <span>
                {event.venue}
                {event.org?.name ? ` · ${event.org.name}` : ''}
              </span>
            </div>
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500 space-y-1">
            <div><strong className="text-slate-700">Entry:</strong> Show your QR pass on your phone at the gate (works offline).</div>
            <div><strong className="text-slate-700">Transfers &amp; refunds:</strong> Refunds are as per the organiser&apos;s policy (payment gateway fees are non-refundable). Self-service ticket transfers and refund requests are available from Find Ticket before check-in.</div>
          </div>
        </div>
      </div>

      {!result ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-6 lg:sticky lg:top-20">
          <div className="flex items-center justify-between mb-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Ticket size={18} className="text-brand" /> Choose Your Pass
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <ShieldCheck size={13} className="text-emerald-600" /> Instant Offline QR
            </span>
          </div>

          {event.hasLockedTiers && (
            <div className="mb-4 flex gap-2">
              <input
                value={unlockInput}
                onChange={(e) => setUnlockInput(e.target.value.toUpperCase())}
                placeholder="Unlock code"
                className="font-mono text-xs uppercase"
              />
              <button
                type="button"
                disabled={unlockLoading || !unlockInput.trim()}
                onClick={async () => {
                  if (!slug) return;
                  setUnlockLoading(true);
                  try {
                    const res = await api.getPublicEvent(slug, unlockInput);
                    setEvent(res.event);
                    setAppliedUnlock(unlockInput.trim().toUpperCase());
                    const unlockedTier = res.event.ticketTypes.find((t: any) => t.isUnlocked);
                    if (unlockedTier) {
                      setSelectedTierId(unlockedTier.id);
                      toast.success(`Unlocked tier: ${unlockedTier.name}`);
                    } else {
                      toast.error('No hidden tier matched that unlock code');
                    }
                  } catch (err: any) {
                    toast.error(err.message || 'Unlock failed');
                  } finally {
                    setUnlockLoading(false);
                  }
                }}
                className="shrink-0 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-brand hover:bg-surface-2 disabled:opacity-50"
              >
                {unlockLoading ? 'Checking...' : 'Unlock'}
              </button>
            </div>
          )}

          {event.status !== 'live' && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
              Ticket sales are currently paused by the organiser.
            </div>
          )}
          <form onSubmit={handleBook} noValidate className="space-y-4">
            {fieldErrors.ticketTypeId && <p className="text-xs text-rose-600">{fieldErrors.ticketTypeId}</p>}
            <div className="space-y-2.5">
              {event.ticketTypes.map((tt: any) => {
                const isSelected = selectedTierId === tt.id;
                const soldOut = tt.remaining <= 0;
                const lowStock = !soldOut && tt.remaining <= Math.max(5, Math.floor(tt.quantityCap * 0.2));
                const nowMs = Date.now();
                const notStarted = tt.saleStart && nowMs < new Date(tt.saleStart).getTime();
                const saleEnded = tt.saleEnd && nowMs > new Date(tt.saleEnd).getTime();
                return (
                  <label
                    key={tt.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-[12px] p-4 transition ${
                      isSelected
                        ? 'border-[1.5px] border-brand bg-surface-2'
                        : soldOut
                          ? 'border border-line bg-surface opacity-70 hover:border-ink-muted'
                          : 'border border-line bg-surface hover:border-ink-muted'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="radio"
                        name="tier"
                        checked={isSelected}
                        onChange={() => {
                          setSelectedTierId(tt.id);
                          setWaitlistJoined(false);
                        }}
                        className="h-4 w-4 shrink-0"
                        style={{ accentColor: '#C6F135' }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink truncate normal-case tracking-normal text-[16px]">
                            {tt.name}
                          </span>
                          {tt.isUnlocked && (
                            <span className="rounded-full bg-bg border border-line px-2 py-0.5 text-[11px] font-mono text-ink">
                              UNLOCKED
                            </span>
                          )}
                          {lowStock && (
                            <span className="shrink-0 rounded-full bg-bg border border-warning px-2 py-0.5 text-[11px] font-mono text-warning">
                              Only {tt.remaining} left
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-ink-muted mt-0.5 normal-case tracking-normal font-sans">
                          {soldOut
                            ? 'Sold out — select to join waitlist'
                            : notStarted
                              ? `Sales open ${new Date(tt.saleStart).toLocaleDateString('en-IN')}`
                              : saleEnded
                                ? 'Sale window ended'
                                : `${tt.remaining} of ${tt.quantityCap} left · Max ${tt.maxPerUser ?? 10}/user`}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-ink">
                      {Number(tt.price) === 0 ? (
                        <span className="rounded-full bg-bg border border-line px-2.5 py-0.5 text-[11px] font-mono text-ink">
                          Free
                        </span>
                      ) : (
                        formatInr(tt.price)
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200/80 space-y-4">
              <label>
                Full Name <span className="text-rose-500">*</span>
                <input
                  className="mt-1 min-h-[44px]"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  required
                  placeholder="Full name"
                />
                {fieldErrors.buyerName && <p className="mt-1 text-xs text-rose-600">{fieldErrors.buyerName}</p>}
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label>
                  Email or Phone <span className="text-rose-500">*</span>
                  <input
                    className="mt-1 min-h-[44px]"
                    value={buyerContact}
                    onChange={(e) => setBuyerContact(e.target.value)}
                    required
                    placeholder="Email or phone"
                  />
                  <span className="mt-1 block text-[11px] text-slate-500">Used to send &amp; recover your QR pass.</span>
                  {fieldErrors.buyerContact && <p className="mt-1 text-xs text-rose-600">{fieldErrors.buyerContact}</p>}
                </label>
                <div>
                  <label htmlFor="ticket-qty-input">
                    Quantity <span className="text-rose-500">*</span>{' '}
                    <span className="text-slate-400">(max {effectiveMax})</span>
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={numericQty <= 1}
                      onClick={() => {
                        const next = Math.max(1, numericQty - 1);
                        setQuantity(String(next));
                        setFieldErrors((prev) => {
                          const { quantity: _r, ...rest } = prev;
                          return rest;
                        });
                      }}
                      className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <Minus size={16} />
                    </button>
                    <input
                      id="ticket-qty-input"
                      className="min-h-[44px] text-center tabular-nums font-semibold"
                      type="text"
                      inputMode="numeric"
                      aria-invalid={isQtyInvalid}
                      value={quantity}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1');
                        setQuantity(val);
                        const n = Number(val);
                        if (val !== '' && n > maxPerUser) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            quantity: `Maximum ${maxPerUser} ticket${maxPerUser > 1 ? 's' : ''} per booking.`,
                          }));
                        } else if (val !== '' && tierRemaining > 0 && n > tierRemaining) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            quantity: `Only ${tierRemaining} ticket${tierRemaining > 1 ? 's' : ''} left in this tier.`,
                          }));
                        } else if (val !== '' && n < 1) {
                          setFieldErrors((prev) => ({ ...prev, quantity: 'Minimum 1 ticket required.' }));
                        } else {
                          setFieldErrors((prev) => {
                            const { quantity: _removed, ...rest } = prev;
                            return rest;
                          });
                        }
                      }}
                      onBlur={() => {
                        if (quantity === '' || quantity === '0') setQuantity('1');
                      }}
                      placeholder="1"
                      required
                    />
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={numericQty >= effectiveMax}
                      onClick={() => {
                        const next = Math.min(effectiveMax, numericQty + 1);
                        setQuantity(String(next));
                        setFieldErrors((prev) => {
                          const { quantity: _r, ...rest } = prev;
                          return rest;
                        });
                      }}
                      className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  {(fieldErrors.quantity || isQtyOverMax || isQtyOverStock) && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.quantity ||
                        (isQtyOverMax
                          ? `Maximum ${maxPerUser} ticket${maxPerUser > 1 ? 's' : ''} per booking.`
                          : `Only ${tierRemaining} ticket${tierRemaining > 1 ? 's' : ''} remaining.`)}
                    </p>
                  )}
                </div>
              </div>

              {Array.isArray(event.customQuestions) && event.customQuestions.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-slate-500">
                    The following details are requested by {event.org?.name || 'the organiser'} for event entry and coordination.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(event.customQuestions as Array<{ label: string; required?: boolean }>).map((q) => (
                    <label key={q.label}>
                      {q.label} {q.required && <span className="text-rose-500">*</span>}
                      <input
                        className="mt-1"
                        value={customAnswers[q.label] || ''}
                        onChange={(e) => setCustomAnswers((prev) => ({ ...prev, [q.label]: e.target.value }))}
                        required={q.required}
                        placeholder={
                          /roll|student/i.test(q.label)
                            ? 'Roll No / ID'
                            : q.label.length > 18
                              ? q.label.split('/')[0].trim()
                              : q.label
                        }
                      />
                      {fieldErrors[`custom_${q.label}`] && (
                        <p className="mt-1 text-xs text-rose-600">{fieldErrors[`custom_${q.label}`]}</p>
                      )}
                    </label>
                  ))}
                  </div>
                </div>
              )}
            </div>

            {/* Promo / Ambassador Code */}
            {selectedTier && unitPrice > 0 && (
              <div className="space-y-1.5">
                <label htmlFor="promo-code-input">Promo / Ambassador Code (optional)</label>
                <div className="flex gap-2">
                  <input
                    id="promo-code-input"
                    value={promoInput}
                    onChange={(e) => {
                      setPromoInput(e.target.value.toUpperCase());
                      if (promoError) setPromoError('');
                    }}
                    placeholder="Promo code"
                    className="font-mono text-xs uppercase min-h-[44px]"
                    disabled={Boolean(appliedPromo)}
                  />
                  {appliedPromo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoInput('');
                        setPromoError('');
                      }}
                      className="shrink-0 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={promoLoading || !promoInput.trim()}
                      className="shrink-0 min-h-[44px] rounded-xl border border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-brand hover:bg-surface-2 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {promoLoading ? 'Checking...' : 'Apply'}
                    </button>
                  )}
                </div>
                {promoError && <p className="text-xs text-rose-600">{promoError}</p>}
                {appliedPromo && (
                  <p className="text-xs font-medium text-emerald-700">
                    Code <strong>{appliedPromo.code}</strong> applied (
                    {appliedPromo.discountType === 'percent'
                      ? `${appliedPromo.discountValue}% off`
                      : `${formatInr(appliedPromo.discountValue)} off`}
                    {appliedPromo.ambassadorName ? ` · via ${appliedPromo.ambassadorName}` : ''})
                  </p>
                )}
              </div>
            )}

            {/* Live Order Summary Bar */}
            {selectedTier && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-600">
                    {selectedTier.name} × {numericQty || 1}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-700">
                    {basePrice === 0 ? 'FREE' : formatInr(basePrice)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
                    <span>Promo ({appliedPromo?.code})</span>
                    <span className="tabular-nums">-{formatInr(discountAmount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-200/80 pt-1.5">
                  <span className="font-bold text-slate-900">Total payable</span>
                  <span className="text-lg font-extrabold tabular-nums text-slate-900">
                    {totalPrice === 0 ? 'FREE' : formatInr(totalPrice)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 pt-0.5">
                  No account needed — QR pass is sent to your email/phone.{' '}
                  {totalPrice > 0 ? 'Secured by Razorpay.' : '₹0 Tixlo fee.'}
                </p>
              </div>
            )}

            {selectedTier && selectedTier.remaining <= 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                <div className="text-xs font-bold text-amber-900">
                  {selectedTier.name} is currently sold out
                </div>
                {waitlistJoined ? (
                  <p className="text-xs text-emerald-700 font-semibold">
                    You&apos;re on the waitlist! We&apos;ll email you automatically if a spot opens up.
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-amber-800">
                      Enter your name &amp; email above and join the waitlist — we&apos;ll notify you automatically if an
                      unpaid hold expires or a ticket is refunded.
                    </p>
                    <button
                      type="button"
                      disabled={waitlistSaving || !buyerName.trim() || !buyerContact.trim()}
                      onClick={async () => {
                        setWaitlistSaving(true);
                        try {
                          await api.joinWaitlist({
                            ticketTypeId: selectedTier.id,
                            buyerName,
                            buyerContact,
                          });
                          setWaitlistJoined(true);
                          toast.success('Joined waitlist! We will notify you if a spot opens.');
                        } catch (err: any) {
                          toast.error(err.message || 'Could not join waitlist');
                        } finally {
                          setWaitlistSaving(false);
                        }
                      }}
                      className="w-full rounded-xl bg-slate-900 py-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {waitlistSaving ? 'Joining Waitlist...' : `Join Waitlist for ${selectedTier.name}`}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <button
                className="w-full min-h-[48px] rounded-xl bg-brand text-brand-ink py-3.5 text-sm font-semibold transition hover:brightness-90 disabled:opacity-45 disabled:cursor-not-allowed"
                type="submit"
                disabled={loading || !selectedTierId || event.status !== 'live' || isQtyInvalid}
              >
                {loading
                  ? 'Reserving Ticket...'
                  : isQtyOverMax
                    ? `Maximum ${maxPerUser} tickets per booking`
                    : isQtyOverStock
                      ? `Only ${tierRemaining} tickets available`
                      : totalPrice === 0
                        ? `Get ${numericQty || 1} Free Ticket${(numericQty || 1) > 1 ? 's' : ''}`
                        : `Reserve & Pay ${formatInr(totalPrice)}`}
              </button>
            )}
          </form>
        </div>
      ) : (
        /* Perforated Pass Ticket Card */
        <motion.div
          initial={{ scale: 0.97, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-6"
        >
          <div className="p-6 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Check size={13} /> {result.booking.status === 'confirmed' ? 'Confirmed Pass' : '10-Min Hold Reserved'}
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-slate-900">
              {selectedTier?.name} · {result.booking.quantity ?? numericQty} Ticket{(result.booking.quantity ?? numericQty) > 1 ? 's' : ''}
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-500">ID: {result.booking.id}</p>

            {qrDataUrl && (
              <div className="mt-5 flex flex-col items-center gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <img src={qrDataUrl} alt="Ticket QR" className="h-52 w-52" />
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    onClick={() => {
                      downloadTicketPng({
                        bookingId: result.booking.id,
                        eventTitle: event.title,
                        tierName: selectedTier?.name || 'Ticket',
                        buyerName,
                        qrPayload: result.booking.qrPayload,
                      }).then(() => toast.success('Ticket PNG saved!'));
                    }}
                  >
                    <Download size={14} /> Save PNG
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    onClick={() => {
                      downloadTicketPdf({
                        bookingId: result.booking.id,
                        eventTitle: event.title,
                        tierName: selectedTier?.name || 'Ticket',
                        buyerName,
                        qrPayload: result.booking.qrPayload,
                      }).then(() => toast.success('Ticket PDF saved!'));
                    }}
                  >
                    <Download size={14} /> Save PDF
                  </button>
                  <a
                    href={(() => {
                      const start = new Date(event.eventDate);
                      const end = new Date(start.getTime() + 3 * 3600 * 1000);
                      const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
                      return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
                        event.title,
                      )}&dates=${fmt(start)}/${fmt(end)}&location=${encodeURIComponent(
                        event.venue,
                      )}&details=${encodeURIComponent(`Booking ID: ${result.booking.id}`)}`;
                    })()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Calendar size={14} /> Add to Google Calendar
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-dashed border-slate-200 bg-slate-50 p-5">
            {qrDataUrl ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-500">Offline Gate Token</span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    onClick={async () => {
                      await navigator.clipboard.writeText(result.booking.qrPayload);
                      setCopied(true);
                      toast.success('QR token copied!');
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="break-all rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-emerald-700">{result.booking.qrPayload}</div>
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setQrDataUrl('');
                    setAppliedPromo(null);
                    setPromoInput('');
                    setIdempotencyKey(crypto.randomUUID());
                  }}
                  className="mt-4 w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Book Another Ticket
                </button>
              </div>
            ) : (
              <div className="space-y-2 text-left">
                <p className="text-sm text-slate-700">
                  Razorpay Order: <code className="font-mono font-semibold text-brand">{result.payment?.orderId}</code>
                </p>
                <p className="text-xs text-slate-500">
                  Amount: ₹{(result.payment?.amount || 0) / 100} ({result.payment?.currency}). Complete payment within 10 minutes before the hold expires.
                </p>
                {result.payment?.orderId?.startsWith('order_mock_') ? (
                  <p className="text-xs font-medium text-amber-700">
                    Local mock order mode (placeholder Razorpay keys). Add real test/live keys in backend/.env to open Razorpay Checkout.
                  </p>
                ) : (
                  <button
                    type="button"
                    className="mt-2 rounded-lg bg-brand text-brand-ink px-4 py-2 text-sm font-semibold hover:brightness-90"
                    onClick={() => {
                      if (!window.Razorpay) return;
                      const rzp = new window.Razorpay({
                        key: result.payment.keyId,
                        amount: result.payment.amount,
                        currency: result.payment.currency,
                        name: event.title,
                        order_id: result.payment.orderId,
                        prefill: { name: buyerName, contact: buyerContact },
                        handler: async (response: {
                          razorpay_order_id: string;
                          razorpay_payment_id: string;
                          razorpay_signature: string;
                        }) => {
                          try {
                            const verified = await api.verifyRazorpayPayment(response);
                            setResult((prev) => (prev ? { ...prev, booking: verified.booking } : prev));
                            toast.success('Payment confirmed! Your QR pass is ready.');
                          } catch (err: any) {
                            toast.error(err?.message || 'Payment captured — redirecting to Ticket Lookup');
                            window.location.href = '/lookup';
                          }
                        },
                      });
                      rzp.open();
                    }}
                  >
                    Pay {formatInr((result.payment?.amount || 0) / 100)} with Razorpay
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}
      </div>
    </motion.div>
  );
}
