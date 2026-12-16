import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  const toneClasses =
    toast.tone === 'error'
      ? 'bg-[#991B1B] text-white'
      : toast.tone === 'info'
        ? 'bg-[#1F2937] text-white dark:bg-[#F3F4F6] dark:text-[#111827]'
        : 'bg-[#0F6A4A] text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 lg:max-w-md z-50 flex justify-center lg:justify-end pointer-events-none"
    >
      <div
        className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg ${toneClasses} text-sm font-medium w-full sm:w-auto`}
      >
        {toast.tone === 'error' ? (
          <AlertTriangle className="w-4 h-4 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        )}
        <span className="flex-1 leading-snug">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 rounded-md opacity-80 hover:opacity-100 transition-opacity shrink-0 min-w-[28px] min-h-[28px] flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
