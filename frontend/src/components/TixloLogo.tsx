export function TixloLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const markSize = size === 'sm' ? 18 : 20;
  const textCls = size === 'sm' ? 'text-base' : 'text-xl';

  return (
    <span className={`inline-flex items-center gap-2.5 font-display font-bold tracking-[-0.02em] text-ink ${textCls}`}>
      <span
        aria-hidden="true"
        className={`flex ${iconBox} items-center justify-center rounded-[8px] border border-line bg-surface`}
      >
        <svg width={markSize} height={markSize} viewBox="0 0 64 64" fill="none">
          {/* Stub 1: bottom-left to top-right */}
          <path d="M11 45 L45 11 L53 19 L19 53 Z" fill="var(--brand)" />
          {/* Stub 2: top-left to bottom-right */}
          <path d="M19 11 L53 45 L45 53 L11 19 Z" fill="var(--brand)" />
          {/* End-cap ticket notches punched out in --bg */}
          <circle cx="14.5" cy="14.5" r="3.4" fill="var(--bg)" />
          <circle cx="49.5" cy="14.5" r="3.4" fill="var(--bg)" />
          <circle cx="14.5" cy="49.5" r="3.4" fill="var(--bg)" />
          <circle cx="49.5" cy="49.5" r="3.4" fill="var(--bg)" />
          {/* Center diamond knockout */}
          <path d="M32 25 L39 32 L32 39 L25 32 Z" fill="var(--bg)" />
        </svg>
      </span>
      <span>Tixlo</span>
    </span>
  );
}
