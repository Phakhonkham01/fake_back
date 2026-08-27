export function Logo({ size = 36, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="lb-logo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={light ? '#ffffff' : '#1d4ed8'} />
            <stop offset="1" stopColor={light ? '#dbeafe' : '#0ea5e9'} />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="url(#lb-logo)" />
        <path d="M14 26h36L32 14 14 26Z" fill={light ? '#1d4ed8' : '#ffffff'} />
        <rect x="18" y="30" width="5" height="16" rx="1.5" fill={light ? '#1d4ed8' : '#ffffff'} />
        <rect x="29.5" y="30" width="5" height="16" rx="1.5" fill={light ? '#1d4ed8' : '#ffffff'} />
        <rect x="41" y="30" width="5" height="16" rx="1.5" fill={light ? '#1d4ed8' : '#ffffff'} />
        <rect x="14" y="48" width="36" height="4" rx="2" fill={light ? '#1d4ed8' : '#ffffff'} />
      </svg>
      <span
        className={[
          'text-[17px] font-bold tracking-tight',
          light ? 'text-white' : 'text-ink-900',
        ].join(' ')}
      >
        LaoBank
        <span className={light ? 'text-white/70' : 'text-brand-600'}> Simulator</span>
      </span>
    </span>
  );
}
