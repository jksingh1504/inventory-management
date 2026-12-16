import type {
  AccountRecord,
  CategoryRecord,
  InventoryBalance,
  MeasurementUnit,
  NotificationSettings,
  ProductImageRecord,
  ProductRecord,
  ShopProfile,
  ShopShift,
  StockTransaction,
  SupplierRecord,
  TransactionType,
  UnitConversionRule,
} from '../types/inventory';
import { buildReminderSlotsForShifts } from './notifications';
import { SYSTEM_UNITS, convertToBaseScaled, parseDecimalToScaled } from './units';

export const DB_NAME = 'shelfsafe_local_db';
export const DB_VERSION = 1;

export interface DatabaseSnapshot {
  account: AccountRecord | null;
  shop: ShopProfile;
  products: ProductRecord[];
  categories: CategoryRecord[];
  units: MeasurementUnit[];
  unitConversions: UnitConversionRule[];
  inventory: InventoryBalance[];
  transactions: StockTransaction[];
  suppliers: SupplierRecord[];
  shifts: ShopShift[];
  notificationSettings: NotificationSettings;
}

export const DEFAULT_SHIFTS: ShopShift[] = [
  {
    id: 'shift_main',
    label: 'Main Shift',
    openingTime: '09:00',
    closingTime: '21:00',
    workingDays: [1, 2, 3, 4, 5, 6], // Mon–Sat
    enabled: true,
  },
];

export function createDefaultShopProfile(): ShopProfile {
  const now = Date.now();
  return {
    id: 'primary',
    name: '',
    sectorId: null,
    customSectorName: '',
    sectorSurveyCompleted: false,
    sectorSurveySkipped: false,
    setupCompleted: false,
    currencySymbol: '₹',
    defaultThresholdMode: 'fixed_capacity',
    security: {
      pinEnabled: false,
      pinHash: null,
      pinSalt: null,
      autoLockMinutes: 5,
      allowNegativeStock: false,
      theme: 'light',
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultNotificationSettings(
  shifts: ShopShift[] = DEFAULT_SHIFTS
): NotificationSettings {
  return {
    id: 'default',
    enabled: true,
    reminderSlots: buildReminderSlotsForShifts(shifts, [
      // Enable opening and 1h before closing by default so shopkeepers aren't spammed
      'shift_main:open:0',
      'shift_main:close:-60',
    ]),
    soundEnabled: true,
    vibrationEnabled: true,
    privacyMode: false,
    respectHolidays: true,
    snoozedProducts: {},
    lowThresholdPct: 15,
    healthyThresholdPct: 50,
    criticalThresholdPct: 5,
    lastBackupAt: null,
    backupReminderSnoozedUntil: null,
  };
}

export const TRANSACTION_TYPE_META: Record<
  TransactionType,
  { label: string; direction: 'in' | 'out' | 'both'; group: 'in' | 'out' | 'adjust' }
> = {
  opening_stock: { label: 'Opening stock', direction: 'in', group: 'in' },
  stock_in: { label: 'New stock received', direction: 'in', group: 'in' },
  customer_return: { label: 'Customer return', direction: 'in', group: 'in' },
  sold: { label: 'Item sold', direction: 'out', group: 'out' },
  consumed: { label: 'Item consumed', direction: 'out', group: 'out' },
  supplier_return: { label: 'Supplier return', direction: 'out', group: 'out' },
  damaged: { label: 'Damaged stock', direction: 'out', group: 'out' },
  expired: { label: 'Expired stock', direction: 'out', group: 'out' },
  lost: { label: 'Lost stock', direction: 'out', group: 'out' },
  correction: { label: 'Manual correction', direction: 'both', group: 'adjust' },
};

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;

      // Version 1 schema mirrors spec §12.3
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains('account')) {
          db.createObjectStore('account', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shops')) {
          db.createObjectStore('shops', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('products')) {
          const store = db.createObjectStore('products', { keyPath: 'id' });
          store.createIndex('name', 'name', { unique: false });
          store.createIndex('categoryId', 'categoryId', { unique: false });
          store.createIndex('archived', 'archived', { unique: false });
        }
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('units')) {
          db.createObjectStore('units', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('unitconversions')) {
          db.createObjectStore('unitconversions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('inventory')) {
          db.createObjectStore('inventory', { keyPath: 'productId' });
        }
        if (!db.objectStoreNames.contains('stocktransactions')) {
          const txStore = db.createObjectStore('stocktransactions', { keyPath: 'id' });
          txStore.createIndex('productId', 'productId', { unique: false });
          txStore.createIndex('createdAt', 'createdAt', { unique: false });
          txStore.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('suppliers')) {
          db.createObjectStore('suppliers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shopshifts')) {
          db.createObjectStore('shopshifts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('notificationsettings')) {
          db.createObjectStore('notificationsettings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('productimages')) {
          const imgStore = db.createObjectStore('productimages', { keyPath: 'id' });
          imgStore.createIndex('sha256', 'sha256', { unique: false });
        }
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open local database'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Database transaction aborted'));
  });
}

export async function loadDatabaseSnapshot(): Promise<DatabaseSnapshot> {
  const db = await openDatabase();

  // Seed system units on first open
  const txRead = db.transaction(
    [
      'account',
      'shops',
      'products',
      'categories',
      'units',
      'unitconversions',
      'inventory',
      'stocktransactions',
      'suppliers',
      'shopshifts',
      'notificationsettings',
    ],
    'readonly'
  );

  const [
    account,
    shop,
    products,
    categories,
    storedUnits,
    unitConversions,
    inventory,
    transactions,
    suppliers,
    shifts,
    notificationSettings,
  ] = await Promise.all([
    reqToPromise(txRead.objectStore('account').get('current')) as Promise<AccountRecord | undefined>,
    reqToPromise(txRead.objectStore('shops').get('primary')) as Promise<ShopProfile | undefined>,
    reqToPromise(txRead.objectStore('products').getAll()) as Promise<ProductRecord[]>,
    reqToPromise(txRead.objectStore('categories').getAll()) as Promise<CategoryRecord[]>,
    reqToPromise(txRead.objectStore('units').getAll()) as Promise<MeasurementUnit[]>,
    reqToPromise(txRead.objectStore('unitconversions').getAll()) as Promise<UnitConversionRule[]>,
    reqToPromise(txRead.objectStore('inventory').getAll()) as Promise<InventoryBalance[]>,
    reqToPromise(txRead.objectStore('stocktransactions').getAll()) as Promise<StockTransaction[]>,
    reqToPromise(txRead.objectStore('suppliers').getAll()) as Promise<SupplierRecord[]>,
    reqToPromise(txRead.objectStore('shopshifts').getAll()) as Promise<ShopShift[]>,
    reqToPromise(txRead.objectStore('notificationsettings').get('default')) as Promise<
      NotificationSettings | undefined
    >,
  ]);

  // Merge system units + custom units cleanly
  const customUnits = storedUnits.filter((u) => !u.isSystem);
  const units = [...SYSTEM_UNITS, ...customUnits];

  const resolvedShifts = shifts.length > 0 ? shifts : DEFAULT_SHIFTS;
  const resolvedShop = shop ?? createDefaultShopProfile();
  const resolvedNotif = notificationSettings ?? createDefaultNotificationSettings(resolvedShifts);

  // Persist initial defaults if missing
  if (!shop || shifts.length === 0 || !notificationSettings) {
    const txSeed = db.transaction(
      ['shops', 'shopshifts', 'notificationsettings', 'units'],
      'readwrite'
    );
    if (!shop) txSeed.objectStore('shops').put(resolvedShop);
    if (shifts.length === 0) {
      for (const s of resolvedShifts) txSeed.objectStore('shopshifts').put(s);
    }
    if (!notificationSettings) txSeed.objectStore('notificationsettings').put(resolvedNotif);
    if (storedUnits.length === 0) {
      for (const u of SYSTEM_UNITS) txSeed.objectStore('units').put(u);
    }
    await txDone(txSeed);
  }

  // Sort transactions newest first
  transactions.sort((a, b) => b.createdAt - a.createdAt);
  products.sort((a, b) => a.name.localeCompare(b.name));
  categories.sort((a, b) => a.name.localeCompare(b.name));
  suppliers.sort((a, b) => a.name.localeCompare(b.name));

  return {
    account: account ?? null,
    shop: resolvedShop,
    products,
    categories,
    units,
    unitConversions,
    inventory,
    transactions,
    suppliers,
    shifts: resolvedShifts,
    notificationSettings: resolvedNotif,
  };
}

export async function saveAccount(account: AccountRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('account', 'readwrite');
  tx.objectStore('account').put(account);
  await txDone(tx);
}

export async function clearAccount(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('account', 'readwrite');
  tx.objectStore('account').delete('current');
  await txDone(tx);
}

export async function saveShopProfile(shop: ShopProfile): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('shops', 'readwrite');
  tx.objectStore('shops').put({ ...shop, updatedAt: Date.now() });
  await txDone(tx);
}

export async function saveShifts(shifts: ShopShift[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('shopshifts', 'readwrite');
  const store = tx.objectStore('shopshifts');
  store.clear();
  for (const s of shifts) store.put(s);
  await txDone(tx);
}

export async function saveNotificationSettings(settings: NotificationSettings): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('notificationsettings', 'readwrite');
  tx.objectStore('notificationsettings').put(settings);
  await txDone(tx);
}

export async function saveCategory(cat: CategoryRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('categories', 'readwrite');
  tx.objectStore('categories').put(cat);
  await txDone(tx);
}

export async function deleteCategory(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(['categories', 'products'], 'readwrite');
  tx.objectStore('categories').delete(id);
  const products = (await reqToPromise(tx.objectStore('products').getAll())) as ProductRecord[];
  for (const p of products) {
    if (p.categoryId === id) {
      tx.objectStore('products').put({ ...p, categoryId: null, updatedAt: Date.now() });
    }
  }
  await txDone(tx);
}

export async function saveSupplier(sup: SupplierRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('suppliers', 'readwrite');
  tx.objectStore('suppliers').put(sup);
  await txDone(tx);
}

export async function deleteSupplier(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(['suppliers', 'products'], 'readwrite');
  tx.objectStore('suppliers').delete(id);
  const products = (await reqToPromise(tx.objectStore('products').getAll())) as ProductRecord[];
  for (const p of products) {
    if (p.supplierId === id) {
      tx.objectStore('products').put({ ...p, supplierId: null, updatedAt: Date.now() });
    }
  }
  await txDone(tx);
}

export async function saveCustomUnit(unit: MeasurementUnit): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('units', 'readwrite');
  tx.objectStore('units').put({ ...unit, isSystem: false });
  await txDone(tx);
}

export async function deleteCustomUnit(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('units', 'readwrite');
  tx.objectStore('units').delete(id);
  await txDone(tx);
}

/**
 * Atomic product creation with opening stock balance + ledger transaction
 * inside a single IndexedDB readwrite transaction.
 */
export async function createProductAtomic(params: {
  product: ProductRecord;
  openingQuantityBaseScaled: number;
  enteredQuantityDisplay: string;
  enteredUnitLabel: string;
}): Promise<{ product: ProductRecord; balance: InventoryBalance; txRecord: StockTransaction | null }> {
  const db = await openDatabase();
  const tx = db.transaction(['products', 'inventory', 'stocktransactions'], 'readwrite');
  const now = Date.now();

  const hasOpening = params.openingQuantityBaseScaled > 0;
  const product: ProductRecord = {
    ...params.product,
    hasTransactions: hasOpening,
    createdAt: now,
    updatedAt: now,
  };

  const balance: InventoryBalance = {
    productId: product.id,
    baseUnitId: product.baseUnitId,
    quantityBaseScaled: Math.max(0, params.openingQuantityBaseScaled),
    lastRefillBaseScaled: Math.max(
      product.referenceQuantityBaseScaled,
      params.openingQuantityBaseScaled
    ),
    updatedAt: now,
  };

  tx.objectStore('products').put(product);
  tx.objectStore('inventory').put(balance);

  let txRecord: StockTransaction | null = null;
  if (hasOpening) {
    txRecord = {
      id: `tx_${crypto.randomUUID()}`,
      productId: product.id,
      productNameSnapshot: product.name,
      type: 'opening_stock',
      deltaBaseScaled: params.openingQuantityBaseScaled,
      balanceAfterBaseScaled: balance.quantityBaseScaled,
      baseUnitId: product.baseUnitId,
      enteredQuantityDisplay: params.enteredQuantityDisplay,
      enteredUnitLabel: params.enteredUnitLabel,
      note: 'Initial opening stock',
      reference: '',
      createdAt: now,
    };
    tx.objectStore('stocktransactions').put(txRecord);
  }

  await txDone(tx);
  return { product, balance, txRecord };
}

export async function updateProductRecord(product: ProductRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('products', 'readwrite');
  tx.objectStore('products').put({ ...product, updatedAt: Date.now() });
  await txDone(tx);
}

/**
 * Safe deletion rule (spec §7.2):
 * Products with transaction history are archived rather than destructively deleted.
 */
export async function archiveOrDeleteProduct(
  productId: string,
  forceDeleteIfNoHistory: boolean
): Promise<'archived' | 'deleted'> {
  const db = await openDatabase();
  const tx = db.transaction(
    ['products', 'inventory', 'stocktransactions', 'productimages'],
    'readwrite'
  );
  const product = (await reqToPromise(tx.objectStore('products').get(productId))) as
    | ProductRecord
    | undefined;
  if (!product) {
    await txDone(tx);
    return 'deleted';
  }

  const index = tx.objectStore('stocktransactions').index('productId');
  const existingTx = await reqToPromise(index.count(productId));

  if (existingTx > 0 || !forceDeleteIfNoHistory) {
    tx.objectStore('products').put({ ...product, archived: true, updatedAt: Date.now() });
    await txDone(tx);
    return 'archived';
  }

  tx.objectStore('products').delete(productId);
  tx.objectStore('inventory').delete(productId);
  await txDone(tx);
  return 'deleted';
}

export async function restoreProduct(productId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('products', 'readwrite');
  const product = (await reqToPromise(tx.objectStore('products').get(productId))) as
    | ProductRecord
    | undefined;
  if (product) {
    tx.objectStore('products').put({ ...product, archived: false, updatedAt: Date.now() });
  }
  await txDone(tx);
}

/**
 * Atomic inventory ledger transaction (spec §9.3):
 * - Reads current balance & product inside ONE readwrite transaction.
 * - Prevents negative stock unless explicitly overridden in settings.
 * - Updates inventory balance and appends ledger record atomically.
 * - Preserves fixed-capacity reference quantity on partial refills.
 * - Updates `lastRefillBaseScaled` on stock_in/opening_stock for `last_refill` mode.
 */
export async function recordStockTransactionAtomic(params: {
  productId: string;
  type: TransactionType;
  /** Signed delta in base units (scaled integer x1000) */
  deltaBaseScaled: number;
  enteredQuantityDisplay: string;
  enteredUnitLabel: string;
  note?: string;
  reference?: string;
  allowNegativeOverride?: boolean;
}): Promise<{ balance: InventoryBalance; transaction: StockTransaction }> {
  if (params.deltaBaseScaled === 0) {
    throw new Error('Quantity must be greater than zero.');
  }

  const db = await openDatabase();
  const tx = db.transaction(['products', 'inventory', 'stocktransactions'], 'readwrite');
  const product = (await reqToPromise(tx.objectStore('products').get(params.productId))) as
    | ProductRecord
    | undefined;
  if (!product) {
    tx.abort();
    throw new Error('Product not found.');
  }

  const existingBalance = (await reqToPromise(
    tx.objectStore('inventory').get(params.productId)
  )) as InventoryBalance | undefined;

  const currentQty = existingBalance?.quantityBaseScaled ?? 0;
  const nextQty = currentQty + params.deltaBaseScaled;

  if (nextQty < 0 && !params.allowNegativeOverride) {
    tx.abort();
    throw new Error('Insufficient stock. Negative stock is disabled in Settings.');
  }

  const now = Date.now();
  const isRefill =
    params.deltaBaseScaled > 0 &&
    (params.type === 'stock_in' || params.type === 'opening_stock');

  const nextLastRefill = isRefill
    ? Math.max(nextQty, existingBalance?.lastRefillBaseScaled ?? 0)
    : existingBalance?.lastRefillBaseScaled ?? product.referenceQuantityBaseScaled;

  const updatedBalance: InventoryBalance = {
    productId: product.id,
    baseUnitId: product.baseUnitId,
    quantityBaseScaled: nextQty,
    lastRefillBaseScaled: nextLastRefill,
    updatedAt: now,
  };

  const txRecord: StockTransaction = {
    id: `tx_${crypto.randomUUID()}`,
    productId: product.id,
    productNameSnapshot: product.name,
    type: params.type,
    deltaBaseScaled: params.deltaBaseScaled,
    balanceAfterBaseScaled: nextQty,
    baseUnitId: product.baseUnitId,
    enteredQuantityDisplay: params.enteredQuantityDisplay,
    enteredUnitLabel: params.enteredUnitLabel,
    note: (params.note ?? '').trim(),
    reference: (params.reference ?? '').trim(),
    createdAt: now,
  };

  tx.objectStore('inventory').put(updatedBalance);
  tx.objectStore('stocktransactions').put(txRecord);
  if (!product.hasTransactions) {
    tx.objectStore('products').put({ ...product, hasTransactions: true, updatedAt: now });
  }

  await txDone(tx);
  return { balance: updatedBalance, transaction: txRecord };
}

export async function saveProductImage(record: ProductImageRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('productimages', 'readwrite');
  tx.objectStore('productimages').put(record);
  await txDone(tx);
}

export async function findImageByHash(sha256: string): Promise<ProductImageRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction('productimages', 'readonly');
  const index = tx.objectStore('productimages').index('sha256');
  const match = (await reqToPromise(index.get(sha256))) as ProductImageRecord | undefined;
  return match ?? null;
}

export async function getProductImage(id: string): Promise<ProductImageRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction('productimages', 'readonly');
  const match = (await reqToPromise(tx.objectStore('productimages').get(id))) as
    | ProductImageRecord
    | undefined;
  return match ?? null;
}

export async function getAllProductImages(): Promise<ProductImageRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction('productimages', 'readonly');
  return (await reqToPromise(tx.objectStore('productimages').getAll())) as ProductImageRecord[];
}

export async function cleanupOrphanedImages(): Promise<number> {
  const db = await openDatabase();
  const tx = db.transaction(['products', 'productimages'], 'readwrite');
  const products = (await reqToPromise(tx.objectStore('products').getAll())) as ProductRecord[];
  const images = (await reqToPromise(
    tx.objectStore('productimages').getAll()
  )) as ProductImageRecord[];

  const usedIds = new Set<string>();
  for (const p of products) {
    if (p.imageId) usedIds.add(p.imageId);
    if (p.thumbnailId) usedIds.add(p.thumbnailId);
  }

  let removed = 0;
  for (const img of images) {
    if (!usedIds.has(img.id)) {
      tx.objectStore('productimages').delete(img.id);
      removed++;
    }
  }
  await txDone(tx);
  return removed;
}

export async function wipeAllLocalData(): Promise<void> {
  const db = await openDatabase();
  const storeNames = [
    'account',
    'shops',
    'products',
    'categories',
    'units',
    'unitconversions',
    'inventory',
    'stocktransactions',
    'suppliers',
    'shopshifts',
    'notificationsettings',
    'productimages',
  ];
  const tx = db.transaction(storeNames, 'readwrite');
  for (const name of storeNames) {
    tx.objectStore(name).clear();
  }
  await txDone(tx);
}

export async function restoreFullSnapshot(params: {
  snapshot: DatabaseSnapshot;
  images: ProductImageRecord[];
}): Promise<void> {
  const db = await openDatabase();
  const storeNames = [
    'account',
    'shops',
    'products',
    'categories',
    'units',
    'unitconversions',
    'inventory',
    'stocktransactions',
    'suppliers',
    'shopshifts',
    'notificationsettings',
    'productimages',
  ];
  const tx = db.transaction(storeNames, 'readwrite');

  for (const name of storeNames) {
    tx.objectStore(name).clear();
  }

  const { snapshot, images } = params;
  if (snapshot.account) tx.objectStore('account').put(snapshot.account);
  tx.objectStore('shops').put(snapshot.shop);
  for (const p of snapshot.products) tx.objectStore('products').put(p);
  for (const c of snapshot.categories) tx.objectStore('categories').put(c);
  for (const u of snapshot.units) tx.objectStore('units').put(u);
  for (const r of snapshot.unitConversions) tx.objectStore('unitconversions').put(r);
  for (const i of snapshot.inventory) tx.objectStore('inventory').put(i);
  for (const t of snapshot.transactions) tx.objectStore('stocktransactions').put(t);
  for (const s of snapshot.suppliers) tx.objectStore('suppliers').put(s);
  for (const sh of snapshot.shifts) tx.objectStore('shopshifts').put(sh);
  tx.objectStore('notificationsettings').put(snapshot.notificationSettings);
  for (const img of images) tx.objectStore('productimages').put(img);

  await txDone(tx);
}

/**
 * Seeds a realistic, editable starter shop inventory when a new user opts in
 * during setup so they can immediately explore unit conversions, low-stock alerts,
 * packaging math (1 Carton = 24 Boxes = 288 Packets), and the ledger.
 */
export async function seedStarterShopData(): Promise<void> {
  const db = await openDatabase();
  const now = Date.now();
  const hour = 3600 * 1000;

  const categories: CategoryRecord[] = [
    { id: 'cat_staples', name: 'Staples & Grains', createdAt: now },
    { id: 'cat_dairy', name: 'Dairy & Beverages', createdAt: now },
    { id: 'cat_snacks', name: 'Packaged Snacks', createdAt: now },
  ];

  const suppliers: SupplierRecord[] = [
    { id: 'sup_1', name: 'Annapurna Wholesale', phone: '9876543210', notes: 'Tue/Fri morning delivery', createdAt: now },
    { id: 'sup_2', name: 'City Dairy Co-op', phone: '9822334455', notes: 'Daily 6 AM drop', createdAt: now },
  ];

  const kg = SYSTEM_UNITS.find((u) => u.id === 'kg')!;
  const litre = SYSTEM_UNITS.find((u) => u.id === 'litre')!;
  const pkt = SYSTEM_UNITS.find((u) => u.id === 'packet')!;
  const piece = SYSTEM_UNITS.find((u) => u.id === 'piece')!;

  const riceRef = convertToBaseScaled(parseDecimalToScaled('50')!, kg);
  const riceQty = convertToBaseScaled(parseDecimalToScaled('4')!, kg);

  const sugarRef = convertToBaseScaled(parseDecimalToScaled('25')!, kg);
  const sugarQty = convertToBaseScaled(parseDecimalToScaled('2.5')!, kg);

  const milkRef = convertToBaseScaled(parseDecimalToScaled('30')!, litre);
  const milkQty = convertToBaseScaled(parseDecimalToScaled('3')!, litre);

  const teaRef = convertToBaseScaled(parseDecimalToScaled('10')!, kg);
  const teaQty = 0;

  const biscuitRef = convertToBaseScaled(parseDecimalToScaled('600')!, pkt);
  const biscuitQty = convertToBaseScaled(parseDecimalToScaled('561')!, pkt);

  const soapRef = convertToBaseScaled(parseDecimalToScaled('48')!, piece);
  const soapQty = convertToBaseScaled(parseDecimalToScaled('18')!, piece);

  const oilRef = convertToBaseScaled(parseDecimalToScaled('40')!, litre);
  const oilQty = convertToBaseScaled(parseDecimalToScaled('28')!, litre);

  const saltRef = convertToBaseScaled(parseDecimalToScaled('20')!, kg);
  const saltQty = convertToBaseScaled(parseDecimalToScaled('0.8')!, kg);

  const products: ProductRecord[] = [
    {
      id: 'prod_rice',
      name: 'Basmati Rice',
      unitId: 'kg',
      baseUnitId: 'g',
      referenceQuantityBaseScaled: riceRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [{ id: 'pkg_rice_bag', name: 'Sack (25 kg)', symbol: 'sack', multiplierInProductUnit: 25 }],
      categoryId: 'cat_staples',
      brand: 'Heritage',
      description: 'Long grain aged basmati',
      barcode: '8901234500012',
      sku: 'RICE-BAS-KG',
      purchasePrice: 82,
      sellingPrice: 105,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '2027-06-30',
      storageLocation: 'Aisle 1 · Rack B',
      notes: 'Keep dry off floor',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 72 * hour,
      updatedAt: now - 2 * hour,
    },
    {
      id: 'prod_sugar',
      name: 'White Sugar',
      unitId: 'kg',
      baseUnitId: 'g',
      referenceQuantityBaseScaled: sugarRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [],
      categoryId: 'cat_staples',
      brand: '',
      description: 'Refined crystal sugar',
      barcode: '',
      sku: 'SUG-KG',
      purchasePrice: 38,
      sellingPrice: 44,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '',
      storageLocation: 'Aisle 1 · Bin 2',
      notes: '',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 72 * hour,
      updatedAt: now - 5 * hour,
    },
    {
      id: 'prod_milk',
      name: 'Full Cream Milk',
      unitId: 'litre',
      baseUnitId: 'ml',
      referenceQuantityBaseScaled: milkRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [{ id: 'pkg_milk_crate', name: 'Crate (12 L)', symbol: 'crate', multiplierInProductUnit: 12 }],
      categoryId: 'cat_dairy',
      brand: 'FreshMoo',
      description: 'Chilled pasteurized milk',
      barcode: '',
      sku: 'MLK-FC-L',
      purchasePrice: 54,
      sellingPrice: 64,
      supplierId: 'sup_2',
      manufacturingDate: '',
      expiryDate: '',
      storageLocation: 'Chiller 1',
      notes: 'Order every evening',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 48 * hour,
      updatedAt: now - 1 * hour,
    },
    {
      id: 'prod_tea',
      name: 'Assam Tea Leaf',
      unitId: 'kg',
      baseUnitId: 'g',
      referenceQuantityBaseScaled: teaRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [],
      categoryId: 'cat_dairy',
      brand: 'Valley Brew',
      description: 'Loose CTC tea leaf',
      barcode: '',
      sku: 'TEA-ASM-KG',
      purchasePrice: 280,
      sellingPrice: 360,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '',
      storageLocation: 'Aisle 2 · Shelf A',
      notes: '',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 96 * hour,
      updatedAt: now - 14 * hour,
    },
    {
      id: 'prod_biscuits',
      name: 'Butter Biscuits',
      unitId: 'packet',
      baseUnitId: 'packet',
      referenceQuantityBaseScaled: biscuitRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [
        { id: 'pkg_bsc_box', name: 'Box (12 pkt)', symbol: 'box', multiplierInProductUnit: 12 },
        { id: 'pkg_bsc_ctn', name: 'Carton (24 boxes)', symbol: 'ctn', multiplierInProductUnit: 288 },
      ],
      categoryId: 'cat_snacks',
      brand: 'GoldenBake',
      description: '1 Carton = 24 Boxes = 288 Packets',
      barcode: '8904567890011',
      sku: 'BSC-BT-PKT',
      purchasePrice: 8,
      sellingPrice: 10,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '2027-08-15',
      storageLocation: 'Aisle 3 · Top',
      notes: 'Buy in cartons, sell in packets',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 120 * hour,
      updatedAt: now - 3 * hour,
    },
    {
      id: 'prod_soap',
      name: 'Bath Soap',
      unitId: 'piece',
      baseUnitId: 'piece',
      referenceQuantityBaseScaled: soapRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [{ id: 'pkg_soap_dz', name: 'Dozen (12 pc)', symbol: 'dz', multiplierInProductUnit: 12 }],
      categoryId: null,
      brand: 'PureClean',
      description: '100g soap bar',
      barcode: '',
      sku: 'SOP-100',
      purchasePrice: 28,
      sellingPrice: 36,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '',
      storageLocation: 'Aisle 4',
      notes: '',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 100 * hour,
      updatedAt: now - 20 * hour,
    },
    {
      id: 'prod_oil',
      name: 'Sunflower Oil',
      unitId: 'litre',
      baseUnitId: 'ml',
      referenceQuantityBaseScaled: oilRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [],
      categoryId: 'cat_staples',
      brand: 'SunDrop',
      description: 'Refined cooking oil',
      barcode: '',
      sku: 'OIL-SUN-L',
      purchasePrice: 125,
      sellingPrice: 148,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '2027-09-01',
      storageLocation: 'Aisle 1 · Lower',
      notes: '',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 100 * hour,
      updatedAt: now - 28 * hour,
    },
    {
      id: 'prod_salt',
      name: 'Iodized Salt',
      unitId: 'kg',
      baseUnitId: 'g',
      referenceQuantityBaseScaled: saltRef,
      thresholdMode: 'fixed_capacity',
      customLowThresholdPct: null,
      fixedLowQuantityBaseScaled: null,
      packagingUnits: [],
      categoryId: 'cat_staples',
      brand: 'CoastPure',
      description: 'Fine iodized table salt',
      barcode: '',
      sku: 'SLT-KG',
      purchasePrice: 20,
      sellingPrice: 28,
      supplierId: 'sup_1',
      manufacturingDate: '',
      expiryDate: '',
      storageLocation: 'Aisle 1 · Bin 5',
      notes: 'Critically low — reorder today',
      imageId: null,
      thumbnailId: null,
      archived: false,
      hasTransactions: true,
      createdAt: now - 100 * hour,
      updatedAt: now - 4 * hour,
    },
  ];

  const balances: InventoryBalance[] = [
    { productId: 'prod_rice', baseUnitId: 'g', quantityBaseScaled: riceQty, lastRefillBaseScaled: riceRef, updatedAt: now - 2 * hour },
    { productId: 'prod_sugar', baseUnitId: 'g', quantityBaseScaled: sugarQty, lastRefillBaseScaled: sugarRef, updatedAt: now - 5 * hour },
    { productId: 'prod_milk', baseUnitId: 'ml', quantityBaseScaled: milkQty, lastRefillBaseScaled: milkRef, updatedAt: now - 1 * hour },
    { productId: 'prod_tea', baseUnitId: 'g', quantityBaseScaled: teaQty, lastRefillBaseScaled: teaRef, updatedAt: now - 14 * hour },
    { productId: 'prod_biscuits', baseUnitId: 'packet', quantityBaseScaled: biscuitQty, lastRefillBaseScaled: 576000, updatedAt: now - 3 * hour },
    { productId: 'prod_soap', baseUnitId: 'piece', quantityBaseScaled: soapQty, lastRefillBaseScaled: soapRef, updatedAt: now - 20 * hour },
    { productId: 'prod_oil', baseUnitId: 'ml', quantityBaseScaled: oilQty, lastRefillBaseScaled: oilRef, updatedAt: now - 28 * hour },
    { productId: 'prod_salt', baseUnitId: 'g', quantityBaseScaled: saltQty, lastRefillBaseScaled: saltRef, updatedAt: now - 4 * hour },
  ];

  const transactions: StockTransaction[] = [
    {
      id: 'tx_seed_1',
      productId: 'prod_milk',
      productNameSnapshot: 'Full Cream Milk',
      type: 'sold',
      deltaBaseScaled: -5000000,
      balanceAfterBaseScaled: milkQty,
      baseUnitId: 'ml',
      enteredQuantityDisplay: '5',
      enteredUnitLabel: 'L',
      note: 'Morning sales',
      reference: '',
      createdAt: now - 45 * 60 * 1000,
    },
    {
      id: 'tx_seed_2',
      productId: 'prod_rice',
      productNameSnapshot: 'Basmati Rice',
      type: 'sold',
      deltaBaseScaled: -2250000,
      balanceAfterBaseScaled: riceQty,
      baseUnitId: 'g',
      enteredQuantityDisplay: '2.25',
      enteredUnitLabel: 'kg',
      note: 'Walk-in counter',
      reference: '',
      createdAt: now - 2 * hour,
    },
    {
      id: 'tx_seed_3',
      productId: 'prod_biscuits',
      productNameSnapshot: 'Butter Biscuits',
      type: 'sold',
      deltaBaseScaled: -15000,
      balanceAfterBaseScaled: biscuitQty,
      baseUnitId: 'packet',
      enteredQuantityDisplay: '15',
      enteredUnitLabel: 'pkt',
      note: 'Afternoon retail',
      reference: '',
      createdAt: now - 3 * hour,
    },
    {
      id: 'tx_seed_4',
      productId: 'prod_biscuits',
      productNameSnapshot: 'Butter Biscuits',
      type: 'stock_in',
      deltaBaseScaled: 576000,
      balanceAfterBaseScaled: 576000,
      baseUnitId: 'packet',
      enteredQuantityDisplay: '2',
      enteredUnitLabel: 'ctn',
      note: 'Received 2 cartons (48 boxes)',
      reference: 'INV-409',
      createdAt: now - 10 * hour,
    },
    {
      id: 'tx_seed_5',
      productId: 'prod_salt',
      productNameSnapshot: 'Iodized Salt',
      type: 'damaged',
      deltaBaseScaled: -1200000,
      balanceAfterBaseScaled: saltQty,
      baseUnitId: 'g',
      enteredQuantityDisplay: '1.2',
      enteredUnitLabel: 'kg',
      note: 'Moisture torn packet',
      reference: '',
      createdAt: now - 4 * hour,
    },
    {
      id: 'tx_seed_6',
      productId: 'prod_tea',
      productNameSnapshot: 'Assam Tea Leaf',
      type: 'sold',
      deltaBaseScaled: -2000000,
      balanceAfterBaseScaled: 0,
      baseUnitId: 'g',
      enteredQuantityDisplay: '2',
      enteredUnitLabel: 'kg',
      note: 'Last stock sold',
      reference: '',
      createdAt: now - 14 * hour,
    },
  ];

  const tx = db.transaction(
    ['categories', 'suppliers', 'products', 'inventory', 'stocktransactions'],
    'readwrite'
  );
  for (const c of categories) tx.objectStore('categories').put(c);
  for (const s of suppliers) tx.objectStore('suppliers').put(s);
  for (const p of products) tx.objectStore('products').put(p);
  for (const b of balances) tx.objectStore('inventory').put(b);
  for (const t of transactions) tx.objectStore('stocktransactions').put(t);
  await txDone(tx);
}
