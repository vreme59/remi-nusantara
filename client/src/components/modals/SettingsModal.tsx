import React from 'react';
import { CardBackTheme, CardStyleMode, TableTheme } from '@shared/types';
import { useGameStore } from '../../store/gameStore';

export const SettingsModal: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const activeModal = useGameStore((s) => s.activeModal);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startNewRound = useGameStore((s) => s.startNewRound);
  const exitToLobby = useGameStore((s) => s.exitToLobby);
  const closeModals = useGameStore((s) => s.closeModals);

  if (activeModal !== 'settings') return null;
  const isOnline = mode === 'online' && Boolean(onlineView);
  const activeRules = isOnline && onlineView ? onlineView.settings : settings;

  return (
    <div
      onClick={closeModals}
      className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-amber-400/45 rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-white/10">
          <h2 className="font-display text-base sm:text-lg font-bold text-amber-300">
            Pengaturan Meja, Kartu &amp; Aturan
          </h2>
          <button
            onClick={closeModals}
            className="text-slate-400 hover:text-white text-lg font-bold px-2"
          >
            ✕
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs sm:text-sm">
          {/* Gaya Kartu */}
          <div className="p-3 rounded-xl bg-slate-800/75 border border-white/10 space-y-2">
            <div className="font-bold text-white">Mode Visual Kartu</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'pro4',
                    title: 'Pro HP (Jumbo 4 Warna)',
                    desc: '♠ Hitam • ♥ Merah • ♦ Biru • ♣ Hijau',
                  },
                  {
                    id: 'classic',
                    title: 'Klasik Mewah (2 Warna)',
                    desc: 'Ilustrasi Raja/Ratu CC0 Klasik',
                  },
                ] as { id: CardStyleMode; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => updateSettings({ cardStyle: opt.id })}
                  className={[
                    'p-2 rounded-xl border text-left transition',
                    settings.cardStyle === opt.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-slate-900/60 border-white/10 text-slate-300 hover:border-white/25',
                  ].join(' ')}
                >
                  <div className="font-bold text-xs">{opt.title}</div>
                  <div className="text-[10px] opacity-80 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-xs text-slate-300">
                Tambah Lencana Angka Jumbo di Pojok Kiri Atas
              </span>
              <input
                type="checkbox"
                checked={settings.jumboOverlay}
                onChange={(e) => updateSettings({ jumboOverlay: e.target.checked })}
                className="w-4 h-4 accent-amber-400"
              />
            </label>
          </div>

          {/* Punggung Kartu & Tema Meja */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-800/75 border border-white/10 space-y-1.5">
              <div className="font-bold text-white text-xs">Punggung Kartu</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'batik-blue', label: 'Batik Biru' },
                    { id: 'red-gold', label: 'Merah Emas' },
                    { id: 'royal-black', label: 'Hitam Royal' },
                  ] as { id: CardBackTheme; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    onClick={() => updateSettings({ cardBack: b.id })}
                    className={[
                      'flex-1 py-1.5 px-1.5 rounded-lg border text-[11px] font-bold transition',
                      settings.cardBack === b.id
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-300',
                    ].join(' ')}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-800/75 border border-white/10 space-y-1.5">
              <div className="font-bold text-white text-xs">Tema Meja</div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'emerald', label: 'Zamrud' },
                    { id: 'wood', label: 'Kayu Warkop' },
                    { id: 'vip-navy', label: 'Biru VIP' },
                  ] as { id: TableTheme; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => updateSettings({ tableTheme: t.id })}
                    className={[
                      'flex-1 py-1.5 px-1.5 rounded-lg border text-[11px] font-bold transition',
                      settings.tableTheme === t.id
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-300',
                    ].join(' ')}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mode Ringan (60fps HP) */}
          <label className="flex items-start justify-between gap-3 cursor-pointer p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40">
            <div>
              <div className="font-bold text-emerald-200">⚡ Mode Ringan (60fps HP)</div>
              <div className="text-[11px] text-slate-300">
                Otomatis ON di layar sentuh HP. Meminimalkan bayangan &amp; efek ekstra agar geser
                kartu mulus 60fps di GPU HP mid-range.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.lowPerfMode}
              onChange={(e) => updateSettings({ lowPerfMode: e.target.checked })}
              className="w-5 h-5 accent-emerald-400 shrink-0"
            />
          </label>

          {/* Aturan Main */}
          {isOnline && (
            <div className="px-3 py-2 rounded-xl bg-amber-950/60 border border-amber-400/40 text-[11px] text-amber-200 font-semibold">
              Mode Mabar Online: aturan di bawah mengikuti pengaturan Host Room dan tidak dapat diubah di tengah ronde.
            </div>
          )}

          <label
            className={`flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-800/75 border border-white/10 ${
              isOnline ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div>
              <div className="font-bold text-white">2 Kartu Joker Badut</div>
              <div className="text-[11px] text-slate-400">
                Default <b>ON</b> (54 kartu: 52 standar + 2 Joker). Bisa dipakai untuk 3 Dasar Tidak
                Murni maupun sebagai kartu penutup (mulai ronde baru).
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isOnline}
              checked={activeRules.useJokers}
              onChange={(e) => updateSettings({ useJokers: e.target.checked })}
              className="w-5 h-5 accent-amber-400 shrink-0"
            />
          </label>

          <label
            className={`flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-800/75 border border-white/10 ${
              isOnline ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div>
              <div className="font-bold text-white">Tidak Murni: Set / Tris (7♠ 7♥ 7♦)</div>
              <div className="text-[11px] text-slate-400">
                Izinkan 3 kartu angka sama beda simbol untuk grup 3 Dasar Tidak Murni.
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isOnline}
              checked={activeRules.allowSets}
              onChange={(e) => updateSettings({ allowSets: e.target.checked })}
              className="w-5 h-5 accent-emerald-400 shrink-0"
            />
          </label>

          <label
            className={`flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-800/75 border border-white/10 ${
              isOnline ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div>
              <div className="font-bold text-white">Tidak Murni: Urutan Beda Simbol</div>
              <div className="text-[11px] text-slate-400">
                Izinkan urutan dalam satu jalur dengan simbol berbeda (misal 4♠ 5♥ 6♦).
              </div>
            </div>
            <input
              type="checkbox"
              disabled={isOnline}
              checked={activeRules.allowMixedSuitSeq}
              onChange={(e) => updateSettings({ allowMixedSuitSeq: e.target.checked })}
              className="w-5 h-5 accent-sky-400 shrink-0"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer p-2.5 rounded-xl bg-slate-800/75 border border-white/10">
              <span className="font-bold text-white text-xs">Suara Kartu</span>
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => updateSettings({ sound: e.target.checked })}
                className="w-4 h-4 accent-indigo-400"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer p-2.5 rounded-xl bg-slate-800/75 border border-white/10">
              <span className="font-bold text-white text-xs">Getar Haptic HP</span>
              <input
                type="checkbox"
                checked={settings.haptics}
                onChange={(e) => updateSettings({ haptics: e.target.checked })}
                className="w-4 h-4 accent-indigo-400"
              />
            </label>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-950 border-t border-white/10 flex items-center justify-between gap-2">
          {isOnline ? (
            <button
              onClick={() => {
                closeModals();
                exitToLobby();
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-900/65 hover:bg-rose-800 text-rose-200 border border-rose-500/40 text-xs font-bold transition"
            >
              Keluar ke Lobi
            </button>
          ) : (
            <button
              onClick={() => startNewRound(true)}
              className="px-3 py-1.5 rounded-xl bg-rose-900/65 hover:bg-rose-800 text-rose-200 border border-rose-500/40 text-xs font-bold transition"
            >
              Reset Skor &amp; Ronde 1
            </button>
          )}
          <button
            onClick={closeModals}
            className="px-5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm transition"
          >
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
};
