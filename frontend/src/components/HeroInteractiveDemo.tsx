import { useState } from 'react';
import { Check, Plane, RotateCcw, ScanLine, Wifi, XCircle } from 'lucide-react';

type NetworkMode = 'online' | 'offline';
type ScanState = 'ready' | 'admitted' | 'duplicate';

export function HeroInteractiveDemo() {
  const [mode, setMode] = useState<NetworkMode>('offline');
  const [scanState, setScanState] = useState<ScanState>('ready');

  const handleScan = () => {
    setScanState((prev) => (prev === 'ready' ? 'admitted' : 'duplicate'));
  };

  const handleReset = () => {
    setScanState('ready');
  };

  const statusText =
    scanState === 'ready'
      ? 'Ready to scan'
      : scanState === 'admitted'
        ? mode === 'offline'
          ? 'Checked in · Saved on this device. Syncs when internet returns.'
          : 'Checked in · Synced'
        : mode === 'offline'
          ? 'Duplicate blocked — even offline'
          : 'Duplicate blocked';

  return (
    <div className="rounded-[20px] border border-line bg-surface p-5 sm:p-6 space-y-5 min-h-[410px] flex flex-col justify-between">
      {/* Top Row: Label + Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Interactive demo
        </span>
        <div
          role="group"
          aria-label="Network mode"
          className="inline-flex rounded-full border border-line bg-bg p-1"
        >
          <button
            type="button"
            onClick={() => setMode('online')}
            aria-pressed={mode === 'online'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition ${
              mode === 'online'
                ? 'bg-surface-2 text-ink border border-line'
                : 'text-ink-muted border border-transparent hover:text-ink'
            }`}
          >
            <Wifi size={13} strokeWidth={1.75} /> Online
          </button>
          <button
            type="button"
            onClick={() => setMode('offline')}
            aria-pressed={mode === 'offline'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition ${
              mode === 'offline'
                ? 'bg-brand text-brand-ink border border-brand'
                : 'text-ink-muted border border-transparent hover:text-ink'
            }`}
          >
            <Plane size={13} strokeWidth={1.75} /> Aeroplane mode
          </button>
        </div>
      </div>

      {/* Main Stage: Ticket Stub QR Pass + Phone Scanner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
        {/* Left: Perforated QR Pass */}
        <div className="relative rounded-[14px] border border-line bg-bg p-4 flex flex-col justify-between min-h-[212px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              General Pass
            </span>
            <span className="font-mono text-[11px] text-ink-muted">GATE A</span>
          </div>

          {/* Crisp Black-on-White QR SVG */}
          <div className="my-3 flex justify-center">
            <div className="rounded-[6px] bg-[#FAFAF7] p-2">
              <svg
                width="88"
                height="88"
                viewBox="0 0 88 88"
                aria-hidden="true"
                className="block"
              >
                <g fill="#0A0A0A">
                  <rect x="4" y="4" width="24" height="24" />
                  <rect x="8" y="8" width="16" height="16" fill="#FAFAF7" />
                  <rect x="12" y="12" width="8" height="8" />

                  <rect x="60" y="4" width="24" height="24" />
                  <rect x="64" y="8" width="16" height="16" fill="#FAFAF7" />
                  <rect x="68" y="12" width="8" height="8" />

                  <rect x="4" y="60" width="24" height="24" />
                  <rect x="8" y="64" width="16" height="16" fill="#FAFAF7" />
                  <rect x="12" y="68" width="8" height="8" />

                  <rect x="34" y="6" width="6" height="6" />
                  <rect x="46" y="6" width="8" height="6" />
                  <rect x="34" y="18" width="14" height="6" />
                  <rect x="34" y="34" width="8" height="8" />
                  <rect x="48" y="34" width="14" height="8" />
                  <rect x="70" y="34" width="12" height="6" />
                  <rect x="6" y="36" width="6" height="6" />
                  <rect x="18" y="36" width="10" height="6" />
                  <rect x="34" y="48" width="20" height="6" />
                  <rect x="62" y="48" width="6" height="14" />
                  <rect x="74" y="52" width="10" height="8" />
                  <rect x="34" y="62" width="6" height="18" />
                  <rect x="48" y="66" width="6" height="16" />
                  <rect x="62" y="70" width="12" height="6" />
                  <rect x="76" y="70" width="8" height="12" />
                </g>
              </svg>
            </div>
          </div>

          <div className="ticket-perforation pt-2.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-ink-muted">#TX-4092</span>
            {scanState !== 'ready' && (
              <span
                className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] -rotate-3 ${
                  scanState === 'admitted'
                    ? 'border-brand text-brand'
                    : 'border-danger text-danger'
                }`}
              >
                {scanState === 'admitted' ? 'ADMITTED' : 'USED'}
              </span>
            )}
          </div>
        </div>

        {/* Right: Phone Gate Scanner */}
        <div
          className={`rounded-[14px] border bg-bg p-4 flex flex-col justify-between min-h-[212px] transition-colors ${
            scanState === 'admitted'
              ? 'border-brand'
              : scanState === 'duplicate'
                ? 'border-danger'
                : 'border-line'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Gate Scanner
            </span>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted inline-flex items-center gap-1">
              {mode === 'offline' ? (
                <>
                  <Plane size={11} strokeWidth={1.75} className="text-ink" /> No signal
                </>
              ) : (
                <>
                  <Wifi size={11} strokeWidth={1.75} className="text-ink" /> Online
                </>
              )}
            </span>
          </div>

          <div className="my-3 flex flex-col items-center justify-center text-center gap-2 min-h-[96px]">
            {scanState === 'ready' && (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-ink-muted">
                  <ScanLine size={22} strokeWidth={1.75} />
                </div>
                <div className="text-[15px] font-semibold text-ink">Point at pass</div>
              </>
            )}
            {scanState === 'admitted' && (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-brand text-brand">
                  <Check size={24} strokeWidth={2.5} />
                </div>
                <div className="text-[16px] font-bold text-ink">Checked in</div>
              </>
            )}
            {scanState === 'duplicate' && (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-danger text-danger">
                  <XCircle size={24} strokeWidth={2} />
                </div>
                <div className="text-[16px] font-bold text-danger">Already checked in</div>
              </>
            )}
          </div>

          <div className="ticket-perforation pt-2.5 text-center font-mono text-[11px] text-ink-muted">
            {scanState === 'ready'
              ? 'Tap Scan pass below'
              : scanState === 'admitted'
                ? 'Tap again to test duplicate'
                : 'Second entry blocked'}
          </div>
        </div>
      </div>

      {/* Controls + Live Status */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleScan}
            className="btn-primary flex-1 min-h-[44px] text-[14px]"
          >
            <ScanLine size={16} strokeWidth={1.75} /> Scan pass
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="btn-secondary min-h-[44px] text-[14px]"
          >
            <RotateCcw size={15} strokeWidth={1.75} /> Reset
          </button>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 text-[13px] font-medium ${
            scanState === 'admitted'
              ? 'border-brand bg-bg text-ink'
              : scanState === 'duplicate'
                ? 'border-danger bg-bg text-danger'
                : 'border-line bg-bg text-ink-muted'
          }`}
        >
          {scanState === 'admitted' && <Check size={16} strokeWidth={2.25} className="text-brand shrink-0 mt-0.5" />}
          {scanState === 'duplicate' && <XCircle size={16} strokeWidth={2} className="text-danger shrink-0 mt-0.5" />}
          {scanState === 'ready' && <ScanLine size={15} strokeWidth={1.75} className="text-ink-muted shrink-0 mt-0.5" />}
          <span>Status: {statusText}</span>
        </div>
      </div>
    </div>
  );
}
