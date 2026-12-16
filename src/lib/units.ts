import type { MeasurementUnit, PackagingUnit, ProductRecord, UnitCategory } from '../types/inventory';

/**
 * All internal quantities are stored as exact scaled integers:
 * 1 base unit = 1000 scaled integer units (supports up to 3 decimal places exactly,
 * avoiding floating-point drift like 0.1 + 0.2 = 0.30000000000000004).
 */
export const QTY_SCALE = 1000;

export const UNIT_CATEGORY_LABELS: Record<UnitCategory, string> = {
  weight: 'Weight',
  volume: 'Volume',
  count: 'Count',
  length: 'Length',
  area: 'Area',
  packaging: 'Packaging',
  containers: 'Containers',
  collections: 'Collections',
  custom: 'Custom',
};

export const SYSTEM_UNITS: MeasurementUnit[] = [
  // Weight (base: g)
  { id: 'mg', name: 'Milligram', symbol: 'mg', category: 'weight', baseUnitId: 'g', toBaseNum: 1, toBaseDen: 1000, isSystem: true },
  { id: 'g', name: 'Gram', symbol: 'g', category: 'weight', baseUnitId: 'g', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'kg', name: 'Kilogram', symbol: 'kg', category: 'weight', baseUnitId: 'g', toBaseNum: 1000, toBaseDen: 1, isSystem: true },
  { id: 'quintal', name: 'Quintal', symbol: 'q', category: 'weight', baseUnitId: 'g', toBaseNum: 100000, toBaseDen: 1, isSystem: true },
  { id: 'tonne', name: 'Tonne', symbol: 't', category: 'weight', baseUnitId: 'g', toBaseNum: 1000000, toBaseDen: 1, isSystem: true },

  // Volume (base: ml)
  { id: 'ml', name: 'Millilitre', symbol: 'ml', category: 'volume', baseUnitId: 'ml', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'litre', name: 'Litre', symbol: 'L', category: 'volume', baseUnitId: 'ml', toBaseNum: 1000, toBaseDen: 1, isSystem: true },
  { id: 'gallon', name: 'Gallon', symbol: 'gal', category: 'volume', baseUnitId: 'ml', toBaseNum: 3785, toBaseDen: 1, isSystem: true },

  // Count (base: piece)
  { id: 'piece', name: 'Piece', symbol: 'pc', category: 'count', baseUnitId: 'piece', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'unit', name: 'Unit', symbol: 'unit', category: 'count', baseUnitId: 'piece', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'item', name: 'Item', symbol: 'item', category: 'count', baseUnitId: 'piece', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'dozen', name: 'Dozen', symbol: 'dz', category: 'count', baseUnitId: 'piece', toBaseNum: 12, toBaseDen: 1, isSystem: true },

  // Length (base: mm)
  { id: 'mm', name: 'Millimetre', symbol: 'mm', category: 'length', baseUnitId: 'mm', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'cm', name: 'Centimetre', symbol: 'cm', category: 'length', baseUnitId: 'mm', toBaseNum: 10, toBaseDen: 1, isSystem: true },
  { id: 'metre', name: 'Metre', symbol: 'm', category: 'length', baseUnitId: 'mm', toBaseNum: 1000, toBaseDen: 1, isSystem: true },
  { id: 'inch', name: 'Inch', symbol: 'in', category: 'length', baseUnitId: 'mm', toBaseNum: 254, toBaseDen: 10, isSystem: true },
  { id: 'feet', name: 'Feet', symbol: 'ft', category: 'length', baseUnitId: 'mm', toBaseNum: 3048, toBaseDen: 10, isSystem: true },
  { id: 'yard', name: 'Yard', symbol: 'yd', category: 'length', baseUnitId: 'mm', toBaseNum: 9144, toBaseDen: 10, isSystem: true },

  // Area (base: sq_m — stored with exact 1 sq.m = 10764/1000 sq.ft approximation via sq_ft base)
  { id: 'sq_ft', name: 'Square Foot', symbol: 'sq.ft', category: 'area', baseUnitId: 'sq_ft', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'sq_m', name: 'Square Metre', symbol: 'sq.m', category: 'area', baseUnitId: 'sq_ft', toBaseNum: 10764, toBaseDen: 1000, isSystem: true },

  // Packaging (standalone by default unless overridden by product packaging conversions)
  { id: 'packet', name: 'Packet', symbol: 'pkt', category: 'packaging', baseUnitId: 'packet', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'box', name: 'Box', symbol: 'box', category: 'packaging', baseUnitId: 'box', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'carton', name: 'Carton', symbol: 'ctn', category: 'packaging', baseUnitId: 'carton', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'bag', name: 'Bag', symbol: 'bag', category: 'packaging', baseUnitId: 'bag', toBaseNum: 1, toBaseDen: 1, isSystem: true },

  // Containers
  { id: 'bottle', name: 'Bottle', symbol: 'btl', category: 'containers', baseUnitId: 'bottle', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'can', name: 'Can', symbol: 'can', category: 'containers', baseUnitId: 'can', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'jar', name: 'Jar', symbol: 'jar', category: 'containers', baseUnitId: 'jar', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'drum', name: 'Drum', symbol: 'drum', category: 'containers', baseUnitId: 'drum', toBaseNum: 1, toBaseDen: 1, isSystem: true },

  // Collections
  { id: 'pair', name: 'Pair', symbol: 'pair', category: 'collections', baseUnitId: 'pair', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'set', name: 'Set', symbol: 'set', category: 'collections', baseUnitId: 'set', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'bundle', name: 'Bundle', symbol: 'bdl', category: 'collections', baseUnitId: 'bundle', toBaseNum: 1, toBaseDen: 1, isSystem: true },
  { id: 'bunch', name: 'Bunch', symbol: 'bch', category: 'collections', baseUnitId: 'bunch', toBaseNum: 1, toBaseDen: 1, isSystem: true },
];

/**
 * Parses a decimal string strictly into a scaled integer (x1000) without floating-point errors.
 * e.g. "49.75" -> 49750, "2" -> 2000, "0.250" -> 250
 */
export function parseDecimalToScaled(input: string): number | null {
  const cleaned = input.trim();
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{0,3})?$/.test(cleaned)) {
    // Try rounding extra decimals safely if user typed e.g. 1.2345
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return null;
    return Math.round(num * QTY_SCALE);
  }
  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const paddedFrac = (fracPart + '000').slice(0, 3);
  const scaled = parseInt(intPart, 10) * QTY_SCALE + parseInt(paddedFrac, 10);
  return negative ? -scaled : scaled;
}

/**
 * Converts a scaled quantity in `fromUnit` into scaled base units using exact integer math.
 */
export function convertToBaseScaled(
  quantityDisplayScaled: number,
  fromUnit: MeasurementUnit
): number {
  // Use BigInt to prevent any overflow on large tonnes/quintals
  const result =
    (BigInt(quantityDisplayScaled) * BigInt(fromUnit.toBaseNum)) /
    BigInt(fromUnit.toBaseDen);
  return Number(result);
}

/**
 * Converts a scaled quantity in base units back into display unit quantity (number).
 */
export function baseScaledToDisplayNumber(
  baseScaled: number,
  displayUnit: MeasurementUnit
): number {
  const num =
    (BigInt(baseScaled) * BigInt(displayUnit.toBaseDen)) /
    BigInt(displayUnit.toBaseNum);
  return Number(num) / QTY_SCALE;
}

/**
 * Formats a scaled base quantity cleanly in the given display unit.
 * Strips unnecessary trailing zeros (e.g. 50.000 -> "50", 49.750 -> "49.75").
 */
export function formatScaledInUnit(
  baseScaled: number,
  displayUnit: MeasurementUnit,
  options?: { includeSymbol?: boolean; maxDecimals?: number }
): string {
  const val = baseScaledToDisplayNumber(baseScaled, displayUnit);
  const maxDecimals = options?.maxDecimals ?? 3;
  const rounded = Number(val.toFixed(maxDecimals));
  const formatted = rounded.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
  if (options?.includeSymbol === false) return formatted;
  return `${formatted} ${displayUnit.symbol}`;
}

/**
 * Formats a packaging unit entry into base units cleanly:
 * product unit * packaging multiplier -> base unit.
 */
export function convertPackagingToBaseScaled(
  enteredScaled: number,
  packaging: PackagingUnit,
  productDisplayUnit: MeasurementUnit
): number {
  const multScaled = Math.round(packaging.multiplierInProductUnit * QTY_SCALE);
  // (enteredScaled * multScaled) / QTY_SCALE = productDisplayScaled
  const productDisplayScaled = Number(
    (BigInt(enteredScaled) * BigInt(multScaled)) / BigInt(QTY_SCALE)
  );
  return convertToBaseScaled(productDisplayScaled, productDisplayUnit);
}

export function getUnitById(units: MeasurementUnit[], id: string): MeasurementUnit {
  return (
    units.find((u) => u.id === id) ??
    SYSTEM_UNITS.find((u) => u.id === id) ??
    SYSTEM_UNITS.find((u) => u.id === 'piece')!
  );
}

/**
 * Returns all units compatible with a product (same baseUnitId) so shopkeepers can
 * e.g. receive Rice in kg/quintal/bag and sell in g/kg.
 */
export function getCompatibleUnits(
  product: ProductRecord,
  allUnits: MeasurementUnit[]
): MeasurementUnit[] {
  return allUnits.filter((u) => u.baseUnitId === product.baseUnitId);
}

/**
 * Formats a raw display quantity number nicely without trailing zeros.
 */
export function formatNumberCompact(value: number, maxDecimals = 3): string {
  const rounded = Number(value.toFixed(maxDecimals));
  return rounded.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export interface EntryUnitOption {
  kind: 'unit' | 'packaging';
  id: string;
  label: string;
  symbol: string;
  unit?: MeasurementUnit;
  packaging?: PackagingUnit;
}

export function getProductEntryUnitOptions(
  product: ProductRecord,
  allUnits: MeasurementUnit[]
): EntryUnitOption[] {
  const displayUnit = getUnitById(allUnits, product.unitId);
  const compatible = getCompatibleUnits(product, allUnits);
  const options: EntryUnitOption[] = [];

  // Put product's primary unit first
  options.push({
    kind: 'unit',
    id: `u:${displayUnit.id}`,
    label: `${displayUnit.name} (${displayUnit.symbol})`,
    symbol: displayUnit.symbol,
    unit: displayUnit,
  });

  // Add product-specific packaging units next (e.g. Carton, Box)
  for (const pkg of product.packagingUnits) {
    options.push({
      kind: 'packaging',
      id: `p:${pkg.id}`,
      label: `${pkg.name} (= ${formatNumberCompact(pkg.multiplierInProductUnit)} ${displayUnit.symbol})`,
      symbol: pkg.symbol || pkg.name,
      packaging: pkg,
    });
  }

  // Add other compatible standard units (e.g. g, quintal for kg)
  for (const u of compatible) {
    if (u.id === displayUnit.id) continue;
    options.push({
      kind: 'unit',
      id: `u:${u.id}`,
      label: `${u.name} (${u.symbol})`,
      symbol: u.symbol,
      unit: u,
    });
  }

  return options;
}

export function resolveEntryDeltaToBaseScaled(
  enteredDecimal: string,
  selectedOption: EntryUnitOption,
  productDisplayUnit: MeasurementUnit
): number | null {
  const scaled = parseDecimalToScaled(enteredDecimal);
  if (scaled === null) return null;
  if (selectedOption.kind === 'packaging' && selectedOption.packaging) {
    return convertPackagingToBaseScaled(scaled, selectedOption.packaging, productDisplayUnit);
  }
  if (selectedOption.kind === 'unit' && selectedOption.unit) {
    return convertToBaseScaled(scaled, selectedOption.unit);
  }
  return null;
}
