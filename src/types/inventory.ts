export type SectorId =
  | 'grocery_kirana'
  | 'medical'
  | 'stationery'
  | 'hardware'
  | 'clothing'
  | 'electronics'
  | 'restaurant_cafe'
  | 'bakery'
  | 'vegetable_fruit'
  | 'dairy'
  | 'small_warehouse'
  | 'cosmetics'
  | 'others';

export type UnitCategory =
  | 'weight'
  | 'volume'
  | 'count'
  | 'length'
  | 'area'
  | 'packaging'
  | 'containers'
  | 'collections'
  | 'custom';

export type TransactionType =
  | 'opening_stock'
  | 'stock_in'
  | 'customer_return'
  | 'sold'
  | 'consumed'
  | 'supplier_return'
  | 'damaged'
  | 'expired'
  | 'lost'
  | 'correction';

export type ThresholdMode = 'fixed_capacity' | 'last_refill' | 'fixed_quantity';

export type StockHealthStatus =
  | 'healthy'
  | 'moderate'
  | 'low'
  | 'critical'
  | 'out_of_stock';

export interface AccountRecord {
  id: 'current';
  internalUserId: string;
  googleAccountId: string | null;
  email: string;
  authMode: 'google_local' | 'offline_only';
  registeredAt: number;
}

export interface ShopShift {
  id: string;
  label: string;
  openingTime: string; // HH:mm
  closingTime: string; // HH:mm
  workingDays: number[]; // 0 = Sun ... 6 = Sat
  enabled: boolean;
}

export interface ReminderSlotConfig {
  id: string; // e.g. `${shiftId}:open:-60`
  shiftId: string;
  boundary: 'open' | 'close';
  offsetMinutes: -60 | 0 | 60;
  label: string;
  time: string; // HH:mm
  enabled: boolean;
}

export interface NotificationSettings {
  id: 'default';
  enabled: boolean;
  reminderSlots: ReminderSlotConfig[];
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  privacyMode: boolean; // hide product details on lock screen
  respectHolidays: boolean;
  snoozedProducts: Record<string, number>; // productId -> epoch ms until unsnoozed
  lowThresholdPct: number; // default 15
  healthyThresholdPct: number; // default 50
  criticalThresholdPct: number; // default 5
  lastBackupAt: number | null;
  backupReminderSnoozedUntil: number | null;
}

export interface SecuritySettings {
  pinEnabled: boolean;
  pinHash: string | null; // SHA-256 hex with salt
  pinSalt: string | null;
  autoLockMinutes: number; // 0 = never, 1, 5, 15
  allowNegativeStock: boolean;
  theme: 'light' | 'dark';
}

export interface ShopProfile {
  id: 'primary';
  name: string;
  sectorId: SectorId | null;
  customSectorName: string; // max 20 chars trimmed when sectorId === 'others'
  sectorSurveyCompleted: boolean;
  sectorSurveySkipped: boolean;
  setupCompleted: boolean;
  currencySymbol: string;
  defaultThresholdMode: ThresholdMode;
  security: SecuritySettings;
  createdAt: number;
  updatedAt: number;
}

export interface CategoryRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: number;
}

export interface MeasurementUnit {
  id: string; // e.g. 'kg', 'g', 'litre', 'piece'
  name: string;
  symbol: string;
  category: UnitCategory;
  baseUnitId: string; // canonical base unit within category (or itself)
  /**
   * Exact integer numerator/denominator converting 1 of this unit into the base unit.
   * For example: kg -> g has toBaseNum = 1000, toBaseDen = 1.
   * mg -> g has toBaseNum = 1, toBaseDen = 1000.
   * dozen -> piece has toBaseNum = 12, toBaseDen = 1.
   */
  toBaseNum: number;
  toBaseDen: number;
  isSystem: boolean;
}

/**
 * Product-specific packaging unit definition.
 * Example: Biscuits:
 *   - Selling unit (base): Packet (multiplier = 1)
 *   - Box: multiplier = 12 (1 Box = 12 Packets)
 *   - Carton: multiplier = 288 (1 Carton = 24 Boxes = 288 Packets)
 */
export interface PackagingUnit {
  id: string;
  name: string;
  symbol: string;
  multiplierInProductUnit: number; // exact positive integer or decimal scaled x1000
}

export interface ProductRecord {
  id: string;
  name: string;
  unitId: string; // display/selling unit id
  baseUnitId: string; // canonical base unit id stored in inventory/ledger
  referenceQuantityBaseScaled: number; // scaled integer in baseUnit (x1000)
  thresholdMode: ThresholdMode;
  customLowThresholdPct: number | null; // override shop default
  fixedLowQuantityBaseScaled: number | null; // used when thresholdMode === 'fixed_quantity'
  packagingUnits: PackagingUnit[];
  // Optional advanced fields
  categoryId: string | null;
  brand: string;
  description: string;
  barcode: string;
  sku: string;
  purchasePrice: number | null;
  sellingPrice: number | null;
  supplierId: string | null;
  manufacturingDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  storageLocation: string;
  notes: string;
  imageId: string | null;
  thumbnailId: string | null;
  archived: boolean;
  hasTransactions: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface InventoryBalance {
  productId: string;
  baseUnitId: string;
  quantityBaseScaled: number; // exact scaled integer (x1000)
  lastRefillBaseScaled: number; // tracked for last_refill threshold mode
  updatedAt: number;
}

export interface StockTransaction {
  id: string;
  productId: string;
  productNameSnapshot: string;
  type: TransactionType;
  /** Signed delta in base units (scaled integer x1000). Positive = in, Negative = out */
  deltaBaseScaled: number;
  /** Resulting balance in base units (scaled integer x1000) */
  balanceAfterBaseScaled: number;
  baseUnitId: string;
  /** Exact input the shopkeeper entered */
  enteredQuantityDisplay: string;
  enteredUnitLabel: string;
  note: string;
  reference: string;
  createdAt: number;
}

export interface ProductImageRecord {
  id: string;
  sha256: string;
  mimeType: string;
  mainBlob: Blob;
  thumbnailBlob: Blob;
  width: number;
  height: number;
  mainSizeBytes: number;
  thumbSizeBytes: number;
  originalSizeBytes: number;
  createdAt: number;
}

export interface UnitConversionRule {
  id: string;
  productId: string | null; // null = global rule
  fromUnitId: string;
  toUnitId: string;
  factorScaled: number; // scaled x1000
  createdAt: number;
}

export interface StockHealthResult {
  status: StockHealthStatus;
  label: string;
  percentage: number; // 0..100+ rounded integer
  needsAttention: boolean;
  isSnoozed: boolean;
  referenceBaseScaled: number;
  lowCutoffBaseScaled: number;
}

export interface BackupManifest {
  format: 'shelfsafe-backup';
  schemaVersion: number;
  appVersion: string;
  createdAt: number;
  shopName: string;
  counts: {
    products: number;
    transactions: number;
    categories: number;
    suppliers: number;
    units: number;
    images: number;
  };
  checksumSha256: string;
}

export interface EncryptedBackupEnvelope {
  magic: 'SHLFSAFE_ENC_V1';
  saltBase64: string;
  ivBase64: string;
  iterations: number;
  ciphertextBase64: string;
}

export type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'stock_in'
  | 'stock_out'
  | 'history'
  | 'settings';
