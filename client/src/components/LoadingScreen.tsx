import React from 'react';

interface LoadingScreenProps {
  loaded: number;
  total: number;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ loaded, total }) => {
  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[90] lounge-felt-emerald flex flex-col items-center justify-center p-6 text-center">
      <div className="w-full max-w-xs bg-slate-950/92 border border-amber-400/40 rounded-3xl p-6 shadow-xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400 flex items-center justify-center shadow border border-amber-100/60 mb-3">
          <span className="text-slate-950 font-black text-3xl leading-none">♠</span>
        </div>
        <h1 className="font-display text-xl font-extrabold text-amber-300">Remi Nusantara</h1>
        <p className="text-xs text-emerald-200/80 mt-0.5">3 Dasar &amp; 4 Dasar (KQJ–AS)</p>

        <div className="mt-5 w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-white/10">
          <div
            className="h-full bg-amber-400 transition-all duration-100"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 text-[11px] font-semibold text-amber-200/90">
          Mengoptimasi tekstur 54 kartu 60fps... {pct}%
        </div>
      </div>
    </div>
  );
};
