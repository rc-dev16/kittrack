export function StockBadge({ available, threshold = 2, isActive = true }) {
  if (!isActive) {
    return (
      <span className="inline-flex items-center gap-1.5 border border-grid bg-canvas px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-muted rounded-sharp">
        <span className="h-1.5 w-1.5 bg-muted" />
        Retired
      </span>
    );
  }

  if (available <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 border border-vermilion/40 bg-canvas px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-vermilion rounded-sharp">
        <span className="h-1.5 w-1.5 bg-vermilion" />
        Out of Stock
      </span>
    );
  }

  if (available <= threshold) {
    return (
      <span className="inline-flex items-center gap-1.5 border border-ochre/40 bg-canvas px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-ochre rounded-sharp">
        <span className="h-1.5 w-1.5 bg-ochre" />
        Low Stock
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 border border-sage/40 bg-canvas px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-sage rounded-sharp">
      <span className="h-1.5 w-1.5 bg-sage" />
      Available
    </span>
  );
}
