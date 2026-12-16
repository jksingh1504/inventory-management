import { useMemo, useState } from 'react';
import { Search, Plus, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type {
  CategoryRecord,
  InventoryBalance,
  MeasurementUnit,
  NotificationSettings,
  ProductRecord,
} from '../types/inventory';
import { evaluateStockHealth, getHealthToneClasses } from '../lib/stockHealth';
import { formatScaledInUnit, getUnitById } from '../lib/units';
import { ProductImageView } from './ProductImageView';

export type InventoryFilter = 'all' | 'restock' | 'healthy' | 'out' | 'archived';
type SortOption = 'name' | 'pct_asc' | 'pct_desc' | 'updated';

interface InventoryViewProps {
  products: ProductRecord[];
  balances: Map<string, InventoryBalance>;
  categories: CategoryRecord[];
  units: MeasurementUnit[];
  notificationSettings: NotificationSettings;
  initialFilter?: InventoryFilter;
  onAddProduct: () => void;
  onOpenProduct: (productId: string) => void;
  onQuickStockAction: (mode: 'stock_in' | 'stock_out', productId: string) => void;
}

export function InventoryView({
  products,
  balances,
  categories,
  units,
  notificationSettings,
  initialFilter = 'all',
  onAddProduct,
  onOpenProduct,
  onQuickStockAction,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InventoryFilter>(initialFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products
      .map((product) => {
        const balance = balances.get(product.id);
        const health = evaluateStockHealth(product, balance, notificationSettings);
        return { product, balance, health };
      })
      .filter(({ product, health }) => {
        if (filter === 'archived') {
          if (!product.archived) return false;
        } else {
          if (product.archived) return false;
          if (filter === 'restock' && !['low', 'critical', 'out_of_stock'].includes(health.status)) {
            return false;
          }
          if (filter === 'healthy' && health.status !== 'healthy' && health.status !== 'moderate') {
            return false;
          }
          if (filter === 'out' && health.status !== 'out_of_stock') {
            return false;
          }
        }

        if (categoryFilter !== 'all') {
          if (categoryFilter === 'none' && product.categoryId !== null) return false;
          if (categoryFilter !== 'none' && product.categoryId !== categoryFilter) return false;
        }

        if (q) {
          const hay = [
            product.name,
            product.brand,
            product.sku,
            product.barcode,
            product.storageLocation,
            product.categoryId ? categoryMap.get(product.categoryId) ?? '' : '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'pct_asc':
          return a.health.percentage - b.health.percentage;
        case 'pct_desc':
          return b.health.percentage - a.health.percentage;
        case 'updated':
          return (b.balance?.updatedAt ?? b.product.updatedAt) - (a.balance?.updatedAt ?? a.product.updatedAt);
        case 'name':
        default:
          return a.product.name.localeCompare(b.product.name);
      }
    });

    return list;
  }, [products, balances, notificationSettings, search, filter, categoryFilter, sortBy, categoryMap]);

  const filterTabs: Array<{ id: InventoryFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'restock', label: 'Needs Restock' },
    { id: 'out', label: 'Out of Stock' },
    { id: 'healthy', label: 'Stocked' },
    { id: 'archived', label: 'Archived' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            Inventory
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
            {enriched.length} product{enriched.length === 1 ? '' : 's'} shown
          </p>
        </div>
        <button
          type="button"
          onClick={onAddProduct}
          className="min-h-[44px] px-4 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Search + filter toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, brand, SKU, barcode, location…"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm text-[#111827] dark:text-[#F0F3F6]"
            />
          </div>
          <div className="flex gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm text-[#111827] dark:text-[#F0F3F6] flex-1 sm:flex-none"
            >
              <option value="all">All categories</option>
              <option value="none">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm text-[#111827] dark:text-[#F0F3F6] flex-1 sm:flex-none"
            >
              <option value="name">Sort: A–Z</option>
              <option value="pct_asc">Sort: Lowest %</option>
              <option value="pct_desc">Sort: Highest %</option>
              <option value="updated">Sort: Recently updated</option>
            </select>
          </div>
        </div>

        {/* Interactive segmented filter control */}
        <div className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#161B22] rounded-xl overflow-x-auto">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#2A313C] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product list */}
      <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl overflow-hidden">
        {enriched.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              No matching products found.
            </p>
            {filter === 'all' && !search && (
              <button
                type="button"
                onClick={onAddProduct}
                className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] text-white text-sm font-semibold"
              >
                Add your first product
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
            {enriched.map(({ product, balance, health }) => {
              const unit = getUnitById(units, product.unitId);
              const qtyText = formatScaledInUnit(balance?.quantityBaseScaled ?? 0, unit);
              const tone = getHealthToneClasses(health.status);
              const catName = product.categoryId ? categoryMap.get(product.categoryId) : null;
              return (
                <li
                  key={product.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center gap-3 hover:bg-[#F9FAFB] dark:hover:bg-[#1C2128] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="flex items-center gap-3.5 flex-1 min-w-0 text-left"
                  >
                    <ProductImageView
                      imageId={product.thumbnailId}
                      alt={product.name}
                      variant="thumb"
                      className="w-11 h-11 rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F6] truncate">
                        {product.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                        {[
                          catName,
                          product.storageLocation,
                          health.isSnoozed ? 'Snoozed' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || `Ref: ${formatScaledInUnit(health.referenceBaseScaled, unit)}`}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1 w-24 sm:w-32 rounded-full bg-[#F2F4F7] dark:bg-[#2A313C] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${tone.bar}`}
                            style={{ width: `${Math.min(100, Math.max(health.percentage, (balance?.quantityBaseScaled ?? 0) > 0 ? 3 : 0))}%` }}
                          />
                        </div>
                        <span className={`text-[11px] font-medium ${tone.text}`}>
                          {health.label}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-mono font-bold tabular-nums text-[#111827] dark:text-[#F0F3F6]">
                        {qtyText}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                        {health.percentage}%
                      </p>
                    </div>
                    {!product.archived && (
                      <div className="hidden sm:flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onQuickStockAction('stock_in', product.id)}
                          aria-label={`Stock in ${product.name}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E4E7EC] dark:border-[#2A313C] text-[#0F6A4A] dark:text-[#34D399] hover:bg-[#ECFDF5] dark:hover:bg-[#064E3B]/30 flex items-center justify-center"
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickStockAction('stock_out', product.id)}
                          aria-label={`Stock out ${product.name}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E4E7EC] dark:border-[#2A313C] text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] flex items-center justify-center"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
