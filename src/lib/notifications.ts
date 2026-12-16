import type {
  InventoryBalance,
  NotificationSettings,
  ProductRecord,
  ReminderSlotConfig,
  ShopShift,
} from '../types/inventory';
import { evaluateStockHealth } from './stockHealth';

export function shiftTimeByMinutes(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = ((h * 60 + m + deltaMinutes) % 1440 + 1440) % 1440;
  const nextH = Math.floor(total / 60);
  const nextM = total % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function buildReminderSlotsForShifts(
  shifts: ShopShift[],
  defaultEnabledIds?: string[],
  existingSlots?: ReminderSlotConfig[]
): ReminderSlotConfig[] {
  const existingMap = new Map<string, boolean>();
  if (existingSlots) {
    for (const s of existingSlots) existingMap.set(s.id, s.enabled);
  }
  const slots: ReminderSlotConfig[] = [];

  for (const shift of shifts) {
    const defs: Array<{ boundary: 'open' | 'close'; offset: -60 | 0 | 60; label: string }> = [
      { boundary: 'open', offset: -60, label: '1 hr before opening' },
      { boundary: 'open', offset: 0, label: 'Opening' },
      { boundary: 'open', offset: 60, label: '1 hr after opening' },
      { boundary: 'close', offset: -60, label: '1 hr before closing' },
      { boundary: 'close', offset: 0, label: 'Closing' },
      { boundary: 'close', offset: 60, label: '1 hr after closing' },
    ];

    for (const d of defs) {
      const id = `${shift.id}:${d.boundary}:${d.offset}`;
      const baseTime = d.boundary === 'open' ? shift.openingTime : shift.closingTime;
      const enabled = existingMap.has(id)
        ? existingMap.get(id)!
        : defaultEnabledIds
          ? defaultEnabledIds.includes(id)
          : d.offset === 0;

      slots.push({
        id,
        shiftId: shift.id,
        boundary: d.boundary,
        offsetMinutes: d.offset,
        label: d.label,
        time: shiftTimeByMinutes(baseTime, d.offset),
        enabled,
      });
    }
  }

  return slots;
}

export interface ConsolidatedReminder {
  shouldNotify: boolean;
  title: string;
  body: string;
  outOfStockCount: number;
  criticalCount: number;
  lowCount: number;
  totalAttention: number;
}

/**
 * Re-evaluates current local stock status right before composing a notification.
 * Excludes archived and snoozed products. Respects privacyMode.
 */
export function buildConsolidatedReminder(
  products: ProductRecord[],
  balances: Map<string, InventoryBalance>,
  settings: NotificationSettings
): ConsolidatedReminder {
  let outOfStockCount = 0;
  let criticalCount = 0;
  let lowCount = 0;

  for (const product of products) {
    if (product.archived) continue;
    const health = evaluateStockHealth(product, balances.get(product.id), settings);
    if (!health.needsAttention) continue;
    if (health.status === 'out_of_stock') outOfStockCount++;
    else if (health.status === 'critical') criticalCount++;
    else if (health.status === 'low') lowCount++;
  }

  const totalAttention = outOfStockCount + criticalCount + lowCount;
  if (totalAttention === 0) {
    return {
      shouldNotify: false,
      title: 'All stocked up',
      body: 'No inventory reminder is needed because every active product is sufficiently stocked.',
      outOfStockCount: 0,
      criticalCount: 0,
      lowCount: 0,
      totalAttention: 0,
    };
  }

  if (settings.privacyMode) {
    return {
      shouldNotify: true,
      title: 'Inventory Reminder',
      body: 'Open ShelfSafe to review items that need attention. Details are hidden in privacy mode.',
      outOfStockCount,
      criticalCount,
      lowCount,
      totalAttention,
    };
  }

  const parts: string[] = [];
  if (outOfStockCount > 0) {
    parts.push(`${outOfStockCount} out of stock`);
  }
  if (criticalCount > 0) {
    parts.push(`${criticalCount} critically low`);
  }
  if (lowCount > 0) {
    parts.push(`${lowCount} running low`);
  }

  return {
    shouldNotify: true,
    title: 'Inventory Reminder',
    body: `${totalAttention} product${totalAttention === 1 ? '' : 's'} need your attention: ${parts.join(', ')}. Tap to view your restocking list.`,
    outOfStockCount,
    criticalCount,
    lowCount,
    totalAttention,
  };
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showLocalBrowserNotification(reminder: ConsolidatedReminder): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(reminder.title, { body: reminder.body });
    return true;
  } catch {
    return false;
  }
}
