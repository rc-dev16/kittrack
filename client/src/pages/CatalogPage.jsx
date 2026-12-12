import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api.js';
import { StockBadge } from '../components/StockBadge.jsx';
import { PaginationControls } from '../components/PaginationControls.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function CatalogPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (search.trim()) params.search = search.trim();
      if (category.trim()) params.category = category.trim();
      if (inStockOnly) params.inStock = 'true';

      const res = await api.get('/items', { params });
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, category, inStockOnly]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    fetchCatalog();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-grid pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted mb-1">
            Equipment Directory
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Lab Catalog</h1>
        </div>
        <div className="font-mono text-xs text-muted tabular-nums">
          Showing {items.length} of {pagination.total} items
        </div>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="grid grid-cols-1 gap-3 border border-grid bg-surface p-4 sm:grid-cols-4 rounded-sharp"
      >
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search ESP32, LoRa, sensor..."
          className="px-3 py-2 text-sm sm:col-span-2"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          placeholder="Category (e.g. Microcontrollers)"
          className="px-3 py-2 text-sm"
        />
        <label className="flex items-center justify-between border border-grid bg-canvas px-3 py-2 text-xs uppercase tracking-wider text-muted cursor-pointer rounded-sharp">
          <span>In Stock Only</span>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 accent-cobalt"
          />
        </label>
      </form>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 border border-grid bg-surface p-5 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-grid bg-surface p-10 text-center font-mono text-xs uppercase tracking-wider text-muted">
          No equipment matches the current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link
              key={item._id}
              to={`/items/${item._id}`}
              className="group flex flex-col justify-between border border-grid bg-surface p-5 hover:border-cobalt hover:bg-surface-hover transition-colors rounded-sharp"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                    {item.category}
                  </span>
                  <StockBadge
                    available={item.availableQuantity}
                    threshold={item.lowStockThreshold}
                    isActive={item.isActive}
                  />
                </div>
                <h2 className="text-lg font-semibold text-ink group-hover:text-cobalt transition-colors">
                  {item.name}
                </h2>
                <p className="mt-1.5 text-xs text-muted line-clamp-2">
                  {item.description || 'Shared laboratory equipment'}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-grid pt-3 font-mono text-xs tabular-nums">
                <span className="text-muted">{item.location}</span>
                <span className="text-ink">
                  <strong>{item.availableQuantity}</strong> / {item.totalQuantity} avail
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <PaginationControls
        page={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={setPage}
      />
    </div>
  );
}
