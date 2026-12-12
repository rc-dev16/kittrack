import { useCallback, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { PaginationControls } from '../components/PaginationControls.jsx';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      const res = await api.get('/users', { params });
      setUsers(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function toggleStatus(target) {
    setError('');
    try {
      await api.patch(`/users/${target._id}/status`, { isActive: !target.isActive });
      await fetchUsers();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function toggleRole(target) {
    setError('');
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    try {
      await api.patch(`/users/${target._id}/role`, { role: nextRole });
      await fetchUsers();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-grid pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
            Access Control
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Users</h1>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or email..."
          className="px-3 py-2 text-sm sm:w-64"
        />
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="overflow-x-auto border border-grid bg-surface rounded-sharp">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-grid bg-canvas font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Active Loans</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-muted">
                  Loading users...
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = String(u._id) === String(currentUser?._id);
                return (
                  <tr key={u._id} className="hover:bg-surface-hover">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{u.name}</div>
                      <div className="font-mono text-xs text-muted">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs uppercase text-ink">{u.role}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{u.activeLoanCount}</td>
                    <td className="px-4 py-3 font-mono text-xs uppercase">
                      <span className={u.isActive ? 'text-sage' : 'text-vermilion'}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => toggleRole(u)}
                        className="border border-grid px-2.5 py-1 font-mono text-[11px] uppercase text-ink hover:border-cobalt disabled:opacity-30 rounded-sharp"
                      >
                        {u.role === 'admin' ? 'Demote' : 'Promote'}
                      </button>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => toggleStatus(u)}
                        className="border border-grid px-2.5 py-1 font-mono text-[11px] uppercase text-muted hover:text-vermilion disabled:opacity-30 rounded-sharp"
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationControls
        page={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={setPage}
      />
    </div>
  );
}
