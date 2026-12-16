import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Settings as SettingsIcon,
  Lock,
  Moon,
  Sun,
} from 'lucide-react';
import type {
  AccountRecord,
  InventoryBalance,
  MeasurementUnit,
  NavTab,
  NotificationSettings,
  ProductRecord,
  SectorId,
  ShopShift,
  TransactionType,
} from './types/inventory';
import {
  archiveOrDeleteProduct,
  cleanupOrphanedImages,
  createProductAtomic,
  deleteCategory,
  deleteCustomUnit,
  deleteSupplier,
  loadDatabaseSnapshot,
  recordStockTransactionAtomic,
  restoreFullSnapshot,
  restoreProduct,
  saveAccount,
  saveCategory,
  saveCustomUnit,
  saveNotificationSettings,
  saveShifts,
  saveShopProfile,
  saveSupplier,
  seedStarterShopData,
  updateProductRecord,
  wipeAllLocalData,
  type DatabaseSnapshot,
} from './lib/db';
import type { ParsedBackupResult } from './lib/backup';
import { OnboardingFlow } from './components/OnboardingFlow';
import { PinLockScreen } from './components/PinLockScreen';
import { DashboardView } from './components/DashboardView';
import { InventoryView, type InventoryFilter } from './components/InventoryView';
import { StockActionView } from './components/StockActionView';
import { HistoryView } from './components/HistoryView';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { ProductFormModal } from './components/ProductFormModal';
import { ProductDetailSheet } from './components/ProductDetailSheet';
import { ToastBanner, type ToastMessage } from './components/Toast';

export default function App() {
  const [snapshot, setSnapshot] = useState<DatabaseSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<InventoryFilter>('all');
  const [inventoryViewKey, setInventoryViewKey] = useState(0);
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection>('profile');
  const [settingsViewKey, setSettingsViewKey] = useState(0);
  const [preselectedStockProductId, setPreselectedStockProductId] = useState<string | null>(null);

  const [productModalState, setProductModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    product?: ProductRecord;
  }>({ open: false, mode: 'create' });

  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const showToast = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
    },
    []
  );

  const refreshData = useCallback(async () => {
    try {
      const next = await loadDatabaseSnapshot();
      setSnapshot(next);
      return next;
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to open local device storage.'
      );
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshData().then((loaded) => {
      if (loaded?.shop.security.pinEnabled && loaded.shop.security.pinHash) {
        setIsLocked(true);
      }
    });
  }, [refreshData]);

  // Sync Tailwind v4 `.dark` class on <html>
  const theme = snapshot?.shop.security.theme ?? 'light';
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Inactivity auto-lock watcher
  useEffect(() => {
    const shop = snapshot?.shop;
    if (!shop?.security.pinEnabled || !shop.security.pinHash || shop.security.autoLockMinutes <= 0) {
      return;
    }

    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, markActivity, { passive: true });
    }

    const interval = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= shop.security.autoLockMinutes * 60 * 1000) {
        setIsLocked(true);
      }
    }, 15_000);

    return () => {
      for (const ev of events) window.removeEventListener(ev, markActivity);
      window.clearInterval(interval);
    };
  }, [snapshot?.shop]);

  const balanceMap = useMemo(() => {
    const map = new Map<string, InventoryBalance>();
    if (!snapshot) return map;
    for (const b of snapshot.inventory) {
      map.set(b.productId, b);
    }
    return map;
  }, [snapshot]);

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F8FA] dark:bg-[#0D1117]">
        <div className="max-w-md bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-[#111827] dark:text-[#F0F3F6]">
            Local storage unavailable
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0D1117]">
        <p className="text-sm font-medium text-[#6B7280] dark:text-[#9CA3AF]">
          Opening ShelfSafe…
        </p>
      </div>
    );
  }

  // PIN lock gate
  if (isLocked && snapshot.shop.security.pinEnabled && snapshot.shop.security.pinHash && snapshot.shop.security.pinSalt) {
    return (
      <PinLockScreen
        shopName={snapshot.shop.name}
        pinHash={snapshot.shop.security.pinHash}
        pinSalt={snapshot.shop.security.pinSalt}
        onUnlock={() => {
          lastActivityRef.current = Date.now();
          setIsLocked(false);
        }}
      />
    );
  }

  // First-launch onboarding gate (resumes at incomplete step, spec §3.2)
  const needsOnboarding =
    !snapshot.account ||
    (!snapshot.shop.sectorSurveyCompleted && !snapshot.shop.sectorSurveySkipped) ||
    !snapshot.shop.setupCompleted;

  if (needsOnboarding) {
    const initialStep = !snapshot.account
      ? 'auth'
      : !snapshot.shop.sectorSurveyCompleted && !snapshot.shop.sectorSurveySkipped
        ? 'sector'
        : 'setup';

    return (
      <OnboardingFlow
        initialStep={initialStep}
        existingAccount={snapshot.account}
        existingShop={snapshot.shop}
        existingShifts={snapshot.shifts}
        existingNotificationSettings={snapshot.notificationSettings}
        onSaveAccount={async (acc: AccountRecord) => {
          await saveAccount(acc);
          await refreshData();
        }}
        onSaveSector={async (
          sectorId: SectorId | null,
          customSectorName: string,
          skipped: boolean
        ) => {
          await saveShopProfile({
            ...snapshot.shop,
            sectorId,
            customSectorName,
            sectorSurveyCompleted: !skipped,
            sectorSurveySkipped: skipped,
          });
          await refreshData();
        }}
        onCompleteSetup={async ({ shopName, shifts, notificationSettings, loadSampleItems }) => {
          await saveShifts(shifts);
          await saveNotificationSettings(notificationSettings);
          await saveShopProfile({
            ...snapshot.shop,
            name: shopName,
            setupCompleted: true,
          });
          if (loadSampleItems && snapshot.products.length === 0) {
            await seedStarterShopData();
          }
          await refreshData();
          showToast('Your offline shop workspace is ready.');
        }}
      />
    );
  }

  const detailProduct = detailProductId
    ? snapshot.products.find((p) => p.id === detailProductId) ?? null
    : null;

  const openInventoryWithFilter = (filter: InventoryFilter) => {
    setInventoryInitialFilter(filter);
    setInventoryViewKey((k) => k + 1);
    setActiveTab('inventory');
  };

  const openSettingsSection = (sec: SettingsSection) => {
    setSettingsInitialSection(sec);
    setSettingsViewKey((k) => k + 1);
    setActiveTab('settings');
  };

  const handleQuickStockAction = (mode: 'stock_in' | 'stock_out', productId?: string) => {
    setPreselectedStockProductId(productId ?? null);
    setDetailProductId(null);
    setActiveTab(mode);
  };

  const handleCommitTransaction = async (params: {
    productId: string;
    type: TransactionType;
    deltaBaseScaled: number;
    enteredQuantityDisplay: string;
    enteredUnitLabel: string;
    note: string;
    reference: string;
  }) => {
    await recordStockTransactionAtomic({
      ...params,
      allowNegativeOverride: snapshot.shop.security.allowNegativeStock,
    });
    await refreshData();
  };

  const handleToggleSnooze = async (productId: string, snooze: boolean) => {
    const nextSnoozed = { ...snapshot.notificationSettings.snoozedProducts };
    if (snooze) {
      nextSnoozed[productId] = Date.now() + 24 * 60 * 60 * 1000;
    } else {
      delete nextSnoozed[productId];
    }
    await saveNotificationSettings({
      ...snapshot.notificationSettings,
      snoozedProducts: nextSnoozed,
    });
    await refreshData();
    showToast(snooze ? 'Alert snoozed for 24 hours.' : 'Alert unsnoozed.', 'info');
  };

  const handleArchiveOrDelete = async (product: ProductRecord) => {
    const outcome = await archiveOrDeleteProduct(product.id, true);
    setDetailProductId(null);
    await refreshData();
    showToast(
      outcome === 'archived'
        ? `${product.name} archived to preserve ledger history.`
        : `${product.name} deleted.`,
      'info'
    );
  };

  const handleToggleTheme = async () => {
    await saveShopProfile({
      ...snapshot.shop,
      security: {
        ...snapshot.shop.security,
        theme: theme === 'dark' ? 'light' : 'dark',
      },
    });
    await refreshData();
  };

  const desktopNavItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'stock_in', label: 'Stock In', icon: ArrowDownLeft },
    { id: 'stock_out', label: 'Stock Out', icon: ArrowUpRight },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  // Compact 4-item mobile bottom tab bar matching spec §6 illustrative layout
  const mobileTabItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#161B22] border-r border-[#E4E7EC] dark:border-[#2A313C] px-4 py-5">
        <div className="px-2 pb-6">
          <span className="text-xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            ShelfSafe
          </span>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Main navigation">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'inventory') {
                    setInventoryInitialFilter('all');
                    setInventoryViewKey((k) => k + 1);
                  }
                  setActiveTab(item.id);
                }}
                className={`w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#0F6A4A] dark:text-[#34D399] font-semibold'
                    : 'text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#E4E7EC] dark:border-[#2A313C] space-y-1">
          <button
            type="button"
            onClick={() => void handleToggleTheme()}
            className="w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          {snapshot.shop.security.pinEnabled && (
            <button
              type="button"
              onClick={() => setIsLocked(true)}
              className="w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630]"
            >
              <Lock className="w-4 h-4" />
              Lock App
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Header (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md border-b border-[#E4E7EC] dark:border-[#2A313C] flex items-center justify-between">
        <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
          ShelfSafe
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleTheme()}
            aria-label="Toggle theme"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#4B5563] dark:text-[#9CA3AF]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {snapshot.shop.security.pinEnabled && (
            <button
              type="button"
              onClick={() => setIsLocked(true)}
              aria-label="Lock app"
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#4B5563] dark:text-[#9CA3AF]"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-5 sm:py-8 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              shop={snapshot.shop}
              products={snapshot.products}
              balances={balanceMap}
              transactions={snapshot.transactions}
              units={snapshot.units}
              notificationSettings={snapshot.notificationSettings}
              onQuickAction={(action) => {
                if (action === 'add_product') {
                  setProductModalState({ open: true, mode: 'create' });
                } else {
                  handleQuickStockAction(action);
                }
              }}
              onQuickRestock={(productId) => handleQuickStockAction('stock_in', productId)}
              onOpenProduct={(id) => setDetailProductId(id)}
              onViewAllRestock={() => openInventoryWithFilter('restock')}
              onViewHistory={() => setActiveTab('history')}
              onOpenBackup={() => openSettingsSection('backup')}
              onSnoozeBackupReminder={async () => {
                await saveNotificationSettings({
                  ...snapshot.notificationSettings,
                  backupReminderSnoozedUntil: Date.now() + 3 * 24 * 60 * 60 * 1000,
                });
                await refreshData();
                showToast('Backup reminder snoozed for 3 days.', 'info');
              }}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              key={inventoryViewKey}
              products={snapshot.products}
              balances={balanceMap}
              categories={snapshot.categories}
              units={snapshot.units}
              notificationSettings={snapshot.notificationSettings}
              initialFilter={inventoryInitialFilter}
              onAddProduct={() => setProductModalState({ open: true, mode: 'create' })}
              onOpenProduct={(id) => setDetailProductId(id)}
              onQuickStockAction={(mode, productId) => handleQuickStockAction(mode, productId)}
            />
          )}

          {(activeTab === 'stock_in' || activeTab === 'stock_out') && (
            <StockActionView
              mode={activeTab}
              products={snapshot.products}
              balances={balanceMap}
              units={snapshot.units}
              allowNegativeStock={snapshot.shop.security.allowNegativeStock}
              preselectedProductId={preselectedStockProductId}
              onCommitTransaction={handleCommitTransaction}
              onSwitchMode={(nextMode) => setActiveTab(nextMode)}
              onDoneNavigateDashboard={() => setActiveTab('dashboard')}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              transactions={snapshot.transactions}
              products={snapshot.products}
              units={snapshot.units}
              onOpenProduct={(id) => setDetailProductId(id)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              key={settingsViewKey}
              initialSection={settingsInitialSection}
              account={snapshot.account}
              shop={snapshot.shop}
              shifts={snapshot.shifts}
              notificationSettings={snapshot.notificationSettings}
              products={snapshot.products}
              balances={balanceMap}
              categories={snapshot.categories}
              suppliers={snapshot.suppliers}
              units={snapshot.units}
              onSaveShop={async (next) => {
                await saveShopProfile(next);
                await refreshData();
              }}
              onSaveShiftsAndNotif={async (shifts: ShopShift[], notif: NotificationSettings) => {
                await saveShifts(shifts);
                await saveNotificationSettings(notif);
                await refreshData();
              }}
              onAddCategory={async (name) => {
                await saveCategory({
                  id: `cat_${crypto.randomUUID().slice(0, 8)}`,
                  name,
                  createdAt: Date.now(),
                });
                await refreshData();
                showToast('Category added.');
              }}
              onDeleteCategory={async (id) => {
                await deleteCategory(id);
                await refreshData();
              }}
              onAddSupplier={async (name, phone) => {
                await saveSupplier({
                  id: `sup_${crypto.randomUUID().slice(0, 8)}`,
                  name,
                  phone,
                  notes: '',
                  createdAt: Date.now(),
                });
                await refreshData();
                showToast('Supplier added.');
              }}
              onDeleteSupplier={async (id) => {
                await deleteSupplier(id);
                await refreshData();
              }}
              onAddCustomUnit={async (unit: MeasurementUnit) => {
                await saveCustomUnit(unit);
                await refreshData();
                showToast(`Unit "${unit.name}" added.`);
              }}
              onDeleteCustomUnit={async (id) => {
                await deleteCustomUnit(id);
                await refreshData();
              }}
              onLockNow={() => setIsLocked(true)}
              onCleanupOrphanedImages={cleanupOrphanedImages}
              onRestoreBackup={async (parsed: ParsedBackupResult) => {
                await restoreFullSnapshot({
                  snapshot: parsed.snapshot,
                  images: parsed.images,
                });
                await refreshData();
                setActiveTab('dashboard');
              }}
              onWipeAllData={async () => {
                await wipeAllLocalData();
                setDetailProductId(null);
                setActiveTab('dashboard');
                await refreshData();
                showToast('All local device data cleared.', 'info');
              }}
              onToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (58px + safe area) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md border-t border-[#E4E7EC] dark:border-[#2A313C] grid grid-cols-4 pb-safe"
      >
        {mobileTabItems.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id ||
            (item.id === 'dashboard' && (activeTab === 'stock_in' || activeTab === 'stock_out'));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-[#0F6A4A] dark:text-[#34D399]'
                  : 'text-[#6B7280] dark:text-[#9CA3AF]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add / Edit Product Modal */}
      {productModalState.open && (
        <ProductFormModal
          mode={productModalState.mode}
          initialProduct={productModalState.product}
          defaultThresholdMode={snapshot.shop.defaultThresholdMode}
          defaultLowThresholdPct={snapshot.notificationSettings.lowThresholdPct}
          currencySymbol={snapshot.shop.currencySymbol}
          units={snapshot.units}
          categories={snapshot.categories}
          suppliers={snapshot.suppliers}
          onClose={() => setProductModalState({ open: false, mode: 'create' })}
          onSubmitCreate={async (params) => {
            await createProductAtomic(params);
            await refreshData();
            showToast(`${params.product.name} added to inventory.`);
          }}
          onSubmitEdit={async (product) => {
            await updateProductRecord(product);
            await refreshData();
            showToast(`${product.name} updated.`);
          }}
        />
      )}

      {/* Product Detail Sheet */}
      {detailProduct && (
        <ProductDetailSheet
          product={detailProduct}
          balance={balanceMap.get(detailProduct.id)}
          transactions={snapshot.transactions}
          units={snapshot.units}
          categories={snapshot.categories}
          suppliers={snapshot.suppliers}
          currencySymbol={snapshot.shop.currencySymbol}
          notificationSettings={snapshot.notificationSettings}
          onClose={() => setDetailProductId(null)}
          onStockAction={(type, id) => handleQuickStockAction(type, id)}
          onEdit={(product) => {
            setDetailProductId(null);
            setProductModalState({ open: true, mode: 'edit', product });
          }}
          onArchiveOrDelete={(product) => void handleArchiveOrDelete(product)}
          onRestore={async (productId) => {
            await restoreProduct(productId);
            await refreshData();
            showToast('Product restored from archive.');
          }}
          onToggleSnooze={(id, snooze) => void handleToggleSnooze(id, snooze)}
        />
      )}

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
