import type {
  InventoryBalance,
  NotificationSettings,
  ProductRecord,
  StockHealthResult,
  StockHealthStatus,
} from '../types/inventory';

export const HEALTH_LABELS: Record<StockHealthStatus, string> = {
  healthy: 'Healthy',
  moderate: 'Moderate',
  low: 'Low',
  critical: 'Critical',
  out_of_stock: 'Out of stock',
};

/**
 * Computes consistent text + color classes (always paired with explicit text label,
 * never color-only signaling).
 */
export function getHealthToneClasses(status: StockHealthStatus): {
  text: string;
  bar: string;
  subtleBg: string;
} {
  switch (status) {
    case 'healthy':
      return {
        text: 'text-[#0F6A4A] dark:text-[#34D399]',
        bar: 'bg-[#0F6A4A] dark:bg-[#10B981]',
        subtleBg: 'bg-[#ECFDF5] dark:bg-[#064E3B]/30',
      };
    case 'moderate':
      return {
        text: 'text-[#1D4ED8] dark:text-[#60A5FA]',
        bar: 'bg-[#1D4ED8] dark:bg-[#3B82F6]',
        subtleBg: 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/30',
      };
    case 'low':
      return {
        text: 'text-[#B45309] dark:text-[#FBBF24]',
        bar: 'bg-[#D97706] dark:bg-[#F59E0B]',
        subtleBg: 'bg-[#FFFBEB] dark:bg-[#78350F]/30',
      };
    case 'critical':
      return {
        text: 'text-[#C2410C] dark:text-[#FB923C]',
        bar: 'bg-[#EA580C] dark:bg-[#F97316]',
        subtleBg: 'bg-[#FFF7ED] dark:bg-[#7C2D12]/30',
      };
    case 'out_of_stock':
      return {
        text: 'text-[#B91C1C] dark:text-[#F87171]',
        bar: 'bg-[#DC2626] dark:bg-[#EF4444]',
        subtleBg: 'bg-[#FEF2F2] dark:bg-[#7F1D1D]/30',
      };
  }
}

export function evaluateStockHealth(
  product: ProductRecord,
  balance: InventoryBalance | undefined,
  settings: NotificationSettings,
  nowMs: number = Date.now()
): StockHealthResult {
  const currentBase = balance?.quantityBaseScaled ?? 0;
  const snoozeUntil = settings.snoozedProducts[product.id];
  const isSnoozed = Boolean(snoozeUntil && snoozeUntil > nowMs);

  const lowPct = product.customLowThresholdPct ?? settings.lowThresholdPct;
  const criticalPct = settings.criticalThresholdPct;
  const healthyPct = settings.healthyThresholdPct;

  let referenceBase = product.referenceQuantityBaseScaled;
  if (product.thresholdMode === 'last_refill') {
    referenceBase =
      balance && balance.lastRefillBaseScaled > 0
        ? balance.lastRefillBaseScaled
        : product.referenceQuantityBaseScaled;
  }

  if (referenceBase <= 0) {
    referenceBase = Math.max(currentBase, 1000);
  }

  const rawPercentage = (currentBase / referenceBase) * 100;
  const percentage = Math.max(0, Math.round(rawPercentage));

  let lowCutoffBaseScaled = Math.round((referenceBase * lowPct) / 100);
  if (
    product.thresholdMode === 'fixed_quantity' &&
    product.fixedLowQuantityBaseScaled !== null
  ) {
    lowCutoffBaseScaled = product.fixedLowQuantityBaseScaled;
  }

  let status: StockHealthStatus;
  if (currentBase <= 0) {
    status = 'out_of_stock';
  } else if (product.thresholdMode === 'fixed_quantity' && product.fixedLowQuantityBaseScaled !== null) {
    if (currentBase <= Math.round(product.fixedLowQuantityBaseScaled / 3)) {
      status = 'critical';
    } else if (currentBase <= product.fixedLowQuantityBaseScaled) {
      status = 'low';
    } else if (rawPercentage < healthyPct) {
      status = 'moderate';
    } else {
      status = 'healthy';
    }
  } else if (rawPercentage < criticalPct) {
    status = 'critical';
  } else if (rawPercentage < lowPct) {
    status = 'low';
  } else if (rawPercentage < healthyPct) {
    status = 'moderate';
  } else {
    status = 'healthy';
  }

  const needsAttention =
    !product.archived &&
    !isSnoozed &&
    (status === 'out_of_stock' || status === 'critical' || status === 'low');

  return {
    status,
    label: HEALTH_LABELS[status],
    percentage,
    needsAttention,
    isSnoozed,
    referenceBaseScaled: referenceBase,
    lowCutoffBaseScaled,
  };
}
