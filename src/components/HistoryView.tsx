import { useMemo, useState } from 'react';
import { Search, Download } from 'lucide-react';
import type {
  MeasurementUnit,
  ProductRecord,
  StockTransaction,
  TransactionType,
} from '../types/inventory';
import { TRANSACTION_TYPE_META } from '../lib/db';
import { exportHistoryCsv } from '../lib/backup';
import { formatScaledInUnit, getUnitById } from '../lib/units';

type DateRange = 'today' | '7d' | '30d' | 'all';

interface HistoryViewProps {
  transactions: StockTransaction[];
  products: ProductRecord[];
  units: MeasurementUnit[];
  onOpenProduct: (productId: string) => void;
}

export function HistoryView({
  transactions,
  products,
  units,
  onOpenProduct,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [range, setRange] = useState<DateRange>('30d');

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoffMs =
      range === 'today'
        ? startOfToday
        : range === '7d'
          ? now.getTime() - 7 * 86400000
          : range === '30d'
            ? now.getTime() - 30 * 86400000
            : 0;

    return transactions.filter((tx) => {
      if (tx.createdAt < cutoffMs) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (q) {
        const hay = [
          tx.productNameSnapshot,
          tx.note,
          tx.reference,
          TRANSACTION_TYPE_META[tx.type]?.label ?? tx.type,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, typeFilter, range]);

  const stats = useMemo(() => {
    let added = 0;
    let issued = 0;
    let wastage = 0;
    for (const tx of filtered) {
      if (tx.deltaBaseScaled > 0) added++;
      else issued++;
      if (tx.type === 'damaged' || tx.type === 'expired' || tx.type === 'lost') {
        wastage++;
      }
    }
    return { added, issued, wastage };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            History
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
            Auditable transaction ledger. Corrections append new entries rather than rewriting history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportHistoryCsv(filtered, units, products)}
          disabled={filtered.length === 0}
          className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm font-medium text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Entries</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">{filtered.length}</p>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Stock Added</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-[#0F6A4A] dark:text-[#34D399]">
            {stats.added}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Stock Issued</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-[#111827] dark:text-[#F0F3F6]">
            {stats.issued}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4">
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Damaged / Lost</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1 text-[#B91C1C] dark:text-[#F87171]">
            {stats.wastage}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, note, bill reference…"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm"
            />
          </div>
          <select
            aria-label="Filter by transaction type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TransactionType | 'all')}
            className="min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm"
          >
            <option value="all">All types</option>
            {(Object.keys(TRANSACTION_TYPE_META) as TransactionType[]).map((t) => (
              <option key={t} value={t}>
                {TRANSACTION_TYPE_META[t].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#161B22] rounded-xl self-start w-fit">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: 'all', label: 'All Time' },
            ] as Array<{ id: DateRange; label: string }>
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                range === r.id
                  ? 'bg-white dark:bg-[#2A313C] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                  : 'text-[#4B5563] dark:text-[#9CA3AF]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger list */}
      <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            No ledger entries match the current filters.
          </div>
        ) : (
          <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
            {filtered.map((tx) => {
              const isIn = tx.deltaBaseScaled >= 0;
              const prod = productMap.get(tx.productId);
              const unit = prod ? getUnitById(units, prod.unitId) : getUnitById(units, tx.baseUnitId);
              return (
                <li
                  key={tx.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] dark:hover:bg-[#1C2128] transition-colors"
                >
                  <button
                    type="button"
                    disabled={!prod}
                    onClick={() => prod && onOpenProduct(prod.id)}
                    className="min-w-0 text-left flex-1 disabled:cursor-default"
                  >
                    <p className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F6] truncate">
                      {tx.productNameSnapshot}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                      {TRANSACTION_TYPE_META[tx.type]?.label ?? tx.type}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {new Date(tx.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                      {tx.reference ? ` · Ref: ${tx.reference}` : ''}
                      {tx.note ? ` · ${tx.note}` : ''}
                    </p>
                  </button>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p
                      className={`text-sm font-semibold ${
                        isIn
                          ? 'text-[#0F6A4A] dark:text-[#34D399]'
                          : 'text-[#B91C1C] dark:text-[#F87171]'
                      }`}
                    >
                      {isIn ? '+' : '-'} {tx.enteredQuantityDisplay} {tx.enteredUnitLabel}
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                      Bal: {formatScaledInUnit(tx.balanceAfterBaseScaled, unit)}
                    </p>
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
