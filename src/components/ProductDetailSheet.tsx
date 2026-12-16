import {
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Archive,
  RotateCcw,
  Trash2,
  BellOff,
  Bell,
} from 'lucide-react';
import type {
  CategoryRecord,
  InventoryBalance,
  MeasurementUnit,
  NotificationSettings,
  ProductRecord,
  StockTransaction,
  SupplierRecord,
} from '../types/inventory';
import { TRANSACTION_TYPE_META } from '../lib/db';
import { evaluateStockHealth, getHealthToneClasses } from '../lib/stockHealth';
import { formatScaledInUnit, getUnitById } from '../lib/units';
import { ProductImageView } from './ProductImageView';

interface ProductDetailSheetProps {
  product: ProductRecord;
  balance: InventoryBalance | undefined;
  transactions: StockTransaction[];
  units: MeasurementUnit[];
  categories: CategoryRecord[];
  suppliers: SupplierRecord[];
  currencySymbol: string;
  notificationSettings: NotificationSettings;
  onClose: () => void;
  onStockAction: (type: 'stock_in' | 'stock_out', productId: string) => void;
  onEdit: (product: ProductRecord) => void;
  onArchiveOrDelete: (product: ProductRecord) => void;
  onRestore: (productId: string) => void;
  onToggleSnooze: (productId: string, snooze: boolean) => void;
}

export function ProductDetailSheet({
  product,
  balance,
  transactions,
  units,
  categories,
  suppliers,
  currencySymbol,
  notificationSettings,
  onClose,
  onStockAction,
  onEdit,
  onArchiveOrDelete,
  onRestore,
  onToggleSnooze,
}: ProductDetailSheetProps) {
  const unit = getUnitById(units, product.unitId);
  const health = evaluateStockHealth(product, balance, notificationSettings);
  const tone = getHealthToneClasses(health.status);
  const currentQty = balance?.quantityBaseScaled ?? 0;
  const category = categories.find((c) => c.id === product.categoryId);
  const supplier = suppliers.find((s) => s.id === product.supplierId);
  const productTx = transactions.filter((t) => t.productId === product.id).slice(0, 25);

  const modeLabel =
    product.thresholdMode === 'fixed_capacity'
      ? 'Fixed capacity'
      : product.thresholdMode === 'last_refill'
        ? 'Last refill based'
        : 'Fixed quantity';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-product-name"
    >
      <div className="bg-white dark:bg-[#161B22] w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden border border-[#E4E7EC] dark:border-[#2A313C] shadow-xl">
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D0D5DD] dark:bg-[#374151]" />
        </div>

        <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#2A313C] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="detail-product-name"
              className="text-lg font-bold text-[#111827] dark:text-[#F0F3F6] truncate"
            >
              {product.name}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
              {[category?.name, product.brand, product.archived ? 'Archived' : null]
                .filter(Boolean)
                .join(' · ') || unit.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5 flex-1">
          {/* Hero photo + live balance */}
          <div className="flex items-start gap-4">
            <ProductImageView
              imageId={product.imageId}
              alt={product.name}
              variant="main"
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-[#E4E7EC] dark:border-[#2A313C]"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                Current Stock
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#111827] dark:text-[#F0F3F6] leading-tight mt-0.5">
                {formatScaledInUnit(currentQty, unit)}
              </p>
              <div className="mt-1.5 flex items-center gap-2 text-xs">
                <span className={`font-semibold ${tone.text}`}>{health.label}</span>
                <span className="text-[#9CA3AF]" aria-hidden="true">·</span>
                <span className="text-[#4B5563] dark:text-[#9CA3AF] font-mono tabular-nums">
                  {health.percentage}% of {formatScaledInUnit(health.referenceBaseScaled, unit)}
                </span>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-[#F2F4F7] dark:bg-[#2A313C] overflow-hidden">
                <div
                  className={`h-full rounded-full ${tone.bar}`}
                  style={{ width: `${Math.min(100, Math.max(health.percentage, currentQty > 0 ? 3 : 0))}%` }}
                />
              </div>
              {health.isSnoozed && (
                <p className="mt-1.5 text-xs text-[#B45309] dark:text-[#FBBF24]">
                  Low-stock alert snoozed for this product.
                </p>
              )}
            </div>
          </div>

          {/* Primary actions */}
          {!product.archived && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onStockAction('stock_in', product.id)}
                className="min-h-[46px] px-4 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <ArrowDownLeft className="w-4 h-4" />
                Stock In
              </button>
              <button
                type="button"
                onClick={() => onStockAction('stock_out', product.id)}
                className="min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-4 h-4" />
                Stock Out
              </button>
            </div>
          )}

          {/* Packaging conversions */}
          {product.packagingUnits.length > 0 && (
            <div className="border-t border-[#E4E7EC] dark:border-[#2A313C] pt-4">
              <h3 className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-2">
                Packaging Conversions
              </h3>
              <ul className="space-y-1 text-sm text-[#111827] dark:text-[#F0F3F6]">
                {product.packagingUnits.map((pkg) => (
                  <li key={pkg.id} className="tabular-nums">
                    1 {pkg.name} = <span className="font-mono">{pkg.multiplierInProductUnit}</span> {unit.symbol}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Metadata rows */}
          <dl className="border-t border-[#E4E7EC] dark:border-[#2A313C] pt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Threshold rule</dt>
              <dd className="text-[#111827] dark:text-[#F0F3F6] mt-0.5">{modeLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Low-stock alert at</dt>
              <dd className="text-[#111827] dark:text-[#F0F3F6] font-mono tabular-nums mt-0.5">
                {formatScaledInUnit(health.lowCutoffBaseScaled, unit)}
              </dd>
            </div>
            {product.purchasePrice !== null && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Purchase price</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] font-mono tabular-nums mt-0.5">
                  {currencySymbol}{product.purchasePrice}
                </dd>
              </div>
            )}
            {product.sellingPrice !== null && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Selling price</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] font-mono tabular-nums mt-0.5">
                  {currencySymbol}{product.sellingPrice}
                </dd>
              </div>
            )}
            {supplier && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Supplier</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] mt-0.5">{supplier.name}</dd>
              </div>
            )}
            {product.storageLocation && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Storage location</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] mt-0.5">{product.storageLocation}</dd>
              </div>
            )}
            {product.sku && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">SKU</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] font-mono mt-0.5">{product.sku}</dd>
              </div>
            )}
            {product.barcode && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Barcode</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] font-mono mt-0.5">{product.barcode}</dd>
              </div>
            )}
            {product.expiryDate && (
              <div>
                <dt className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">Expiry date</dt>
                <dd className="text-[#111827] dark:text-[#F0F3F6] tabular-nums mt-0.5">{product.expiryDate}</dd>
              </div>
            )}
          </dl>

          {product.notes && (
            <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] border-t border-[#E4E7EC] dark:border-[#2A313C] pt-3">
              {product.notes}
            </p>
          )}

          {/* Product ledger history */}
          <div className="border-t border-[#E4E7EC] dark:border-[#2A313C] pt-4">
            <h3 className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF] mb-2">
              Transaction Ledger ({productTx.length})
            </h3>
            {productTx.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                No ledger entries recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
                {productTx.map((tx) => {
                  const isIn = tx.deltaBaseScaled >= 0;
                  return (
                    <li key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-[#111827] dark:text-[#F0F3F6]">
                          {TRANSACTION_TYPE_META[tx.type]?.label ?? tx.type}
                        </p>
                        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                          {new Date(tx.createdAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <p className={isIn ? 'text-[#0F6A4A] dark:text-[#34D399] font-semibold' : 'text-[#B91C1C] dark:text-[#F87171] font-semibold'}>
                          {isIn ? '+' : '-'}{tx.enteredQuantityDisplay} {tx.enteredUnitLabel}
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

        {/* Utility footer */}
        <div className="px-5 py-3.5 border-t border-[#E4E7EC] dark:border-[#2A313C] flex flex-wrap items-center justify-between gap-2 bg-[#F9FAFB] dark:bg-[#0D1117]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(product)}
              className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#111827] dark:text-[#F0F3F6] hover:bg-[#E4E7EC]/60 dark:hover:bg-[#1F2630] flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            {!product.archived && (
              <button
                type="button"
                onClick={() => onToggleSnooze(product.id, !health.isSnoozed)}
                className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#E4E7EC]/60 dark:hover:bg-[#1F2630] flex items-center gap-1.5"
              >
                {health.isSnoozed ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                {health.isSnoozed ? 'Unsnooze alert' : 'Snooze 24h'}
              </button>
            )}
          </div>
          {product.archived ? (
            <button
              type="button"
              onClick={() => onRestore(product.id)}
              className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#0F6A4A] dark:text-[#34D399] hover:bg-[#ECFDF5] dark:hover:bg-[#064E3B]/30 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onArchiveOrDelete(product)}
              className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 flex items-center gap-1.5"
            >
              {product.hasTransactions ? (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  Archive
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
