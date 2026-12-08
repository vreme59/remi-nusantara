import { create } from 'zustand';
import {
  ActionAnimationPayload,
  Card,
  CardBackTheme,
  CardStyleMode,
  ChatMessagePayload,
  ClientViewState,
  DEFAULT_ROOM_SETTINGS,
  DEFAULT_RULE_SETTINGS,
  GameRuleSettings,
  PlayerPublicInfo,
  RevealedHandSummary,
  RoomSettings,
  SocialNotifyPayload,
  SocialSyncState,
  TableTheme,
  TurnOwner,
  TurnPhase,
} from '@shared/types';
import {
  canDeclareWithCard,
  createDeck,
  evaluateHandGroups,
  findWinningClosingCard,
  formatCardShort,
  shuffleArray,
  sortHandBySuit,
  validateGroup,
} from '@shared/validator';
import { buildInitialGroups } from '@shared/botAI';
import {
  findBestGroupingAsync,
  runBotDiscardAsync,
  runBotDrawAsync,
} from '../utils/botWorkerClient';
import {
  GuestProfile,
  loadGuestProfile,
  multiplayerClient,
  saveActiveRoomCode,
  saveGuestProfile,
} from '../utils/multiplayerClient';
import { SoundFX } from '../utils/soundFX';
import { Haptics } from '../utils/haptics';
import { MicPermissionState, voiceManager } from '../utils/voiceManager';

export type ModalId =
  | 'rules'
  | 'settings'
  | 'history'
  | 'invalid-declare'
  | 'round-end'
  | 'friends'
  | null;
export type ToastTone = 'emerald' | 'amber' | 'rose' | 'sky';
export type PlayMode = 'lobby' | 'offline' | 'online';

export interface SocialNotificationItem extends SocialNotifyPayload {
  id: string;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface UIPreferences extends GameRuleSettings {
  sound: boolean;
  haptics: boolean;
  lowPerfMode: boolean;
  cardStyle: CardStyleMode;
  cardBack: CardBackTheme;
  tableTheme: TableTheme;
  jumboOverlay: boolean;
}

export interface RoundEndSummary {
  winner: TurnOwner;
  winnerName?: string;
  finishCard: Card;
  playerRoundPts: number;
  botRoundPts: number;
  playerGroups: Card[][];
  botGroups: Card[][];
  onlinePlayers?: PlayerPublicInfo[];
  onlineRevealed?: Record<string, RevealedHandSummary>;
}

export interface InvalidDeclareInfo {
  finishCard: Card;
  reasons: string[];
}

interface PendingDrawPlacement {
  targetGroupIdx?: number;
  insertIdx?: number;
  createNewGroup?: boolean;
}

export interface GameStoreState {
  mode: PlayMode;
  profile: GuestProfile;
  socketConnected: boolean;
  onlineView: ClientViewState | null;

  round: number;
  wins: { player: number; bot: number };
  totalDeadwood: { player: number; bot: number };
  settings: UIPreferences;

  deck: Card[];
  discardPile: Card[];
  playerGroups: Card[][];
  botCards: Card[];

  // STRICT SINGLE SELECTION: string | null, BUKAN array/Set
  selectedCardId: string | null;
  justTakenDiscardId: string | null;
  newlyDrawnCardId: string | null;

  turn: TurnOwner;
  phase: TurnPhase;
  botActionMsg: string;

  activeModal: ModalId;
  invalidDeclareData: InvalidDeclareInfo | null;
  roundEndData: RoundEndSummary | null;
  toasts: ToastItem[];
  chatMessages: ChatMessagePayload[];
  floatingChats: ChatMessagePayload[];
  chatOpen: boolean;
  unreadChatCount: number;
  micEnabled: boolean;
  speakerEnabled: boolean;
  micPermission: MicPermissionState;
  socialState: SocialSyncState | null;
  socialNotifications: SocialNotificationItem[];
  activeDmFriendId: string | null;
  pendingInviteFriendId: string | null;

  // Profile & Mode Navigation
  updateProfile: (partial: Partial<GuestProfile>) => void;
  setSocketConnected: (connected: boolean) => void;
  enterOfflineMode: () => void;
  exitToLobby: () => void;

  // Online Sync & Actions
  syncOnlineState: (view: ClientViewState) => void;
  handleOnlineAnimation: (anim: ActionAnimationPayload) => void;
  createOnlineRoom: (roomSettings: Partial<RoomSettings>) => void;
  joinOnlineRoom: (roomCode: string) => void;
  requestOnlineRematch: () => void;
  takeOverFromAutoBot: () => void;

  // Core Gameplay Actions (berfungsi identik untuk Offline & Online)
  startNewRound: (resetMatch?: boolean) => void;
  tapCard: (cardId: string) => void;
  clearSelection: () => void;
  nudgeSelectedCard: (dir: -1 | 1) => void;
  moveCardToGroupAtIndex: (cardId: string, targetGroupIdx: number, insertIdx?: number | null) => void;
  moveCardToNewGroup: (cardId: string) => void;
  autoSortHand: () => void;

  drawFromDeckToSlot: (targetGroupIdx?: number, insertIdx?: number, createNewGroup?: boolean) => void;
  drawFromDiscardToSlot: (targetGroupIdx?: number, insertIdx?: number, createNewGroup?: boolean) => void;
  discardCard: (cardId: string) => boolean;
  attemptDeclare: (cardId: string | null) => void;

  updateSettings: (partial: Partial<UIPreferences>) => void;
  openModal: (modal: ModalId) => void;
  closeModals: () => void;
  showToast: (message: string, tone?: ToastTone) => void;
  toggleChat: (open?: boolean) => void;
  receiveChatMessage: (msg: ChatMessagePayload) => void;
  sendChatMessage: (text: string) => void;
  toggleMic: () => Promise<void>;
  toggleSpeaker: () => void;
  syncVoiceStateFromManager: (enabled: boolean, perm: MicPermissionState) => void;
  syncSocialState: (state: SocialSyncState) => void;
  pushSocialNotify: (payload: SocialNotifyPayload) => void;
  dismissSocialNotify: (id: string) => void;
  openFriendsModal: (friendId?: string | null) => void;
  setActiveDmFriend: (friendId: string | null) => void;
  sendFriendRequest: (targetId: string, displayName?: string) => void;
  respondFriendRequest: (requesterId: string, accept: boolean) => void;
  removeFriend: (friendId: string) => void;
  sendDirectMessage: (toPlayerId: string, text: string, inviteRoomCode?: string | null) => void;
  inviteFriendToMabar: (friendId: string, friendName?: string) => void;
  acceptMabarInvite: (roomCode: string, notifyId?: string) => void;
}

let botTimers: ReturnType<typeof setTimeout>[] = [];
let toastCounter = 1;
let roundEpoch = 1;
let pendingOnlineDrawSlot: PendingDrawPlacement | null = null;

function clearAllBotTimers(): void {
  botTimers.forEach((t) => clearTimeout(t));
  botTimers = [];
}

function findCardLoc(
  groups: readonly (readonly Card[])[],
  cardId: string
): { groupIdx: number; cardIdx: number; card: Card } | null {
  for (let g = 0; g < groups.length; g++) {
    const idx = groups[g].findIndex((c) => c.id === cardId);
    if (idx !== -1) return { groupIdx: g, cardIdx: idx, card: groups[g][idx] };
  }
  return null;
}

function ensureDeckAvailable(
  deck: Card[],
  discardPile: Card[],
  onReshuffle: () => void
): { deck: Card[]; discardPile: Card[] } {
  if (deck.length === 0 && discardPile.length > 1) {
    const nextDiscard = [...discardPile];
    const top = nextDiscard.pop()!;
    const reshuffled = shuffleArray(nextDiscard);
    onReshuffle();
    return { deck: reshuffled, discardPile: [top] };
  }
  return { deck, discardPile };
}

function detectTouchDeviceDefault(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)')?.matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
  );
}

function loadSavedPreferences(): UIPreferences {
  const defaults: UIPreferences = {
    ...DEFAULT_RULE_SETTINGS,
    sound: true,
    haptics: true,
    lowPerfMode: detectTouchDeviceDefault(),
    cardStyle: 'pro4',
    cardBack: 'batik-blue',
    tableTheme: 'emerald',
    jumboOverlay: false,
  };
  try {
    const rawV2 = localStorage.getItem('remi_nusantara_prefs_v2');
    if (rawV2) {
      return { ...defaults, ...JSON.parse(rawV2), allowMixedSuitSeq: false };
    }
    const rawV1 = localStorage.getItem('remi_nusantara_prefs_v1');
    if (rawV1) {
      const parsed = JSON.parse(rawV1) as Partial<UIPreferences>;
      return { ...defaults, ...parsed, useJokers: true, allowMixedSuitSeq: false };
    }
  } catch {
    // Ignore storage errors
  }
  return defaults;
}

function savePreferences(prefs: UIPreferences): void {
  try {
    localStorage.setItem('remi_nusantara_prefs_v2', JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

/**
 * Menjaga susunan manual grup pemain tetap utuh saat menerima STATE_SYNC dari server.
 */
function reconcileOnlineHandGroups(
  currentGroups: Card[][],
  serverHand: Card[],
  isNewRoundOrEmpty: boolean,
  pendingPlacement: PendingDrawPlacement | null
): { groups: Card[][]; addedCardIds: string[] } {
  if (serverHand.length === 0) {
    return { groups: [], addedCardIds: [] };
  }
  if (isNewRoundOrEmpty || currentGroups.length === 0) {
    return { groups: sortHandBySuit(serverHand), addedCardIds: [] };
  }

  const serverMap = new Map(serverHand.map((c) => [c.id, c]));
  const keptIds = new Set<string>();
  const nextGroups: Card[][] = [];

  for (const grp of currentGroups) {
    const kept: Card[] = [];
    for (const c of grp) {
      const fresh = serverMap.get(c.id);
      if (fresh) {
        kept.push(fresh);
        keptIds.add(c.id);
      }
    }
    if (kept.length > 0) nextGroups.push(kept);
  }

  const addedCards = serverHand.filter((c) => !keptIds.has(c.id));

  // Jika sebelumnya semua kartu berbeda total (ronde baru / reconnect ke room lain)
  if (keptIds.size === 0) {
    return { groups: sortHandBySuit(serverHand), addedCardIds: [] };
  }

  for (const card of addedCards) {
    if (pendingPlacement?.createNewGroup || nextGroups.length === 0) {
      nextGroups.push([card]);
    } else if (
      pendingPlacement?.targetGroupIdx !== undefined &&
      pendingPlacement.targetGroupIdx >= 0 &&
      pendingPlacement.targetGroupIdx < nextGroups.length
    ) {
      const grp = nextGroups[pendingPlacement.targetGroupIdx];
      const pos =
        pendingPlacement.insertIdx !== undefined
          ? Math.max(0, Math.min(pendingPlacement.insertIdx, grp.length))
          : grp.length;
      grp.splice(pos, 0, card);
    } else {
      nextGroups[nextGroups.length - 1].push(card);
    }
  }

  return {
    groups: nextGroups,
    addedCardIds: addedCards.map((c) => c.id),
  };
}

const initialPrefs = loadSavedPreferences();
const initialProfile = loadGuestProfile();
SoundFX.enabled = initialPrefs.sound;
Haptics.enabled = initialPrefs.haptics;

export const useGameStore = create<GameStoreState>((set, get) => {
  function runBotTurn(): void {
    clearAllBotTimers();
    const state = get();
    if (state.mode !== 'offline' || state.phase === 'round_over' || state.turn !== 'bot') return;

    const epochAtStart = roundEpoch;

    if (state.phase === 'discard' && state.botCards.length === 14) {
      set({ botActionMsg: 'Bot menimbang kartu pembuka...' });
      const t = setTimeout(() => {
        void executeBotDiscard(null, epochAtStart);
      }, 680);
      botTimers.push(t);
      return;
    }

    set({ botActionMsg: 'Bot sedang berpikir...' });

    const t1 = setTimeout(async () => {
      const cur = get();
      if (
        cur.mode !== 'offline' ||
        epochAtStart !== roundEpoch ||
        cur.phase !== 'draw' ||
        cur.turn !== 'bot'
      ) {
        return;
      }

      const topDiscard =
        cur.discardPile.length > 0 ? cur.discardPile[cur.discardPile.length - 1] : null;

      const choice = await runBotDrawAsync(cur.botCards, topDiscard, cur.settings);

      const latest = get();
      if (
        latest.mode !== 'offline' ||
        epochAtStart !== roundEpoch ||
        latest.phase !== 'draw' ||
        latest.turn !== 'bot'
      ) {
        return;
      }

      const nextDeck = [...latest.deck];
      let nextDiscard = [...latest.discardPile];
      const nextBotCards = [...latest.botCards];
      let drawnFromDiscard = false;
      let drawnCard: Card | undefined;

      if (choice === 'discard' && nextDiscard.length > 0) {
        drawnCard = nextDiscard.pop()!;
        nextBotCards.push(drawnCard);
        drawnFromDiscard = true;
        SoundFX.draw();
        set({
          deck: nextDeck,
          discardPile: nextDiscard,
          botCards: nextBotCards,
          phase: 'discard',
          botActionMsg: `Bot mengambil ${formatCardShort(drawnCard)} dari Buangan`,
        });
      } else {
        const ensured = ensureDeckAvailable(nextDeck, nextDiscard, () => {
          SoundFX.shuffle();
          get().showToast('Dek sisa habis — tumpukan buangan dikocok ulang!', 'amber');
        });
        if (ensured.deck.length === 0) {
          get().showToast('Dek sisa habis!', 'amber');
          return;
        }
        const deckCopy = [...ensured.deck];
        drawnCard = deckCopy.pop()!;
        nextBotCards.push(drawnCard);
        SoundFX.draw();
        set({
          deck: deckCopy,
          discardPile: ensured.discardPile,
          botCards: nextBotCards,
          phase: 'discard',
          botActionMsg: 'Bot mengambil 1 kartu dari Dek Sisa',
        });
      }

      const takenId = drawnFromDiscard && drawnCard ? drawnCard.id : null;
      const t2 = setTimeout(() => {
        void executeBotDiscard(takenId, epochAtStart);
      }, 650);
      botTimers.push(t2);
    }, 520);

    botTimers.push(t1);
  }

  async function executeBotDiscard(justTakenId: string | null, epochAtStart: number): Promise<void> {
    const cur = get();
    if (
      cur.mode !== 'offline' ||
      epochAtStart !== roundEpoch ||
      cur.phase !== 'discard' ||
      cur.turn !== 'bot'
    ) {
      return;
    }

    const decision = await runBotDiscardAsync(cur.botCards, justTakenId, cur.settings);

    const latest = get();
    if (
      latest.mode !== 'offline' ||
      epochAtStart !== roundEpoch ||
      latest.phase !== 'discard' ||
      latest.turn !== 'bot'
    ) {
      return;
    }

    const nextBotCards = [...latest.botCards];
    const [discarded] = nextBotCards.splice(decision.cardIndex, 1);

    if (decision.canWin) {
      SoundFX.lose();
      Haptics.error();
      set({
        botCards: nextBotCards,
        botActionMsg: `Bot TUTUP & MENANG dengan ${formatCardShort(discarded)}!`,
      });
      await finishOfflineRound('bot', discarded, epochAtStart);
      return;
    }

    const nextDiscard = [...latest.discardPile, discarded];
    const ensured = ensureDeckAvailable(latest.deck, nextDiscard, () => {
      SoundFX.shuffle();
      get().showToast('Dek sisa habis — tumpukan buangan dikocok ulang!', 'amber');
    });

    SoundFX.discard();
    set({
      botCards: nextBotCards,
      deck: ensured.deck,
      discardPile: ensured.discardPile,
      botActionMsg: `Bot membuang ${formatCardShort(discarded)}`,
      turn: 'player',
      phase: 'draw',
      justTakenDiscardId: null,
    });
  }

  async function finishOfflineRound(
    winner: TurnOwner,
    finishCard: Card,
    epochAtStart: number
  ): Promise<void> {
    clearAllBotTimers();
    const cur = get();
    const botBest = await findBestGroupingAsync(cur.botCards, cur.settings);
    if (epochAtStart !== roundEpoch || cur.mode !== 'offline') return;

    const latest = get();
    const playerEval = evaluateHandGroups(latest.playerGroups, latest.settings);
    const botEval = botBest.evaluation;

    const playerRoundPts = winner === 'player' ? 0 : playerEval.deadwoodPoints;
    const botRoundPts = winner === 'bot' ? 0 : botEval.deadwoodPoints;

    set({
      phase: 'round_over',
      selectedCardId: null,
      justTakenDiscardId: null,
      wins: {
        player: latest.wins.player + (winner === 'player' ? 1 : 0),
        bot: latest.wins.bot + (winner === 'bot' ? 1 : 0),
      },
      totalDeadwood: {
        player: latest.totalDeadwood.player + playerRoundPts,
        bot: latest.totalDeadwood.bot + botRoundPts,
      },
      activeModal: 'round-end',
      roundEndData: {
        winner,
        finishCard,
        playerRoundPts,
        botRoundPts,
        playerGroups: latest.playerGroups,
        botGroups: botBest.groups,
      },
    });
  }

  function checkPureFormationFeedback(group: Card[], settings: GameRuleSettings): void {
    const ev = validateGroup(group, settings);
    if (ev.type === 'PURE_4' || ev.type === 'PURE_3') {
      SoundFX.pureChime();
      Haptics.pure();
    } else {
      SoundFX.drop();
      Haptics.snap();
    }
  }

  function insertCardAtTarget(
    groups: Card[][],
    card: Card,
    targetGroupIdx?: number,
    insertIdx?: number,
    createNewGroup?: boolean
  ): { nextGroups: Card[][]; insertedGroupIdx: number } {
    const nextGroups = groups.map((g) => [...g]);
    if (createNewGroup || nextGroups.length === 0) {
      nextGroups.push([card]);
      return { nextGroups, insertedGroupIdx: nextGroups.length - 1 };
    }
    if (targetGroupIdx !== undefined && targetGroupIdx >= 0 && targetGroupIdx < nextGroups.length) {
      const grp = nextGroups[targetGroupIdx];
      const pos =
        insertIdx !== undefined ? Math.max(0, Math.min(insertIdx, grp.length)) : grp.length;
      grp.splice(pos, 0, card);
      return { nextGroups, insertedGroupIdx: targetGroupIdx };
    }
    const lastIdx = nextGroups.length - 1;
    nextGroups[lastIdx].push(card);
    return { nextGroups, insertedGroupIdx: lastIdx };
  }

  return {
    mode: 'lobby',
    profile: initialProfile,
    socketConnected: false,
    onlineView: null,

    round: 1,
    wins: { player: 0, bot: 0 },
    totalDeadwood: { player: 0, bot: 0 },
    settings: initialPrefs,

    deck: [],
    discardPile: [],
    playerGroups: [],
    botCards: [],

    selectedCardId: null,
    justTakenDiscardId: null,
    newlyDrawnCardId: null,

    turn: 'player',
    phase: 'discard',
    botActionMsg: 'Menunggu giliran...',

    activeModal: null,
    invalidDeclareData: null,
    roundEndData: null,
    toasts: [],
    chatMessages: [],
    floatingChats: [],
    chatOpen: false,
    unreadChatCount: 0,
    micEnabled: false,
    speakerEnabled: true,
    micPermission: 'prompt',
    socialState: null,
    socialNotifications: [],
    activeDmFriendId: null,
    pendingInviteFriendId: null,

    updateProfile: (partial) => {
      const next = { ...get().profile, ...partial };
      saveGuestProfile(next);
      set({ profile: next });
      multiplayerClient.helloProfile(next);
    },

    setSocketConnected: (connected) => set({ socketConnected: connected }),

    enterOfflineMode: () => {
      multiplayerClient.leaveRoom();
      voiceManager.cleanup();
      pendingOnlineDrawSlot = null;
      set({
        mode: 'offline',
        onlineView: null,
        chatMessages: [],
        floatingChats: [],
        chatOpen: false,
        unreadChatCount: 0,
        micEnabled: false,
      });
      get().startNewRound(true);
    },

    exitToLobby: () => {
      clearAllBotTimers();
      roundEpoch++;
      pendingOnlineDrawSlot = null;
      if (get().mode === 'online') {
        multiplayerClient.leaveRoom();
      }
      voiceManager.cleanup();
      set({
        mode: 'lobby',
        onlineView: null,
        selectedCardId: null,
        activeModal: null,
        roundEndData: null,
        invalidDeclareData: null,
        chatMessages: [],
        floatingChats: [],
        chatOpen: false,
        unreadChatCount: 0,
        micEnabled: false,
      });
    },

    createOnlineRoom: (roomSettings) => {
      const cur = get();
      void voiceManager.requestPermissionAtGameStart();
      multiplayerClient.createRoom(cur.profile, {
        useJokers: cur.settings.useJokers,
        allowSets: cur.settings.allowSets,
        allowMixedSuitSeq: cur.settings.allowMixedSuitSeq,
        ...roomSettings,
      });
    },

    joinOnlineRoom: (roomCode) => {
      const cur = get();
      void voiceManager.requestPermissionAtGameStart();
      multiplayerClient.joinRoom(roomCode, cur.profile);
    },

    requestOnlineRematch: () => {
      multiplayerClient.requestRematch();
    },

    takeOverFromAutoBot: () => {
      multiplayerClient.takeOverFromAutoBot();
    },

    syncOnlineState: (view) => {
      const cur = get();
      saveActiveRoomCode(view.roomCode);
      void voiceManager.requestPermissionAtGameStart();
      voiceManager.syncRoomPeers(view.myPlayerId, view.players);

      if (cur.pendingInviteFriendId && view.roomCode) {
        const targetId = cur.pendingInviteFriendId;
        set({ pendingInviteFriendId: null });
        multiplayerClient.sendDirectMessage(
          targetId,
          `Ayo mabar bareng di room ${view.roomCode}! 🃏`,
          view.roomCode
        );
        get().showToast(`Undangan mabar room ${view.roomCode} terkirim!`, 'emerald');
      }

      const prevView = cur.onlineView;
      const isNewRoundOrRoom =
        !prevView ||
        prevView.roomCode !== view.roomCode ||
        prevView.roundNumber !== view.roundNumber ||
        (prevView.status === 'lobby' && view.status === 'playing');

      const placement = pendingOnlineDrawSlot;
      pendingOnlineDrawSlot = null;

      const { groups, addedCardIds } = reconcileOnlineHandGroups(
        cur.playerGroups,
        view.myHand,
        isNewRoundOrRoom,
        placement
      );

      if (isNewRoundOrRoom && view.status === 'playing') {
        SoundFX.shuffle();
      }

      const me = view.players.find((p) => p.id === view.myPlayerId);
      const isMyTurn = view.turnPlayerId === view.myPlayerId;
      const nextPhase: TurnPhase =
        view.status === 'round_end' ? 'round_over' : view.phase;

      let nextModal: ModalId = cur.activeModal;
      let nextRoundEnd: RoundEndSummary | null = cur.roundEndData;

      if (view.status === 'round_end' && view.revealedHands && view.finishCard) {
        const winnerPlayer = view.players.find((p) => p.id === view.roundWinnerId);
        const isMeWinner = view.roundWinnerId === view.myPlayerId;
        if (prevView?.status !== 'round_end') {
          if (isMeWinner) {
            SoundFX.win();
            Haptics.win();
          } else {
            SoundFX.lose();
            Haptics.error();
          }
        }
        nextModal = 'round-end';
        nextRoundEnd = {
          winner: isMeWinner ? 'player' : 'bot',
          winnerName: winnerPlayer?.name ?? 'Pemenang',
          finishCard: view.finishCard,
          playerRoundPts: view.revealedHands[view.myPlayerId]?.roundDeadwood ?? 0,
          botRoundPts: 0,
          playerGroups: groups,
          botGroups: [],
          onlinePlayers: view.players,
          onlineRevealed: view.revealedHands,
        };
      } else if (view.status === 'playing' && cur.activeModal === 'round-end') {
        nextModal = null;
        nextRoundEnd = null;
      }

      // Sinkronkan aturan room ke settings lokal agar checklist di tangan 100% sesuai server
      const syncedSettings: UIPreferences = {
        ...cur.settings,
        useJokers: view.settings.useJokers,
        allowSets: view.settings.allowSets,
        allowMixedSuitSeq: view.settings.allowMixedSuitSeq,
      };

      const newlyAddedId = addedCardIds.length === 1 ? addedCardIds[0] : null;
      if (newlyAddedId) {
        const loc = findCardLoc(groups, newlyAddedId);
        if (loc) checkPureFormationFeedback(groups[loc.groupIdx], syncedSettings);
        setTimeout(() => {
          if (get().newlyDrawnCardId === newlyAddedId) {
            set({ newlyDrawnCardId: null });
          }
        }, 550);
      }

      set({
        mode: 'online',
        onlineView: view,
        settings: syncedSettings,
        round: Math.max(1, view.roundNumber),
        wins: {
          player: me?.wins ?? 0,
          bot: 0,
        },
        totalDeadwood: {
          player: me?.totalDeadwood ?? 0,
          bot: 0,
        },
        discardPile: view.discardPile,
        playerGroups: groups,
        justTakenDiscardId: view.justTakenDiscardId,
        newlyDrawnCardId: newlyAddedId ?? cur.newlyDrawnCardId,
        selectedCardId:
          cur.selectedCardId && view.myHand.some((c) => c.id === cur.selectedCardId)
            ? cur.selectedCardId
            : null,
        turn: isMyTurn ? 'player' : 'bot',
        phase: nextPhase,
        botActionMsg: view.lastActionText,
        activeModal: nextModal,
        roundEndData: nextRoundEnd,
      });
    },

    handleOnlineAnimation: (anim) => {
      const cur = get();
      if (anim.type === 'SHUFFLE') {
        SoundFX.shuffle();
        cur.showToast('Dek sisa habis — tumpukan buangan dikocok ulang!', 'amber');
      } else if (anim.type === 'DRAW_DECK' || anim.type === 'DRAW_DISCARD') {
        if (anim.actorId !== cur.onlineView?.myPlayerId) {
          SoundFX.draw();
        }
      } else if (anim.type === 'DISCARD') {
        if (anim.actorId !== cur.onlineView?.myPlayerId) {
          SoundFX.discard();
        }
      }
    },

    startNewRound: (resetMatch = false) => {
      const cur = get();
      if (cur.mode === 'online') {
        multiplayerClient.requestRematch();
        return;
      }

      roundEpoch++;
      clearAllBotTimers();
      const nextRound = resetMatch ? 1 : cur.round + (cur.phase === 'round_over' ? 1 : 0);
      const actualRound = resetMatch ? 1 : nextRound;

      const fullDeck = createDeck(cur.settings.useJokers, 1);
      const playerStarts = actualRound % 2 === 1;
      const playerCards = fullDeck.splice(0, playerStarts ? 14 : 13);
      const botCards = fullDeck.splice(0, playerStarts ? 13 : 14);
      const playerGroups = buildInitialGroups(playerCards);

      SoundFX.shuffle();

      set({
        round: actualRound,
        wins: resetMatch ? { player: 0, bot: 0 } : cur.wins,
        totalDeadwood: resetMatch ? { player: 0, bot: 0 } : cur.totalDeadwood,
        deck: fullDeck,
        discardPile: [],
        playerGroups,
        botCards,
        selectedCardId: null,
        justTakenDiscardId: null,
        newlyDrawnCardId: null,
        turn: playerStarts ? 'player' : 'bot',
        phase: 'discard',
        botActionMsg: playerStarts
          ? 'Anda dapat 14 kartu — buang 1 kartu untuk mulai!'
          : 'Bot mendapat 14 kartu dan memulai ronde...',
        activeModal: null,
        invalidDeclareData: null,
        roundEndData: null,
      });

      get().showToast(
        playerStarts
          ? `Ronde ${actualRound}: Anda jalan duluan (14 kartu). Buang 1 kartu untuk membuka.`
          : `Ronde ${actualRound}: Giliran Bot jalan duluan (14 kartu).`,
        playerStarts ? 'emerald' : 'amber'
      );

      if (!playerStarts) {
        runBotTurn();
      }
    },

    tapCard: (cardId) => {
      const cur = get();
      if (cur.phase === 'round_over') return;
      const nextSel = cur.selectedCardId === cardId ? null : cardId;
      SoundFX.tap();
      Haptics.tap();
      set({ selectedCardId: nextSel });
    },

    clearSelection: () => {
      if (get().selectedCardId !== null) {
        set({ selectedCardId: null });
      }
    },

    nudgeSelectedCard: (dir) => {
      const cur = get();
      if (!cur.selectedCardId || cur.phase === 'round_over') return;
      const loc = findCardLoc(cur.playerGroups, cur.selectedCardId);
      if (!loc) return;

      const groups = cur.playerGroups.map((g) => [...g]);
      const { groupIdx, cardIdx } = loc;
      const group = groups[groupIdx];
      const nextIdx = cardIdx + dir;

      if (nextIdx >= 0 && nextIdx < group.length) {
        [group[cardIdx], group[nextIdx]] = [group[nextIdx], group[cardIdx]];
      } else if (dir === -1 && groupIdx > 0) {
        const [card] = group.splice(cardIdx, 1);
        groups[groupIdx - 1].push(card);
      } else if (dir === 1 && groupIdx < groups.length - 1) {
        const [card] = group.splice(cardIdx, 1);
        groups[groupIdx + 1].unshift(card);
      }

      const cleaned = groups.filter((g) => g.length > 0);
      SoundFX.drop();
      Haptics.snap();
      set({ playerGroups: cleaned });
    },

    moveCardToGroupAtIndex: (cardId, targetGroupIdx, insertIdx = null) => {
      const cur = get();
      const loc = findCardLoc(cur.playerGroups, cardId);
      if (!loc) return;

      const groups = cur.playerGroups.map((g) => [...g]);
      const sourceGroup = groups[loc.groupIdx];
      const targetGroup = groups[targetGroupIdx];
      if (!targetGroup) return;

      const [card] = sourceGroup.splice(loc.cardIdx, 1);
      let finalIdx =
        insertIdx === null || insertIdx === undefined ? targetGroup.length : insertIdx;
      if (
        loc.groupIdx === targetGroupIdx &&
        insertIdx !== null &&
        insertIdx !== undefined &&
        insertIdx > loc.cardIdx
      ) {
        finalIdx = insertIdx - 1;
      }
      finalIdx = Math.max(0, Math.min(finalIdx, targetGroup.length));
      targetGroup.splice(finalIdx, 0, card);

      const cleaned = groups.filter((g) => g.length > 0);
      checkPureFormationFeedback(targetGroup, cur.settings);
      set({ playerGroups: cleaned, selectedCardId: null });
    },

    moveCardToNewGroup: (cardId) => {
      const cur = get();
      const loc = findCardLoc(cur.playerGroups, cardId);
      if (!loc) return;

      if (
        cur.playerGroups[loc.groupIdx].length === 1 &&
        loc.groupIdx === cur.playerGroups.length - 1
      ) {
        set({ selectedCardId: null });
        return;
      }

      const groups = cur.playerGroups.map((g) => [...g]);
      const [card] = groups[loc.groupIdx].splice(loc.cardIdx, 1);
      groups.push([card]);
      const cleaned = groups.filter((g) => g.length > 0);

      SoundFX.drop();
      Haptics.snap();
      set({ playerGroups: cleaned, selectedCardId: null });
    },

    autoSortHand: () => {
      const cur = get();
      const all = cur.playerGroups.flat();
      const groups = sortHandBySuit(all);
      SoundFX.sort();
      Haptics.snap();
      set({ playerGroups: groups, selectedCardId: null });
      get().showToast('Kartu diurutkan berdasarkan gambar/simbol yang sama.', 'sky');
    },

    drawFromDeckToSlot: (targetGroupIdx, insertIdx, createNewGroup) => {
      const cur = get();
      if (cur.turn !== 'player' || cur.phase !== 'draw') {
        if (cur.turn === 'player' && cur.phase === 'discard') {
          get().showToast('Kartu di tangan sudah 14! Buang 1 kartu terlebih dahulu.', 'amber');
        }
        return;
      }

      if (cur.mode === 'online') {
        pendingOnlineDrawSlot = { targetGroupIdx, insertIdx, createNewGroup };
        SoundFX.draw();
        multiplayerClient.drawFromDeck();
        return;
      }

      const ensured = ensureDeckAvailable(cur.deck, cur.discardPile, () => {
        SoundFX.shuffle();
        get().showToast('Dek sisa habis — tumpukan buangan dikocok ulang!', 'amber');
      });

      if (ensured.deck.length === 0) {
        get().showToast('Tidak ada kartu tersisa di dek!', 'rose');
        return;
      }

      const nextDeck = [...ensured.deck];
      const card = nextDeck.pop()!;
      const { nextGroups, insertedGroupIdx } = insertCardAtTarget(
        cur.playerGroups,
        card,
        targetGroupIdx,
        insertIdx,
        createNewGroup
      );

      SoundFX.draw();
      checkPureFormationFeedback(nextGroups[insertedGroupIdx], cur.settings);

      set({
        deck: nextDeck,
        discardPile: ensured.discardPile,
        playerGroups: nextGroups,
        justTakenDiscardId: null,
        newlyDrawnCardId: card.id,
        selectedCardId: null,
        phase: 'discard',
      });

      get().showToast(`Mengambil ${formatCardShort(card)} dari Dek Sisa`, 'sky');
      setTimeout(() => {
        if (get().newlyDrawnCardId === card.id) {
          set({ newlyDrawnCardId: null });
        }
      }, 550);
    },

    drawFromDiscardToSlot: (targetGroupIdx, insertIdx, createNewGroup) => {
      const cur = get();
      if (cur.turn !== 'player' || cur.phase !== 'draw') {
        if (cur.turn === 'player' && cur.phase === 'discard') {
          get().showToast('Kartu di tangan sudah 14! Pilih 1 kartu untuk dibuang.', 'amber');
        }
        return;
      }
      if (cur.discardPile.length === 0) return;

      if (cur.mode === 'online') {
        pendingOnlineDrawSlot = { targetGroupIdx, insertIdx, createNewGroup };
        SoundFX.draw();
        multiplayerClient.drawFromDiscard();
        return;
      }

      const nextDiscard = [...cur.discardPile];
      const card = nextDiscard.pop()!;
      const { nextGroups, insertedGroupIdx } = insertCardAtTarget(
        cur.playerGroups,
        card,
        targetGroupIdx,
        insertIdx,
        createNewGroup
      );

      SoundFX.draw();
      checkPureFormationFeedback(nextGroups[insertedGroupIdx], cur.settings);

      set({
        discardPile: nextDiscard,
        playerGroups: nextGroups,
        justTakenDiscardId: card.id,
        newlyDrawnCardId: card.id,
        selectedCardId: null,
        phase: 'discard',
      });

      get().showToast(`Mengambil ${formatCardShort(card)} dari Buangan`, 'emerald');
      setTimeout(() => {
        if (get().newlyDrawnCardId === card.id) {
          set({ newlyDrawnCardId: null });
        }
      }, 550);
    },

    discardCard: (cardId) => {
      const cur = get();
      if (cur.turn !== 'player' || cur.phase !== 'discard') {
        get().showToast('Ambil 1 kartu terlebih dahulu sebelum membuang!', 'amber');
        return false;
      }
      if (!cardId) return false;

      const loc = findCardLoc(cur.playerGroups, cardId);
      if (!loc) return false;

      // 1) Kartu cabutan (Buangan) yang tidak sengaja terambil boleh dikembalikan ke Buangan (kembali ke fase ambil)
      if (cur.justTakenDiscardId && cardId === cur.justTakenDiscardId) {
        if (cur.mode === 'online') {
          SoundFX.discard();
          Haptics.discard();
          multiplayerClient.discardCard(cardId);
          set({ selectedCardId: null });
          return true;
        }

        const groups = cur.playerGroups.map((g) => [...g]);
        const [returned] = groups[loc.groupIdx].splice(loc.cardIdx, 1);
        const cleaned = groups.filter((g) => g.length > 0);
        SoundFX.discard();
        Haptics.discard();

        set({
          playerGroups: cleaned,
          discardPile: [...cur.discardPile, returned],
          selectedCardId: null,
          justTakenDiscardId: null,
          phase: 'draw',
        });
        get().showToast(
          `${formatCardShort(returned)} dikembalikan ke Buangan — silakan ambil dari Dek Sisa.`,
          'sky'
        );
        return true;
      }

      // 2) Jika susunan sudah lengkap 4+3+3+3 + As/Joker penutup -> OTOMATIS MENANG meski pemain membuang!
      const directWin = canDeclareWithCard(cur.playerGroups, cardId, cur.settings);
      if (directWin.canDeclare) {
        get().attemptDeclare(cardId);
        return true;
      }
      const autoCloser = findWinningClosingCard(cur.playerGroups, cur.settings);
      if (autoCloser) {
        get().attemptDeclare(autoCloser.id);
        return true;
      }

      // 3) Kartu Joker DILARANG dibuang ke tumpukan Buangan (hanya untuk susunan atau Tutup Menang)
      if (loc.card.isJoker) {
        SoundFX.error();
        Haptics.error();
        get().showToast('Ditolak: Kartu Joker tidak boleh dibuang ke Buangan!', 'rose');
        return false;
      }

      if (cur.mode === 'online') {
        SoundFX.discard();
        Haptics.discard();
        multiplayerClient.discardCard(cardId);
        set({ selectedCardId: null });
        return true;
      }

      const groups = cur.playerGroups.map((g) => [...g]);
      const [removed] = groups[loc.groupIdx].splice(loc.cardIdx, 1);
      const cleaned = groups.filter((g) => g.length > 0);

      const nextDiscard = [...cur.discardPile, removed];
      const ensured = ensureDeckAvailable(cur.deck, nextDiscard, () => {
        SoundFX.shuffle();
        get().showToast('Dek sisa habis — tumpukan buangan dikocok ulang!', 'amber');
      });

      SoundFX.discard();
      Haptics.discard();

      set({
        playerGroups: cleaned,
        deck: ensured.deck,
        discardPile: ensured.discardPile,
        selectedCardId: null,
        justTakenDiscardId: null,
        turn: 'bot',
        phase: 'draw',
      });

      runBotTurn();
      return true;
    },

    attemptDeclare: (cardId) => {
      const cur = get();
      if (cur.turn !== 'player' || cur.phase !== 'discard') {
        get().showToast(
          'Tutup & Menang hanya bisa dilakukan saat memegang 14 kartu (fase buang).',
          'amber'
        );
        return;
      }
      const resolvedCardId = cardId ?? findWinningClosingCard(cur.playerGroups, cur.settings)?.id ?? null;
      if (!resolvedCardId) {
        get().showToast('Pilih atau geser 1 kartu penutup (As/Joker) ke Slot Tutup!', 'amber');
        return;
      }

      const loc = findCardLoc(cur.playerGroups, resolvedCardId);
      if (!loc) return;

      const declareRes = canDeclareWithCard(cur.playerGroups, resolvedCardId, cur.settings);

      if (!declareRes.canDeclare) {
        SoundFX.error();
        Haptics.error();
        set({
          activeModal: 'invalid-declare',
          invalidDeclareData: {
            finishCard: loc.card,
            reasons: declareRes.reasons,
          },
        });
        return;
      }

      if (cur.mode === 'online') {
        const sendGroups =
          declareRes.resolvedGroups ??
          cur.playerGroups
            .map((g) => g.filter((c) => c.id !== resolvedCardId))
            .filter((g) => g.length > 0);
        const groupIds = sendGroups.map((g) => g.map((c) => c.id)).filter((g) => g.length > 0);
        multiplayerClient.declareWin(resolvedCardId, groupIds);
        return;
      }

      const groups = cur.playerGroups.map((g) => [...g]);
      const [finishCard] = groups[loc.groupIdx].splice(loc.cardIdx, 1);
      const cleaned = declareRes.resolvedGroups ?? groups.filter((g) => g.length > 0);

      SoundFX.win();
      Haptics.win();

      set({
        playerGroups: cleaned,
        selectedCardId: null,
        justTakenDiscardId: null,
      });
      void finishOfflineRound('player', finishCard, roundEpoch);
    },

    updateSettings: (partial) => {
      const cur = get();
      const next = { ...cur.settings, ...partial };
      SoundFX.enabled = next.sound;
      Haptics.enabled = next.haptics;
      savePreferences(next);

      if (
        cur.mode === 'offline' &&
        partial.useJokers !== undefined &&
        partial.useJokers !== cur.settings.useJokers
      ) {
        get().showToast(
          partial.useJokers
            ? '2 Kartu Joker Badut diaktifkan (berlaku mulai ronde baru).'
            : 'Dek kembali ke 52 kartu standar (berlaku mulai ronde baru).',
          'sky'
        );
      }
      set({ settings: next });
    },

    openModal: (modal) => set({ activeModal: modal }),
    closeModals: () => set({ activeModal: null }),

    showToast: (message, tone = 'amber') => {
      const id = toastCounter++;
      set((state) => ({
        toasts: [...state.toasts.slice(-1), { id, message, tone }],
      }));
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, 2400);
    },

    toggleChat: (open) => {
      set((state) => {
        const nextOpen = open !== undefined ? open : !state.chatOpen;
        return {
          chatOpen: nextOpen,
          unreadChatCount: nextOpen ? 0 : state.unreadChatCount,
        };
      });
    },

    receiveChatMessage: (msg) => {
      const cur = get();
      if (cur.mode === 'offline' && msg.senderId !== cur.profile.sessionToken) {
        SoundFX.tap();
      } else if (cur.mode === 'online' && msg.senderId !== cur.onlineView?.myPlayerId) {
        SoundFX.tap();
      }
      set((state) => ({
        chatMessages: [...state.chatMessages.slice(-39), msg],
        floatingChats: [...state.floatingChats.slice(-2), msg],
        unreadChatCount: state.chatOpen ? 0 : state.unreadChatCount + 1,
      }));
      setTimeout(() => {
        set((state) => ({
          floatingChats: state.floatingChats.filter((c) => c.id !== msg.id),
        }));
      }, 5000);
    },

    sendChatMessage: (text) => {
      const cleaned = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
      if (!cleaned) return;
      const cur = get();
      if (cur.mode === 'online') {
        multiplayerClient.sendChat(cleaned);
        return;
      }
      if (cur.mode === 'offline') {
        const myMsg: ChatMessagePayload = {
          id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: cur.profile.sessionToken,
          senderName: cur.profile.name || 'Anda',
          senderAvatar: cur.profile.avatarId || '😎',
          text: cleaned,
          createdAt: Date.now(),
        };
        cur.receiveChatMessage(myMsg);

        const botReplies = [
          'Santai dulu, aku lagi atur 4 Dasar Murni! 🤖',
          'Hati-hati buang kartu ya, lagi kuincar nih 👀',
          'As atau Joker masih aman di dek? 🔥',
          'Gaskeun ronde ini! 💪',
        ];
        const reply = botReplies[Math.floor(Math.random() * botReplies.length)];
        setTimeout(() => {
          if (get().mode !== 'offline') return;
          get().receiveChatMessage({
            id: `chat-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            senderId: 'bot',
            senderName: 'Bot Remi AI',
            senderAvatar: '🤖',
            text: reply,
            createdAt: Date.now(),
            isBot: true,
          });
        }, 700);
      }
    },

    toggleMic: async () => {
      const cur = get();
      if (cur.mode !== 'online') return;
      const next = !cur.micEnabled;
      const res = await voiceManager.setMicEnabled(next);
      if (!res.ok && res.reason) {
        get().showToast(res.reason, 'amber');
      } else {
        get().showToast(
          next ? '🎤 Mic menyala — suara Anda terdengar di room' : '🔇 Mic dimatikan',
          next ? 'emerald' : 'sky'
        );
      }
    },

    toggleSpeaker: () => {
      const next = !get().speakerEnabled;
      voiceManager.setSpeakerEnabled(next);
      set({ speakerEnabled: next });
      get().showToast(
        next ? '🔊 Speaker suara teman dinyalakan' : '🔇 Speaker suara teman dibisukan',
        next ? 'emerald' : 'amber'
      );
    },

    syncVoiceStateFromManager: (enabled, perm) => {
      set({ micEnabled: enabled, micPermission: perm });
    },

    syncSocialState: (socialState) => {
      set({ socialState });
    },

    pushSocialNotify: (payload) => {
      const id = `sn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (payload.kind === 'MABAR_INVITE' || payload.kind === 'FRIEND_REQUEST') {
        SoundFX.pureChime();
      } else {
        SoundFX.tap();
      }
      set((state) => ({
        socialNotifications: [...state.socialNotifications.slice(-2), { ...payload, id }],
      }));
      setTimeout(() => {
        set((state) => ({
          socialNotifications: state.socialNotifications.filter((n) => n.id !== id),
        }));
      }, 9500);
    },

    dismissSocialNotify: (id) => {
      set((state) => ({
        socialNotifications: state.socialNotifications.filter((n) => n.id !== id),
      }));
    },

    openFriendsModal: (friendId) => {
      if (friendId) {
        multiplayerClient.markDmRead(friendId);
        set({ activeModal: 'friends', activeDmFriendId: friendId });
      } else {
        set({ activeModal: 'friends' });
      }
    },

    setActiveDmFriend: (friendId) => {
      if (friendId) multiplayerClient.markDmRead(friendId);
      set({ activeDmFriendId: friendId });
    },

    sendFriendRequest: (targetId, displayName) => {
      multiplayerClient.sendFriendRequest(targetId);
      get().showToast(
        displayName
          ? `Permintaan berteman dikirim ke ${displayName}`
          : 'Permintaan berteman dikirim!',
        'sky'
      );
    },

    respondFriendRequest: (requesterId, accept) => {
      multiplayerClient.respondFriendRequest(requesterId, accept);
      get().showToast(
        accept ? 'Permintaan berteman diterima!' : 'Permintaan berteman ditolak.',
        accept ? 'emerald' : 'amber'
      );
    },

    removeFriend: (friendId) => {
      const cur = get();
      multiplayerClient.removeFriend(friendId);
      if (cur.activeDmFriendId === friendId) {
        set({ activeDmFriendId: null });
      }
      get().showToast('Teman dihapus dari daftar.', 'amber');
    },

    sendDirectMessage: (toPlayerId, text, inviteRoomCode) => {
      multiplayerClient.sendDirectMessage(toPlayerId, text, inviteRoomCode);
    },

    inviteFriendToMabar: (friendId, friendName) => {
      const cur = get();
      if (cur.mode === 'online' && cur.onlineView?.roomCode) {
        const code = cur.onlineView.roomCode;
        multiplayerClient.sendDirectMessage(
          friendId,
          `Ayo mabar bareng di room ${code}! 🃏`,
          code
        );
        get().showToast(
          `Undangan mabar room ${code} dikirim ke ${friendName || 'teman'}!`,
          'emerald'
        );
        return;
      }
      // Jika belum berada di dalam room: buatkan room dulu lalu otomatis kirim undangan!
      set({ pendingInviteFriendId: friendId, activeModal: null });
      cur.createOnlineRoom({ ...DEFAULT_ROOM_SETTINGS });
      get().showToast(`Membuat room & mengirim undangan ke ${friendName || 'teman'}...`, 'sky');
    },

    acceptMabarInvite: (roomCode, notifyId) => {
      if (notifyId) {
        get().dismissSocialNotify(notifyId);
      }
      set({ activeModal: null });
      get().joinOnlineRoom(roomCode);
    },
  };
});
