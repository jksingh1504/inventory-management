import { useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import { hashPin } from '../lib/cryptoUtils';

interface PinLockScreenProps {
  shopName: string;
  pinHash: string;
  pinSalt: string;
  onUnlock: () => void;
}

export function PinLockScreen({ shopName, pinHash, pinSalt, onUnlock }: PinLockScreenProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkPin = async (candidate: string) => {
    setChecking(true);
    try {
      const candidateHash = await hashPin(candidate, pinSalt);
      if (candidateHash === pinHash) {
        setError(null);
        onUnlock();
      } else {
        setError('Incorrect PIN. Try again.');
        setDigits('');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (d: string) => {
    if (checking || digits.length >= 4) return;
    setError(null);
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      void checkPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0D1117] flex items-center justify-center p-4">
      <div className="w-full max-w-xs bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A313C] rounded-2xl p-6 text-center shadow-sm">
        <div className="w-12 h-12 mx-auto rounded-full bg-[#ECFDF5] dark:bg-[#064E3B]/40 flex items-center justify-center text-[#0F6A4A] dark:text-[#34D399]">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#111827] dark:text-[#F0F3F6]">
          {shopName || 'ShelfSafe'} is locked
        </h1>
        <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          Enter your 4-digit PIN to continue.
        </p>

        <div className="mt-5 flex items-center justify-center gap-3.5" aria-label={`Entered ${digits.length} of 4 digits`}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                idx < digits.length
                  ? 'bg-[#0F6A4A] border-[#0F6A4A] dark:bg-[#34D399] dark:border-[#34D399]'
                  : 'border-[#D0D5DD] dark:border-[#4B5563]'
              }`}
            />
          ))}
        </div>

        <div className="h-6 mt-2 flex items-center justify-center">
          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
              {error}
            </p>
          )}
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[56px] rounded-xl border border-[#E4E7EC] dark:border-[#2A313C] text-lg font-semibold text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] active:scale-95 transition-transform tabular-nums"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="min-h-[56px] rounded-xl border border-[#E4E7EC] dark:border-[#2A313C] text-lg font-semibold text-[#111827] dark:text-[#F0F3F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] active:scale-95 transition-transform tabular-nums"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete digit"
            className="min-h-[56px] rounded-xl border border-[#E4E7EC] dark:border-[#2A313C] text-[#4B5563] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] flex items-center justify-center"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
