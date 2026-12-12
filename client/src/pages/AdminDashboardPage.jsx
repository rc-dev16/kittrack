import { useCallback, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function AdminDashboardPage() {
  const [summary, setSummary] = useState(null);
  const [overdueLoans, setOverdueLoans] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [reconcileReport, setReconcileReport] = useState(null);
  const [reconciling, setReconciling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overdueRes, itemsRes] = await Promise.all([
        api.get('/loans', { params: { overdue: 'true', limit: 10 } }),
        api.get('/items', { params: { limit: 100 } }),
      ]);

      setOverdueLoans(overdueRes.data.items);
      const lowStock = itemsRes.data.items.filter(
        (it) => it.availableQuantity <= (it.lowStockThreshold ?? 2)
      );
      setLowStockItems(lowStock);

      try {
        const analyticsRes = await api.get('/analytics/summary');
        setSummary(analyticsRes.data.summary);
      } catch {
        const activeLoansRes = await api.get('/loans', { params: { status: 'active', limit: 100 } });
        setSummary({
          totalActiveLoans: activeLoansRes.data.items.length,
          overdueLoansCount: overdueRes.data.items.length,
          lowStockItemsCount: lowStock.length,
          totalItemsCount: itemsRes.data.pagination?.total ?? itemsRes.data.items.length,
          topBorrowedItems: [],
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleReconcile() {
    setError('');
    setReconciling(true);
    try {
      const res = await api.post('/loans/reconcile');
      setReconcileReport(res.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setReconciling(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-grid pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
            Operations Overview
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Admin Dashboard</h1>
        </div>

        <button
          type="button"
          disabled={reconciling}
          onClick={handleReconcile}
          className="border border-cobalt bg-cobalt/10 px-4 py-2 font-mono text-xs uppercase tracking-wider text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-40 rounded-sharp transition-colors"
        >
          {reconciling ? 'Running Snapshot...' : 'Run Snapshot Reconciliation'}
        </button>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {reconcileReport && (
        <div
          className={`border p-4 font-mono text-xs rounded-sharp ${
            reconcileReport.mismatchCount === 0
              ? 'border-sage bg-surface text-sage'
              : 'border-vermilion bg-surface text-vermilion'
          }`}
        >
          Reconciliation @ {new Date(reconcileReport.snapshotAt).toLocaleString()} — Checked{' '}
          {reconcileReport.totalItemsChecked} items, Mismatches: {reconcileReport.mismatchCount}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="border border-grid bg-surface p-5 rounded-sharp">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Active Loans
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-cobalt">
            {loading ? '—' : (summary?.totalActiveLoans ?? 0)}
          </div>
        </div>

        <div className="border border-grid bg-surface p-5 rounded-sharp">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Overdue Loans
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-vermilion">
            {loading ? '—' : (summary?.overdueLoansCount ?? 0)}
          </div>
        </div>

        <div className="border border-grid bg-surface p-5 rounded-sharp">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Low Stock Items
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-ochre">
            {loading ? '—' : (summary?.lowStockItemsCount ?? 0)}
          </div>
        </div>

        <div className="border border-grid bg-surface p-5 rounded-sharp">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Active Catalog SKUs
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-ink">
            {loading ? '—' : (summary?.totalItemsCount ?? 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="border border-grid bg-surface rounded-sharp">
          <div className="border-b border-grid px-5 py-3.5 font-mono text-xs uppercase tracking-wider text-vermilion">
            Overdue Loans
          </div>
          <div className="divide-y divide-grid">
            {overdueLoans.length === 0 ? (
              <div className="p-5 font-mono text-xs text-muted">No overdue loans.</div>
            ) : (
              overdueLoans.map((loan) => (
                <div key={loan._id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <div className="font-medium text-ink">{loan.itemName}</div>
                    <div className="font-mono text-xs text-muted">
                      {loan.userId?.name || 'Member'} ({loan.userId?.email || '—'})
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums text-vermilion">
                    Qty {loan.quantity} · Due {new Date(loan.dueDate).toLocaleDateString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border border-grid bg-surface rounded-sharp">
          <div className="border-b border-grid px-5 py-3.5 font-mono text-xs uppercase tracking-wider text-ochre">
            Low Stock Alerts
          </div>
          <div className="divide-y divide-grid">
            {lowStockItems.length === 0 ? (
              <div className="p-5 font-mono text-xs text-muted">All items above threshold.</div>
            ) : (
              lowStockItems.map((item) => (
                <div key={item._id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <div className="font-medium text-ink">{item.name}</div>
                    <div className="font-mono text-xs text-muted">{item.location}</div>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-ochre">
                    {item.availableQuantity} / {item.totalQuantity}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
