import { useCallback, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { PaginationControls } from '../components/PaginationControls.jsx';

export function AdminLoansPage() {
  const [loans, setLoans] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [pagination, setPagination] = useState({ hasMore: false, nextCursor: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 20 };
      if (statusFilter) params.status = statusFilter;
      if (overdueOnly) params.overdue = 'true';
      if (cursor) params.cursor = cursor;

      const res = await api.get('/loans', { params });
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

  async function handleAdminReturn(loanId) {
    setError('');
    try {
      await api.post(`/loans/${loanId}/return`);
      await fetchLoans();
    } catch (err) {
      setError(extractErrorMessage(err));
      await fetchLoans();
    }
  }

  async function handleMarkLost(loanId) {
    setError('');
    try {
      await api.post(`/loans/${loanId}/lost`);
      await fetchLoans();
    } catch (err) {
      setError(extractErrorMessage(err));
      await fetchLoans();
    }
  }

  const now = Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-grid pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
            Loan Oversight
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">All Loans</h1>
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
              <th className="px-4 py-3">Borrower</th>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Qty</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Admin Actions</th>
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
                  No loans found.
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
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{loan.userId?.name || 'Member'}</div>
                      <div className="font-mono text-xs text-muted">{loan.userId?.email}</div>
                    </td>
                    <td className="px-4 py-3 text-ink">{loan.itemName}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{loan.quantity}</td>
                    <td
                      className={`px-4 py-3 font-mono text-xs tabular-nums ${
                        isOverdue ? 'text-vermilion font-semibold' : 'text-muted'
                      }`}
                    >
                      {new Date(loan.dueDate).toLocaleDateString()}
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
                    <td className="px-4 py-3 text-right space-x-2">
                      {loan.status === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAdminReturn(loan._id)}
                            className="border border-cobalt px-2.5 py-1 font-mono text-[11px] uppercase text-cobalt hover:bg-cobalt hover:text-white rounded-sharp"
                          >
                            Return
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkLost(loan._id)}
                            className="border border-vermilion/40 px-2.5 py-1 font-mono text-[11px] uppercase text-vermilion hover:bg-vermilion hover:text-white rounded-sharp"
                          >
                            Mark Lost
                          </button>
                        </>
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
