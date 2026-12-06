import React from 'react';
import { formatCardShort, isValidClosingCard } from '@shared/validator';
import { useGameStore } from '../../store/gameStore';

export const InvalidDeclareModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const data = useGameStore((s) => s.invalidDeclareData);
  const closeModals = useGameStore((s) => s.closeModals);

  if (activeModal !== 'invalid-declare' || !data) return null;

  const closingOk = isValidClosingCard(data.finishCard);
  const cardLabel = formatCardShort(data.finishCard);

  return (
    <div
      onClick={closeModals}
      className="fixed inset-0 z-50 bg-black/84 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border-2 border-rose-500/60 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 bg-rose-950/75 border-b border-rose-500/30 flex items-center gap-2">
          <span className="text-lg">⚠️</span>
          <h2 className="font-bold text-sm sm:text-base text-rose-200">
            {closingOk ? 'Belum Memenuhi Syarat Menang!' : 'Kartu Penutup Wajib As atau Joker!'}
          </h2>
        </div>

        <div className="p-4 space-y-2.5 text-xs sm:text-sm text-slate-200">
          {!closingOk ? (
            <p className="text-amber-200 font-semibold bg-amber-950/50 border border-amber-400/35 rounded-xl p-2.5">
              Menutup permainan <b>WAJIB memakai kartu As (A) atau Joker</b>! Kartu{' '}
              <b className="text-white">{cardLabel}</b> tidak bisa dipakai untuk menutup.
            </p>
          ) : (
            <p className="text-slate-300">
              Jika kartu <b className="text-amber-300">{cardLabel}</b> dijadikan kartu penutup, 13
              kartu sisamu masih belum memenuhi syarat formasi <b>4 + 3 + 3 + 3</b>:
            </p>
          )}

          <ul className="list-disc pl-5 space-y-1 text-rose-300 font-medium bg-black/35 p-3 rounded-xl border border-rose-500/25">
            {data.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Pastikan 13 kartu memenuhi ketiga checklist hijau (<b>4 Dasar Murni</b>,{' '}
            <b>Min. 1 Tiga Dasar Murni</b>, <b>Total 3 Dasar</b>) dan tutup menggunakan kartu{' '}
            <b>As (A)</b> atau <b>Joker</b>.
          </p>
        </div>

        <div className="px-4 py-2.5 bg-slate-950 border-t border-white/10 flex justify-end">
          <button
            onClick={closeModals}
            className="px-5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm transition"
          >
            Oke, Perbaiki Susunan
          </button>
        </div>
      </div>
    </div>
  );
};
