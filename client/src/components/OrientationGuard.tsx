import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';

export const OrientationGuard: React.FC = () => {
  const [isPortrait, setIsPortrait] = useState(false);
  const [dismissedTemporarily, setDismissedTemporarily] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
      setIsPortrait(portrait);
      if (!portrait) setDismissedTemporarily(false);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const handleEnterFullscreenLandscape = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser iOS Safari / desktop may reject orientation.lock without PWA install
    }
  };

  if (!isPortrait || dismissedTemporarily) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-emerald-950/96 flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-sm w-full bg-slate-950/95 border border-amber-400/45 rounded-3xl p-6 shadow-xl flex flex-col items-center gap-4">
        <div className="relative w-20 h-20 rounded-2xl bg-emerald-900/60 border border-emerald-400/35 flex items-center justify-center">
          <Smartphone className="w-10 h-10 text-amber-300 rotate-90" />
          <RotateCw className="w-5 h-5 text-emerald-300 absolute -top-2 -right-2" />
        </div>

        <div>
          <h2 className="font-display text-xl font-extrabold text-amber-300">
            Pilih Mode Layar
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
            Remi Nusantara mendukung mode <b>Vertikal</b> (semua 14 kartu terlihat di 1 layar) maupun{' '}
            <b>Landscape</b>.
          </p>
        </div>

        <button
          onClick={() => setDismissedTemporarily(true)}
          className="w-full py-3.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2"
        >
          <span>Tetap lanjut di mode ini (Vertikal)</span>
        </button>

        <button
          onClick={handleEnterFullscreenLandscape}
          className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-300 hover:text-white flex items-center justify-center gap-1.5"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Masuk Layar Penuh &amp; Landscape</span>
        </button>
      </div>
    </div>
  );
};
