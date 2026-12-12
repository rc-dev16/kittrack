export function BrandLogo({ size = 'md', showTag = false, tagText = 'Lab Gear & Equipment' }) {
  const iconSize = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-8 w-8' : 'h-7 w-7';

  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={`${iconSize} shrink-0`}
      >
        <rect width="32" height="32" rx="2" fill="#0D0E10" />
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="1.25"
          stroke="#262A30"
          strokeWidth="1.5"
        />
        <rect x="6" y="6" width="6" height="20" fill="#F2F4F7" />
        <polygon points="14,16 25,6 26,6 26,11 18,16 26,21 26,26 25,26" fill="#3B6FD8" />
        <rect x="21" y="6" width="5" height="5" fill="#3E9B6F" />
      </svg>

      <span className="font-sans text-sm font-bold uppercase tracking-[0.2em] text-ink">
        KitTrack
      </span>

      {showTag && (
        <span className="hidden sm:inline-block border-l border-grid pl-3 font-mono text-[11px] uppercase tracking-wider text-muted">
          {tagText}
        </span>
      )}
    </span>
  );
}
