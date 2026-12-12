import { useCallback, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api.js';
import { StockBadge } from '../components/StockBadge.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function AdminInventoryPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create form
  const [newItem, setNewItem] = useState({
    name: '',
    category: '',
    description: '',
    totalQuantity: 5,
    lowStockThreshold: 2,
    location: '',
  });
  const [creating, setCreating] = useState(false);

  // Stock adjustment modal
  const [editingItem, setEditingItem] = useState(null);
  const [editTotal, setEditTotal] = useState(0);
  const [editReason, setEditReason] = useState('');

  // Ledger drawer
  const [ledgerItem, setLedgerItem] = useState(null);
  const [movements, setMovements] = useState([]);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/items', { params: { includeRetired: 'true', limit: 100 } });
      setItems(res.data.items);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      await api.post('/items', {
        ...newItem,
        totalQuantity: Number(newItem.totalQuantity),
        lowStockThreshold: Number(newItem.lowStockThreshold),
      });
      setNewItem({
        name: '',
        category: '',
        description: '',
        totalQuantity: 5,
        lowStockThreshold: 2,
        location: '',
      });
      await fetchItems();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    if (!editingItem) return;
    setError('');
    try {
      await api.patch(`/items/${editingItem._id}`, {
        totalQuantity: Number(editTotal),
        reason: editReason.trim() || 'Admin stock adjustment',
      });
      setEditingItem(null);
      setEditReason('');
      await fetchItems();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleRetire(itemId) {
    setError('');
    try {
      await api.post(`/items/${itemId}/retire`);
      await fetchItems();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function openLedger(item) {
    setLedgerItem(item);
    setMovements([]);
    try {
      const res = await api.get(`/items/${item._id}/movements`, { params: { limit: 50 } });
      setMovements(res.data.items);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-grid pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
          Stock Management
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Admin Inventory</h1>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <form
        onSubmit={handleCreate}
        className="border border-grid bg-surface p-5 rounded-sharp space-y-4"
      >
        <div className="font-mono text-xs uppercase tracking-wider text-muted">
          Add Equipment Item
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <input
            type="text"
            required
            placeholder="Name (e.g. ESP32 DevKit)"
            value={newItem.name}
            onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
            className="px-3 py-2 text-sm lg:col-span-2"
          />
          <input
            type="text"
            required
            placeholder="Category"
            value={newItem.category}
            onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
            className="px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Location (Shelf B)"
            value={newItem.location}
            onChange={(e) => setNewItem({ ...newItem, location: e.target.value })}
            className="px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            required
            placeholder="Total Qty"
            value={newItem.totalQuantity}
            onChange={(e) => setNewItem({ ...newItem, totalQuantity: e.target.value })}
            className="px-3 py-2 font-mono text-sm tabular-nums"
          />
          <button
            type="submit"
            disabled={creating}
            className="bg-cobalt px-4 py-2 text-xs font-semibold uppercase tracking-widest text-white hover:opacity-90 disabled:opacity-40 rounded-sharp"
          >
            {creating ? 'Adding...' : 'Create Item'}
          </button>
        </div>
        <input
          type="text"
          placeholder="Description (optional)"
          value={newItem.description}
          onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
          className="w-full px-3 py-2 text-sm"
        />
      </form>

      <div className="overflow-x-auto border border-grid bg-surface rounded-sharp">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-grid bg-canvas font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Equipment</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-muted">
                  Loading inventory...
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item._id} className="hover:bg-surface-hover">
                  <td className="px-4 py-3 font-medium text-ink">{item.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{item.category}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{item.location}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">
                    {item.availableQuantity} / {item.totalQuantity}
                  </td>
                  <td className="px-4 py-3">
                    <StockBadge
                      available={item.availableQuantity}
                      threshold={item.lowStockThreshold}
                      isActive={item.isActive}
                    />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setEditTotal(item.totalQuantity);
                        setEditReason('');
                      }}
                      className="border border-grid px-2.5 py-1 font-mono text-[11px] uppercase text-ink hover:border-cobalt rounded-sharp"
                    >
                      Adjust
                    </button>
                    <button
                      type="button"
                      onClick={() => openLedger(item)}
                      className="border border-grid px-2.5 py-1 font-mono text-[11px] uppercase text-muted hover:text-ink rounded-sharp"
                    >
                      Ledger
                    </button>
                    {item.isActive && (
                      <button
                        type="button"
                        onClick={() => handleRetire(item._id)}
                        className="border border-vermilion/40 px-2.5 py-1 font-mono text-[11px] uppercase text-vermilion hover:bg-vermilion hover:text-white rounded-sharp"
                      >
                        Retire
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
          <form
            onSubmit={handleAdjustSubmit}
            className="w-full max-w-md border border-grid bg-surface p-6 space-y-4 rounded-sharp"
          >
            <h2 className="text-lg font-bold text-ink">
              Delta Stock Edit: {editingItem.name}
            </h2>
            <p className="font-mono text-xs text-muted tabular-nums">
              Current: {editingItem.availableQuantity} available / {editingItem.totalQuantity} total
            </p>
            <div>
              <label className="block font-mono text-xs uppercase text-muted mb-1">
                New Total Quantity
              </label>
              <input
                type="number"
                min={0}
                required
                value={editTotal}
                onChange={(e) => setEditTotal(e.target.value)}
                className="w-full px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block font-mono text-xs uppercase text-muted mb-1">
                Reason (recorded in ledger)
              </label>
              <input
                type="text"
                required
                placeholder="Restock / Damaged / Audit recount"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="border border-grid px-4 py-2 font-mono text-xs uppercase text-muted hover:text-ink rounded-sharp"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-cobalt px-4 py-2 font-mono text-xs uppercase text-white rounded-sharp"
              >
                Apply Delta
              </button>
            </div>
          </form>
        </div>
      )}

      {ledgerItem && (
        <div className="border border-grid bg-surface p-5 rounded-sharp space-y-3">
          <div className="flex items-center justify-between border-b border-grid pb-3">
            <h2 className="font-mono text-xs uppercase tracking-wider text-ink">
              StockMovement Ledger — {ledgerItem.name}
            </h2>
            <button
              type="button"
              onClick={() => setLedgerItem(null)}
              className="font-mono text-xs uppercase text-muted hover:text-ink"
            >
              Close ×
            </button>
          </div>
          <div className="divide-y divide-grid font-mono text-xs">
            {movements.map((m) => (
              <div key={m._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="uppercase text-cobalt">{m.type}</span>
                <span className="tabular-nums">
                  avail: {m.delta >= 0 ? `+${m.delta}` : m.delta} | total:{' '}
                  {m.totalDelta >= 0 ? `+${m.totalDelta}` : m.totalDelta}
                </span>
                <span className="text-muted">{m.reason}</span>
                <span className="text-muted tabular-nums">
                  {new Date(m.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
