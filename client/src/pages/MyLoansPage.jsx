import { useCallback, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { PaginationControls } from '../components/PaginationControls.jsx';

export function MyLoansPage() {
  const { refreshProfile } = useAuth();
  const [loans, setLoans] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [pagination, setPagination] = useState({ hasMore: false, nextCursor: null });
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState(null);
  const [error, setError] = useState('');

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 15 };
      if (statusFilter) params.status = statusFilter;
      if (overdueOnly) params.overdue = 'true';
      if (cursor) params.cursor = cursor;

      const res = await api.get('/loans/my', { params });
      setLoans(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, overdueOnly, cursor]);

  useEffect(() => {
    fetchLoans();
  }, [fetchLoans]);

  async function handleReturn(loanId) {
    setError('');
    setReturningId(loanId);
    try {
      await api.post(`/loans/${loanId}/return`);
      await Promise.all([fetchLoans(), refreshProfile()]);
    } catch (err) {
      setError(extractErrorMessage(err));
      await fetchLoans();
    } finally {
      setReturningId(null);
    }
  }

  const now = Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-grid pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
            Personal Borrowing
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">My Loans</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCursor(null);
            }}
            className="px-3 py-1.5 text-xs uppercase tracking-wider"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="returned">Returned</option>
            <option value="lost">Lost</option>
          </select>

          <label className="flex items-center gap-2 border border-grid bg-surface px-3 py-1.5 text-xs uppercase tracking-wider text-muted cursor-pointer rounded-sharp">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setCursor(null);
              }}
              className="accent-vermilion"
            />
            Overdue Only
          </label>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="overflow-x-auto border border-grid bg-surface rounded-sharp">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-grid bg-canvas font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Qty</th>
              <th className="px-4 py-3">Borrowed</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-muted">
                  Loading loans...
                </td>
              </tr>
            ) : loans.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-muted">
                  No loan records found.
                </td>
              </tr>
            ) : (
              loans.map((loan) => {
                const isOverdue =
                  loan.status === 'active' && new Date(loan.dueDate).getTime() < now;
                return (
                  <tr
                    key={loan._id}
                    className={isOverdue ? 'bg-vermilion/5' : 'hover:bg-surface-hover'}
                  >
                    <td className="px-4 py-3 font-medium text-ink">
                      {loan.itemName}
                      <div className="font-mono text-[10px] text-muted">{loan._id}</div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{loan.quantity}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-muted">
                      {new Date(loan.borrowedAt).toLocaleDateString()}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono text-xs tabular-nums ${
                        isOverdue ? 'text-vermilion font-semibold' : 'text-muted'
                      }`}
                    >
                      {new Date(loan.dueDate).toLocaleDateString()}
                      {isOverdue && ' (OVERDUE)'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase">
                      <span
                        className={
                          loan.status === 'returned'
                            ? 'text-sage'
                            : loan.status === 'lost' || isOverdue
                              ? 'text-vermilion'
                              : 'text-cobalt'
                        }
                      >
                        {isOverdue ? 'overdue' : loan.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {loan.status === 'active' ? (
                        <button
                          type="button"
                          disabled={returningId === loan._id}
                          onClick={() => handleReturn(loan._id)}
                          className="border border-cobalt bg-cobalt/10 px-3 py-1 font-mono text-xs uppercase tracking-wider text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-40 rounded-sharp transition-colors"
                        >
                          {returningId === loan._id ? 'Returning...' : 'Return'}
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationControls
        hasMore={pagination.hasMore}
        canGoBackCursor={Boolean(cursor)}
        onNextCursor={() => setCursor(pagination.nextCursor)}
        onResetCursor={() => setCursor(null)}
      />
    </div>
  );
}
