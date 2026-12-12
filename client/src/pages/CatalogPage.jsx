import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api.js';
import { StockBadge } from '../components/StockBadge.jsx';
import { PaginationControls } from '../components/PaginationControls.jsx';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function CatalogPage() {
  const [items, setItems] = useState([]);
  const [catalogOptions, setCatalogOptions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [selectedItemId, setSelectedItemId] = useState('');
  const [category, setCategory] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const res = await api.get('/items', { params: { page: 1, limit: 100 } });
        if (active) {
          setCatalogOptions(res.data.items || []);
        }
      } catch {
        // Primary catalog fetch handles error surfacing
      }
    }
    loadOptions();
    return () => {
      active = false;
    };
  }, []);

  const categoryOptions = useMemo(() => {
    return Array.from(new Set(catalogOptions.map((item) => item.category))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [catalogOptions]);

  const itemOptions = useMemo(() => {
    const filtered = category
      ? catalogOptions.filter((item) => item.category === category)
      : catalogOptions;
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [catalogOptions, category]);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (selectedItemId) {
        const res = await api.get(`/items/${selectedItemId}`);
        const item = res.data.item;
        const matchesStock = !inStockOnly || item.availableQuantity > 0;
        const matchesCat = !category || item.category === category;
        const visible = item && matchesStock && matchesCat ? [item] : [];
        setItems(visible);
        setPagination({ page: 1, totalPages: 1, total: visible.length });
      } else {
        const params = { page, limit: 12 };
        if (category) params.category = category;
        if (inStockOnly) params.inStock = 'true';

        const res = await api.get('/items', { params });
        setItems(res.data.items);
        setPagination(res.data.pagination);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, selectedItemId, category, inStockOnly]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  function handleResetFilters() {
    setSelectedItemId('');
    setCategory('');
    setInStockOnly(false);
    setPage(1);
  }

  const hasActiveFilters = Boolean(selectedItemId || category || inStockOnly);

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

      <div className="grid grid-cols-1 gap-3 border border-grid bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 rounded-sharp">
        <div>
          <label className="block font-mono text-[10px] uppercase tracking-wider text-muted mb-1">
            Category
          </label>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              const nextCategory = e.target.value;
              setCategory(nextCategory);
              if (
                selectedItemId &&
                nextCategory &&
                catalogOptions.find((i) => i._id === selectedItemId)?.category !== nextCategory
              ) {
                setSelectedItemId('');
              }
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-mono text-[10px] uppercase tracking-wider text-muted mb-1">
            Equipment Item
          </label>
          <select
            aria-label="Filter by equipment item"
            value={selectedItemId}
            onChange={(e) => {
              setSelectedItemId(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 text-sm"
          >
            <option value="">All Equipment</option>
            {itemOptions.map((opt) => (
              <option key={opt._id} value={opt._id}>
                {opt.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <label className="flex w-full items-center justify-between border border-grid bg-canvas px-3 py-2 text-xs uppercase tracking-wider text-muted cursor-pointer rounded-sharp h-[38px]">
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
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={handleResetFilters}
            className="w-full h-[38px] border border-grid bg-canvas px-3 py-2 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-sharp transition-colors"
          >
            Reset Filters
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 border border-grid bg-surface p-5 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-grid bg-surface p-10 text-center font-mono text-xs uppercase tracking-wider text-muted">
          No equipment matches the selected filters.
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
