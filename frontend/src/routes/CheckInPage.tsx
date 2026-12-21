import { FormEvent, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CloudDownload, RefreshCw, Search, ShieldAlert, ShieldCheck, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Html5Qrcode } from 'html5-qrcode';
import { toast } from 'sonner';
import { api } from '../services/api';
import {
  ManifestAttendee,
  admitAttendeeOffline,
  clearPendingScans,
  getPendingScans,
  getUsedMap,
  loadManifest,
  saveManifest,
  scanTicketOffline,
  searchManifest,
} from '../utils/offlineGate';

export function CheckInPage() {
  const [events, setEvents] = useState<any[]>([]);
  const [eventId, setEventId] = useState('');
  const [gateLabel, setGateLabel] = useState('Main Gate');
  const [allowedTier, setAllowedTier] = useState('');
  const [boxOfficeOpen, setBoxOfficeOpen] = useState(false);
  const [boTierId, setBoTierId] = useState('');
  const [boName, setBoName] = useState('');
  const [boContact, setBoContact] = useState('');
  const [boQty, setBoQty] = useState('1');
  const [boMethod, setBoMethod] = useState<'cash' | 'counter_upi'>('cash');
  const [boAutoAdmit, setBoAutoAdmit] = useState(true);
  const [boSaving, setBoSaving] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<ManifestAttendee & { checkedInAt: string | null; admittedCount: number; totalQty: number }>
  >([]);
  const [manifestCount, setManifestCount] = useState(0);
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [recentScans, setRecentScans] = useState<
    Array<{ id: string; status: 'admitted' | 'duplicate' | 'invalid'; message: string; at: string }>
  >([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [cameraActive, setCameraActive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const clearTimerRef = useRef<number | null>(null);
  const [scanResult, setScanResult] = useState<{
    status: 'admitted' | 'duplicate' | 'invalid';
    message: string;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const eventIdRef = useRef(eventId);
  const gateLabelRef = useRef(gateLabel);
  const allowedTierRef = useRef(allowedTier);

  useEffect(() => {
    eventIdRef.current = eventId;
    const ev = events.find((e) => e.id === eventId);
    if (ev?.ticketTypes?.length) setBoTierId(ev.ticketTypes[0].id);
  }, [eventId, events]);

  useEffect(() => {
    gateLabelRef.current = gateLabel;
  }, [gateLabel]);

  useEffect(() => {
    allowedTierRef.current = allowedTier;
  }, [allowedTier]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      toast.success('Back online — ready to sync scans');
    };
    const onOffline = () => {
      setOnline(false);
      toast.warning('Offline mode — verifying against saved guest list');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    api
      .getEvents()
      .then((res) => {
        setEvents(res.events);
        if (res.events.length) setEventId(res.events[0].id);
      })
      .catch(() => {
        // Offline at startup is fine if manifest was already cached
      });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!eventId) return;
    loadManifest(eventId).then((m) => setManifestCount(m.length));
    getUsedMap(eventId).then((u) => setCheckedInCount(Object.keys(u).length));
    getPendingScans(eventId).then((q) => setPendingCount(q.length));
  }, [eventId]);

  useEffect(() => {
    if (!eventId || attendeeSearch.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    searchManifest(eventId, attendeeSearch).then(setSearchResults);
  }, [eventId, attendeeSearch, checkedInCount]);

  const recordOutcome = async (
    targetEventId: string,
    outcome: { status: 'admitted' | 'duplicate' | 'invalid'; message: string },
  ) => {
    setScanResult(outcome);
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(() => setScanResult(null), 3500);
    setRecentScans((prev) => [
      { id: crypto.randomUUID(), status: outcome.status, message: outcome.message, at: new Date().toLocaleTimeString() },
      ...prev.slice(0, 4),
    ]);
    const [u, q] = await Promise.all([getUsedMap(targetEventId), getPendingScans(targetEventId)]);
    setCheckedInCount(Object.keys(u).length);
    setPendingCount(q.length);
  };

  const processToken = async (token: string) => {
    const targetEventId = eventIdRef.current;
    if (!targetEventId || !token.trim()) return;
    const outcome = await scanTicketOffline(
      targetEventId,
      token,
      gateLabelRef.current,
      soundEnabledRef.current,
      allowedTierRef.current || undefined,
    );
    await recordOutcome(targetEventId, outcome);
    if (attendeeSearch.trim().length >= 2) {
      searchManifest(targetEventId, attendeeSearch).then(setSearchResults);
    }
  };

  const handleManualAdmit = async (attendee: ManifestAttendee) => {
    const targetEventId = eventIdRef.current;
    if (!targetEventId) return;
    const outcome = await admitAttendeeOffline(
      targetEventId,
      attendee,
      gateLabelRef.current,
      soundEnabledRef.current,
      allowedTierRef.current || undefined,
    );
    await recordOutcome(targetEventId, outcome);
    if (attendeeSearch.trim().length >= 2) {
      searchManifest(targetEventId, attendeeSearch).then(setSearchResults);
    }
  };

  const toggleCamera = async () => {
    if (cameraActive) {
      try {
        if (scannerRef.current?.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current?.clear();
      } catch {
        // Ignore cleanup errors when stopping scanner
      }
      setCameraActive(false);
      return;
    }

    if (!eventId) {
      toast.error('Select an event first');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error('Camera API requires HTTPS or localhost — use manual token paste below');
      return;
    }

    try {
      setCameraActive(true);
      const scanner = new Html5Qrcode('tf-qr-reader');
      scannerRef.current = scanner;

      const onSuccess = (decodedText: string) => {
        const now = Date.now();
        // Debounce same QR code for 2.5s so holding it in front of the lens doesn't double-fire
        if (lastScanRef.current.token === decodedText && now - lastScanRef.current.at < 2500) {
          return;
        }
        lastScanRef.current = { token: decodedText, at: now };
        processToken(decodedText);
      };

      const scanConfig = { fps: 10, qrbox: { width: 220, height: 220 } };

      try {
        await scanner.start({ facingMode: 'environment' }, scanConfig, onSuccess, () => {});
      } catch (envErr: any) {
        // Laptops/desktops without a rear camera often reject facingMode: 'environment'
        if (envErr?.name === 'NotAllowedError') throw envErr;
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras.length) throw envErr;
        await scanner.start(cameras[0].id, scanConfig, onSuccess, () => {});
      }
    } catch (err: any) {
      setCameraActive(false);
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied — allow camera access in browser settings'
          : err?.message || 'Camera unavailable — use manual token paste below';
      toast.error(msg);
    }
  };

  const handleDownloadManifest = async () => {
    if (!eventId) return;
    try {
      const res = await api.getGateManifest(eventId);
      await saveManifest(eventId, res.attendees);
      setManifestCount(res.attendees.length);
      const used = await getUsedMap(eventId);
      setCheckedInCount(Object.keys(used).length);
      toast.success(`Saved ${res.attendees.length} confirmed passes for offline scanning`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download manifest');
    }
  };

  const handleScan = async (e: FormEvent) => {
    e.preventDefault();
    await processToken(qrInput);
    setQrInput('');
  };

  const handleSyncNow = async () => {
    if (!eventId) return;
    const pending = await getPendingScans(eventId);
    if (pending.length === 0) return;
    try {
      const res = await api.syncGateScans(pending);
      await clearPendingScans(eventId);
      setPendingCount(0);
      if (res.conflictCount > 0) {
        toast.error(`Synced ${res.syncedCount} check-ins. ${res.conflictCount} CROSS-GATE CONFLICTS FLAGGED!`);
      } else {
        toast.success(`Synced ${res.syncedCount} check-ins cleanly`);
      }
    } catch (err: any) {
      toast.error(err.message || 'Sync failed');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-2xl px-4 py-6 space-y-5"
    >
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Gate Scanner</h2>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              Checked in: <span className="font-semibold text-emerald-600">{checkedInCount}</span> / {manifestCount}{' '}
              saved passes
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${
              online
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {!online && <WifiOff size={12} />}
            {online ? 'Online' : 'Offline Mode — ready to scan'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label>
            Event
            {events.length > 0 ? (
              <select className="mt-1" value={eventId} onChange={(e) => setEventId(e.target.value)}>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.title}</option>
                ))}
              </select>
            ) : (
              <input className="mt-1" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Paste Event ID if offline" />
            )}
          </label>
          <label>
            Gate Label
            <input className="mt-1" value={gateLabel} onChange={(e) => setGateLabel(e.target.value)} />
          </label>
          <label>
            Zone / Tier Filter
            <select className="mt-1" value={allowedTier} onChange={(e) => setAllowedTier(e.target.value)}>
              <option value="">All Tiers Allowed</option>
              {(events.find((e) => e.id === eventId)?.ticketTypes || []).map((tt: any) => (
                <option key={tt.id} value={tt.name}>{tt.name} Only</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            onClick={handleDownloadManifest}
            disabled={!online || !eventId}
          >
            <CloudDownload size={15} /> Cache ({manifestCount})
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            onClick={handleSyncNow}
            disabled={!online || pendingCount === 0}
          >
            <RefreshCw size={15} /> Sync ({pendingCount})
          </button>
          <button
            type="button"
            className={`col-span-2 sm:col-span-1 inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition ${
              cameraActive ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
            onClick={toggleCamera}
          >
            {cameraActive ? <CameraOff size={15} /> : <Camera size={15} />}
            {cameraActive ? 'Stop Camera' : 'Start Camera Scanner'}
          </button>
          <button
            type="button"
            className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => setSoundEnabled((s) => !s)}
          >
            {soundEnabled ? <Volume2 size={15} className="text-emerald-600" /> : <VolumeX size={15} className="text-slate-400" />}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>
          {online && (events.find((e) => e.id === eventId)?.ticketTypes?.length ?? 0) > 0 && (
            <button
              type="button"
              className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
              onClick={() => setBoxOfficeOpen((v) => !v)}
            >
              {boxOfficeOpen ? 'Close Box Office' : 'Box Office (Walk-In)'}
            </button>
          )}
        </div>
      </div>

      {boxOfficeOpen && online && (
        <div className="rounded-2xl border border-violet-200 bg-white p-6 shadow-sm space-y-3">
          <h3 className="text-base font-bold text-slate-900">Box Office — Issue Walk-In Pass</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!boTierId) return;
              setBoSaving(true);
              try {
                const res = await api.issueBoxOffice({
                  ticketTypeId: boTierId,
                  buyerName: boName,
                  buyerContact: boContact,
                  quantity: Math.max(1, Number(boQty || 1)),
                  paymentMethod: boMethod,
                  autoAdmit: boAutoAdmit,
                  gateLabel,
                });
                toast.success(`Walk-in pass issued (${res.booking.id.slice(0, 8)})`);
                setBoName('');
                setBoContact('');
                setBoQty('1');
                handleDownloadManifest();
              } catch (err: any) {
                toast.error(err.message || 'Failed to issue walk-in pass');
              } finally {
                setBoSaving(false);
              }
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <label>
              Ticket Tier
              <select className="mt-1" value={boTierId} onChange={(e) => setBoTierId(e.target.value)}>
                {(events.find((e) => e.id === eventId)?.ticketTypes || []).map((tt: any) => (
                  <option key={tt.id} value={tt.id}>
                    {tt.name} (₹{tt.price})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Payment Method
              <select className="mt-1" value={boMethod} onChange={(e) => setBoMethod(e.target.value as 'cash' | 'counter_upi')}>
                <option value="cash">Cash</option>
                <option value="counter_upi">Counter UPI</option>
              </select>
            </label>
            <label>
              Attendee Name
              <input className="mt-1" value={boName} onChange={(e) => setBoName(e.target.value)} required placeholder="Walk-in Guest" />
            </label>
            <label>
              Email or Phone
              <input className="mt-1" value={boContact} onChange={(e) => setBoContact(e.target.value)} required placeholder="9876543210" />
            </label>
            <label>
              Quantity
              <input
                className="mt-1 tabular-nums"
                type="text"
                inputMode="numeric"
                value={boQty}
                onChange={(e) => setBoQty(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(\d)/, '$1'))}
                onBlur={() => {
                  if (boQty === '' || boQty === '0') setBoQty('1');
                }}
              />
            </label>
            <div className="flex items-end justify-between gap-2">
              <label className="!flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 w-auto accent-violet-600"
                  checked={boAutoAdmit}
                  onChange={(e) => setBoAutoAdmit(e.target.checked)}
                />
                Admit immediately
              </label>
              <button
                type="submit"
                disabled={boSaving}
                className="rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {boSaving ? 'Issuing...' : 'Issue Pass'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div
        className={
          cameraActive
            ? 'overflow-hidden rounded-2xl border border-violet-200 bg-white p-4 shadow-sm'
            : 'hidden'
        }
      >
        <div id="tf-qr-reader" className="mx-auto max-w-sm overflow-hidden rounded-xl" />
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 mb-3">Manual QR Token Entry</h3>
        <form onSubmit={handleScan} className="flex flex-col sm:flex-row gap-2">
          <input
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="Scan or paste signed QR payload..."
            className="font-mono text-xs min-h-[44px]"
            autoFocus
          />
          <button
            className="shrink-0 min-h-[44px] rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            type="submit"
          >
            Verify & Admit
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Search size={16} className="text-violet-600" /> Search Attendee (Offline Fallback)
          </h3>
          <span className="text-[11px] text-slate-500">{manifestCount} saved</span>
        </div>
        <input
          value={attendeeSearch}
          onChange={(e) => setAttendeeSearch(e.target.value)}
          placeholder="Search by buyer name, email, phone, or booking ID..."
          className="text-xs min-h-[42px]"
        />
        {attendeeSearch.trim().length >= 2 && (
          <div className="space-y-2 pt-1">
            {searchResults.length === 0 ? (
              <p className="text-xs text-slate-500">No saved attendees match &ldquo;{attendeeSearch.trim()}&rdquo;.</p>
            ) : (
              searchResults.map((a) => (
                <div
                  key={a.bookingId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {a.buyerName} · <span className="text-violet-700">{a.ticketTypeName}</span> ({a.quantity ?? 1})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{a.buyerContact}</div>
                  </div>
                  {a.admittedCount >= a.totalQty ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      Admitted {a.admittedCount}/{a.totalQty}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleManualAdmit(a)}
                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      {a.totalQty > 1 ? `Admit (${a.admittedCount + 1}/${a.totalQty})` : 'Admit'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        {scanResult && (
          <motion.div
            key={scanResult.message + scanResult.status}
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className={`rounded-2xl border-2 p-8 text-center shadow-lg ${
              scanResult.status === 'admitted'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                : 'border-rose-500 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex justify-center">
              {scanResult.status === 'admitted' ? (
                <ShieldCheck size={52} className="text-emerald-600" />
              ) : (
                <ShieldAlert size={52} className="text-rose-600" />
              )}
            </div>
            <h2 className="mt-3 text-xl font-extrabold">{scanResult.message}</h2>
          </motion.div>
        )}
      </AnimatePresence>

      {recentScans.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Recent Scans (This Device)</h3>
          <div className="space-y-2">
            {recentScans.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <span className={s.status === 'admitted' ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                  {s.message}
                </span>
                <span className="shrink-0 text-slate-500 tabular-nums">{s.at}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
