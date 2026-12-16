import type {
  BackupManifest,
  EncryptedBackupEnvelope,
  ProductImageRecord,
  ProductRecord,
  StockTransaction,
  InventoryBalance,
  MeasurementUnit,
} from '../types/inventory';
import {
  base64ToBlob,
  base64ToBytes,
  blobToBase64,
  bytesToBase64,
  sha256Hex,
} from './cryptoUtils';
import {
  DB_VERSION,
  TRANSACTION_TYPE_META,
  getAllProductImages,
  loadDatabaseSnapshot,
  type DatabaseSnapshot,
} from './db';
import { formatScaledInUnit, getUnitById } from './units';

const BACKUP_ITERATIONS = 100_000;
const APP_VERSION = '1.0.0';

interface SerializedImage {
  id: string;
  sha256: string;
  mimeType: string;
  mainBase64: string;
  thumbBase64: string;
  width: number;
  height: number;
  mainSizeBytes: number;
  thumbSizeBytes: number;
  originalSizeBytes: number;
  createdAt: number;
}

interface BackupPayload {
  manifest: BackupManifest;
  data: DatabaseSnapshot;
  images: SerializedImage[];
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Packages the entire local database + images + settings + manifest + SHA-256 checksum
 * and encrypts it with a user-supplied recovery password (AES-256-GCM via PBKDF2).
 * Never touches any server.
 */
export async function createEncryptedBackupBlob(password: string): Promise<{
  blob: Blob;
  filename: string;
  manifest: BackupManifest;
}> {
  if (password.length < 4) {
    throw new Error('Please choose a backup password of at least 4 characters.');
  }

  const snapshot = await loadDatabaseSnapshot();
  const imageRecords = await getAllProductImages();

  const serializedImages: SerializedImage[] = await Promise.all(
    imageRecords.map(async (img) => ({
      id: img.id,
      sha256: img.sha256,
      mimeType: img.mimeType,
      mainBase64: await blobToBase64(img.mainBlob),
      thumbBase64: await blobToBase64(img.thumbnailBlob),
      width: img.width,
      height: img.height,
      mainSizeBytes: img.mainSizeBytes,
      thumbSizeBytes: img.thumbSizeBytes,
      originalSizeBytes: img.originalSizeBytes,
      createdAt: img.createdAt,
    }))
  );

  const dataAndImagesJson = JSON.stringify({ data: snapshot, images: serializedImages });
  const checksumSha256 = await sha256Hex(dataAndImagesJson);

  const manifest: BackupManifest = {
    format: 'shelfsafe-backup',
    schemaVersion: DB_VERSION,
    appVersion: APP_VERSION,
    createdAt: Date.now(),
    shopName: snapshot.shop.name || 'MyShop',
    counts: {
      products: snapshot.products.length,
      transactions: snapshot.transactions.length,
      categories: snapshot.categories.length,
      suppliers: snapshot.suppliers.length,
      units: snapshot.units.filter((u) => !u.isSystem).length,
      images: serializedImages.length,
    },
    checksumSha256,
  };

  const payload: BackupPayload = {
    manifest,
    data: snapshot,
    images: serializedImages,
  };

  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, BACKUP_ITERATIONS);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintextBytes
  );

  const envelope: EncryptedBackupEnvelope = {
    magic: 'SHLFSAFE_ENC_V1',
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    iterations: BACKUP_ITERATIONS,
    ciphertextBase64: bytesToBase64(new Uint8Array(ciphertextBuffer)),
  };

  const blob = new Blob([JSON.stringify(envelope)], { type: 'application/octet-stream' });
  const safeName = (snapshot.shop.name || 'MyShop')
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 24) || 'MyShop';
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `${safeName}-${dateStr}.inventorybackup`;

  return { blob, filename, manifest };
}

export interface ParsedBackupResult {
  manifest: BackupManifest;
  snapshot: DatabaseSnapshot;
  images: ProductImageRecord[];
}

/**
 * Decrypts, verifies password, checks format/schema compatibility,
 * and validates the SHA-256 integrity checksum before returning data.
 */
export async function decryptAndVerifyBackupFile(
  file: File,
  password: string
): Promise<ParsedBackupResult> {
  const rawText = await file.text();
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(rawText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('This file is not a valid ShelfSafe backup archive.');
  }

  if (envelope?.magic !== 'SHLFSAFE_ENC_V1' || !envelope.ciphertextBase64 || !envelope.saltBase64 || !envelope.ivBase64) {
    throw new Error('Unrecognized backup file format or corrupted header.');
  }

  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);
  const key = await deriveAesKey(password, salt, envelope.iterations || BACKUP_ITERATIONS);

  let decryptedBytes: ArrayBuffer;
  try {
    decryptedBytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
  } catch {
    throw new Error('Incorrect password or corrupted backup file.');
  }

  let payload: BackupPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(decryptedBytes)) as BackupPayload;
  } catch {
    throw new Error('Backup content could not be parsed after decryption.');
  }

  if (payload?.manifest?.format !== 'shelfsafe-backup') {
    throw new Error('Invalid backup manifest.');
  }

  if (payload.manifest.schemaVersion > DB_VERSION) {
    throw new Error(
      `This backup was created by a newer schema version (${payload.manifest.schemaVersion}). Update the app before restoring.`
    );
  }

  // Verify integrity checksum
  const recomputedHash = await sha256Hex(
    JSON.stringify({ data: payload.data, images: payload.images })
  );
  if (recomputedHash !== payload.manifest.checksumSha256) {
    throw new Error('Backup integrity checksum mismatch. Restore stopped to protect your data.');
  }

  const images: ProductImageRecord[] = (payload.images || []).map((img) => ({
    id: img.id,
    sha256: img.sha256,
    mimeType: img.mimeType,
    mainBlob: base64ToBlob(img.mainBase64, img.mimeType),
    thumbnailBlob: base64ToBlob(img.thumbBase64, img.mimeType),
    width: img.width,
    height: img.height,
    mainSizeBytes: img.mainSizeBytes,
    thumbSizeBytes: img.thumbSizeBytes,
    originalSizeBytes: img.originalSizeBytes,
    createdAt: img.createdAt,
  }));

  return {
    manifest: payload.manifest,
    snapshot: payload.data,
    images,
  };
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportInventoryCsv(
  products: ProductRecord[],
  balances: Map<string, InventoryBalance>,
  units: MeasurementUnit[]
): void {
  const headers = ['Product', 'SKU', 'Barcode', 'Current Quantity', 'Unit', 'Reference Capacity', 'Purchase Price', 'Selling Price', 'Expiry Date', 'Location', 'Archived'];
  const rows = products.map((p) => {
    const u = getUnitById(units, p.unitId);
    const bal = balances.get(p.id)?.quantityBaseScaled ?? 0;
    return [
      p.name,
      p.sku,
      p.barcode,
      formatScaledInUnit(bal, u, { includeSymbol: false }),
      u.symbol,
      formatScaledInUnit(p.referenceQuantityBaseScaled, u, { includeSymbol: false }),
      p.purchasePrice ?? '',
      p.sellingPrice ?? '',
      p.expiryDate,
      p.storageLocation,
      p.archived ? 'Yes' : 'No',
    ]
      .map(csvEscape)
      .join(',');
  });
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownloadBlob(blob, `shelfsafe-inventory-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportHistoryCsv(
  transactions: StockTransaction[],
  units: MeasurementUnit[],
  products: ProductRecord[]
): void {
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const headers = ['Date & Time', 'Product', 'Type', 'Entered Change', 'Balance After', 'Reference', 'Note'];
  const rows = transactions.map((tx) => {
    const prod = prodMap.get(tx.productId);
    const u = prod ? getUnitById(units, prod.unitId) : getUnitById(units, tx.baseUnitId);
    const sign = tx.deltaBaseScaled >= 0 ? '+' : '-';
    return [
      new Date(tx.createdAt).toLocaleString(),
      tx.productNameSnapshot,
      TRANSACTION_TYPE_META[tx.type]?.label ?? tx.type,
      `${sign}${tx.enteredQuantityDisplay} ${tx.enteredUnitLabel}`,
      formatScaledInUnit(tx.balanceAfterBaseScaled, u),
      tx.reference,
      tx.note,
    ]
      .map(csvEscape)
      .join(',');
  });
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownloadBlob(blob, `shelfsafe-history-${new Date().toISOString().slice(0, 10)}.csv`);
}
