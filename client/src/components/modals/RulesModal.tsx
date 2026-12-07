import React from 'react';
import { Card } from '@shared/types';
import { useGameStore } from '../../store/gameStore';
import { PlayingCard } from '../PlayingCard';

const mk = (suit: 'S' | 'H' | 'C' | 'D', rank: Card['rank'], key: string): Card => ({
  id: `ex-${key}`,
  suit,
  rank,
  isJoker: false,
});

export const RulesModal: React.FC = () => {
  const activeModal = useGameStore((s) => s.activeModal);
  const closeModals = useGameStore((s) => s.closeModals);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);

  if (activeModal !== 'rules') return null;

  const exPure4 = [mk('S', 11, 'p4-1'), mk('S', 12, 'p4-2'), mk('S', 13, 'p4-3'), mk('S', 14, 'p4-4')];
  const exPure3 = [mk('H', 14, 'p3-1'), mk('H', 2, 'p3-2'), mk('H', 3, 'p3-3')];
  const exImpure = [mk('S', 7, 'im-1'), mk('H', 7, 'im-2'), mk('D', 7, 'im-3')];
  const exBad10J = [mk('C', 10, 'b1-1'), mk('C', 11, 'b1-2'), mk('C', 12, 'b1-3'), mk('C', 13, 'b1-4')];
  const exBadQKA = [mk('S', 12, 'b2-1'), mk('S', 13, 'b2-2'), mk('S', 14, 'b2-3')];
  const exBadKA2 = [mk('H', 13, 'b3-1'), mk('H', 14, 'b3-2'), mk('H', 2, 'b3-3')];

  return (
    <div
      onClick={closeModals}
      className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-amber-400/45 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-white/10">
          <h2 className="font-display text-base sm:text-lg font-bold text-amber-300">
            Panduan Remi 3 Dasar &amp; 4 Dasar (KQJ–AS)
          </h2>
          <button
            onClick={closeModals}
            className="text-slate-400 hover:text-white text-lg font-bold px-2"
          >
            ✕
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
          <div className="bg-emerald-950/65 border border-emerald-500/40 rounded-xl p-3">
            <h3 className="font-extrabold text-emerald-300 mb-1">
              1. Dua Jalur Kartu Terpisah (As Ganda &amp; Aturan Gambar)
            </h3>
            <ul className="list-disc pl-5 space-y-0.5">
              <li>
                <b>Jalur Angka (As = 1):</b>{' '}
                <code className="bg-black/40 px-1.5 py-0.5 rounded text-amber-300">
                  A - 2 - 3 - 4 - 5 - 6 - 7 - 8 - 9 - 10
                </code>
              </li>
              <li>
                <b>Jalur Gambar 3 Dasar (Khusus):</b>{' '}
                <code className="bg-black/40 px-1.5 py-0.5 rounded text-amber-300">J - Q - K</code>
              </li>
              <li>
                <b>Jalur Gambar 4 Dasar (Pakai As):</b>{' '}
                <code className="bg-black/40 px-1.5 py-0.5 rounded text-amber-300">
                  J - Q - K - A
                </code>
              </li>
            </ul>
            <p className="mt-1.5 text-emerald-200/90 text-[11px] sm:text-xs">
              ✓ <b>A–2–3</b> &amp; <b>A–2–3–4</b> SAH di Jalur Angka. Untuk 3 Dasar gambar hanya{' '}
              <b>J–Q–K</b> (jika memakai As wajib lengkap 4 Dasar <b>J–Q–K–A</b>).
            </p>
            <p className="mt-1 text-rose-300 font-bold">
              ⛔ DILARANG: Urutan <b>beda simbol</b> (misal 2♦–3♠–4♠ atau 6♠+Joker+8♥),{' '}
              <b>Q–K–A</b> sebagai 3 Dasar, lintas batas <b>10–J–Q / 10–J–Q–K</b>, dan melingkar{' '}
              <b>K–A–2 / Q–K–A–2</b> otomatis ditolak!
            </p>
          </div>

          <div className="bg-slate-800/75 border border-amber-400/35 rounded-xl p-3">
            <h3 className="font-extrabold text-amber-300 mb-1">
              2. Syarat Menang (Formasi 4 + 3 + 3 + 3 = 13 Kartu + 1 Tutup)
            </h3>
            <ol className="list-decimal pl-5 space-y-1">
              <li>
                <b>1 Grup 4 Dasar WAJIB MURNI:</b> 4 kartu berurutan, simbol sama, tanpa Joker.
              </li>
              <li>
                <b>Minimal 1 Grup 3 Dasar WAJIB MURNI:</b> 3 kartu berurutan, simbol sama, tanpa
                Joker.
              </li>
              <li>
                <b>2 Grup 3 Dasar Sisanya:</b> Boleh Murni atau Tidak Murni (Set/Tris angka sama,
                atau urutan <b>simbol sama + Joker</b> jika aktif — urutan 3 &amp; 4 Dasar tetap
                wajib 1 simbol).
              </li>
              <li>
                <b>Kartu ke-14 (Penutup) WAJIB As (A) atau Joker:</b> Menaruh penutup di{' '}
                <b>Slot 🏆 Tutup</b> hanya sah menggunakan kartu <b>As</b> atau <b>Joker</b> (kartu{' '}
                <code>2–K</code> dilarang dipakai menutup).
              </li>
            </ol>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-800/60 border border-emerald-500/35 rounded-xl p-2.5 space-y-2">
              <div className="text-emerald-400 font-extrabold text-xs uppercase">✓ Contoh Sah</div>
              <div>
                <div className="text-[11px] text-emerald-200 mb-1">4 Dasar Murni (KQJ–AS):</div>
                <div className="flex gap-1">
                  {exPure4.map((c) => (
                    <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-10 h-14" />
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-200 mb-1">
                  3 Dasar Murni (A–2–3) &amp; Set:
                </div>
                <div className="flex gap-2">
                  <div className="flex gap-0.5">
                    {exPure3.map((c) => (
                      <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-9 h-13" />
                    ))}
                  </div>
                  <div className="flex gap-0.5">
                    {exImpure.map((c) => (
                      <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-9 h-13" />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-800/60 border border-rose-500/35 rounded-xl p-2.5 space-y-2">
              <div className="text-rose-400 font-extrabold text-xs uppercase">✕ Contoh Ditolak</div>
              <div>
                <div className="text-[11px] text-rose-200 mb-1">10–J–Q–K (Lintas Jalur!):</div>
                <div className="flex gap-1">
                  {exBad10J.map((c) => (
                    <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-10 h-14" />
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-rose-200 mb-1">
                  Q–K–A (3 Dasar!) &amp; K–A–2 (Melingkar!):
                </div>
                <div className="flex gap-2">
                  <div className="flex gap-0.5">
                    {exBadQKA.map((c) => (
                      <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-9 h-13" />
                    ))}
                  </div>
                  <div className="flex gap-0.5">
                    {exBadKA2.map((c) => (
                      <PlayingCard key={c.id} card={c} cardStyle={cardStyle} className="w-9 h-13" />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/60 border border-white/10 rounded-xl p-2.5">
            <h3 className="font-bold text-sky-300 mb-1">3. Kontrol Cepat di Layar HP</h3>
            <ul className="list-disc pl-5 space-y-0.5 text-xs">
              <li>
                <b>Direct Drag-to-Group Draw:</b> Saat giliran ambil, sentuh &amp; tarik kartu
                Buangan (atau Dek Sisa) langsung ke celah grup tujuan di tanganmu!
              </li>
              <li>
                <b>Flick-Up Discard:</b> Geser cepat kartu ke arah atas saat fase buang untuk langsung
                membuang kartu.
              </li>
              <li>
                <b>Kembalikan Cabutan:</b> Jika kartu dari Buangan tidak sengaja terambil, geser
                atau klik <b>↩ Kembalikan</b> ke Buangan untuk mengambil dari Dek Sisa.
              </li>
              <li>
                <b>Joker Dilarang Dibuang:</b> Kartu Joker hanya boleh disimpan/dipakai di susunan
                atau untuk <b>Tutup Menang</b>.
              </li>
              <li>
                <b>Auto-Menang Saat Lengkap:</b> Jika 3 grup 3 Dasar + 1 grup 4 Dasar Murni + As/Joker
                sudah lengkap, menekan Tutup atau membuang kartu akan langsung memenangkan ronde!
              </li>
            </ul>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-950 border-t border-white/10 flex justify-end">
          <button
            onClick={closeModals}
            className="px-5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm transition"
          >
            Mengerti, Lanjut Main!
          </button>
        </div>
      </div>
    </div>
  );
};
