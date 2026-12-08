import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Headphones,
  HelpCircle,
  LogOut,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Card } from '@shared/types';
import { canDeclareWithCard, findWinningClosingCard } from '@shared/validator';
import { useGameStore } from '../store/gameStore';
import { DragSourceKind, useCardDrag } from '../hooks/useCardDrag';
import { PlayingCard } from './PlayingCard';
import { HandArea } from './HandArea';
import { ChatOverlay } from './ChatOverlay';
import { RulesModal } from './modals/RulesModal';
import { SettingsModal } from './modals/SettingsModal';
import { HistoryModal } from './modals/HistoryModal';
import { InvalidDeclareModal } from './modals/InvalidDeclareModal';
import { RoundEndModal } from './modals/RoundEndModal';

/** Countdown timer terisolasi hanya untuk mode online agar offline mode 0 re-render */
function useTurnCountdown(turnEndsAt: number | undefined, enabled: boolean): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled || !turnEndsAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 300);
    return () => window.clearInterval(id);
  }, [enabled, turnEndsAt]);

  if (!enabled || !turnEndsAt) return null;
  return Math.max(0, Math.ceil((turnEndsAt - now) / 1000));
}

/** Floating Game HUD 3-Zona: Score Pill (Kiri), Opponent Seat Pod(s) (Tengah), Icon Bar (Kanan) */
const FloatingHud: React.FC = React.memo(() => {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const round = useGameStore((s) => s.round);
  const wins = useGameStore((s) => s.wins);
  const totalDeadwood = useGameStore((s) => s.totalDeadwood);
  const botCardCount = useGameStore((s) => s.botCards.length);
  const botActionMsg = useGameStore((s) => s.botActionMsg);
  const turn = useGameStore((s) => s.turn);
  const phase = useGameStore((s) => s.phase);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);
  const cardBack = useGameStore((s) => s.settings.cardBack);
  const sound = useGameStore((s) => s.settings.sound);
  const lowPerfMode = useGameStore((s) => s.settings.lowPerfMode);

  const startNewRound = useGameStore((s) => s.startNewRound);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const openModal = useGameStore((s) => s.openModal);
  const exitToLobby = useGameStore((s) => s.exitToLobby);
  const takeOverFromAutoBot = useGameStore((s) => s.takeOverFromAutoBot);
  const chatOpen = useGameStore((s) => s.chatOpen);
  const unreadChatCount = useGameStore((s) => s.unreadChatCount);
  const toggleChat = useGameStore((s) => s.toggleChat);
  const micEnabled = useGameStore((s) => s.micEnabled);
  const speakerEnabled = useGameStore((s) => s.speakerEnabled);
  const toggleMic = useGameStore((s) => s.toggleMic);
  const toggleSpeaker = useGameStore((s) => s.toggleSpeaker);
  const socialState = useGameStore((s) => s.socialState);
  const openFriendsModal = useGameStore((s) => s.openFriendsModal);
  const socialBadgeCount =
    (socialState?.unreadDmCount ?? 0) + (socialState?.incomingRequests.length ?? 0);

  const isOnline = mode === 'online' && Boolean(onlineView);
  const secondsLeft = useTurnCountdown(
    onlineView?.turnEndsAt,
    isOnline && onlineView?.status === 'playing'
  );

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        if (orientation && typeof orientation.lock === 'function') {
          await orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if unsupported
    }
  };

  const visibleBotBacks = Math.min(botCardCount, 14);
  const isBotTurn = turn === 'bot' && phase !== 'round_over';

  const meOnline = isOnline && onlineView
    ? onlineView.players.find((p) => p.id === onlineView.myPlayerId) ?? null
    : null;
  const opponentsOnline = isOnline && onlineView
    ? onlineView.players.filter((p) => p.id !== onlineView.myPlayerId)
    : [];

  return (
    <header className="w-full px-2.5 sm:px-4 pt-1 sm:pt-1.5 shrink-0 z-30 flex flex-wrap sm:flex-nowrap items-start justify-between gap-1.5 sm:gap-2 pointer-events-none">
      {/* ZONA KIRI: Score Pill Obsidian Ramping */}
      <div className="order-1 pointer-events-auto tabular-nums-ui bg-[#0a1016]/90 border border-white/10 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs shadow-md shrink-0">
        {isOnline && onlineView ? (
          <>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-300 font-extrabold text-[10px] leading-none">
              {onlineView.roomCode} • R{onlineView.roundNumber}
            </span>
            <span className="text-emerald-300 font-bold">
              Anda <b className="text-white">{meOnline?.wins ?? 0}W</b>
              <span className="hidden md:inline text-slate-400 font-medium">
                {' '}
                ({meOnline?.totalDeadwood ?? 0}pt)
              </span>
            </span>
            {meOnline?.isAutoBot && (
              <button
                onClick={takeOverFromAutoBot}
                className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px] leading-none animate-pulse"
              >
                Ambil Alih
              </button>
            )}
          </>
        ) : (
          <>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-300 font-extrabold text-[10px] leading-none">
              R{round}
            </span>
            <span className="text-emerald-300 font-bold">
              Anda <b className="text-white">{wins.player}W</b>
              <span className="hidden md:inline text-slate-400 font-medium">
                {' '}
                ({totalDeadwood.player}pt)
              </span>
            </span>
            <span className="text-white/25 text-[10px]">vs</span>
            <span className="text-rose-300 font-bold">
              Bot <b className="text-white">{wins.bot}W</b>
              <span className="hidden md:inline text-slate-400 font-medium">
                {' '}
                ({totalDeadwood.bot}pt)
              </span>
            </span>
          </>
        )}
      </div>

      {/* ZONA TENGAH: Opponent Seat Pod(s) */}
      {isOnline && onlineView ? (
        <div className="order-3 sm:order-2 w-full sm:w-auto pointer-events-auto flex flex-col items-center gap-0.5 max-w-full sm:max-w-[54vw] min-w-0">
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {opponentsOnline.map((opp) => {
              const isOppTurn =
                onlineView.status === 'playing' && onlineView.turnPlayerId === opp.id;
              return (
                <div
                  key={opp.id}
                  className={[
                    'flex items-center gap-1.5 bg-[#0a1016]/90 rounded-2xl px-2 sm:px-2.5 py-0.5 border shadow-md min-w-0',
                    isOppTurn ? 'border-amber-400/80' : 'border-white/10',
                  ].join(' ')}
                >
                  <div
                    className={[
                      'relative w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-800 flex items-center justify-center shrink-0 border',
                      isOppTurn ? 'border-amber-400' : 'border-white/20',
                    ].join(' ')}
                  >
                    <span className="text-[11px] leading-none">{opp.avatarId}</span>
                    {!opp.isBot && !opp.isConnected && (
                      <span
                        title="Terputus (Auto-Reconnect 60d)"
                        className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 border border-slate-950"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="font-bold text-[10px] sm:text-[11px] text-slate-100 truncate max-w-[70px] sm:max-w-[96px]">
                      {opp.name}
                    </span>
                    <span className="tabular-nums-ui text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-white/10 text-amber-200 leading-none shrink-0">
                      {opp.cardCount}
                    </span>
                    {!opp.isBot && opp.isMicOn && (
                      <span
                        title={`${opp.name} sedang Open Mic`}
                        className="px-1 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 flex items-center shrink-0"
                      >
                        <Mic className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {isOppTurn && secondsLeft !== null && (
                      <span
                        className={[
                          'tabular-nums-ui text-[9px] font-extrabold px-1.5 py-0.5 rounded-full leading-none shrink-0',
                          secondsLeft <= 5
                            ? 'bg-rose-500 text-white'
                            : 'bg-amber-400 text-slate-950',
                        ].join(' ')}
                      >
                        {secondsLeft}d
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-1.5 flex-wrap max-w-full">
            <div className="bg-[#0a1016]/85 border border-white/10 rounded-full px-2.5 py-0.5 text-[9.5px] sm:text-[10px] text-emerald-200/90 font-medium truncate max-w-[230px] sm:max-w-[300px]">
              {onlineView.lastActionText}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void toggleMic()}
                title={micEnabled ? 'Matikan Mic Anda' : 'Nyalakan Open Mic Anda'}
                className={[
                  'px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-extrabold border flex items-center gap-1 active:scale-95',
                  micEnabled
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                    : 'bg-[#0a1016]/90 text-slate-300 border-white/15 hover:border-white/30',
                ].join(' ')}
              >
                {micEnabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                <span>{micEnabled ? 'Mic ON' : 'Mic'}</span>
              </button>
              <button
                type="button"
                onClick={toggleSpeaker}
                title={speakerEnabled ? 'Bisukan Suara Teman' : 'Nyalakan Speaker Suara Teman'}
                className={[
                  'px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-extrabold border flex items-center gap-1 active:scale-95',
                  speakerEnabled
                    ? 'bg-emerald-950/90 text-emerald-300 border-emerald-400/50'
                    : 'bg-rose-950/85 text-rose-200 border-rose-500/45',
                ].join(' ')}
              >
                {speakerEnabled ? (
                  <Headphones className="w-3 h-3" />
                ) : (
                  <VolumeX className="w-3 h-3" />
                )}
                <span>{speakerEnabled ? 'Spk ON' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={() => openFriendsModal()}
                title="Teman & Ajak Mabar"
                className="relative px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-extrabold border bg-[#0a1016]/90 text-amber-200 border-amber-400/40 hover:border-amber-300 flex items-center gap-1 active:scale-95"
              >
                <Users className="w-3 h-3" />
                <span>Teman</span>
                {socialBadgeCount > 0 && (
                  <span className="tabular-nums-ui px-1 rounded-full bg-rose-500 text-white text-[8.5px] font-black leading-tight">
                    {socialBadgeCount > 9 ? '9+' : socialBadgeCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={[
            'order-3 sm:order-2 mx-auto sm:mx-0 pointer-events-auto flex flex-col items-center gap-0.5 bg-[#0a1016]/90 rounded-2xl px-2.5 sm:px-3.5 py-0.5 border shadow-md max-w-full sm:max-w-[420px] min-w-0',
            isBotTurn ? 'border-amber-400/75' : 'border-white/10',
          ].join(' ')}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={[
                'relative w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-800 flex items-center justify-center shrink-0 border-2',
                isBotTurn ? 'border-amber-400' : 'border-white/20',
              ].join(' ')}
            >
              <span className="text-xs leading-none">🤖</span>
              {isBotTurn && (
                <span className="draw-highlight-ring absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400" />
              )}
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-[11px] sm:text-xs text-slate-100 truncate">
                Bot Remi AI
              </span>
              <span className="tabular-nums-ui text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-white/10 text-amber-200 leading-none shrink-0">
                {botCardCount}
              </span>
            </div>

            {/* Barisan Punggung Kartu Mini Bot */}
            <div className="hidden sm:flex items-center ml-1">
              {Array.from({ length: visibleBotBacks }).map((_, i) => (
                <div
                  key={i}
                  className="w-3.5 h-5 rounded-[3px] overflow-hidden border border-white/55 -ml-1.5 first:ml-0"
                >
                  <PlayingCard
                    faceDown
                    cardBack={cardBack}
                    lowPerfMode={lowPerfMode}
                    className="w-full h-full rounded-[2px] border-0 shadow-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="text-[9.5px] sm:text-[10px] text-emerald-200/85 font-medium truncate max-w-full px-1">
            {botActionMsg}
          </div>
        </div>
      )}

      {/* ZONA KANAN: Minimal Icon Bar */}
      <div className="order-2 sm:order-3 pointer-events-auto flex items-center gap-1 bg-[#0a1016]/90 border border-white/10 rounded-full p-1 shadow-md shrink-0">
        <button
          onClick={() =>
            updateSettings({
              cardStyle: cardStyle === 'pro4' ? 'classic' : 'pro4',
            })
          }
          title={
            cardStyle === 'pro4'
              ? 'Mode Kartu: Pro 4 Warna (klik untuk Klasik)'
              : 'Mode Kartu: Klasik (klik untuk Pro 4 Warna)'
          }
          className="h-7 px-2 rounded-full bg-white/[0.06] hover:bg-white/[0.14] active:scale-95 text-amber-200 border border-white/10 text-[10px] font-extrabold tracking-tight flex items-center justify-center"
        >
          {cardStyle === 'pro4' ? '4W' : 'KL'}
        </button>

        <button
          onClick={() => updateSettings({ sound: !sound })}
          title={sound ? 'Matikan Suara' : 'Nyalakan Suara'}
          className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] active:scale-95 text-slate-100 flex items-center justify-center"
        >
          {sound ? (
            <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Keluar Layar Penuh' : 'Masuk Layar Penuh'}
          className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] active:scale-95 text-slate-100 flex items-center justify-center"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          onClick={() => toggleChat()}
          title="Obrolan Meja"
          className={[
            'relative w-7 h-7 rounded-full active:scale-95 flex items-center justify-center border',
            chatOpen
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-white/[0.06] hover:bg-white/[0.14] text-sky-200 border-white/10',
          ].join(' ')}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          {!chatOpen && unreadChatCount > 0 && (
            <span className="tabular-nums-ui absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border border-slate-950">
              {unreadChatCount > 9 ? '9+' : unreadChatCount}
            </span>
          )}
        </button>

        <button
          onClick={() => openModal('rules')}
          title="Panduan & Aturan Main"
          className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] active:scale-95 text-amber-200 flex items-center justify-center"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => openModal('settings')}
          title="Pengaturan Meja & Aturan"
          className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.14] active:scale-95 text-slate-100 flex items-center justify-center"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {!isOnline && (
          <button
            onClick={() => startNewRound(false)}
            title="Mulai Ronde Baru"
            className="w-7 h-7 rounded-full bg-amber-400/20 hover:bg-amber-400/35 active:scale-95 text-amber-200 border border-amber-400/35 flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={exitToLobby}
          title="Kembali ke Lobi"
          className="w-7 h-7 rounded-full bg-rose-900/50 hover:bg-rose-800/80 active:scale-95 text-rose-200 border border-rose-500/35 flex items-center justify-center"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
});
FloatingHud.displayName = 'FloatingHud';

interface CenterPilesProps {
  onPilePointerDown: (
    e: React.PointerEvent<HTMLElement>,
    opts: { source: DragSourceKind; card?: Card; faceDown?: boolean; cardId: string }
  ) => void;
}

/** Center Play Tray lebih besar & proporsional di dalam Recessed Mat */
const CenterPiles: React.FC<CenterPilesProps> = React.memo(({ onPilePointerDown }) => {
  const mode = useGameStore((s) => s.mode);
  const onlineView = useGameStore((s) => s.onlineView);
  const round = useGameStore((s) => s.round);
  const offlineDeckLength = useGameStore((s) => s.deck.length);
  const discardPile = useGameStore((s) => s.discardPile);
  const playerGroups = useGameStore((s) => s.playerGroups);
  const selectedCardId = useGameStore((s) => s.selectedCardId);
  const turn = useGameStore((s) => s.turn);
  const phase = useGameStore((s) => s.phase);

  const cardStyle = useGameStore((s) => s.settings.cardStyle);
  const cardBack = useGameStore((s) => s.settings.cardBack);
  const jumboOverlay = useGameStore((s) => s.settings.jumboOverlay);
  const lowPerfMode = useGameStore((s) => s.settings.lowPerfMode);
  const useJokers = useGameStore((s) => s.settings.useJokers);
  const allowSets = useGameStore((s) => s.settings.allowSets);
  const allowMixedSuitSeq = useGameStore((s) => s.settings.allowMixedSuitSeq);

  const discardCard = useGameStore((s) => s.discardCard);
  const attemptDeclare = useGameStore((s) => s.attemptDeclare);
  const openModal = useGameStore((s) => s.openModal);
  const takeOverFromAutoBot = useGameStore((s) => s.takeOverFromAutoBot);

  const isOnline = mode === 'online' && Boolean(onlineView);
  const deckLength = isOnline ? (onlineView?.deckCount ?? 0) : offlineDeckLength;
  const secondsLeft = useTurnCountdown(
    onlineView?.turnEndsAt,
    isOnline && onlineView?.status === 'playing'
  );
  const activeOnlinePlayer = isOnline && onlineView
    ? onlineView.players.find((p) => p.id === onlineView.turnPlayerId) ?? null
    : null;
  const meOnline = isOnline && onlineView
    ? onlineView.players.find((p) => p.id === onlineView.myPlayerId) ?? null
    : null;

  const canDraw = turn === 'player' && phase === 'draw';
  const canDiscard = turn === 'player' && phase === 'discard';
  const topDiscard = discardPile.length > 0 ? discardPile[discardPile.length - 1] : null;

  const winningCloser = useMemo(() => {
    if (!canDiscard) return null;
    return findWinningClosingCard(playerGroups, {
      useJokers,
      allowSets,
      allowMixedSuitSeq,
    });
  }, [canDiscard, playerGroups, useJokers, allowSets, allowMixedSuitSeq]);

  const readyToWinWithSelected = useMemo(() => {
    if (!canDiscard) return false;
    if (selectedCardId) {
      return canDeclareWithCard(playerGroups, selectedCardId, {
        useJokers,
        allowSets,
        allowMixedSuitSeq,
      }).canDeclare;
    }
    return Boolean(winningCloser);
  }, [canDiscard, selectedCardId, playerGroups, useJokers, allowSets, allowMixedSuitSeq, winningCloser]);

  const statusText = useMemo(() => {
    if (phase === 'round_over') return `Ronde ${round} selesai`;
    if (isOnline && onlineView) {
      const timerSuffix = secondsLeft !== null ? ` • ${secondsLeft}d` : '';
      if (canDraw) {
        return `Giliran Anda: Tarik / Tap Dek atau Buangan${timerSuffix}`;
      }
      if (canDiscard) {
        return `Giliran Anda (14 kartu): Susun, Buang, atau Tutup${timerSuffix}`;
      }
      return `Giliran ${activeOnlinePlayer?.name ?? 'Lawan'}${timerSuffix} — Bebas atur kartu`;
    }
    if (canDraw) return 'Giliran Anda: Tarik / Tap Dek Sisa atau Buangan';
    if (canDiscard) return 'Giliran Anda (14 kartu): Susun, Buang / Swipe Atas, atau Tutup';
    return 'Giliran Bot — Anda tetap bebas mengatur kartu';
  }, [phase, round, isOnline, onlineView, secondsLeft, canDraw, canDiscard, activeOnlinePlayer?.name]);

  return (
    <section className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 sm:gap-2 py-0.5">
      {/* Banner Status Giliran Ramping */}
      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <div
          className={[
            'px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold border flex items-center gap-2 tabular-nums-ui',
            phase === 'round_over'
              ? 'bg-[#0a1016]/90 border-amber-400/45 text-amber-200'
              : canDraw
              ? 'bg-[#0a1016]/90 border-amber-400/70 text-amber-200'
              : canDiscard
              ? 'bg-[#0a1016]/90 border-emerald-400/70 text-emerald-200'
              : 'bg-[#0a1016]/88 border-white/12 text-slate-200',
          ].join(' ')}
        >
          <span
            className={[
              'draw-highlight-ring w-2 h-2 rounded-full shrink-0',
              phase === 'round_over'
                ? 'bg-amber-400'
                : canDraw
                ? 'bg-amber-400'
                : canDiscard
                ? 'bg-emerald-400'
                : 'bg-sky-400',
            ].join(' ')}
          />
          <span>{statusText}</span>
        </div>

        {meOnline?.isAutoBot && (
          <button
            onClick={takeOverFromAutoBot}
            className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold shadow-md active:scale-95"
          >
            ⚡ Auto-Bot Aktif — Tap untuk Ambil Alih
          </button>
        )}
      </div>

      {/* Center Table Mat (Recessed Dark Emerald Mat) */}
      <div className="bg-black/22 border border-white/[0.08] rounded-3xl px-5 py-2.5 sm:px-9 sm:py-3.5 flex items-start justify-center gap-5 sm:gap-10 md:gap-14">
        {/* ZONA A: DEK SISA (Ilusi tumpukan fisik 3 lapis) */}
        <div className="flex flex-col items-center gap-1">
          <div
            onPointerDown={(e) =>
              onPilePointerDown(e, {
                source: 'deck-top',
                faceDown: true,
                cardId: 'deck-top',
              })
            }
            className={[
              'relative center-card-size rounded-[10px] cursor-pointer touch-none active:scale-95',
              canDraw && deckLength > 0 ? 'draw-highlight ring-2 ring-amber-400' : '',
            ].join(' ')}
          >
            {/* Lapisan tumpukan fisik bawah */}
            {deckLength > 6 && (
              <div className="absolute inset-0 translate-x-[5px] translate-y-[5px] rounded-[10px] bg-slate-800 border border-white/20 pointer-events-none" />
            )}
            {deckLength > 1 && (
              <div className="absolute inset-0 translate-x-[2.5px] translate-y-[2.5px] rounded-[10px] bg-slate-700 border border-white/25 pointer-events-none" />
            )}

            <PlayingCard
              faceDown
              cardBack={cardBack}
              lowPerfMode={lowPerfMode}
              className="relative w-full h-full pointer-events-none"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="bg-[#0a1016]/90 border border-[#f5d07a]/65 rounded-xl px-2.5 py-1 text-center">
                <div className="text-[8px] uppercase tracking-wider text-amber-300/90 font-bold leading-none">
                  Dek
                </div>
                <div className="tabular-nums-ui text-sm sm:text-base font-extrabold text-white leading-tight mt-0.5">
                  {deckLength}
                </div>
              </div>
            </div>
            {canDraw && deckLength > 0 && (
              <span className="draw-highlight-ring absolute -bottom-2 left-1/2 -translate-x-1/2 bg-amber-400 text-slate-950 text-[9px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap pointer-events-none">
                TARIK / TAP
              </span>
            )}
          </div>
          <span className="text-[10px] font-semibold text-emerald-100/75 mt-1">Dek Sisa</span>
        </div>

        {/* ZONA B: TUMPUKAN BUANGAN (Subtle Corner Frame) */}
        <div className="flex flex-col items-center gap-1">
          <div
            data-drop-zone="discard"
            onClick={() => {
              if (!topDiscard && canDiscard && selectedCardId) {
                discardCard(selectedCardId);
              }
            }}
            onPointerDown={(e) => {
              if (topDiscard) {
                onPilePointerDown(e, {
                  source: 'discard-top',
                  card: topDiscard,
                  faceDown: false,
                  cardId: topDiscard.id,
                });
              }
            }}
            className={[
              'relative center-card-size rounded-[10px] flex items-center justify-center touch-none transition-transform duration-100',
              canDraw && topDiscard
                ? 'draw-highlight border-2 border-amber-400 cursor-grab active:cursor-grabbing'
                : 'border border-white/15 bg-black/25',
            ].join(' ')}
          >
            {topDiscard ? (
              <>
                <PlayingCard
                  card={topDiscard}
                  cardStyle={cardStyle}
                  cardBack={cardBack}
                  jumboOverlay={jumboOverlay}
                  lowPerfMode={lowPerfMode}
                  className="w-full h-full pointer-events-none"
                />
                {canDraw && (
                  <span className="draw-highlight-ring absolute -bottom-2 left-1/2 -translate-x-1/2 bg-emerald-400 text-slate-950 text-[9px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap pointer-events-none">
                    TARIK / TAP
                  </span>
                )}
              </>
            ) : (
              <>
                {/* Corner Brackets */}
                <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 border-white/30 rounded-tl pointer-events-none" />
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2 border-white/30 rounded-tr pointer-events-none" />
                <span className="absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2 border-white/30 rounded-bl pointer-events-none" />
                <span className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 border-white/30 rounded-br pointer-events-none" />
                <div className="text-center px-1 pointer-events-none">
                  <div className="text-[10px] text-white/45 font-bold tracking-wide uppercase">
                    Buangan
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => openModal('history')}
            className="tabular-nums-ui mt-1 text-[9.5px] font-bold px-2.5 py-0.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-amber-200 border border-white/12"
          >
            Riwayat ({discardPile.length})
          </button>
        </div>

        {/* ZONA C: SLOT TUTUP VIP CHAMPAGNE GOLD */}
        <div className="flex flex-col items-center gap-1">
          <button
            data-drop-zone="finish"
            onClick={() => attemptDeclare(selectedCardId ?? winningCloser?.id ?? null)}
            className={[
              'center-card-size rounded-[10px] border border-dashed flex flex-col items-center justify-center p-1.5 text-center active:scale-95 transition-transform duration-100',
              readyToWinWithSelected
                ? 'declare-ready-glow border-2 border-emerald-400 bg-emerald-950/80'
                : 'border-amber-400/50 bg-[#141008]/75 hover:bg-[#1f180b]/85',
            ].join(' ')}
          >
            <span className="text-xl sm:text-2xl leading-none">🏆</span>
            <span className="text-[10px] sm:text-[11px] font-extrabold text-amber-300 tracking-wider leading-tight mt-1">
              TUTUP
            </span>
            <span className="text-[8.5px] text-amber-100/80 leading-tight mt-0.5 font-semibold">
              As / Joker
            </span>
          </button>
          <span className="text-[10px] font-semibold text-amber-200/80 mt-1">Slot Menang</span>
        </div>
      </div>
    </section>
  );
});
CenterPiles.displayName = 'CenterPiles';

export const GameTable: React.FC = () => {
  const tableTheme = useGameStore((s) => s.settings.tableTheme);
  const cardStyle = useGameStore((s) => s.settings.cardStyle);
  const cardBack = useGameStore((s) => s.settings.cardBack);
  const jumboOverlay = useGameStore((s) => s.settings.jumboOverlay);
  const lowPerfMode = useGameStore((s) => s.settings.lowPerfMode);

  const { activeDragMeta, ghostRef, lineRef, startPointerTracking } = useCardDrag();

  const handleHandCardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>, card: Card) => {
      startPointerTracking(e, {
        source: 'hand',
        card,
        faceDown: false,
        cardId: card.id,
      });
    },
    [startPointerTracking]
  );

  const shellClass =
    tableTheme === 'wood'
      ? 'lounge-shell-wood'
      : tableTheme === 'vip-navy'
      ? 'lounge-shell-vip-navy'
      : 'lounge-shell-emerald';

  const feltClass =
    tableTheme === 'wood'
      ? 'lounge-felt-wood'
      : tableTheme === 'vip-navy'
      ? 'lounge-felt-vip-navy'
      : 'lounge-felt-emerald';

  return (
    <div
      data-low-perf={lowPerfMode ? 'true' : 'false'}
      className={`w-dvw h-dvh overflow-hidden relative ${shellClass}`}
    >
      {/* Meja Oval Stadium Neo-Lounge dengan Bingkai Luar Gelap & Garis Champagne Gold */}
      <div
        className={`absolute inset-[5px] sm:inset-[10px] rounded-[56px] sm:rounded-[110px] ${feltClass} border border-white/10 pointer-events-none`}
      >
        {/* Garis Hairline Champagne Gold di Dalam Felt */}
        <div className="absolute inset-[6px] sm:inset-[10px] rounded-[50px] sm:rounded-[100px] border border-[#f5d07a]/22 pointer-events-none flex items-start justify-center pt-14 sm:pt-20">
          {/* Watermark Monogram Halus di Tengah Atas Felt (Terlihat Jelas di Atas Center Mat) */}
          <div className="opacity-[0.07] select-none text-center">
            <div className="font-display text-2xl sm:text-4xl font-extrabold tracking-[0.22em] text-[#f5d07a]">
              REMI 3•4
            </div>
            <div className="text-[9px] sm:text-[11px] font-bold tracking-[0.35em] text-amber-100 mt-0.5">
              NUSANTARA LOUNGE
            </div>
          </div>
        </div>
      </div>

      {/* Garis Indikator Drop Persis (digerakkan murni lewat DOM translate3d) */}
      <div ref={lineRef} style={{ display: 'none' }} className="insertion-line-layer" />

      {/* Kartu Ghost Melayang (ONLY elemen ini yang memakai will-change: transform) */}
      <div
        ref={ghostRef}
        style={{
          display: 'none',
          width: activeDragMeta ? `${activeDragMeta.width}px` : undefined,
          height: activeDragMeta ? `${activeDragMeta.height}px` : undefined,
        }}
        className="ghost-card-layer"
      >
        {activeDragMeta && (
          <PlayingCard
            card={activeDragMeta.card}
            faceDown={activeDragMeta.faceDown}
            cardStyle={cardStyle}
            cardBack={cardBack}
            jumboOverlay={jumboOverlay}
            lowPerfMode={lowPerfMode}
            className="w-full h-full ring-2 ring-amber-400 shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
          />
        )}
      </div>

      {/* Konten Meja Penuh 100dvh */}
      <div className="relative z-10 w-full h-full safe-area-shell flex flex-col justify-between gap-1">
        <FloatingHud />
        <CenterPiles onPilePointerDown={startPointerTracking} />
        <HandArea onCardPointerDown={handleHandCardPointerDown} />
      </div>

      <ChatOverlay />
      <RulesModal />
      <SettingsModal />
      <HistoryModal />
      <InvalidDeclareModal />
      <RoundEndModal />
    </div>
  );
};
