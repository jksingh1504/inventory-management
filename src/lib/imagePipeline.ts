import type { ProductImageRecord } from '../types/inventory';
import { sha256Hex } from './cryptoUtils';
import { findImageByHash, saveProductImage } from './db';

const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB safeguard
const MAIN_MAX_DIM = 800;
const THUMB_MAX_DIM = 160;
const MAIN_QUALITY = 0.82;
const THUMB_QUALITY = 0.7;

export interface ProcessedImageResult {
  record: ProductImageRecord;
  reusedDuplicate: boolean;
}

function loadBitmapOrImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode this image file.'));
    };
    img.src = url;
  });
}

function drawResizedCanvas(
  img: HTMLImageElement,
  maxDim: number,
  cropSquare = false
): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');

  if (cropSquare) {
    const size = Math.min(maxDim, Math.max(srcW, srcH));
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const minSide = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - minSide) / 2);
    const sy = Math.floor((srcH - minSide) / 2);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    return canvas;
  }

  let targetW = srcW;
  let targetH = srcH;
  if (srcW > maxDim || srcH > maxDim) {
    const ratio = Math.min(maxDim / srcW, maxDim / srcH);
    targetW = Math.max(1, Math.round(srcW * ratio));
    targetH = Math.max(1, Math.round(srcH * ratio));
  }
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

function canvasToWebP(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Fallback to JPEG if browser lacks WebP canvas encoder
        canvas.toBlob(
          (jpegBlob) => {
            if (jpegBlob) resolve(jpegBlob);
            else reject(new Error('Image compression failed.'));
          },
          'image/jpeg',
          quality
        );
      },
      'image/webp',
      quality
    );
  });
}

/**
 * Local-only product image pipeline (spec §13):
 * 1. Validate type and size
 * 2. Compute SHA-256 hash to avoid duplicates
 * 3. Redraw onto canvas (strips EXIF metadata automatically)
 * 4. Encode main image (<= 800x800 WebP @ 0.82) & thumbnail (<= 160x160 WebP @ 0.70)
 * 5. Persist binary Blobs in IndexedDB (never Base64 inside product JSON)
 */
export async function processAndStoreProductImage(file: File): Promise<ProcessedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large (max 15 MB).');
  }

  const rawBuffer = await file.arrayBuffer();
  const sha256 = await sha256Hex(rawBuffer);

  // Deduplicate identical images
  const existing = await findImageByHash(sha256);
  if (existing) {
    return { record: existing, reusedDuplicate: true };
  }

  const img = await loadBitmapOrImage(file);
  const mainCanvas = drawResizedCanvas(img, MAIN_MAX_DIM, false);
  const thumbCanvas = drawResizedCanvas(img, THUMB_MAX_DIM, true);

  const mainBlob = await canvasToWebP(mainCanvas, MAIN_QUALITY);
  const thumbnailBlob = await canvasToWebP(thumbCanvas, THUMB_QUALITY);

  const record: ProductImageRecord = {
    id: `img_${crypto.randomUUID()}`,
    sha256,
    mimeType: mainBlob.type || 'image/webp',
    mainBlob,
    thumbnailBlob,
    width: mainCanvas.width,
    height: mainCanvas.height,
    mainSizeBytes: mainBlob.size,
    thumbSizeBytes: thumbnailBlob.size,
    originalSizeBytes: file.size,
    createdAt: Date.now(),
  };

  await saveProductImage(record);
  return { record, reusedDuplicate: false };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
