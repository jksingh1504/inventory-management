import { useState, useRef } from 'react';
import { X, ChevronDown, ChevronUp, Camera, Trash2, Plus } from 'lucide-react';
import type {
  CategoryRecord,
  MeasurementUnit,
  PackagingUnit,
  ProductRecord,
  SupplierRecord,
  ThresholdMode,
} from '../types/inventory';
import {
  UNIT_CATEGORY_LABELS,
  baseScaledToDisplayNumber,
  convertToBaseScaled,
  getUnitById,
  parseDecimalToScaled,
} from '../lib/units';
import { formatBytes, processAndStoreProductImage } from '../lib/imagePipeline';
import { ProductImageView } from './ProductImageView';

interface ProductFormModalProps {
  mode: 'create' | 'edit';
  initialProduct?: ProductRecord;
  defaultThresholdMode: ThresholdMode;
  defaultLowThresholdPct: number;
  currencySymbol: string;
  units: MeasurementUnit[];
  categories: CategoryRecord[];
  suppliers: SupplierRecord[];
  onClose: () => void;
  onSubmitCreate: (params: {
    product: ProductRecord;
    openingQuantityBaseScaled: number;
    enteredQuantityDisplay: string;
    enteredUnitLabel: string;
  }) => Promise<void>;
  onSubmitEdit: (product: ProductRecord) => Promise<void>;
}

export function ProductFormModal({
  mode,
  initialProduct,
  defaultThresholdMode,
  defaultLowThresholdPct,
  currencySymbol,
  units,
  categories,
  suppliers,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: ProductFormModalProps) {
  const initialUnit = getUnitById(units, initialProduct?.unitId ?? 'kg');

  const [name, setName] = useState(initialProduct?.name ?? '');
  const [unitId, setUnitId] = useState(initialProduct?.unitId ?? 'kg');
  const [openingQty, setOpeningQty] = useState(mode === 'create' ? '' : '0');
  const [referenceQty, setReferenceQty] = useState(
    initialProduct
      ? String(baseScaledToDisplayNumber(initialProduct.referenceQuantityBaseScaled, initialUnit))
      : ''
  );

  // Advanced expandable details (spec §7.2)
  const [showAdvanced, setShowAdvanced] = useState(mode === 'edit');
  const [categoryId, setCategoryId] = useState<string>(initialProduct?.categoryId ?? '');
  const [brand, setBrand] = useState(initialProduct?.brand ?? '');
  const [description, setDescription] = useState(initialProduct?.description ?? '');
  const [barcode, setBarcode] = useState(initialProduct?.barcode ?? '');
  const [sku, setSku] = useState(initialProduct?.sku ?? '');
  const [purchasePrice, setPurchasePrice] = useState(
    initialProduct?.purchasePrice !== null && initialProduct?.purchasePrice !== undefined
      ? String(initialProduct.purchasePrice)
      : ''
  );
  const [sellingPrice, setSellingPrice] = useState(
    initialProduct?.sellingPrice !== null && initialProduct?.sellingPrice !== undefined
      ? String(initialProduct.sellingPrice)
      : ''
  );
  const [supplierId, setSupplierId] = useState<string>(initialProduct?.supplierId ?? '');
  const [manufacturingDate, setManufacturingDate] = useState(
    initialProduct?.manufacturingDate ?? ''
  );
  const [expiryDate, setExpiryDate] = useState(initialProduct?.expiryDate ?? '');
  const [storageLocation, setStorageLocation] = useState(initialProduct?.storageLocation ?? '');
  const [notes, setNotes] = useState(initialProduct?.notes ?? '');
  const [thresholdMode, setThresholdMode] = useState<ThresholdMode>(
    initialProduct?.thresholdMode ?? defaultThresholdMode
  );
  const [customLowPct, setCustomLowPct] = useState(
    initialProduct?.customLowThresholdPct !== null &&
      initialProduct?.customLowThresholdPct !== undefined
      ? String(initialProduct.customLowThresholdPct)
      : ''
  );
  const [fixedLowQty, setFixedLowQty] = useState(
    initialProduct?.fixedLowQuantityBaseScaled !== null &&
      initialProduct?.fixedLowQuantityBaseScaled !== undefined
      ? String(
          baseScaledToDisplayNumber(initialProduct.fixedLowQuantityBaseScaled, initialUnit)
        )
      : ''
  );

  // Packaging conversions
  const [packagingUnits, setPackagingUnits] = useState<PackagingUnit[]>(
    initialProduct?.packagingUnits ?? []
  );
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgMult, setNewPkgMult] = useState('');

  // Image processing state
  const [imageId, setImageId] = useState<string | null>(initialProduct?.imageId ?? null);
  const [thumbnailId, setThumbnailId] = useState<string | null>(
    initialProduct?.thumbnailId ?? null
  );
  const [imageStats, setImageStats] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedUnit = getUnitById(units, unitId);

  const groupedUnits = units.reduce<Record<string, MeasurementUnit[]>>((acc, u) => {
    const key = u.category;
    if (!acc[key]) acc[key] = [];
    acc[key].push(u);
    return acc;
  }, {});

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    setError(null);
    setImageStats(null);
    try {
      const { record, reusedDuplicate } = await processAndStoreProductImage(file);
      setImageId(record.id);
      setThumbnailId(record.id);
      setImageStats(
        reusedDuplicate
          ? `Reused existing compressed photo (${formatBytes(record.mainSizeBytes)} · thumb ${formatBytes(record.thumbSizeBytes)})`
          : `${formatBytes(record.originalSizeBytes)} → Main ${formatBytes(record.mainSizeBytes)} (${record.width}×${record.height}) · Thumb ${formatBytes(record.thumbSizeBytes)}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddPackaging = () => {
    const trimmed = newPkgName.trim();
    const mult = Number(newPkgMult);
    if (!trimmed || !Number.isFinite(mult) || mult <= 0) {
      setError('Enter a packaging name and a positive multiplier.');
      return;
    }
    setError(null);
    setPackagingUnits((prev) => [
      ...prev,
      {
        id: `pkg_${crypto.randomUUID().slice(0, 8)}`,
        name: trimmed,
        symbol: trimmed.toLowerCase().slice(0, 6),
        multiplierInProductUnit: mult,
      },
    ]);
    setNewPkgName('');
    setNewPkgMult('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Product name is required.');
      return;
    }

    const activeUnit = getUnitById(units, unitId);

    let openingScaledBase = 0;
    let enteredOpeningDisplay = '0';
    if (mode === 'create') {
      const parsedOpen = openingQty.trim() === '' ? 0 : parseDecimalToScaled(openingQty);
      if (parsedOpen === null || parsedOpen < 0) {
        setError('Enter a valid starting quantity (0 or more).');
        return;
      }
      openingScaledBase = convertToBaseScaled(parsedOpen, activeUnit);
      enteredOpeningDisplay = openingQty.trim() || '0';
    }

    // Default reference capacity to opening quantity if left blank on create
    let refDisplay = referenceQty.trim();
    if (!refDisplay && mode === 'create') {
      refDisplay = openingQty.trim() || '1';
    }
    const parsedRef = parseDecimalToScaled(refDisplay || '1');
    if (parsedRef === null || parsedRef <= 0) {
      setError('Reference / normal stock capacity must be greater than zero.');
      return;
    }
    const refScaledBase = convertToBaseScaled(parsedRef, activeUnit);

    const parsedLowPct =
      customLowPct.trim() === '' ? null : Number(customLowPct.trim());
    if (parsedLowPct !== null && (!Number.isFinite(parsedLowPct) || parsedLowPct < 0 || parsedLowPct > 100)) {
      setError('Custom low-stock threshold must be between 0% and 100%.');
      return;
    }

    let fixedLowBase: number | null = null;
    if (thresholdMode === 'fixed_quantity') {
      const parsedFixed = parseDecimalToScaled(fixedLowQty);
      if (parsedFixed === null || parsedFixed < 0) {
        setError('Enter a valid fixed low-stock quantity.');
        return;
      }
      fixedLowBase = convertToBaseScaled(parsedFixed, activeUnit);
    }

    const productData: ProductRecord = {
      id: initialProduct?.id ?? `prod_${crypto.randomUUID().slice(0, 10)}`,
      name: trimmedName,
      unitId: activeUnit.id,
      baseUnitId: activeUnit.baseUnitId,
      referenceQuantityBaseScaled: refScaledBase,
      thresholdMode,
      customLowThresholdPct: parsedLowPct,
      fixedLowQuantityBaseScaled: fixedLowBase,
      packagingUnits,
      categoryId: categoryId || null,
      brand: brand.trim(),
      description: description.trim(),
      barcode: barcode.trim(),
      sku: sku.trim(),
      purchasePrice: purchasePrice.trim() === '' ? null : Number(purchasePrice),
      sellingPrice: sellingPrice.trim() === '' ? null : Number(sellingPrice),
      supplierId: supplierId || null,
      manufacturingDate,
      expiryDate,
      storageLocation: storageLocation.trim(),
      notes: notes.trim(),
      imageId,
      thumbnailId,
      archived: initialProduct?.archived ?? false,
      hasTransactions: initialProduct?.hasTransactions ?? false,
      createdAt: initialProduct?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };

    setSaving(true);
    try {
      if (mode === 'create') {
        await onSubmitCreate({
          product: productData,
          openingQuantityBaseScaled: openingScaledBase,
          enteredQuantityDisplay: enteredOpeningDisplay,
          enteredUnitLabel: activeUnit.symbol,
        });
      } else {
        await onSubmitEdit(productData);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <div className="bg-white dark:bg-[#161B22] w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden border border-[#E4E7EC] dark:border-[#2A313C] shadow-xl">
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D0D5DD] dark:bg-[#374151]" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E7EC] dark:border-[#2A313C] flex items-center justify-between">
          <h2
            id="product-form-title"
            className="text-lg font-bold text-[#111827] dark:text-[#F0F3F6]"
          >
            {mode === 'create' ? 'Add Product' : 'Edit Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#6B7280] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4 flex-1">
          {/* Required basics (spec §7.1) */}
          <div>
            <label
              htmlFor="prod-name"
              className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
            >
              Product name
            </label>
            <input
              id="prod-name"
              type="text"
              required
              autoFocus={mode === 'create'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Basmati Rice"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {mode === 'create' ? (
              <div>
                <label
                  htmlFor="prod-qty"
                  className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                >
                  Current quantity
                </label>
                <input
                  id="prod-qty"
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={openingQty}
                  onChange={(e) => setOpeningQty(e.target.value)}
                  placeholder="50"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="prod-ref-edit"
                  className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                >
                  Normal capacity
                </label>
                <input
                  id="prod-ref-edit"
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={referenceQty}
                  onChange={(e) => setReferenceQty(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm tabular-nums"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="prod-unit"
                className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
              >
                Measurement unit
              </label>
              <select
                id="prod-unit"
                value={unitId}
                disabled={mode === 'edit' && Boolean(initialProduct?.hasTransactions)}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm disabled:opacity-60"
              >
                {Object.entries(groupedUnits).map(([cat, list]) => (
                  <optgroup key={cat} label={UNIT_CATEGORY_LABELS[cat as keyof typeof UNIT_CATEGORY_LABELS] ?? cat}>
                    {list.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.symbol})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          {mode === 'create' && (
            <div>
              <label
                htmlFor="prod-ref"
                className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
              >
                Normal stock reference capacity{' '}
                <span className="text-[#6B7280] font-normal">(defaults to current quantity)</span>
              </label>
              <input
                id="prod-ref"
                type="number"
                step="0.001"
                min="0.001"
                value={referenceQty}
                onChange={(e) => setReferenceQty(e.target.value)}
                placeholder={openingQty ? `e.g. ${openingQty}` : 'e.g. 100'}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm tabular-nums"
              />
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Used to calculate low-stock percentage. Partial refills do not reset fixed capacity.
              </p>
            </div>
          )}

          {/* Expandable Advanced Details (spec §7.2) */}
          <div className="pt-2 border-t border-[#E4E7EC] dark:border-[#2A313C]">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between text-sm font-semibold text-[#111827] dark:text-[#F0F3F6]"
            >
              <span>Advanced Details</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-4 pb-2">
                {/* Local WebP image upload (spec §13) */}
                <div className="flex items-center gap-3.5">
                  <ProductImageView
                    imageId={thumbnailId}
                    alt={name || 'Product'}
                    variant="thumb"
                    className="w-16 h-16 rounded-xl border border-[#E4E7EC] dark:border-[#2A313C]"
                  />
                  <div className="flex-1 min-w-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImagePick}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-semibold text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {processingImage ? 'Compressing…' : imageId ? 'Replace photo' : 'Add photo'}
                      </button>
                      {imageId && (
                        <button
                          type="button"
                          onClick={() => {
                            setImageId(null);
                            setThumbnailId(null);
                            setImageStats(null);
                          }}
                          className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                      {imageStats ?? 'Compressed locally as WebP (max 800×800). Never uploaded.'}
                    </p>
                  </div>
                </div>

                {/* Category & Supplier */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Category
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Supplier
                    </label>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    >
                      <option value="">None selected</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Brand, SKU, Barcode */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Brand
                    </label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      SKU / Code
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Barcode
                    </label>
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm font-mono"
                    />
                  </div>
                </div>

                {/* Prices (local only) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Purchase price ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Selling price ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                    />
                  </div>
                </div>

                {/* Dates & Storage Location */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Mfg date
                    </label>
                    <input
                      type="date"
                      value={manufacturingDate}
                      onChange={(e) => setManufacturingDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Expiry date
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Storage location
                    </label>
                    <input
                      type="text"
                      value={storageLocation}
                      onChange={(e) => setStorageLocation(e.target.value)}
                      placeholder="Aisle 2 · Shelf B"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                </div>

                {/* Low-stock threshold override */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#F2F4F7] dark:border-[#21262D]">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Low-stock threshold mode
                    </label>
                    <select
                      value={thresholdMode}
                      onChange={(e) => setThresholdMode(e.target.value as ThresholdMode)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    >
                      <option value="fixed_capacity">Fixed capacity (recommended)</option>
                      <option value="last_refill">Last refill based</option>
                      <option value="fixed_quantity">Fixed quantity cutoff</option>
                    </select>
                  </div>
                  {thresholdMode === 'fixed_quantity' ? (
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                        Alert below ({selectedUnit.symbol})
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={fixedLowQty}
                        onChange={(e) => setFixedLowQty(e.target.value)}
                        placeholder="e.g. 5"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                        Custom alert % (default {defaultLowThresholdPct}%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={customLowPct}
                        onChange={(e) => setCustomLowPct(e.target.value)}
                        placeholder={`${defaultLowThresholdPct}`}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                      />
                    </div>
                  )}
                </div>

                {/* Product-specific packaging conversions (spec §8.3) */}
                <div className="pt-2 border-t border-[#F2F4F7] dark:border-[#21262D] space-y-2">
                  <p className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F6]">
                    Packaging conversions (optional)
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Define larger buy/storage packs in terms of <strong>{selectedUnit.name}</strong> (e.g. 1 Carton = 288 {selectedUnit.symbol}).
                  </p>
                  {packagingUnits.length > 0 && (
                    <ul className="space-y-1.5">
                      {packagingUnits.map((pkg) => (
                        <li
                          key={pkg.id}
                          className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#E4E7EC] dark:border-[#2A313C]"
                        >
                          <span className="font-medium text-[#111827] dark:text-[#F0F3F6]">
                            1 {pkg.name} = <span className="font-mono tabular-nums">{pkg.multiplierInProductUnit}</span> {selectedUnit.symbol}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPackagingUnits((prev) => prev.filter((item) => item.id !== pkg.id))
                            }
                            aria-label={`Remove ${pkg.name}`}
                            className="p-1 text-[#6B7280] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newPkgName}
                      onChange={(e) => setNewPkgName(e.target.value)}
                      placeholder="Pack name (e.g. Carton)"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-xs"
                    />
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={newPkgMult}
                      onChange={(e) => setNewPkgMult(e.target.value)}
                      placeholder={`Qty in ${selectedUnit.symbol}`}
                      className="sm:w-36 min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleAddPackaging}
                      className="min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-semibold text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add pack
                    </button>
                  </div>
                </div>

                {/* Description & Notes */}
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5 sticky bottom-0 bg-white dark:bg-[#161B22] pb-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-medium text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2630]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || processingImage}
              className="min-h-[46px] px-6 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving…' : mode === 'create' ? 'Save Product' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
