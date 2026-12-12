import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StockBadge } from '../components/StockBadge.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

function defaultDueDateInput() {
  const target = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

export function ItemDetailPage() {
  const { id } = useParams();
  const { refreshProfile } = useAuth();
  const [item, setItem] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [dueDate, setDueDate] = useState(defaultDueDateInput);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchItem = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/items/${id}`);
      setItem(res.data.item);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchItem();
  }, [fetchItem]);

  async function handleBorrow(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const res = await api.post(
        '/loans',
        {
          itemId: id,
          quantity: Number(quantity),
          dueDate,
        },
        {
          headers: { 'Idempotency-Key': idempotencyKey },
        }
      );
      setSuccessMsg(`Loan confirmed (ID: ${res.data.loan._id.slice(-8)})`);
      setIdempotencyKey(crypto.randomUUID());
      await Promise.all([fetchItem(), refreshProfile()]);
    } catch (err) {
      setError(extractErrorMessage(err));
      // Refetch authoritative stock on conflict so user never sees stale availability
      await fetchItem();
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !item) {
    return (
      <div className="border border-grid bg-surface p-8 font-mono text-xs uppercase tracking-wider text-muted">
        Loading item record...
      </div>
    );
  }

  if (!item) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error || 'Item not found'} />
        <Link to="/catalog" className="inline-block font-mono text-xs text-cobalt hover:underline">
          ← Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link to="/catalog" className="inline-block font-mono text-xs uppercase tracking-wider text-muted hover:text-ink">
        ← Back to Catalog
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 border border-grid bg-surface p-6 rounded-sharp space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-grid pb-5">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-muted">
                {item.category}
              </span>
              <h1 className="mt-1 text-2xl font-bold text-ink">{item.name}</h1>
            </div>
            <StockBadge
              available={item.availableQuantity}
              threshold={item.lowStockThreshold}
              isActive={item.isActive}
            />
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {item.description || 'No additional hardware notes recorded.'}
          </p>

          <div className="grid grid-cols-3 border border-grid bg-canvas divide-x divide-grid">
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Available
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                {item.availableQuantity}
              </div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Total Stock
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                {item.totalQuantity}
              </div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Storage
              </div>
              <div className="mt-1 font-mono text-sm text-ink truncate">{item.location}</div>
            </div>
          </div>
        </div>

        <div className="border border-grid bg-surface p-6 rounded-sharp">
          <h2 className="border-b border-grid pb-3 text-sm font-semibold uppercase tracking-wider text-ink">
            Borrow Equipment
          </h2>

          <form onSubmit={handleBorrow} className="mt-5 space-y-4">
            <ErrorBanner message={error} onDismiss={() => setError('')} />

            {successMsg && (
              <div className="border border-sage bg-canvas px-3 py-2.5 font-mono text-xs text-sage rounded-sharp">
                {successMsg}
              </div>
            )}

            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-muted mb-1.5">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, item.availableQuantity)}
                required
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setIdempotencyKey(crypto.randomUUID());
                }}
                className="w-full px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-muted mb-1.5">
                Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setIdempotencyKey(crypto.randomUUID());
                }}
                className="w-full px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="font-mono text-[10px] text-muted truncate">
              Key: {idempotencyKey}
            </div>

            <button
              type="submit"
              disabled={submitting || !item.isActive || item.availableQuantity < 1}
              className="w-full bg-cobalt px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed rounded-sharp"
            >
              {submitting ? 'Confirming...' : 'Confirm Borrow'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
