import type { SectorId } from '../types/inventory';

export interface SectorOption {
  id: SectorId;
  label: string;
  description: string;
}

export const SECTOR_OTHER_MAX_LENGTH = 20;

export const BUSINESS_SECTORS: SectorOption[] = [
  { id: 'grocery_kirana', label: 'Grocery / Kirana Store', description: 'Daily essentials, grains, packaged goods' },
  { id: 'medical', label: 'Medical Store', description: 'Pharmacy, medicines, health supplies' },
  { id: 'stationery', label: 'Stationery Shop', description: 'Books, pens, office & school items' },
  { id: 'hardware', label: 'Hardware Store', description: 'Tools, fittings, electrical, paint' },
  { id: 'clothing', label: 'Clothing Store', description: 'Apparel, garments, accessories' },
  { id: 'electronics', label: 'Electronics Store', description: 'Gadgets, spares, cables, appliances' },
  { id: 'restaurant_cafe', label: 'Restaurant / Cafe', description: 'Kitchen ingredients, beverages, packaging' },
  { id: 'bakery', label: 'Bakery', description: 'Flour, dairy, baked goods, boxes' },
  { id: 'vegetable_fruit', label: 'Vegetable / Fruit Shop', description: 'Fresh produce by weight or bunch' },
  { id: 'dairy', label: 'Dairy Shop', description: 'Milk, curd, butter, chilled items' },
  { id: 'small_warehouse', label: 'Small Warehouse', description: 'Bulk cartons, stock rooms, dispatch' },
  { id: 'cosmetics', label: 'Cosmetics Shop', description: 'Beauty, skincare, personal care' },
  { id: 'others', label: 'Others', description: 'Enter your own business sector' },
];

export interface SectorValidationResult {
  valid: boolean;
  error: string | null;
  normalizedCustomName: string;
}

/**
 * Validates business sector selection according to product spec §3.2:
 * - Single-select required (unless skipped)
 * - When "others" is selected: trim whitespace, forbid empty, enforce strict 20-char max
 * - When any predefined sector is selected: clear custom text
 */
export function validateSectorSelection(
  sectorId: SectorId | null,
  rawCustomName: string
): SectorValidationResult {
  if (!sectorId) {
    return { valid: false, error: 'Please choose your business sector.', normalizedCustomName: '' };
  }

  if (sectorId !== 'others') {
    return { valid: true, error: null, normalizedCustomName: '' };
  }

  const trimmed = rawCustomName.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please enter your business sector name.',
      normalizedCustomName: '',
    };
  }

  if (trimmed.length > SECTOR_OTHER_MAX_LENGTH) {
    return {
      valid: false,
      error: `Sector name must be ${SECTOR_OTHER_MAX_LENGTH} characters or fewer.`,
      normalizedCustomName: trimmed.slice(0, SECTOR_OTHER_MAX_LENGTH),
    };
  }

  return { valid: true, error: null, normalizedCustomName: trimmed };
}

export function getSectorDisplayName(
  sectorId: SectorId | null,
  customSectorName: string
): string {
  if (!sectorId) return 'Retail Shop';
  if (sectorId === 'others') {
    const trimmed = customSectorName.trim();
    return trimmed || 'Other Business';
  }
  return BUSINESS_SECTORS.find((s) => s.id === sectorId)?.label ?? 'Retail Shop';
}
