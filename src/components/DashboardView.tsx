import { ArrowDownLeft, ArrowUpRight, Plus, ChevronRight, ShieldAlert } from 'lucide-react';
import type {
  InventoryBalance,
  MeasurementUnit,
  NotificationSettings,
  ProductRecord,
  ShopProfile,
  StockTransaction,
} from '../types/inventory';
import { TRANSACTION_TYPE_META } from '../lib/db';
import { getSectorDisplayName } from '../lib/sectors';
import { evaluateStockHealth, getHealthToneClasses } from '../lib/stockHealth';
import { formatScaledInUnit, getUnitById } from '../lib/units';
import { ProductImageView } from './ProductImageView';

interface DashboardViewProps {
  shop: ShopProfile;
  products: ProductRecord[];
  balances: Map<string, InventoryBalance>;
  transactions: StockTransaction[];
  units: MeasurementUnit[];
  notificationSettings: NotificationSettings;
  onQuickAction: (action: 'stock_in' | 'stock_out' | 'add_product') => void;
  onQuickRestock: (productId: string) => void;
  onOpenProduct: (productId: string) => void;
  onViewAllRestock: () => void;
  onViewHistory: () => void;
  onOpenBackup: () => void;
  onSnoozeBackupReminder: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DashboardView({
  shop,
  products,
  balances,
  transactions,
  units,
  notificationSettings,
  onQuickAction,
  onQuickRestock,
  onOpenProduct,
  onViewAllRestock,
  onViewHistory,
  onOpenBackup,
  onSnoozeBackupReminder,
}: DashboardViewProps) {
  const activeProducts = products.filter((p) => !p.archived);
  const nowMs = Date.now();

  let inStockCount = 0;
  let lowOrCriticalCount = 0;
  let outOfStockCount = 0;

  const restockItems = activeProducts
    .map((product) => {
      const bal = balances.get(product.id);
      const health = evaluateStockHealth(product, bal, notificationSettings, nowMs);
      if (health.status === 'out_of_stock') {
        outOfStockCount++;
      } else if (health.status === 'low' || health.status === 'critical') {
        lowOrCriticalCount++;
        inStockCount++;
      } else {
        inStockCount++;
      }
      return { product, bal, health };
    })
    .filter((item) => item.health.needsAttention)
    .sort((a, b) => a.health.percentage - b.health.percentage);

  const visibleRestock = restockItems.slice(0, 6);
  const recentTx = transactions.slice(0, 6);

  // Backup reminder check (spec §15: remind when last backup is >= 14 days old or never done with products)
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const backupAge = notificationSettings.lastBackupAt
    ? nowMs - notificationSettings.lastBackupAt
    : null;
  const reminderSnoozed =
    notificationSettings.backupReminderSnoozedUntil &&
    notificationSettings.backupReminderSnoozedUntil > nowMs;
  const showBackupBanner =
    activeProducts.length > 0 &&
    !reminderSnoozed &&
    (backupAge === null || backupAge >= fourteenDaysMs);

  const backupDays = backupAge !== null ? Math.floor(backupAge / (24 * 60 * 60 * 1000)) : null;

  return (
    <div className="space-y-6">
      {/* Greeting header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            {getGreeting()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            {shop.name || 'My Shop'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            {getSectorDisplayName(shop.sectorId, shop.customSectorName)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            Offline local ledger
          </p>
        </div>

        {/* Desktop quick action strip */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onQuickAction('stock_in')}
            className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Stock In
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('stock_out')}
            className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F6] text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4" />
            Stock Out
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('add_product')}
            className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F6] text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Backup reminder banner (spec §15) */}
      {showBackupBanner && (
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#B45309] dark:text-[#FBBF24] mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold text-[#111827] dark:text-[#F0F3F6]">
                {backupDays !== null
                  ? `Your last inventory backup was ${backupDays} days ago.`
                  : 'Create your first encrypted backup.'}
              </p>
              <p className="text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
                Since shop data never leaves this device, an encrypted backup protects against device loss.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 sm:pl-4">
            <button
              type="button"
              onClick={onSnoozeBackupReminder}
              className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap"
            >
              Remind later
            </button>
            <button
              type="button"
              onClick={onOpenBackup}
              className="min-h-[40px] px-3.5 rounded-lg bg-[#111827] dark:bg-[#F0F3F6] text-white dark:text-[#111827] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Create Backup
            </button>
          </div>
        </div>
      )}

      {/* 4 key metrics (spec §6) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            Total Products
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6] tabular-nums">
            {activeProducts.length}
          </p>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            In Stock
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#0F6A4A] dark:text-[#34D399] tabular-nums">
            {inStockCount}
          </p>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            Low Stock
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#B45309] dark:text-[#FBBF24] tabular-nums">
            {lowOrCriticalCount}
          </p>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            Out of Stock
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#B91C1C] dark:text-[#F87171] tabular-nums">
            {outOfStockCount}
          </p>
        </div>
      </div>

      {/* Mobile thumb-friendly quick actions (spec §6 layout) */}
      <div className="sm:hidden space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onQuickAction('stock_in')}
            className="min-h-[48px] px-4 rounded-xl bg-[#0F6A4A] active:bg-[#0B5239] text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Stock In
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('stock_out')}
            className="min-h-[48px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F0F3F6] text-sm font-semibold flex items-center justify-center gap-2"
          >
            <ArrowUpRight className="w-4 h-4" />
            Stock Out
          </button>
        </div>
        <button
          type="button"
          onClick={() => onQuickAction('add_product')}
          className="w-full min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F0F3F6] text-sm font-medium flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Two-column actionable workspace on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Restocking list */}
        <section className="lg:col-span-7 bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#2A313C] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#111827] dark:text-[#F0F3F6]">
                Needs Restocking
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5 tabular-nums">
                {restockItems.length === 0
                  ? 'All active items are above threshold'
                  : `${restockItems.length} item${restockItems.length === 1 ? '' : 's'} below low-stock threshold`}
              </p>
            </div>
            {restockItems.length > 0 && (
              <button
                type="button"
                onClick={onViewAllRestock}
                className="min-h-[36px] px-2 text-xs font-semibold text-[#0F6A4A] dark:text-[#34D399] hover:underline flex items-center gap-0.5 whitespace-nowrap"
              >
                View all
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {visibleRestock.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              {activeProducts.length === 0
                ? 'No products added yet. Tap Add Product to begin tracking your stock.'
                : 'Everything looks well stocked right now.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
              {visibleRestock.map(({ product, bal, health }) => {
                const unit = getUnitById(units, product.unitId);
                const qtyText = formatScaledInUnit(bal?.quantityBaseScaled ?? 0, unit);
                const tone = getHealthToneClasses(health.status);
                return (
                  <li
                    key={product.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center gap-3 hover:bg-[#F9FAFB] dark:hover:bg-[#1C2128] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.id)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <ProductImageView
                        imageId={product.thumbnailId}
                        alt={product.name}
                        variant="thumb"
                        className="w-10 h-10 rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F6] truncate">
                          {product.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                          <span className={`font-medium ${tone.text}`}>{health.label}</span>
                          <span className="text-[#9CA3AF]" aria-hidden="true">·</span>
                          <span className="text-[#4B5563] dark:text-[#9CA3AF] font-mono tabular-nums">
                            {qtyText}
                          </span>
                          <span className="text-[#9CA3AF]" aria-hidden="true">·</span>
                          <span className="text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                            {health.percentage}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1 w-full max-w-[160px] rounded-full bg-[#F2F4F7] dark:bg-[#2A313C] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${tone.bar}`}
                            style={{ width: `${Math.min(100, Math.max(health.percentage, bal && bal.quantityBaseScaled > 0 ? 3 : 0))}%` }}
                          />
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickRestock(product.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-semibold text-[#0F6A4A] dark:text-[#34D399] hover:bg-[#ECFDF5] dark:hover:bg-[#064E3B]/30 transition-colors whitespace-nowrap shrink-0"
                    >
                      Restock
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent activity */}
        <section className="lg:col-span-5 bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#2A313C] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#111827] dark:text-[#F0F3F6]">
                Recent Activity
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                Latest ledger movements
              </p>
            </div>
            <button
              type="button"
              onClick={onViewHistory}
              className="min-h-[36px] px-2 text-xs font-semibold text-[#0F6A4A] dark:text-[#34D399] hover:underline flex items-center gap-0.5 whitespace-nowrap"
            >
              History
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              No stock movements recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
              {recentTx.map((tx) => {
                const isIn = tx.deltaBaseScaled >= 0;
                const meta = TRANSACTION_TYPE_META[tx.type];
                return (
                  <li
                    key={tx.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111827] dark:text-[#F0F3F6] truncate">
                        {tx.productNameSnapshot}
                      </p>
                      <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                        {meta?.label ?? tx.type}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatShortTime(tx.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                        isIn
                          ? 'text-[#0F6A4A] dark:text-[#34D399]'
                          : 'text-[#B91C1C] dark:text-[#F87171]'
                      }`}
                    >
                      {isIn ? '+' : '-'} {tx.enteredQuantityDisplay} {tx.enteredUnitLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
