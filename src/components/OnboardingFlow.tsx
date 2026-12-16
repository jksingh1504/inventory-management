import { useState } from 'react';
import { ShieldCheck, Lock, HardDrive, ArrowRight, ArrowLeft, Check } from 'lucide-react';
import type {
  AccountRecord,
  NotificationSettings,
  SectorId,
  ShopProfile,
  ShopShift,
} from '../types/inventory';
import {
  BUSINESS_SECTORS,
  SECTOR_OTHER_MAX_LENGTH,
  validateSectorSelection,
} from '../lib/sectors';
import { buildReminderSlotsForShifts, formatTime12h } from '../lib/notifications';
import { DEFAULT_SHIFTS } from '../lib/db';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface OnboardingFlowProps {
  initialStep: 'auth' | 'sector' | 'setup';
  existingAccount: AccountRecord | null;
  existingShop: ShopProfile;
  existingShifts: ShopShift[];
  existingNotificationSettings: NotificationSettings;
  onSaveAccount: (account: AccountRecord) => Promise<void>;
  onSaveSector: (
    sectorId: SectorId | null,
    customSectorName: string,
    skipped: boolean
  ) => Promise<void>;
  onCompleteSetup: (params: {
    shopName: string;
    shifts: ShopShift[];
    notificationSettings: NotificationSettings;
    loadSampleItems: boolean;
  }) => Promise<void>;
}

export function OnboardingFlow({
  initialStep,
  existingAccount,
  existingShop,
  existingShifts,
  existingNotificationSettings,
  onSaveAccount,
  onSaveSector,
  onCompleteSetup,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<'auth' | 'sector' | 'setup'>(initialStep);

  // Step 1: Account registration state
  const [emailInput, setEmailInput] = useState(existingAccount?.email ?? '');
  const [authError, setAuthError] = useState<string | null>(null);
  const [showGoogleEmail, setShowGoogleEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Step 2: Sector survey state (spec §3.2)
  const [selectedSector, setSelectedSector] = useState<SectorId | null>(
    existingShop.sectorId
  );
  const [customSectorInput, setCustomSectorInput] = useState(
    existingShop.customSectorName
  );
  const [sectorError, setSectorError] = useState<string | null>(null);

  // Step 3: Shop setup state (spec §3.3)
  const baseShift = existingShifts[0] ?? DEFAULT_SHIFTS[0];
  const [shopName, setShopName] = useState(existingShop.name);
  const [openingTime, setOpeningTime] = useState(baseShift.openingTime);
  const [closingTime, setClosingTime] = useState(baseShift.closingTime);
  const [workingDays, setWorkingDays] = useState<number[]>(baseShift.workingDays);
  const [remindersEnabled, setRemindersEnabled] = useState(
    existingNotificationSettings.enabled
  );
  const [enabledSlotOffsets, setEnabledSlotOffsets] = useState<string[]>([
    'open:0',
    'close:-60',
  ]);
  const [loadSampleItems, setLoadSampleItems] = useState(true);

  const handleGoogleLocalRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setAuthError('Enter a valid email address for your account record.');
      return;
    }
    setSubmitting(true);
    try {
      await onSaveAccount({
        id: 'current',
        internalUserId: `usr_${crypto.randomUUID().slice(0, 12)}`,
        googleAccountId: `g_${crypto.randomUUID().slice(0, 10)}`,
        email: trimmed,
        authMode: 'google_local',
        registeredAt: Date.now(),
      });
      setStep('sector');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOfflineContinue = async () => {
    setSubmitting(true);
    try {
      await onSaveAccount({
        id: 'current',
        internalUserId: `usr_${crypto.randomUUID().slice(0, 12)}`,
        googleAccountId: null,
        email: 'Offline Device Account',
        authMode: 'offline_only',
        registeredAt: Date.now(),
      });
      setStep('sector');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectSector = (id: SectorId) => {
    setSelectedSector(id);
    setSectorError(null);
    // Spec §3.2: clear custom field when switching away from Others
    if (id !== 'others') {
      setCustomSectorInput('');
    }
  };

  const handleCustomSectorChange = (val: string) => {
    // Enforce strict 20-char max in UI as well as validation
    setCustomSectorInput(val.slice(0, SECTOR_OTHER_MAX_LENGTH));
    setSectorError(null);
  };

  const handleSectorContinue = async () => {
    const check = validateSectorSelection(selectedSector, customSectorInput);
    if (!check.valid) {
      setSectorError(check.error);
      return;
    }
    setSubmitting(true);
    try {
      await onSaveSector(selectedSector, check.normalizedCustomName, false);
      setStep('setup');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSectorSkip = async () => {
    setSubmitting(true);
    try {
      await onSaveSector(null, '', true);
      setStep('setup');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleWorkingDay = (day: number) => {
    setWorkingDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort()
    );
  };

  const toggleSlotKey = (key: string) => {
    setEnabledSlotOffsets((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleFinishSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const shift: ShopShift = {
        id: 'shift_main',
        label: 'Main Shift',
        openingTime,
        closingTime,
        workingDays,
        enabled: true,
      };
      const defaultEnabledIds = enabledSlotOffsets.map((k) => `shift_main:${k}`);
      const nextNotif: NotificationSettings = {
        ...existingNotificationSettings,
        enabled: remindersEnabled,
        reminderSlots: buildReminderSlotsForShifts([shift], defaultEnabledIds),
      };
      await onCompleteSetup({
        shopName: shopName.trim(),
        shifts: [shift],
        notificationSettings: nextNotif,
        loadSampleItems,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0D1117] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-xl mx-auto">
        {/* Progress header */}
        <div className="flex items-center justify-between mb-6 px-1">
          <span className="text-lg font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
            ShelfSafe
          </span>
          <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
            Step {step === 'auth' ? '1' : step === 'sector' ? '2' : '3'} of 3
          </span>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-6 sm:p-8 shadow-sm">
          {step === 'auth' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6] text-balance">
                  Your shop. Your data. Your control.
                </h1>
                <p className="mt-2.5 text-sm sm:text-base text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
                  Track stock, units, packaging, and restocking alerts completely offline. All inventory records stay strictly on this device.
                </p>
              </div>

              <div className="border-y border-[#E4E7EC] dark:border-[#2A313C] py-4 space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <HardDrive className="w-4 h-4 text-[#0F6A4A] dark:text-[#34D399] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-[#111827] dark:text-[#F0F3F6]">Local-only business store</span>
                    <span className="text-[#4B5563] dark:text-[#9CA3AF]"> — Products, photos, prices, suppliers, and history never leave your device.</span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#0F6A4A] dark:text-[#34D399] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-[#111827] dark:text-[#F0F3F6]">Account boundary</span>
                    <span className="text-[#4B5563] dark:text-[#9CA3AF]"> — Account registration stores only your ID, email, and registration date.</span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Lock className="w-4 h-4 text-[#0F6A4A] dark:text-[#34D399] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-[#111827] dark:text-[#F0F3F6]">Encrypted user backups</span>
                    <span className="text-[#4B5563] dark:text-[#9CA3AF]"> — Export a password-protected archive whenever you want to back up or switch devices.</span>
                  </div>
                </div>
              </div>

              {showGoogleEmail ? (
                <form onSubmit={handleGoogleLocalRegister} className="space-y-4">
                  <div>
                    <label
                      htmlFor="google-email"
                      className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                    >
                      Google account email
                    </label>
                    <input
                      id="google-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="owner@example.com"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm"
                    />
                    <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                      Stored locally as your registration profile in this preview environment. No server connection is made.
                    </p>
                    {authError && (
                      <p className="mt-1.5 text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
                        {authError}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => setShowGoogleEmail(false)}
                      className="min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-medium text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                    >
                      Continue to Setup
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowGoogleEmail(true)}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    Register with Google Account
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleOfflineContinue}
                    className="w-full min-h-[48px] px-5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2630] text-sm font-medium transition-colors"
                  >
                    Continue offline without an account
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'sector' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
                  Which type of business do you run?
                </h1>
                <p className="mt-1.5 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                  Saved locally on your device only. You can change this anytime in Settings.
                </p>
              </div>

              <div
                role="radiogroup"
                aria-label="Business sector"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1"
              >
                {BUSINESS_SECTORS.map((sector) => {
                  const selected = selectedSector === sector.id;
                  return (
                    <button
                      key={sector.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleSelectSector(sector.id)}
                      className={`text-left min-h-[48px] px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                        selected
                          ? 'border-[#0F6A4A] bg-[#ECFDF5] dark:bg-[#064E3B]/35 text-[#0B5239] dark:text-[#6EE7B7]'
                          : 'border-[#E4E7EC] dark:border-[#2A313C] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F6]'
                      }`}
                    >
                      <span className="text-sm font-medium leading-snug">
                        {sector.label}
                      </span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {selectedSector === 'others' && (
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="custom-sector-input"
                      className="text-sm font-medium text-[#111827] dark:text-[#F0F3F6]"
                    >
                      Enter your business sector
                    </label>
                    <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] font-mono tabular-nums">
                      {customSectorInput.length}/{SECTOR_OTHER_MAX_LENGTH}
                    </span>
                  </div>
                  <input
                    id="custom-sector-input"
                    type="text"
                    maxLength={SECTOR_OTHER_MAX_LENGTH}
                    autoFocus
                    value={customSectorInput}
                    onChange={(e) => handleCustomSectorChange(e.target.value)}
                    placeholder="e.g. Pet Supply, Florist"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm"
                  />
                  <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Maximum {SECTOR_OTHER_MAX_LENGTH} characters. Leading and trailing spaces are trimmed.
                  </p>
                </div>
              )}

              {sectorError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
                  {sectorError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E4E7EC] dark:border-[#2A313C]">
                <button
                  type="button"
                  onClick={handleSectorSkip}
                  disabled={submitting}
                  className="min-h-[44px] px-3 text-sm font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F0F3F6] transition-colors whitespace-nowrap"
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  onClick={handleSectorContinue}
                  disabled={submitting}
                  className="min-h-[46px] px-6 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 'setup' && (
            <form onSubmit={handleFinishSetup} className="space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#F0F3F6]">
                  Basic shop setup
                </h1>
                <p className="mt-1.5 text-sm text-[#4B5563] dark:text-[#9CA3AF]">
                  Everything here is optional and editable later in Settings.
                </p>
              </div>

              <div>
                <label
                  htmlFor="shop-name"
                  className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                >
                  Shop or business name <span className="text-[#6B7280] font-normal">(optional)</span>
                </label>
                <input
                  id="shop-name"
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Sharma General Store"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="open-time"
                    className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                  >
                    Opening time
                  </label>
                  <input
                    id="open-time"
                    type="time"
                    value={openingTime}
                    onChange={(e) => setOpeningTime(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="close-time"
                    className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-1.5"
                  >
                    Closing time
                  </label>
                  <input
                    id="close-time"
                    type="time"
                    value={closingTime}
                    onChange={(e) => setClosingTime(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-xl border border-[#D0D5DD] dark:border-[#374151] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F0F3F6] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-[#111827] dark:text-[#F0F3F6] mb-2">
                  Working days <span className="text-[#6B7280] font-normal">(unselected days are holidays)</span>
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((label, idx) => {
                    const active = workingDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleWorkingDay(idx)}
                        className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors border ${
                          active
                            ? 'bg-[#0F6A4A] text-white border-[#0F6A4A]'
                            : 'bg-white dark:bg-[#0D1117] text-[#6B7280] dark:text-[#9CA3AF] border-[#E4E7EC] dark:border-[#2A313C]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm font-medium text-[#111827] dark:text-[#F0F3F6]">
                    Enable local restocking reminders
                  </span>
                  <input
                    type="checkbox"
                    checked={remindersEnabled}
                    onChange={(e) => setRemindersEnabled(e.target.checked)}
                    className="w-5 h-5 accent-[#0F6A4A] rounded"
                  />
                </label>

                {remindersEnabled && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                    {[
                      { key: 'open:-60', label: `1h before (${formatTime12h(openingTime)})` },
                      { key: 'open:0', label: 'Opening' },
                      { key: 'open:60', label: '1h after opening' },
                      { key: 'close:-60', label: '1h before close' },
                      { key: 'close:0', label: 'Closing' },
                      { key: 'close:60', label: `1h after (${formatTime12h(closingTime)})` },
                    ].map((slot) => {
                      const active = enabledSlotOffsets.includes(slot.key);
                      return (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() => toggleSlotKey(slot.key)}
                          className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                            active
                              ? 'border-[#0F6A4A] bg-[#ECFDF5] dark:bg-[#064E3B]/30 text-[#0B5239] dark:text-[#6EE7B7] font-medium'
                              : 'border-[#E4E7EC] dark:border-[#2A313C] text-[#6B7280] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <label className="flex items-start gap-3 pt-2 border-t border-[#E4E7EC] dark:border-[#2A313C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={loadSampleItems}
                  onChange={(e) => setLoadSampleItems(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#0F6A4A] rounded shrink-0"
                />
                <span className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-snug">
                  <strong className="text-[#111827] dark:text-[#F0F3F6] font-medium">Start with 8 sample products</strong>{' '}
                  so you can explore unit conversions, packaging cartons, restocking alerts, and the ledger right away. You can edit or remove them anytime.
                </span>
              </label>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('sector')}
                  className="min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#374151] text-sm font-medium text-[#374151] dark:text-[#D1D5DB] hover:bg-[#F9FAFB] dark:hover:bg-[#1F2630] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] px-6 rounded-xl bg-[#0F6A4A] hover:bg-[#0B5239] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting ? 'Setting up…' : 'Open Dashboard'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
