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
            Putar HP ke Landscape
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
            Remi Nusantara dirancang khusus untuk layar mendatar (<b>Landscape</b>) agar 14 kartu
            tampil lebar, tajam, dan nyaman di jempol tanpa scroll.
          </p>
        </div>

        <button
          onClick={handleEnterFullscreenLandscape}
          className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-extrabold text-sm shadow-lg flex items-center justify-center gap-2"
        >
          <Maximize2 className="w-4 h-4" />
          <span>Masuk Layar Penuh &amp; Landscape</span>
        </button>

        <button
          onClick={() => setDismissedTemporarily(true)}
          className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-2"
        >
          Tetap lanjut di mode ini
        </button>
      </div>
    </div>
  );
};
