import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Search, CheckCircle2 } from 'lucide-react';
import type {
  InventoryBalance,
  MeasurementUnit,
  ProductRecord,
  TransactionType,
} from '../types/inventory';
import { TRANSACTION_TYPE_META } from '../lib/db';
import {
  formatScaledInUnit,
  getProductEntryUnitOptions,
  getUnitById,
  resolveEntryDeltaToBaseScaled,
} from '../lib/units';
import { ProductImageView } from './ProductImageView';

interface StockActionViewProps {
  mode: 'stock_in' | 'stock_out';
  products: ProductRecord[];
  balances: Map<string, InventoryBalance>;
  units: MeasurementUnit[];
  allowNegativeStock: boolean;
  preselectedProductId?: string | null;
  onCommitTransaction: (params: {
    productId: string;
    type: TransactionType;
    deltaBaseScaled: number;
    enteredQuantityDisplay: string;
    enteredUnitLabel: string;
    note: string;
    reference: string;
  }) => Promise<void>;
  onSwitchMode: (mode: 'stock_in' | 'stock_out') => void;
  onDoneNavigateDashboard: () => void;
}

const STOCK_IN_TYPES: TransactionType[] = ['stock_in', 'customer_return', 'opening_stock', 'correction'];
const STOCK_OUT_TYPES: TransactionType[] = ['sold', 'consumed', 'damaged', 'expired', 'lost', 'supplier_return', 'correction'];

export function StockActionView({
  mode,
  products,
  balances,
  units,
  allowNegativeStock,
  preselectedProductId,
  onCommitTransaction,
  onSwitchMode,
  onDoneNavigateDashboard,
}: StockActionViewProps) {
  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    preselectedProductId || activeProducts[0]?.id || ''
  );
  const [quantityStr, setQuantityStr] = useState('');
  const [selectedUnitOptionId, setSelectedUnitOptionId] = useState('');
  const [txType, setTxType] = useState<TransactionType>(
    mode === 'stock_in' ? 'stock_in' : 'sold'
  );
  const [correctionSign, setCorrectionSign] = useState<'+' | '-'>(
    mode === 'stock_in' ? '+' : '-'
  );
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSavedSummary, setLastSavedSummary] = useState<string | null>(null);

  useEffect(() => {
    setTxType(mode === 'stock_in' ? 'stock_in' : 'sold');
    setCorrectionSign(mode === 'stock_in' ? '+' : '-');
    setError(null);
  }, [mode]);

  useEffect(() => {
    if (preselectedProductId && activeProducts.some((p) => p.id === preselectedProductId)) {
      setSelectedProductId(preselectedProductId);
    } else if (!selectedProductId && activeProducts[0]) {
      setSelectedProductId(activeProducts[0].id);
    }
  }, [preselectedProductId, activeProducts, selectedProductId]);

  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId) ?? null;
  const entryOptions = useMemo(
    () => (selectedProduct ? getProductEntryUnitOptions(selectedProduct, units) : []),
    [selectedProduct, units]
  );

  useEffect(() => {
    if (entryOptions.length > 0 && !entryOptions.some((o) => o.id === selectedUnitOptionId)) {
      setSelectedUnitOptionId(entryOptions[0].id);
    }
  }, [entryOptions, selectedUnitOptionId]);

  const selectedOption = entryOptions.find((o) => o.id === selectedUnitOptionId) ?? entryOptions[0];
  const displayUnit = selectedProduct ? getUnitById(units, selectedProduct.unitId) : null;
  const currentBalanceScaled = selectedProduct
    ? balances.get(selectedProduct.id)?.quantityBaseScaled ?? 0
    : 0;

  const isIncrease =
    txType === 'correction' ? correctionSign === '+' : mode === 'stock_in';

  const unsignedDeltaBase = useMemo(() => {
    if (!selectedProduct || !selectedOption || !displayUnit || !quantityStr.trim()) return null;
    const val = resolveEntryDeltaToBaseScaled(quantityStr, selectedOption, displayUnit);
    if (val === null || val <= 0) return null;
    return val;
  }, [selectedProduct, selectedOption, displayUnit, quantityStr]);

  const signedDeltaBase =
    unsignedDeltaBase !== null ? (isIncrease ? unsignedDeltaBase : -unsignedDeltaBase) : null;
  const projectedBalanceBase =
    signedDeltaBase !== null ? currentBalanceScaled + signedDeltaBase : null;
  const willGoNegative = projectedBalanceBase !== null && projectedBalanceBase < 0;

  const filteredPicker = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 8);
    return activeProducts
      .filter((p) =>
        [p.name, p.brand, p.sku, p.barcode].join(' ').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [activeProducts, productSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastSavedSummary(null);

    if (!selectedProduct || !selectedOption || !displayUnit) {
      setError('Please select a product.');
      return;
    }
    if (signedDeltaBase === null || unsignedDeltaBase === null) {
      setError('Enter a valid quantity greater than zero.');
      return;
    }
    if (willGoNegative && !allowNegativeStock) {
      setError(
        `Insufficient stock. Only ${formatScaledInUnit(currentBalanceScaled, displayUnit)} available.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await onCommitTransaction({
        productId: selectedProduct.id,
        type: txType,
        deltaBaseScaled: signedDeltaBase,
        enteredQuantityDisplay: quantityStr.trim(),
        enteredUnitLabel: selectedOption.symbol,
        note: note.trim(),
        reference: reference.trim(),
      });
      setLastSavedSummary(
        `${selectedProduct.name}: ${isIncrease ? '+' : '-'}${quantityStr.trim()} ${selectedOption.symbol} recorded. New balance: ${formatScaledInUnit(projectedBalanceBase!, displayUnit)}.`
      );
      setQuantityStr('');
      setNote('');
      setReference('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record stock change.');
    } finally {
      setSubmitting(false);
    }
  };

  const allowedTypes = mode === 'stock_in' ? STOCK_IN_TYPES : STOCK_OUT_TYPES;

  return (
    <div className="max-w-2xl space-y-5">
      {/* Mode switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            {mode === 'stock_in' ? 'Stock In' : 'Stock Out'}
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
            {mode === 'stock_in'
              ? 'Record received stock, returns, or upward corrections.'
              : 'Record sold, consumed, damaged, expired, or lost items.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#161B22] rounded-xl self-start">
          <button
            type="button"
            onClick={() => onSwitchMode('stock_in')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'stock_in'
                ? 'bg-[#0F6A4A] text-white'
                : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Stock In
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('stock_out')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'stock_out'
                ? 'bg-[#111827] dark:bg-[#F0F3F6] text-white dark:text-[#111827]'
                : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Stock Out
          </button>
        </div>
      </div>

      {lastSavedSummary && (
        <div className="bg-[#ECFDF5] dark:bg-[#064E3B]/35 border border-[#A7F3D0] dark:border-[#047857] rounded-2xl p-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-[#065F46] dark:text-[#6EE7B7]">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{lastSavedSummary}</span>
          </div>
          <button
            type="button"
            onClick={onDoneNavigateDashboard}
            className="text-xs font-semibold text-[#0F6A4A] dark:text-[#34D399] hover:underline whitespace-nowrap shrink-0"
          >
            Dashboard
          </button>
        </div>
      )}

      {activeProducts.length === 0 ? (
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-8 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          Add at least one product in Inventory before recording stock movements.
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-5 sm:p-6 space-y-5"
        >
          {/* Product picker */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6]">
              Select product
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter products by name, SKU, barcode…"
                className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pt-1">
              {filteredPicker.map((p) => {
                const u = getUnitById(units, p.unitId);
                const bal = balances.get(p.id)?.quantityBaseScaled ?? 0;
                const active = p.id === selectedProductId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedProductId(p.id);
                      setError(null);
                    }}
                    className={`min-h-[54px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'border-[#0F6A4A] bg-[#ECFDF5] dark:bg-[#064E3B]/35'
                        : 'border-[#E4E7EC] dark:border-[#2A313C] hover:bg-[#F9FAFB] dark:hover:bg-[#1C2128]'
                    }`}
                  >
                    <ProductImageView
                      imageId={p.thumbnailId}
                      alt={p.name}
                      variant="thumb"
                      className="w-9 h-9 rounded-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F6] truncate">
                        {p.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                        {formatScaledInUnit(bal, u)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & unit/packaging selector */}
          {selectedProduct && displayUnit && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4E7EC] dark:border-[#2A313C]">
                <div>
                  <label
                    htmlFor="stock-qty-input"
                    className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                  >
                    Quantity
                  </label>
                  <input
                    id="stock-qty-input"
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={quantityStr}
                    onChange={(e) => {
                      setQuantityStr(e.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. 2"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-base font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="stock-unit-select"
                    className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                  >
                    Unit or package
                  </label>
                  <select
                    id="stock-unit-select"
                    value={selectedUnitOptionId}
                    onChange={(e) => setSelectedUnitOptionId(e.target.value)}
                    className="w-full min-h-[48px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                  >
                    {entryOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Exact live ledger preview */}
              <div className="rounded-xl bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#E4E7EC] dark:border-[#2A313C] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Current</span>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F6]">
                    {formatScaledInUnit(currentBalanceScaled, displayUnit)}
                  </p>
                </div>
                {signedDeltaBase !== null && (
                  <>
                    <div className="text-center">
                      <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Converted delta</span>
                      <p
                        className={`font-mono font-semibold tabular-nums ${
                          isIncrease
                            ? 'text-[#0F6A4A] dark:text-[#34D399]'
                            : 'text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      >
                        {isIncrease ? '+' : '-'}
                        {formatScaledInUnit(Math.abs(signedDeltaBase), displayUnit)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">New balance</span>
                      <p
                        className={`font-mono font-bold tabular-nums ${
                          willGoNegative
                            ? 'text-[#B91C1C] dark:text-[#F87171]'
                            : 'text-[#111827] dark:text-[#F0F3F6]'
                        }`}
                      >
                        {formatScaledInUnit(projectedBalanceBase!, displayUnit)}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Transaction type selector (spec §9.1) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1.5">
                    Transaction type
                  </label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as TransactionType)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                  >
                    {allowedTypes.map((t) => (
                      <option key={t} value={t}>
                        {TRANSACTION_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>

                {txType === 'correction' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1.5">
                      Correction direction
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCorrectionSign('+')}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold ${
                          correctionSign === '+'
                            ? 'border-[#0F6A4A] bg-[#ECFDF5] dark:bg-[#064E3B]/30 text-[#0F6A4A] dark:text-[#34D399]'
                            : 'border-[#D0D5DD] dark:border-[#374151] text-[#6B7280]'
                        }`}
                      >
                        Add (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCorrectionSign('-')}
                        className={`min-h-[44px] rounded-xl border text-sm font-semibold ${
                          correctionSign === '-'
                            ? 'border-[#B91C1C] bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 text-[#B91C1C] dark:text-[#F87171]'
                            : 'border-[#D0D5DD] dark:border-[#374151] text-[#6B7280]'
                        }`}
                      >
                        Subtract (-)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1.5">
                      Bill / reference <span className="font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="e.g. INV-412"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1.5">
                  Note <span className="font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    mode === 'stock_in'
                      ? 'Supplier delivery, batch detail…'
                      : 'Counter sale, damaged pack, kitchen use…'
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
              </div>

              {error && (
                <p role="alert" className="text-sm font-medium text-[#B91C1C] dark:text-[#F87171]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || (willGoNegative && !allowNegativeStock)}
                className={`w-full min-h-[50px] rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-50 ${
                  isIncrease
                    ? 'bg-[#0F6A4A] hover:bg-[#0B5239]'
                    : 'bg-[#111827] dark:bg-[#F0F3F6] dark:text-[#111827] hover:opacity-90'
                }`}
              >
                {submitting
                  ? 'Saving to ledger…'
                  : isIncrease
                    ? 'Record Stock In'
                    : 'Record Stock Out'}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
