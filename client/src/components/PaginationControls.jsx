export function PaginationControls({
  page,
  totalPages,
  onPageChange,
  hasMore,
  onNextCursor,
  onResetCursor,
  canGoBackCursor = false,
}) {
  if (typeof onNextCursor === 'function') {
    return (
      <div className="flex items-center justify-between border-t border-grid pt-4 mt-6">
        <span className="font-mono text-xs text-muted uppercase tracking-wider">
          Cursor Pagination
        </span>
        <div className="flex items-center gap-2">
          {canGoBackCursor && (
            <button
              type="button"
              onClick={onResetCursor}
              className="border border-grid bg-surface px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover rounded-sharp"
            >
              First Page
            </button>
          )}
          <button
            type="button"
            disabled={!hasMore}
            onClick={onNextCursor}
            className="border border-grid bg-surface px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-sharp"
          >
            Next →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between border-t border-grid pt-4 mt-6">
      <span className="font-mono text-xs text-muted tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="border border-grid bg-surface px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-sharp"
        >
          ← Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="border border-grid bg-surface px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-sharp"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
