import React, { useCallback, useMemo } from 'react';
import { Card, CardBackTheme, CardStyleMode, GroupValidation, TurnPhase } from '@shared/types';
import { canDeclareWithCard, evaluateHandGroups, findWinningClosingCard } from '@shared/validator';
import { useGameStore } from '../store/gameStore';
import { PlayingCard } from './PlayingCard';

interface HandGroupPodProps {
  group: Card[];
  groupIdx: number;
  ev: GroupValidation | undefined;
  cardStyle: CardStyleMode;
  cardBack: CardBackTheme;
  jumboOverlay: boolean;
  lowPerfMode: boolean;
  selectedCardId: string | null;
  justTakenDiscardId: string | null;
  newlyDrawnCardId: string | null;
  showMoveHereBtn: boolean;
  onMoveHere: (groupIdx: number) => void;
  onCardPointerDown: (e: React.PointerEvent<HTMLElement>, card: Card) => void;
}

const HandGroupPod: React.FC<HandGroupPodProps> = React.memo(
  ({
    group,
    groupIdx,
    ev,
    cardStyle,
    cardBack,
    jumboOverlay,
    lowPerfMode,
    selectedCardId,
    justTakenDiscardId,
    newlyDrawnCardId,
    showMoveHereBtn,
    onMoveHere,
    onCardPointerDown,
  }) => {
    const isPure = ev?.type === 'PURE_4' || ev?.type === 'PURE_3';
    const isImpure = ev?.type === 'IMPURE_3';
    const isRuleViolation = !ev?.valid && Boolean(ev?.reason?.startsWith('Ditolak:'));

    const trayClass = isPure
      ? 'border-emerald-400/55 bg-emerald-500/[0.06]'
      : isImpure
      ? 'border-sky-400/50 bg-sky-500/[0.06]'
      : isRuleViolation
      ? 'border-rose-400/45 bg-rose-500/[0.06]'
      : 'border-white/10 bg-white/[0.04]';

    const badgeClass = isPure
      ? 'bg-emerald-500/90 text-slate-950 border-emerald-300/70'
      : isImpure
      ? 'bg-sky-400/90 text-slate-950 border-sky-200/70'
      : isRuleViolation
      ? 'bg-rose-950/90 text-rose-200 border-rose-400/45'
      : 'bg-slate-800/90 text-slate-300 border-white/12';

    const badgeText =
      ev?.type === 'PURE_4'
        ? '✓ 4 MURNI'
        : ev?.type === 'PURE_3'
        ? '✓ 3 MURNI'
        : ev?.type === 'IMPURE_3'
        ? ev.subType === 'SET'
          ? '★ SET'
          : ev.subType === 'JOKER_SEQ'
          ? '★ JOKER'
          : '★ BEDA SIMBOL'
        : isRuleViolation
        ? `✕ ${ev?.points ?? 0} pt`
        : `${ev?.points ?? 0} pt`;

    // Grup dengan jumlah kartu <= 4 mendapat jarak overlap lebih lega agar angka 10 selalu jelas
    const overlapClass = group.length <= 4 ? 'hand-card-overlap-loose' : 'hand-card-overlap';

    return (
      <div
        data-group-idx={groupIdx}
        className={`pod-contain flex flex-col items-center gap-1 rounded-2xl px-2 py-1 border transition-colors duration-100 shrink-0 ${trayClass}`}
      >
        <div className="flex items-center gap-1">
          <span
            title={ev?.reason || ev?.label}
            className={`tabular-nums-ui text-[9px] sm:text-[10px] font-extrabold px-2 py-0.5 rounded-full border leading-none whitespace-nowrap ${badgeClass}`}
          >
            {badgeText}
          </span>
          {showMoveHereBtn && (
            <button
              onClick={() => onMoveHere(groupIdx)}
              className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-400/25 hover:bg-amber-400/40 text-amber-200 border border-amber-400/50 leading-none"
            >
              + Sini
            </button>
          )}
        </div>

        <div className="flex items-center pt-1 pb-0.5">
          {group.map((card) => (
            <div
              key={card.id}
              data-hand-card-id={card.id}
              className={`${overlapClass} relative`}
            >
              <div className="hand-card-anim">
                <PlayingCard
                  card={card}
                  cardStyle={cardStyle}
                  cardBack={cardBack}
                  jumboOverlay={jumboOverlay}
                  lowPerfMode={lowPerfMode}
                  isSelected={selectedCardId === card.id}
                  isNewlyDrawn={newlyDrawnCardId === card.id}
                  isAntiStallLocked={justTakenDiscardId === card.id}
                  className="hand-card-size cursor-grab active:cursor-grabbing touch-none"
                  onPointerDown={(e) => onCardPointerDown(e, card)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
);

HandGroupPod.displayName = 'HandGroupPod';

interface HandAreaProps {
  onCardPointerDown: (e: React.PointerEvent<HTMLElement>, card: Card) => void;
}

export const HandArea: React.FC<HandAreaProps> = React.memo(({ onCardPointerDown }) => {
  const playerGroups = useGameStore((s) => s.playerGroups);
  const useJokers = useGameStore((s) => s.settings.useJokers);
  const allowSets = useGameStore((s) => s.settings.allowSets);
  const allowMixedSuitSeq = useGameStore((s) => s.settings.allowMixedSuitSeq);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);
  const cardBack = useGameStore((s) => s.settings.cardBack);
  const jumboOverlay = useGameStore((s) => s.settings.jumboOverlay);
  const lowPerfMode = useGameStore((s) => s.settings.lowPerfMode);

  const selectedCardId = useGameStore((s) => s.selectedCardId);
  const justTakenDiscardId = useGameStore((s) => s.justTakenDiscardId);
  const newlyDrawnCardId = useGameStore((s) => s.newlyDrawnCardId);
  const turn = useGameStore((s) => s.turn);
  const phase: TurnPhase = useGameStore((s) => s.phase);

  const moveCardToGroupAtIndex = useGameStore((s) => s.moveCardToGroupAtIndex);
  const moveCardToNewGroup = useGameStore((s) => s.moveCardToNewGroup);
  const autoSortHand = useGameStore((s) => s.autoSortHand);
  const discardCard = useGameStore((s) => s.discardCard);
  const attemptDeclare = useGameStore((s) => s.attemptDeclare);
  const showToast = useGameStore((s) => s.showToast);

  const ruleSettings = useMemo(
    () => ({ useJokers, allowSets, allowMixedSuitSeq }),
    [useJokers, allowSets, allowMixedSuitSeq]
  );

  const evalRes = useMemo(
    () => evaluateHandGroups(playerGroups, ruleSettings),
    [playerGroups, ruleSettings]
  );

  const selectedGroupIdx = useMemo(() => {
    if (!selectedCardId) return -1;
    for (let g = 0; g < playerGroups.length; g++) {
      if (playerGroups[g].some((c) => c.id === selectedCardId)) return g;
    }
    return -1;
  }, [playerGroups, selectedCardId]);

  const canDiscardNow = turn === 'player' && phase === 'discard' && selectedCardId !== null;
  const selectedCard = useMemo(() => {
    if (!selectedCardId) return null;
    for (const g of playerGroups) {
      const found = g.find((c) => c.id === selectedCardId);
      if (found) return found;
    }
    return null;
  }, [playerGroups, selectedCardId]);

  const winningCloserCard = useMemo(() => {
    if (turn !== 'player' || phase !== 'discard') return null;
    return findWinningClosingCard(playerGroups, ruleSettings);
  }, [turn, phase, playerGroups, ruleSettings]);

  const readyToWinWithSelected = useMemo(() => {
    if (!canDiscardNow || !selectedCardId) return false;
    return canDeclareWithCard(playerGroups, selectedCardId, ruleSettings).canDeclare;
  }, [canDiscardNow, selectedCardId, playerGroups, ruleSettings]);

  const isReturningSelected = Boolean(
    canDiscardNow && selectedCardId && selectedCardId === justTakenDiscardId
  );
  const canClickWinButton = Boolean(canDiscardNow || winningCloserCard);
  const isJokerDiscardBlocked = Boolean(
    canDiscardNow && selectedCard?.isJoker && !readyToWinWithSelected && !winningCloserCard
  );

  const handleMoveHere = useCallback(
    (gIdx: number) => {
      const sel = useGameStore.getState().selectedCardId;
      const grp = useGameStore.getState().playerGroups[gIdx];
      if (sel && grp) {
        moveCardToGroupAtIndex(sel, gIdx, grp.length);
      }
    },
    [moveCardToGroupAtIndex]
  );

  return (
    <section
      data-hand-area="true"
      className="hand-dock-shell w-full max-w-[98%] sm:max-w-[96%] mx-auto flex flex-col justify-between bg-[#080e12]/90 border-t border-x border-[#f5d07a]/25 rounded-t-2xl sm:rounded-t-3xl px-2.5 sm:px-4 pt-1.5 pb-1.5 shrink-0"
    >
      {/* Bar Kontrol Ringkas Command Deck: hanya Sort, Buang, dan Tutup */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.08]">
        <span className="text-[10px] sm:text-[11px] text-slate-400/90 font-medium truncate">
          Geser kartu bebas ke celah grup • Tap 1 kartu lalu Buang / Tutup
        </span>

        {/* Action Cluster */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            onClick={autoSortHand}
            title="Urutkan Kartu per Gambar/Simbol"
            className="h-6 sm:h-7 px-2.5 rounded-full bg-slate-800/95 hover:bg-slate-700 active:scale-95 text-sky-300 text-[10px] sm:text-[11px] font-bold border border-sky-400/30 whitespace-nowrap"
          >
            ✨ Sort
          </button>

          <span className="w-px h-4 bg-white/10 mx-0.5 hidden sm:inline-block" />

          <button
            onClick={() => selectedCardId && discardCard(selectedCardId)}
            disabled={!canDiscardNow || isJokerDiscardBlocked}
            title={
              isJokerDiscardBlocked
                ? 'Kartu Joker tidak boleh dibuang ke Buangan'
                : isReturningSelected
                ? 'Kembalikan kartu cabutan ke Buangan'
                : 'Buang kartu terpilih'
            }
            className={[
              'h-6 sm:h-7 px-3 rounded-full disabled:bg-slate-800/80 disabled:text-slate-500 disabled:border-white/10 active:scale-95 text-slate-950 text-[10px] sm:text-[11px] font-extrabold border whitespace-nowrap',
              isReturningSelected
                ? 'bg-sky-400 hover:bg-sky-300 border-sky-200/80'
                : 'bg-amber-400 hover:bg-amber-300 border-amber-200/80',
            ].join(' ')}
          >
            {isReturningSelected ? '↩ Kembalikan' : '↓ Buang'}
          </button>
          <button
            onClick={() => attemptDeclare(selectedCardId ?? winningCloserCard?.id ?? null)}
            disabled={!canClickWinButton}
            className={[
              'h-6 sm:h-7 px-3 rounded-full bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-800/80 disabled:text-slate-500 disabled:border-white/10 active:scale-95 text-emerald-950 text-[10px] sm:text-[11px] font-extrabold border border-emerald-200/80 whitespace-nowrap',
              readyToWinWithSelected || Boolean(winningCloserCard) ? 'declare-ready-glow' : '',
            ].join(' ')}
          >
            🏆 Tutup
          </button>
        </div>
      </div>

      {/* Deretan Soft Group Trays + Ramping + Grup Baru (otomatis wrap 2 baris di portrait, 1 baris di landscape) */}
      <div className="hand-scroll-wrap w-full overflow-x-auto no-scrollbar pt-1.5 pb-1">
        <div className="hand-groups-row flex items-end gap-1.5 sm:gap-2.5 w-max mx-auto px-0.5">
          {playerGroups.map((group, gIdx) => (
            <HandGroupPod
              key={`grp-${gIdx}`}
              group={group}
              groupIdx={gIdx}
              ev={evalRes.groupEvals[gIdx]}
              cardStyle={cardStyle}
              cardBack={cardBack}
              jumboOverlay={jumboOverlay}
              lowPerfMode={lowPerfMode}
              selectedCardId={selectedCardId}
              justTakenDiscardId={justTakenDiscardId}
              newlyDrawnCardId={newlyDrawnCardId}
              showMoveHereBtn={
                selectedGroupIdx !== -1 && selectedGroupIdx !== gIdx && phase !== 'round_over'
              }
              onMoveHere={handleMoveHere}
              onCardPointerDown={onCardPointerDown}
            />
          ))}

          {/* Zona "+ Grup Baru" Ramping & Modern */}
          {phase !== 'round_over' && (
            <div
              data-drop-zone="new-group"
              onClick={() => {
                if (selectedCardId) {
                  moveCardToNewGroup(selectedCardId);
                } else {
                  showToast(
                    'Pilih 1 kartu atau seret kartu ke sini untuk membuat grup baru.',
                    'sky'
                  );
                }
              }}
              className="hand-card-height w-[46px] sm:w-[56px] shrink-0 rounded-2xl border border-dashed border-[#f5d07a]/35 bg-white/[0.03] hover:bg-white/[0.07] flex flex-col items-center justify-center p-1 text-center cursor-pointer transition-transform duration-100"
            >
              <span className="w-6 h-6 rounded-full bg-white/[0.07] border border-[#f5d07a]/35 flex items-center justify-center text-sm font-black text-amber-300 leading-none">
                +
              </span>
              <span className="text-[9px] font-bold text-amber-200/85 leading-tight mt-1">
                Grup
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

HandArea.displayName = 'HandArea';
