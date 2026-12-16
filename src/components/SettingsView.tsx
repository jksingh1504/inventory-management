import { useRef, useState } from 'react';
import {
  ShieldCheck,
  Download,
  Upload,
  Lock,
  Plus,
  Trash2,
  Bell,
  Moon,
  Sun,
  HardDrive,
} from 'lucide-react';
import type {
  AccountRecord,
  CategoryRecord,
  InventoryBalance,
  MeasurementUnit,
  NotificationSettings,
  ProductRecord,
  SectorId,
  ShopProfile,
  ShopShift,
  SupplierRecord,
  ThresholdMode,
  UnitCategory,
} from '../types/inventory';
import {
  BUSINESS_SECTORS,
  SECTOR_OTHER_MAX_LENGTH,
  validateSectorSelection,
} from '../lib/sectors';
import {
  buildConsolidatedReminder,
  buildReminderSlotsForShifts,
  formatTime12h,
  requestBrowserNotificationPermission,
  showLocalBrowserNotification,
} from '../lib/notifications';
import {
  createEncryptedBackupBlob,
  decryptAndVerifyBackupFile,
  exportInventoryCsv,
  triggerDownloadBlob,
  type ParsedBackupResult,
} from '../lib/backup';
import { generateSaltHex, hashPin } from '../lib/cryptoUtils';
import { UNIT_CATEGORY_LABELS } from '../lib/units';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export type SettingsSection =
  | 'profile'
  | 'shifts'
  | 'rules'
  | 'units'
  | 'security'
  | 'backup'
  | 'privacy';

interface SettingsViewProps {
  initialSection?: SettingsSection;
  account: AccountRecord | null;
  shop: ShopProfile;
  shifts: ShopShift[];
  notificationSettings: NotificationSettings;
  products: ProductRecord[];
  balances: Map<string, InventoryBalance>;
  categories: CategoryRecord[];
  suppliers: SupplierRecord[];
  units: MeasurementUnit[];
  onSaveShop: (next: ShopProfile) => Promise<void>;
  onSaveShiftsAndNotif: (shifts: ShopShift[], notif: NotificationSettings) => Promise<void>;
  onAddCategory: (name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onAddSupplier: (name: string, phone: string) => Promise<void>;
  onDeleteSupplier: (id: string) => Promise<void>;
  onAddCustomUnit: (unit: MeasurementUnit) => Promise<void>;
  onDeleteCustomUnit: (id: string) => Promise<void>;
  onLockNow: () => void;
  onCleanupOrphanedImages: () => Promise<number>;
  onRestoreBackup: (parsed: ParsedBackupResult) => Promise<void>;
  onWipeAllData: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({
  initialSection = 'profile',
  account,
  shop,
  shifts,
  notificationSettings,
  products,
  balances,
  categories,
  suppliers,
  units,
  onSaveShop,
  onSaveShiftsAndNotif,
  onAddCategory,
  onDeleteCategory,
  onAddSupplier,
  onDeleteSupplier,
  onAddCustomUnit,
  onDeleteCustomUnit,
  onLockNow,
  onCleanupOrphanedImages,
  onRestoreBackup,
  onWipeAllData,
  onToast,
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);

  // Profile & Sector form
  const [shopName, setShopName] = useState(shop.name);
  const [currencySymbol, setCurrencySymbol] = useState(shop.currencySymbol);
  const [sectorId, setSectorId] = useState<SectorId | null>(shop.sectorId);
  const [customSector, setCustomSector] = useState(shop.customSectorName);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Shifts & Reminders state
  const [localShifts, setLocalShifts] = useState<ShopShift[]>(shifts);
  const [reminderPreview, setReminderPreview] = useState<string | null>(null);

  // Categories / Suppliers / Custom Units
  const [newCatName, setNewCatName] = useState('');
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitSymbol, setNewUnitSymbol] = useState('');
  const [newUnitCategory, setNewUnitCategory] = useState<UnitCategory>('custom');

  // Security PIN form
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinErr, setPinErr] = useState<string | null>(null);

  // Encrypted Backup & Restore state
  const [backupPwd, setBackupPwd] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePwd, setRestorePwd] = useState('');
  const [pendingRestore, setPendingRestore] = useState<ParsedBackupResult | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  // Wipe confirmation
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  const sections: Array<{ id: SettingsSection; label: string }> = [
    { id: 'profile', label: 'Shop & Sector' },
    { id: 'shifts', label: 'Shifts & Alerts' },
    { id: 'rules', label: 'Stock Rules' },
    { id: 'units', label: 'Units & Lists' },
    { id: 'security', label: 'Security & Theme' },
    { id: 'backup', label: 'Backup & Restore' },
    { id: 'privacy', label: 'Privacy & Data' },
  ];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    let normalizedCustom = '';
    if (sectorId) {
      const check = validateSectorSelection(sectorId, customSector);
      if (!check.valid) {
        setProfileErr(check.error);
        return;
      }
      normalizedCustom = check.normalizedCustomName;
    }
    await onSaveShop({
      ...shop,
      name: shopName.trim(),
      currencySymbol: currencySymbol.trim() || '₹',
      sectorId,
      customSectorName: normalizedCustom,
      sectorSurveyCompleted: Boolean(sectorId),
    });
    onToast('Shop profile saved locally.');
  };

  const handleShiftUpdate = (index: number, patch: Partial<ShopShift>) => {
    setLocalShifts((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const handleToggleShiftDay = (shiftIdx: number, day: number) => {
    setLocalShifts((prev) =>
      prev.map((s, i) => {
        if (i !== shiftIdx) return s;
        const has = s.workingDays.includes(day);
        const nextDays = has
          ? s.workingDays.length > 1
            ? s.workingDays.filter((d) => d !== day)
            : s.workingDays
          : [...s.workingDays, day].sort();
        return { ...s, workingDays: nextDays };
      })
    );
  };

  const handleAddShift = () => {
    const newShift: ShopShift = {
      id: `shift_${crypto.randomUUID().slice(0, 6)}`,
      label: `Shift ${localShifts.length + 1}`,
      openingTime: '14:00',
      closingTime: '22:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      enabled: true,
    };
    setLocalShifts((prev) => [...prev, newShift]);
  };

  const handleSaveShifts = async () => {
    const rebuiltSlots = buildReminderSlotsForShifts(
      localShifts,
      undefined,
      notificationSettings.reminderSlots
    );
    await onSaveShiftsAndNotif(localShifts, {
      ...notificationSettings,
      reminderSlots: rebuiltSlots,
    });
    onToast('Shifts and reminder slots saved.');
  };

  const handleToggleSlot = async (slotId: string) => {
    const nextSlots = notificationSettings.reminderSlots.map((slot) =>
      slot.id === slotId ? { ...slot, enabled: !slot.enabled } : slot
    );
    await onSaveShiftsAndNotif(localShifts, {
      ...notificationSettings,
      reminderSlots: nextSlots,
    });
  };

  const handlePreviewNotification = async () => {
    const reminder = buildConsolidatedReminder(products, balances, notificationSettings);
    setReminderPreview(`${reminder.title}: ${reminder.body}`);
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted' && reminder.shouldNotify) {
      showLocalBrowserNotification(reminder);
    }
  };

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinErr(null);
    if (!/^\d{4}$/.test(pinInput)) {
      setPinErr('PIN must be exactly 4 digits.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinErr('PINs do not match.');
      return;
    }
    const salt = generateSaltHex(16);
    const hash = await hashPin(pinInput, salt);
    await onSaveShop({
      ...shop,
      security: {
        ...shop.security,
        pinEnabled: true,
        pinHash: hash,
        pinSalt: salt,
      },
    });
    setPinInput('');
    setPinConfirm('');
    onToast('4-digit app PIN lock enabled.');
  };

  const handleDisablePin = async () => {
    await onSaveShop({
      ...shop,
      security: {
        ...shop.security,
        pinEnabled: false,
        pinHash: null,
        pinSalt: null,
      },
    });
    onToast('App PIN lock disabled.');
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupErr(null);
    setBackupBusy(true);
    try {
      const { blob, filename, manifest } = await createEncryptedBackupBlob(backupPwd);
      triggerDownloadBlob(blob, filename);
      await onSaveShiftsAndNotif(shifts, {
        ...notificationSettings,
        lastBackupAt: manifest.createdAt,
        backupReminderSnoozedUntil: null,
      });
      setBackupPwd('');
      onToast(`Encrypted backup saved: ${filename}`);
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : 'Failed to create backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleVerifyRestoreFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupErr(null);
    setPendingRestore(null);
    if (!restoreFile) {
      setBackupErr('Choose an .inventorybackup file first.');
      return;
    }
    setBackupBusy(true);
    try {
      const parsed = await decryptAndVerifyBackupFile(restoreFile, restorePwd);
      setPendingRestore(parsed);
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setBackupBusy(true);
    try {
      await onRestoreBackup(pendingRestore);
      setPendingRestore(null);
      setRestoreFile(null);
      setRestorePwd('');
      if (restoreInputRef.current) restoreInputRef.current.value = '';
      onToast('Backup verified and restored successfully.');
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const customUnits = units.filter((u) => !u.isSystem);

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
          Settings
        </h1>
        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
          All preferences stay locally on this device.
        </p>
      </div>

      {/* Horizontal scrollable section tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#161B22] rounded-xl overflow-x-auto">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              section === s.id
                ? 'bg-white dark:bg-[#2A313C] text-[#111827] dark:text-[#F0F3F6] shadow-xs'
                : 'text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F0F3F6]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-5 sm:p-6">
        {section === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-5 max-w-xl">
            <h2 className="text-base font-semibold">Shop Profile & Business Sector</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                  Shop name
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="My Shop"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                  Currency
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                Business sector (stored locally only)
              </label>
              <select
                value={sectorId ?? ''}
                onChange={(e) => {
                  const val = (e.target.value || null) as SectorId | null;
                  setSectorId(val);
                  setProfileErr(null);
                  if (val !== 'others') setCustomSector('');
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
              >
                <option value="">Not specified</option>
                {BUSINESS_SECTORS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            {sectorId === 'others' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF]">
                    Custom business sector name
                  </label>
                  <span className="text-xs font-mono tabular-nums text-[#6B7280]">
                    {customSector.length}/{SECTOR_OTHER_MAX_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={SECTOR_OTHER_MAX_LENGTH}
                  value={customSector}
                  onChange={(e) => {
                    setCustomSector(e.target.value.slice(0, SECTOR_OTHER_MAX_LENGTH));
                    setProfileErr(null);
                  }}
                  placeholder="Max 20 characters"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
              </div>
            )}

            {profileErr && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
                {profileErr}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold"
            >
              Save Profile
            </button>
          </form>
        )}

        {section === 'shifts' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Shop Shifts & Local Reminders</h2>
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">
                  Configure -1h / 0h / +1h reminder slots around each shift boundary.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddShift}
                className="min-h-[38px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add shift
              </button>
            </div>

            <div className="space-y-4">
              {localShifts.map((shift, idx) => (
                <div
                  key={shift.id}
                  className="p-4 rounded-xl bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#E4E7EC] dark:border-[#2A313C] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={shift.label}
                      onChange={(e) => handleShiftUpdate(idx, { label: e.target.value })}
                      className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-[#0F6A4A] outline-none"
                    />
                    {localShifts.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLocalShifts((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${shift.label}`}
                        className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#6B7280] mb-1">Opening</label>
                      <input
                        type="time"
                        value={shift.openingTime}
                        onChange={(e) => handleShiftUpdate(idx, { openingTime: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#6B7280] mb-1">Closing</label>
                      <input
                        type="time"
                        value={shift.closingTime}
                        onChange={(e) => handleShiftUpdate(idx, { closingTime: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#161B22] text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {DAY_LABELS.map((d, dayIdx) => {
                      const active = shift.workingDays.includes(dayIdx);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleToggleShiftDay(idx, dayIdx)}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold border ${
                            active
                              ? 'bg-[#0F6A4A] text-white border-[#0F6A4A]'
                              : 'bg-white dark:bg-[#161B22] text-[#6B7280] border-[#E4E7EC] dark:border-[#2A313C]'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleSaveShifts}
                className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold"
              >
                Save Shifts & Update Slots
              </button>
            </div>

            {/* Individual reminder slot toggles */}
            <div className="pt-4 border-t border-[#E4E7EC] dark:border-[#2A313C] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {notificationSettings.reminderSlots.map((slot) => (
                  <label
                    key={slot.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#E4E7EC] dark:border-[#2A313C] text-sm cursor-pointer"
                  >
                    <div>
                      <p className="font-medium text-[#111827] dark:text-[#F0F3F6]">
                        {formatTime12h(slot.time)}
                      </p>
                      <p className="text-xs text-[#6B7280]">{slot.label}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={() => void handleToggleSlot(slot.id)}
                      className="w-4 h-4 accent-[#0F6A4A]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationSettings.privacyMode}
                    onChange={(e) =>
                      void onSaveShiftsAndNotif(shifts, {
                        ...notificationSettings,
                        privacyMode: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0F6A4A]"
                  />
                  <span>Lock-screen privacy mode</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationSettings.soundEnabled}
                    onChange={(e) =>
                      void onSaveShiftsAndNotif(shifts, {
                        ...notificationSettings,
                        soundEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0F6A4A]"
                  />
                  <span>Sound</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationSettings.respectHolidays}
                    onChange={(e) =>
                      void onSaveShiftsAndNotif(shifts, {
                        ...notificationSettings,
                        respectHolidays: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0F6A4A]"
                  />
                  <span>Skip non-working days</span>
                </label>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => void handlePreviewNotification()}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-semibold flex items-center gap-2"
                >
                  <Bell className="w-4 h-4" />
                  Preview Consolidated Reminder
                </button>
                {reminderPreview && (
                  <p className="text-xs text-[#374151] dark:text-[#D1D5DB] p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#0D1117] border border-[#E4E7EC] dark:border-[#2A313C]">
                    {reminderPreview}
                  </p>
                )}
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Browser and OS background restrictions may affect exact alarm delivery when the app is closed.
                </p>
              </div>
            </div>
          </div>
        )}

        {section === 'rules' && (
          <div className="space-y-5 max-w-xl">
            <h2 className="text-base font-semibold">Low-Stock Detection & Ledger Rules</h2>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                Default threshold mode for new products
              </label>
              <select
                value={shop.defaultThresholdMode}
                onChange={(e) =>
                  void onSaveShop({
                    ...shop,
                    defaultThresholdMode: e.target.value as ThresholdMode,
                  })
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
              >
                <option value="fixed_capacity">Fixed capacity based (recommended)</option>
                <option value="last_refill">Last refill based</option>
                <option value="fixed_quantity">Fixed quantity based</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#6B7280] mb-1">Critical (&lt; %)</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={notificationSettings.criticalThresholdPct}
                  onChange={(e) =>
                    void onSaveShiftsAndNotif(shifts, {
                      ...notificationSettings,
                      criticalThresholdPct: Math.max(1, Number(e.target.value) || 5),
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B7280] mb-1">Low (&lt; %)</label>
                <input
                  type="number"
                  min="5"
                  max="80"
                  value={notificationSettings.lowThresholdPct}
                  onChange={(e) =>
                    void onSaveShiftsAndNotif(shifts, {
                      ...notificationSettings,
                      lowThresholdPct: Math.max(5, Number(e.target.value) || 15),
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6B7280] mb-1">Healthy (≥ %)</label>
                <input
                  type="number"
                  min="20"
                  max="100"
                  value={notificationSettings.healthyThresholdPct}
                  onChange={(e) =>
                    void onSaveShiftsAndNotif(shifts, {
                      ...notificationSettings,
                      healthyThresholdPct: Math.max(20, Number(e.target.value) || 50),
                    })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 pt-3 border-t border-[#E4E7EC] dark:border-[#2A313C] cursor-pointer">
              <input
                type="checkbox"
                checked={shop.security.allowNegativeStock}
                onChange={(e) =>
                  void onSaveShop({
                    ...shop,
                    security: { ...shop.security, allowNegativeStock: e.target.checked },
                  })
                }
                className="w-4 h-4 mt-0.5 accent-[#0F6A4A]"
              />
              <span className="text-sm">
                <strong className="font-medium block">Allow negative stock balances</strong>
                <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Off by default to prevent accidental overselling or entry mistakes.
                </span>
              </span>
            </label>
          </div>
        )}

        {section === 'units' && (
          <div className="space-y-6">
            {/* Categories */}
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold">Product Categories</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newCatName.trim()) return;
                    await onAddCategory(newCatName.trim());
                    setNewCatName('');
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] text-white text-sm font-semibold"
                >
                  Add
                </button>
              </div>
              <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
                {categories.map((c) => (
                  <li key={c.id} className="py-2 flex items-center justify-between text-sm">
                    <span>{c.name}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteCategory(c.id)}
                      aria-label={`Delete ${c.name}`}
                      className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Suppliers */}
            <div className="pt-4 border-t border-[#E4E7EC] dark:border-[#2A313C] space-y-2.5">
              <h2 className="text-sm font-semibold">Suppliers</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  placeholder="Supplier name"
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <input
                  type="text"
                  value={newSupPhone}
                  onChange={(e) => setNewSupPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newSupName.trim()) return;
                    await onAddSupplier(newSupName.trim(), newSupPhone.trim());
                    setNewSupName('');
                    setNewSupPhone('');
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] text-white text-sm font-semibold"
                >
                  Add Supplier
                </button>
              </div>
              <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
                {suppliers.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between text-sm">
                    <span>
                      {s.name}
                      {s.phone ? (
                        <span className="text-xs text-[#6B7280] ml-2 font-mono">{s.phone}</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteSupplier(s.id)}
                      aria-label={`Delete ${s.name}`}
                      className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Custom units */}
            <div className="pt-4 border-t border-[#E4E7EC] dark:border-[#2A313C] space-y-2.5">
              <h2 className="text-sm font-semibold">Custom Measurement Units</h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {units.length - customUnits.length} built-in units across weight, volume, count, length, area, packaging, containers, and collections.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  placeholder="Unit name (e.g. Tray)"
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <input
                  type="text"
                  maxLength={8}
                  value={newUnitSymbol}
                  onChange={(e) => setNewUnitSymbol(e.target.value)}
                  placeholder="Symbol (tray)"
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <select
                  value={newUnitCategory}
                  onChange={(e) => setNewUnitCategory(e.target.value as UnitCategory)}
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                >
                  {(Object.keys(UNIT_CATEGORY_LABELS) as UnitCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {UNIT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const nm = newUnitName.trim();
                    const sym = newUnitSymbol.trim() || nm.toLowerCase().slice(0, 6);
                    if (!nm) return;
                    const id = `custom_${nm.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`;
                    await onAddCustomUnit({
                      id,
                      name: nm,
                      symbol: sym,
                      category: newUnitCategory,
                      baseUnitId: id,
                      toBaseNum: 1,
                      toBaseDen: 1,
                      isSystem: false,
                    });
                    setNewUnitName('');
                    setNewUnitSymbol('');
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] text-white text-sm font-semibold"
                >
                  Add Unit
                </button>
              </div>
              {customUnits.length > 0 && (
                <ul className="divide-y divide-[#F2F4F7] dark:divide-[#21262D]">
                  {customUnits.map((u) => (
                    <li key={u.id} className="py-2 flex items-center justify-between text-sm">
                      <span>
                        {u.name} <span className="text-xs text-[#6B7280]">({u.symbol} · {UNIT_CATEGORY_LABELS[u.category]})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteCustomUnit(u.id)}
                        className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {section === 'security' && (
          <div className="space-y-6 max-w-xl">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E4E7EC] dark:border-[#2A313C]">
              <div>
                <h2 className="text-sm font-semibold">Appearance</h2>
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Switch between daylight light mode and low-glare dark mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void onSaveShop({
                    ...shop,
                    security: {
                      ...shop.security,
                      theme: shop.security.theme === 'dark' ? 'light' : 'dark',
                    },
                  })
                }
                className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-medium flex items-center gap-2 whitespace-nowrap"
              >
                {shop.security.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {shop.security.theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Optional 4-digit App PIN Lock</h2>
              {shop.security.pinEnabled ? (
                <div className="space-y-3">
                  <p className="text-sm text-[#0F6A4A] dark:text-[#34D399] font-medium">
                    PIN lock is enabled on this device.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onLockNow}
                      className="min-h-[42px] px-4 rounded-xl bg-[#111827] dark:bg-[#F0F3F6] text-white dark:text-[#111827] text-sm font-semibold flex items-center gap-2"
                    >
                      <Lock className="w-4 h-4" />
                      Lock App Now
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisablePin()}
                      className="min-h-[42px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-medium text-[#B91C1C] dark:text-[#F87171]"
                    >
                      Remove PIN
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEnablePin} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Enter 4 digits"
                      className="min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm font-mono tracking-widest"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Confirm PIN"
                      className="min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm font-mono tracking-widest"
                    />
                  </div>
                  {pinErr && <p className="text-xs text-[#B91C1C] font-medium">{pinErr}</p>}
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 rounded-xl bg-[#0F6A4A] text-white text-sm font-semibold"
                  >
                    Enable PIN Lock
                  </button>
                </form>
              )}

              <div className="pt-3">
                <label className="block text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] mb-1">
                  Auto-lock after inactivity
                </label>
                <select
                  value={shop.security.autoLockMinutes}
                  onChange={(e) =>
                    void onSaveShop({
                      ...shop,
                      security: { ...shop.security, autoLockMinutes: Number(e.target.value) },
                    })
                  }
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                >
                  <option value={1}>After 1 minute</option>
                  <option value={5}>After 5 minutes</option>
                  <option value={15}>After 15 minutes</option>
                  <option value={0}>Never</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {section === 'backup' && (
          <div className="space-y-6 max-w-xl">
            <div className="space-y-3">
              <h2 className="text-base font-semibold">Create Encrypted Backup</h2>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
                Packages your local database, product WebP images, settings, and SHA-256 checksum into a single{' '}
                <span className="font-mono">.inventorybackup</span> file encrypted with AES-256-GCM using your recovery password.
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Last backup:{' '}
                <span className="font-medium text-[#111827] dark:text-[#F0F3F6]">
                  {notificationSettings.lastBackupAt
                    ? new Date(notificationSettings.lastBackupAt).toLocaleString()
                    : 'Not backed up yet'}
                </span>
              </p>
              <form onSubmit={handleCreateBackup} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  required
                  minLength={4}
                  value={backupPwd}
                  onChange={(e) => setBackupPwd(e.target.value)}
                  placeholder="Choose recovery password (min 4 chars)"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <button
                  type="submit"
                  disabled={backupBusy}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Export Backup
                </button>
              </form>
            </div>

            <div className="pt-5 border-t border-[#E4E7EC] dark:border-[#2A313C] space-y-3">
              <h2 className="text-base font-semibold">Restore from Backup</h2>
              <form onSubmit={handleVerifyRestoreFile} className="space-y-3">
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".inventorybackup,application/octet-stream,application/json"
                  onChange={(e) => {
                    setRestoreFile(e.target.files?.[0] ?? null);
                    setPendingRestore(null);
                    setBackupErr(null);
                  }}
                  className="block w-full text-xs text-[#4B5563] dark:text-[#9CA3AF] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#D0D5DD] dark:file:border-[#374151] file:text-xs file:font-semibold file:bg-white dark:file:bg-[#0D1117] file:text-[#111827] dark:file:text-[#F0F3F6]"
                />
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="password"
                    required
                    value={restorePwd}
                    onChange={(e) => setRestorePwd(e.target.value)}
                    placeholder="Backup recovery password"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={backupBusy || !restoreFile}
                    className="min-h-[44px] px-5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4" />
                    Verify File
                  </button>
                </div>
              </form>

              {backupErr && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
                  {backupErr}
                </p>
              )}

              {pendingRestore && (
                <div className="p-4 rounded-xl bg-[#ECFDF5] dark:bg-[#064E3B]/30 border border-[#A7F3D0] dark:border-[#047857] space-y-2.5 text-sm">
                  <p className="font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                    Integrity checksum verified — ready to restore
                  </p>
                  <p className="text-xs text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                    {pendingRestore.manifest.shopName} · {pendingRestore.manifest.counts.products} products ·{' '}
                    {pendingRestore.manifest.counts.transactions} transactions ·{' '}
                    {pendingRestore.manifest.counts.images} photos · created{' '}
                    {new Date(pendingRestore.manifest.createdAt).toLocaleDateString()}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleConfirmRestore()}
                      disabled={backupBusy}
                      className="min-h-[40px] px-4 rounded-lg bg-[#0F6A4A] text-white text-xs font-semibold"
                    >
                      Replace Current Data & Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRestore(null)}
                      className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-[#E4E7EC] dark:border-[#2A313C] flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => exportInventoryCsv(products, balances, units)}
                className="min-h-[40px] px-3.5 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Inventory CSV
              </button>
              <button
                type="button"
                onClick={async () => {
                  const removed = await onCleanupOrphanedImages();
                  onToast(
                    removed > 0
                      ? `Removed ${removed} unused image file${removed === 1 ? '' : 's'}.`
                      : 'No unused image files found.',
                    'info'
                  );
                }}
                className="min-h-[40px] px-3.5 rounded-lg border border-[#D0D5DD] dark:border-[#374151] text-xs font-medium"
              >
                Clean Unused Photos
              </button>
            </div>
          </div>
        )}

        {section === 'privacy' && (
          <div className="space-y-5 max-w-xl">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0F6A4A] dark:text-[#34D399] mt-0.5 shrink-0" />
              <div className="text-sm">
                <h2 className="font-semibold">Local-First Privacy Boundary</h2>
                <p className="text-[#4B5563] dark:text-[#9CA3AF] mt-1 leading-relaxed">
                  Shop name, sector, products, photos, stock balances, ledger entries, suppliers, and prices are stored exclusively inside this browser&apos;s IndexedDB storage. Zero business records are transmitted to any server.
                </p>
              </div>
            </div>

            <div className="border-t border-[#E4E7EC] dark:border-[#2A313C] pt-4 text-sm space-y-1.5">
              <p className="font-semibold flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#6B7280]" />
                Minimal Registration Profile
              </p>
              {account ? (
                <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] font-mono">
                  ID: {account.internalUserId} · {account.email} · Registered{' '}
                  {new Date(account.registeredAt).toLocaleDateString()}
                </p>
              ) : (
                <p className="text-xs text-[#6B7280]">No account registered.</p>
              )}
            </div>

            <div className="border-t border-[#E4E7EC] dark:border-[#2A313C] pt-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-[#B91C1C] dark:text-[#F87171]">
                Delete all local data
              </h3>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                This permanently clears all products, images, history, settings, and account data on this device. Export a backup first if needed. Type <strong>DELETE</strong> to confirm.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={wipeConfirmText}
                  onChange={(e) => setWipeConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="min-h-[42px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-sm"
                />
                <button
                  type="button"
                  disabled={wipeConfirmText !== 'DELETE'}
                  onClick={() => void onWipeAllData()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  Clear Device Storage
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
