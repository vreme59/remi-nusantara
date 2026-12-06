import React from 'react';
import { useGameStore } from '../../store/gameStore';
import { PlayingCard } from '../PlayingCard';

export const HistoryModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const discardPile = useGameStore((s) => s.discardPile);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);
  const closeModals = useGameStore((s) => s.closeModals);

  if (activeModal !== 'history') return null;

  const reversed = [...discardPile].reverse();

  return (
    <div
      onClick={closeModals}
      className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-amber-400/45 rounded-2xl max-w-lg w-full max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-white/10">
          <h2 className="font-display text-base sm:text-lg font-bold text-amber-300">
            Riwayat Tumpukan Buangan ({discardPile.length})
          </h2>
          <button
            onClick={closeModals}
            className="text-slate-400 hover:text-white text-lg font-bold px-2"
          >
            ✕
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
          {reversed.length === 0 ? (
            <p className="text-xs text-slate-400">Belum ada kartu yang dibuang pada ronde ini.</p>
          ) : (
            <>
              <p className="text-xs text-slate-400 mb-3">
                Urutan dari kartu terbaru (paling kiri) ke yang paling lama dibuang:
              </p>
              <div className="flex flex-wrap gap-2">
                {reversed.map((card, idx) => (
                  <div key={card.id} className="flex flex-col items-center gap-0.5">
                    <PlayingCard card={card} cardStyle={cardStyle} className="w-12 h-[68px]" />
                    {idx === 0 && (
                      <span className="text-[9px] font-bold text-amber-300">Teratas</span>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
