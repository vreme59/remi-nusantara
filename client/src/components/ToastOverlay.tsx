import React from 'react';
import { useGameStore } from '../store/gameStore';

/** Komponen Toast terisolasi agar update toast tidak pernah me-render ulang meja atau kartu */
export const ToastOverlay: React.FC = React.memo(() => {
  const toasts = useGameStore((s) => s.toasts);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-1 w-full max-w-md px-3 pointer-events-none">
      {toasts.map((t) => {
        const toneCls =
          t.tone === 'emerald'
            ? 'bg-emerald-950/95 border-emerald-400/70 text-emerald-100'
            : t.tone === 'rose'
            ? 'bg-rose-950/95 border-rose-400/70 text-rose-100'
            : t.tone === 'sky'
            ? 'bg-sky-950/95 border-sky-400/70 text-sky-100'
            : 'bg-amber-950/95 border-amber-400/70 text-amber-100';
        return (
          <div
            key={t.id}
            className={`toast-enter px-3.5 py-1.5 rounded-full border text-[11px] sm:text-xs font-bold shadow-lg text-center ${toneCls}`}
          >
            {t.message}
          </div>
        );
      })}
    </div>
  );
});
ToastOverlay.displayName = 'ToastOverlay';
