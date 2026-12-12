export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-4 border border-vermilion bg-surface px-4 py-3 text-sm text-ink rounded-sharp"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-1.5 h-2 w-2 shrink-0 bg-vermilion" />
        <span className="font-mono text-xs leading-relaxed text-vermilion">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="font-mono text-xs uppercase tracking-wider text-muted hover:text-ink"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
