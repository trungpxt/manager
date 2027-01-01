import { CheckCircle2, AlertCircle, Info, Undo2, X } from 'lucide-react';

export default function Toast({ toast, onDismiss, onUndo }) {
  if (!toast) return null;

  const styles = {
    success: {
      container: 'bg-[#1e2b2a] dark:bg-[#2a373e] text-[#f3f5f4] border-[#314048]',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
    },
    error: {
      container: 'bg-red-800 dark:bg-red-900 text-[#fff5f5] border-red-700',
      icon: <AlertCircle className="w-4 h-4 text-red-200 shrink-0" />,
    },
    info: {
      container: 'bg-[#25363b] dark:bg-[#2a373e] text-[#f3f5f4] border-[#384b52]',
      icon: <Info className="w-4 h-4 text-sky-300 shrink-0" />,
    },
  };

  const current = styles[toast.type] || styles.info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto z-50 flex justify-end pointer-events-none"
    >
      <div
        className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg max-w-md w-full sm:w-auto transition-transform ${current.container}`}
      >
        {current.icon}
        <p className="text-sm font-medium leading-snug flex-1">{toast.message}</p>
        {toast.undoIds?.length > 0 && onUndo && (
          <button
            type="button"
            onClick={() => onUndo(toast.undoIds)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white/15 hover:bg-white/25 text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Hoàn tác
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 shrink-0 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
