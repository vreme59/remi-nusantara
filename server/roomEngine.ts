import {
  ActionAnimationPayload,
  Card,
  ChatMessagePayload,
  ClientViewState,
  DEFAULT_ROOM_SETTINGS,
  ErrorToastPayload,
  PlayerPublicInfo,
  RevealedHandSummary,
  RoomSettings,
  VoiceSignalPayload,
} from '../shared/types.js';
import {
  canDeclareWithCard,
  createDeck,
  findBestGrouping,
  findWinningClosingCard,
  formatCardShort,
  shuffleArray,
} from '../shared/validator.js';
import { decideBotDiscard, decideBotDraw } from '../shared/botAI.js';

const ROOM_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const BOT_PROFILES = [
  { name: 'Bang Jago (Bot)', avatarId: '🐯' },
  { name: 'Teh Sari (Bot)', avatarId: '🦊' },
  { name: 'Mas Budi (Bot)', avatarId: '🦅' },
];

export interface ServerPlayer {
  id: string; // sessionToken atau bot id
  socketId: string | null;
  name: string;
  avatarId: string;
  seatIndex: number;
  isHost: boolean;
  isBot: boolean;
  isConnected: boolean;
  isAutoBot: boolean;
  isMicOn: boolean;
  consecutiveTimeouts: number;
  wins: number;
  totalDeadwood: number;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

export interface RoomInstance {
  roomCode: string;
  status: 'lobby' | 'playing' | 'round_end';
  roundNumber: number;
  settings: RoomSettings;
  players: ServerPlayer[];
  deck: Card[];
  discardPile: Card[];
  hands: Map<string, Card[]>;
  turnPlayerId: string;
  phase: 'draw' | 'discard';
  turnEndsAt: number;
  justTakenDiscardId: string | null;
  lastActionText: string;
  rematchVotes: Set<string>;
  roundWinnerId?: string;
  finishCard?: Card;
  revealedHands?: Record<string, RevealedHandSummary>;
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimers: ReturnType<typeof setTimeout>[];
  emptyCleanupTimer: ReturnType<typeof setTimeout> | null;
}

export interface RoomCallbacks {
  onStateSync: (roomCode: string, socketId: string, state: ClientViewState) => void;
  onBroadcastAnimation: (roomCode: string, payload: ActionAnimationPayload) => void;
  onErrorToast: (socketId: string, err: ErrorToastPayload) => void;
  onBroadcastChat?: (roomCode: string, msg: ChatMessagePayload) => void;
  onRelayVoiceSignal?: (targetSocketId: string, payload: VoiceSignalPayload) => void;
  onCoPlayersMet?: (humanPlayerIds: string[]) => void;
  onRoomMembershipChanged?: (humanPlayerIds: string[]) => void;
}

export function generateRoomCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return `R${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
}

export class RoomManager {
  private rooms = new Map<string, RoomInstance>();
  private socketToPlayer = new Map<string, { roomCode: string; playerId: string }>();
  private callbacks: RoomCallbacks;
  private botTurnDelayMs: number;
  private reconnectGraceMs: number;

  constructor(
    callbacks: RoomCallbacks,
    opts?: { botTurnDelayMs?: number; reconnectGraceMs?: number }
  ) {
    this.callbacks = callbacks;
    this.botTurnDelayMs = opts?.botTurnDelayMs ?? 650;
    this.reconnectGraceMs = opts?.reconnectGraceMs ?? 60_000;
  }

  public getRoom(roomCode: string): RoomInstance | undefined {
    return this.rooms.get(roomCode.trim().toUpperCase());
  }

  public getUserRoomCode(playerId: string): string | null {
    for (const room of this.rooms.values()) {
      if (room.players.some((p) => p.id === playerId && !p.isBot)) {
        return room.roomCode;
      }
    }
    return null;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  private clearTimers(room: RoomInstance): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
    room.botTimers.forEach((t) => clearTimeout(t));
    room.botTimers = [];
  }

  private syncAllPlayers(room: RoomInstance): void {
    for (const p of room.players) {
      if (!p.isBot && p.socketId && p.isConnected) {
        this.callbacks.onStateSync(room.roomCode, p.socketId, this.buildClientView(room, p.id));
      }
    }
  }

  public buildClientView(room: RoomInstance, viewerPlayerId: string): ClientViewState {
    const publicPlayers: PlayerPublicInfo[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      seatIndex: p.seatIndex,
      isHost: p.isHost,
      isBot: p.isBot,
      isConnected: p.isConnected,
      isAutoBot: p.isAutoBot,
      isMicOn: p.isMicOn,
      cardCount: room.hands.get(p.id)?.length ?? 0,
      wins: p.wins,
      totalDeadwood: p.totalDeadwood,
    }));

    return {
      roomCode: room.roomCode,
      status: room.status,
      roundNumber: room.roundNumber,
      settings: { ...room.settings },
      turnPlayerId: room.turnPlayerId,
      phase: room.phase,
      turnEndsAt: room.turnEndsAt,
      deckCount: room.deck.length,
      discardPile: [...room.discardPile],
      myPlayerId: viewerPlayerId,
      myHand: [...(room.hands.get(viewerPlayerId) ?? [])],
      justTakenDiscardId:
        room.turnPlayerId === viewerPlayerId ? room.justTakenDiscardId : null,
      lastActionText: room.lastActionText,
      players: publicPlayers,
      rematchVotes: Array.from(room.rematchVotes),
      roundWinnerId: room.roundWinnerId,
      finishCard: room.finishCard,
      revealedHands: room.status === 'round_end' ? room.revealedHands : undefined,
    };
  }

  public createRoom(params: {
    socketId: string;
    sessionToken: string;
    name: string;
    avatarId: string;
    settings?: Partial<RoomSettings>;
  }): RoomInstance {
    this.leaveCurrentRoom(params.socketId, true);

    const code = generateRoomCode(new Set(this.rooms.keys()));
    const settings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      ...params.settings,
      allowMixedSuitSeq: false,
    };

    const hostPlayer: ServerPlayer = {
      id: params.sessionToken,
      socketId: params.socketId,
      name: params.name.trim().slice(0, 18) || 'Pemain 1',
      avatarId: params.avatarId || '😎',
      seatIndex: 0,
      isHost: true,
      isBot: false,
      isConnected: true,
      isAutoBot: false,
      isMicOn: false,
      consecutiveTimeouts: 0,
      wins: 0,
      totalDeadwood: 0,
      disconnectTimer: null,
    };

    const room: RoomInstance = {
      roomCode: code,
      status: 'lobby',
      roundNumber: 0,
      settings,
      players: [hostPlayer],
      deck: [],
      discardPile: [],
      hands: new Map(),
      turnPlayerId: '',
      phase: 'draw',
      turnEndsAt: 0,
      justTakenDiscardId: null,
      lastActionText: `${hostPlayer.name} membuat room ${code}`,
      rematchVotes: new Set(),
      turnTimer: null,
      botTimers: [],
      emptyCleanupTimer: null,
    };

    this.rooms.set(code, room);
    this.socketToPlayer.set(params.socketId, { roomCode: code, playerId: hostPlayer.id });
    this.syncAllPlayers(room);
    return room;
  }

  public joinRoom(params: {
    roomCode: string;
    socketId: string;
    sessionToken: string;
    name: string;
    avatarId: string;
  }): boolean {
    const code = params.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.callbacks.onErrorToast(params.socketId, {
        code: 'ROOM_NOT_FOUND',
        message: `Room "${code}" tidak ditemukan atau sudah berakhir.`,
      });
      return false;
    }

    if (room.emptyCleanupTimer) {
      clearTimeout(room.emptyCleanupTimer);
      room.emptyCleanupTimer = null;
    }

    // Cek Auto-Reconnect berdasarkan sessionToken
    const existing = room.players.find((p) => p.id === params.sessionToken && !p.isBot);
    if (existing) {
      if (existing.disconnectTimer) {
        clearTimeout(existing.disconnectTimer);
        existing.disconnectTimer = null;
      }
      // Bersihkan mapping socket lama bila ada
      if (existing.socketId && existing.socketId !== params.socketId) {
        this.socketToPlayer.delete(existing.socketId);
      }
      existing.socketId = params.socketId;
      existing.isConnected = true;
      existing.name = params.name.trim().slice(0, 18) || existing.name;
      existing.avatarId = params.avatarId || existing.avatarId;
      this.socketToPlayer.set(params.socketId, { roomCode: code, playerId: existing.id });
      room.lastActionText = `${existing.name} tersambung kembali!`;
      this.syncAllPlayers(room);
      return true;
    }

    if (room.status !== 'lobby') {
      this.callbacks.onErrorToast(params.socketId, {
        code: 'GAME_IN_PROGRESS',
        message: 'Permainan di room ini sudah berjalan.',
      });
      return false;
    }

    if (room.players.length >= room.settings.maxPlayers) {
      this.callbacks.onErrorToast(params.socketId, {
        code: 'ROOM_FULL',
        message: `Room ${code} sudah penuh (${room.settings.maxPlayers} pemain).`,
      });
      return false;
    }

    this.leaveCurrentRoom(params.socketId, true);

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const player: ServerPlayer = {
      id: params.sessionToken,
      socketId: params.socketId,
      name: params.name.trim().slice(0, 18) || `Pemain ${seatIndex + 1}`,
      avatarId: params.avatarId || '🦊',
      seatIndex,
      isHost: false,
      isBot: false,
      isConnected: true,
      isAutoBot: false,
      isMicOn: false,
      consecutiveTimeouts: 0,
      wins: 0,
      totalDeadwood: 0,
      disconnectTimer: null,
    };

    room.players.push(player);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    this.socketToPlayer.set(params.socketId, { roomCode: code, playerId: player.id });
    room.lastActionText = `${player.name} bergabung ke room`;
    this.syncAllPlayers(room);

    const humanIds = room.players.filter((p) => !p.isBot).map((p) => p.id);
    this.callbacks.onCoPlayersMet?.(humanIds);
    this.callbacks.onRoomMembershipChanged?.(humanIds);
    return true;
  }

  public updateSettings(socketId: string, partial: Partial<RoomSettings>): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (!player.isHost || room.status !== 'lobby') {
      this.callbacks.onErrorToast(socketId, {
        code: 'FORBIDDEN',
        message: 'Hanya Host yang bisa mengubah pengaturan di lobby.',
      });
      return;
    }

    const nextMax = partial.maxPlayers ?? room.settings.maxPlayers;
    if (nextMax < room.players.length) {
      this.callbacks.onErrorToast(socketId, {
        code: 'TOO_MANY_PLAYERS',
        message: `Sudah ada ${room.players.length} pemain di room; kurangi Bot dulu.`,
      });
      return;
    }

    room.settings = { ...room.settings, ...partial, allowMixedSuitSeq: false };
    this.syncAllPlayers(room);
  }

  public addBot(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (!player.isHost || room.status !== 'lobby') return;
    if (room.players.length >= room.settings.maxPlayers) {
      this.callbacks.onErrorToast(socketId, {
        code: 'ROOM_FULL',
        message: 'Semua kursi sudah terisi.',
      });
      return;
    }

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const botCount = room.players.filter((p) => p.isBot).length;
    const profile = BOT_PROFILES[botCount % BOT_PROFILES.length];

    const botPlayer: ServerPlayer = {
      id: `bot-${room.roomCode}-${Date.now()}-${seatIndex}`,
      socketId: null,
      name: profile.name,
      avatarId: profile.avatarId,
      seatIndex,
      isHost: false,
      isBot: true,
      isConnected: true,
      isAutoBot: false,
      isMicOn: false,
      consecutiveTimeouts: 0,
      wins: 0,
      totalDeadwood: 0,
      disconnectTimer: null,
    };

    room.players.push(botPlayer);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    room.lastActionText = `${botPlayer.name} masuk ke kursi ${seatIndex + 1}`;
    this.syncAllPlayers(room);
  }

  public removeBot(socketId: string, botId?: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (!player.isHost || room.status !== 'lobby') return;

    const idx = botId
      ? room.players.findIndex((p) => p.id === botId && p.isBot)
      : [...room.players].reverse().findIndex((p) => p.isBot);

    if (idx === -1) return;
    const actualIdx = botId ? idx : room.players.length - 1 - idx;
    const [removed] = room.players.splice(actualIdx, 1);
    room.lastActionText = `${removed.name} dikeluarkan dari room`;
    this.syncAllPlayers(room);
  }

  public startGame(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (!player.isHost) {
      this.callbacks.onErrorToast(socketId, {
        code: 'FORBIDDEN',
        message: 'Hanya Host yang dapat memulai permainan.',
      });
      return;
    }
    if (room.players.length < 2) {
      this.callbacks.onErrorToast(socketId, {
        code: 'NEED_PLAYERS',
        message: 'Minimal 2 pemain (atau tambah Bot) untuk memulai!',
      });
      return;
    }
    if (room.status === 'playing') return;

    const humanIds = room.players.filter((p) => !p.isBot).map((p) => p.id);
    this.callbacks.onCoPlayersMet?.(humanIds);

    this.startRound(room, true);
  }

  private startRound(room: RoomInstance, isFirstFromLobby = false): void {
    this.clearTimers(room);

    room.roundNumber = isFirstFromLobby ? 1 : room.roundNumber + 1;
    room.status = 'playing';
    room.discardPile = [];
    room.justTakenDiscardId = null;
    room.rematchVotes.clear();
    room.roundWinnerId = undefined;
    room.finishCard = undefined;
    room.revealedHands = undefined;

    // 2 pemain = 1 dek (52/54), 3-4 pemain = 2 dek (104/108)
    const numDecks: 1 | 2 = room.players.length <= 2 ? 1 : 2;
    const fullDeck = createDeck(room.settings.useJokers, numDecks);

    const starterIdx = (room.roundNumber - 1) % room.players.length;
    const starterPlayer = room.players[starterIdx];

    room.hands.clear();
    room.players.forEach((p, idx) => {
      const count = idx === starterIdx ? 14 : 13;
      room.hands.set(p.id, fullDeck.splice(0, count));
      p.consecutiveTimeouts = 0;
    });

    room.deck = fullDeck;
    room.turnPlayerId = starterPlayer.id;
    room.phase = 'discard';
    room.lastActionText = `Ronde ${room.roundNumber}: ${starterPlayer.name} mulai duluan (14 kartu)`;

    this.scheduleTurn(room);
    this.syncAllPlayers(room);
  }

  private scheduleTurn(room: RoomInstance): void {
    this.clearTimers(room);
    if (room.status !== 'playing') return;

    const activePlayer = room.players.find((p) => p.id === room.turnPlayerId);
    if (!activePlayer) return;

    if (activePlayer.isBot || activePlayer.isAutoBot) {
      room.turnEndsAt = Date.now() + 5000;
      const t = setTimeout(() => this.runServerBotTurn(room), this.botTurnDelayMs);
      room.botTimers.push(t);
      return;
    }

    const durationMs = Math.max(10, room.settings.turnDurationSec) * 1000;
    room.turnEndsAt = Date.now() + durationMs;
    room.turnTimer = setTimeout(() => {
      this.handleTurnTimeout(room, activePlayer.id);
    }, durationMs);
  }

  private handleTurnTimeout(room: RoomInstance, expectedPlayerId: string): void {
    if (room.status !== 'playing' || room.turnPlayerId !== expectedPlayerId) return;
    const player = room.players.find((p) => p.id === expectedPlayerId);
    if (!player) return;

    player.consecutiveTimeouts += 1;
    if (player.consecutiveTimeouts >= 2) {
      player.isAutoBot = true;
    }

    if (room.phase === 'draw') {
      this.ensureDeckAvailable(room);
      const hand = room.hands.get(player.id);
      if (hand && room.deck.length > 0) {
        const card = room.deck.pop()!;
        hand.push(card);
        room.justTakenDiscardId = null;
        room.phase = 'discard';
      }
    }

    // Auto-discard aman (hormati anti-stall & tidak membuang penutup sembarangan)
    const hand = room.hands.get(player.id);
    if (hand && hand.length > 0) {
      const decision = decideBotDiscard(hand, room.justTakenDiscardId, room.settings);
      const [discarded] = hand.splice(decision.cardIndex, 1);
      room.discardPile.push(discarded);
      this.ensureDeckAvailable(room);
      room.lastActionText = `⏱ Waktu habis! Auto-Assist membuang ${formatCardShort(discarded)} untuk ${player.name}`;
      this.callbacks.onBroadcastAnimation(room.roomCode, {
        type: 'DISCARD',
        actorId: player.id,
        card: discarded,
      });
      this.advanceTurn(room);
    }
  }

  private runServerBotTurn(room: RoomInstance): void {
    if (room.status !== 'playing') return;
    const bot = room.players.find((p) => p.id === room.turnPlayerId);
    if (!bot || (!bot.isBot && !bot.isAutoBot)) return;

    const hand = room.hands.get(bot.id);
    if (!hand) return;

    if (room.phase === 'discard' && hand.length === 14) {
      const t = setTimeout(() => this.executeServerBotDiscard(room, bot, null), this.botTurnDelayMs);
      room.botTimers.push(t);
      return;
    }

    const topDiscard =
      room.discardPile.length > 0 ? room.discardPile[room.discardPile.length - 1] : null;
    const choice = decideBotDraw(hand, topDiscard, room.settings);
    let drawnFromDiscard = false;
    let drawnCard: Card | undefined;

    if (choice === 'discard' && room.discardPile.length > 0) {
      drawnCard = room.discardPile.pop()!;
      hand.push(drawnCard);
      drawnFromDiscard = true;
      room.lastActionText = `${bot.name} mengambil ${formatCardShort(drawnCard)} dari Buangan`;
      this.callbacks.onBroadcastAnimation(room.roomCode, {
        type: 'DRAW_DISCARD',
        actorId: bot.id,
        card: drawnCard,
      });
    } else {
      this.ensureDeckAvailable(room);
      if (room.deck.length === 0) return;
      drawnCard = room.deck.pop()!;
      hand.push(drawnCard);
      room.lastActionText = `${bot.name} mengambil kartu dari Dek Sisa`;
      this.callbacks.onBroadcastAnimation(room.roomCode, {
        type: 'DRAW_DECK',
        actorId: bot.id,
      });
    }

    room.phase = 'discard';
    this.syncAllPlayers(room);

    const takenId = drawnFromDiscard && drawnCard ? drawnCard.id : null;
    const t2 = setTimeout(
      () => this.executeServerBotDiscard(room, bot, takenId),
      this.botTurnDelayMs
    );
    room.botTimers.push(t2);
  }

  private executeServerBotDiscard(
    room: RoomInstance,
    bot: ServerPlayer,
    justTakenId: string | null
  ): void {
    if (room.status !== 'playing' || room.turnPlayerId !== bot.id) return;
    const hand = room.hands.get(bot.id);
    if (!hand || hand.length === 0) return;

    const decision = decideBotDiscard(hand, justTakenId, room.settings);
    const [discarded] = hand.splice(decision.cardIndex, 1);

    if (decision.canWin) {
      this.finishRound(room, bot, discarded);
      return;
    }

    room.discardPile.push(discarded);
    this.ensureDeckAvailable(room);
    room.lastActionText = `${bot.name} membuang ${formatCardShort(discarded)}`;
    this.callbacks.onBroadcastAnimation(room.roomCode, {
      type: 'DISCARD',
      actorId: bot.id,
      card: discarded,
    });
    this.advanceTurn(room);
  }

  private ensureDeckAvailable(room: RoomInstance): void {
    if (room.deck.length === 0 && room.discardPile.length > 1) {
      const top = room.discardPile.pop()!;
      room.deck = shuffleArray(room.discardPile);
      room.discardPile = [top];
      this.callbacks.onBroadcastAnimation(room.roomCode, {
        type: 'SHUFFLE',
        actorId: 'system',
      });
    }
  }

  private advanceTurn(room: RoomInstance): void {
    const curIdx = room.players.findIndex((p) => p.id === room.turnPlayerId);
    const nextIdx = (curIdx + 1) % room.players.length;
    room.turnPlayerId = room.players[nextIdx].id;
    room.phase = 'draw';
    room.justTakenDiscardId = null;
    this.scheduleTurn(room);
    this.syncAllPlayers(room);
  }

  public drawFromDeck(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (room.status !== 'playing' || room.turnPlayerId !== player.id || room.phase !== 'draw') {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_PHASE',
        message: 'Belum giliran Anda untuk mengambil kartu.',
      });
      return;
    }

    this.ensureDeckAvailable(room);
    if (room.deck.length === 0) {
      this.callbacks.onErrorToast(socketId, {
        code: 'EMPTY_DECK',
        message: 'Dek sisa habis!',
      });
      return;
    }

    const hand = room.hands.get(player.id)!;
    const card = room.deck.pop()!;
    hand.push(card);
    player.consecutiveTimeouts = 0;
    room.justTakenDiscardId = null;
    room.phase = 'discard';
    room.lastActionText = `${player.name} mengambil 1 kartu dari Dek Sisa`;

    this.callbacks.onBroadcastAnimation(room.roomCode, {
      type: 'DRAW_DECK',
      actorId: player.id,
    });
    this.syncAllPlayers(room);
  }

  public drawFromDiscard(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (room.status !== 'playing' || room.turnPlayerId !== player.id || room.phase !== 'draw') {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_PHASE',
        message: 'Belum giliran Anda untuk mengambil kartu.',
      });
      return;
    }
    if (room.discardPile.length === 0) return;

    const hand = room.hands.get(player.id)!;
    const card = room.discardPile.pop()!;
    hand.push(card);
    player.consecutiveTimeouts = 0;
    room.justTakenDiscardId = card.id;
    room.phase = 'discard';
    room.lastActionText = `${player.name} mengambil ${formatCardShort(card)} dari Buangan`;

    this.callbacks.onBroadcastAnimation(room.roomCode, {
      type: 'DRAW_DISCARD',
      actorId: player.id,
      card,
    });
    this.syncAllPlayers(room);
  }

  public discardCard(socketId: string, cardId: string): boolean {
    const ctx = this.getContext(socketId);
    if (!ctx) return false;
    const { room, player } = ctx;

    if (room.status !== 'playing' || room.turnPlayerId !== player.id || room.phase !== 'discard') {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_PHASE',
        message: 'Ambil kartu terlebih dahulu sebelum membuang!',
      });
      return false;
    }

    const hand = room.hands.get(player.id)!;
    const idx = hand.findIndex((c) => c.id === cardId);
    if (idx === -1) {
      this.callbacks.onErrorToast(socketId, {
        code: 'CARD_NOT_OWNED',
        message: 'Kartu tidak ditemukan di tangan Anda.',
      });
      return false;
    }

    // 1) Kartu cabutan (Buangan) yang tidak sengaja terambil boleh dikembalikan ke Buangan (undo ke fase ambil)
    if (room.justTakenDiscardId && room.justTakenDiscardId === cardId) {
      const [returned] = hand.splice(idx, 1);
      room.discardPile.push(returned);
      room.justTakenDiscardId = null;
      room.phase = 'draw';
      room.lastActionText = `${player.name} mengembalikan ${formatCardShort(returned)} ke Buangan`;
      this.callbacks.onBroadcastAnimation(room.roomCode, {
        type: 'DISCARD',
        actorId: player.id,
        card: returned,
      });
      this.syncAllPlayers(room);
      return true;
    }

    // 2) Jika kartu sudah lengkap 4+3+3+3 + penutup sah -> otomatis menang meski pemain menekan Buang!
    const directWin = canDeclareWithCard([hand], cardId, room.settings);
    if (directWin.canDeclare) {
      const [finishCard] = hand.splice(idx, 1);
      this.finishRound(room, player, finishCard, directWin.resolvedGroups);
      return true;
    }
    const autoCloser = findWinningClosingCard([hand], room.settings);
    if (autoCloser) {
      const closerIdx = hand.findIndex((c) => c.id === autoCloser.id);
      if (closerIdx !== -1) {
        const [finishCard] = hand.splice(closerIdx, 1);
        const closerRes = canDeclareWithCard([hand, [finishCard]], finishCard.id, room.settings);
        this.finishRound(room, player, finishCard, closerRes.resolvedGroups);
        return true;
      }
    }

    // 3) Kartu Joker DILARANG dibuang ke Tumpukan Buangan
    if (hand[idx].isJoker) {
      this.callbacks.onErrorToast(socketId, {
        code: 'JOKER_NO_DISCARD',
        message: 'Ditolak: Kartu Joker tidak boleh dibuang!',
      });
      return false;
    }

    const [removed] = hand.splice(idx, 1);
    player.consecutiveTimeouts = 0;
    room.discardPile.push(removed);
    this.ensureDeckAvailable(room);
    room.lastActionText = `${player.name} membuang ${formatCardShort(removed)}`;

    this.callbacks.onBroadcastAnimation(room.roomCode, {
      type: 'DISCARD',
      actorId: player.id,
      card: removed,
    });
    this.advanceTurn(room);
    return true;
  }

  /**
   * Authoritative Server Declare Validation:
   * Memastikan kartu milik pemain 100% asli, penutup = As/Joker, dan 13 kartu sisa valid 4+3+3+3.
   */
  public declareWin(socketId: string, finishCardId: string, groupIds: string[][]): boolean {
    const ctx = this.getContext(socketId);
    if (!ctx) return false;
    const { room, player } = ctx;

    if (room.status !== 'playing' || room.turnPlayerId !== player.id || room.phase !== 'discard') {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_PHASE',
        message: 'Tutup & Menang hanya bisa dilakukan saat giliran fase buang (14 kartu).',
      });
      return false;
    }

    const hand = room.hands.get(player.id)!;
    if (hand.length !== 14) {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_HAND_COUNT',
        message: 'Jumlah kartu di tangan harus 14 kartu.',
      });
      return false;
    }

    const handMap = new Map(hand.map((c) => [c.id, c]));
    const finishCard = handMap.get(finishCardId);
    if (!finishCard) {
      this.callbacks.onErrorToast(socketId, {
        code: 'CARD_NOT_OWNED',
        message: 'Kartu penutup tidak valid.',
      });
      return false;
    }

    // Validasi bahwa groupIds adalah permutasi tepat 1-ke-1 dari 13 kartu sisa
    const seenIds = new Set<string>([finishCardId]);
    const mappedGroups: Card[][] = [];
    for (const grp of groupIds) {
      if (grp.length === 0) continue;
      const cards: Card[] = [];
      for (const id of grp) {
        if (seenIds.has(id)) {
          this.callbacks.onErrorToast(socketId, {
            code: 'INVALID_GROUPS',
            message: 'Susunan kartu mengandung duplikat.',
          });
          return false;
        }
        const card = handMap.get(id);
        if (!card) {
          this.callbacks.onErrorToast(socketId, {
            code: 'CARD_NOT_OWNED',
            message: 'Susunan kartu mengandung kartu yang tidak dimiliki.',
          });
          return false;
        }
        seenIds.add(id);
        cards.push(card);
      }
      mappedGroups.push(cards);
    }

    if (seenIds.size !== 14) {
      this.callbacks.onErrorToast(socketId, {
        code: 'INCOMPLETE_GROUPS',
        message: 'Semua 13 kartu sisa harus disertakan dalam susunan.',
      });
      return false;
    }

    const declareRes = canDeclareWithCard(
      [...mappedGroups, [finishCard]],
      finishCardId,
      room.settings
    );
    if (!declareRes.canDeclare) {
      this.callbacks.onErrorToast(socketId, {
        code: 'INVALID_DECLARE',
        message: declareRes.reasons[0] || 'Susunan belum memenuhi syarat menang.',
      });
      return false;
    }

    // Sah menang! Hapus finishCard dari tangan & akhiri ronde
    const finishIdx = hand.findIndex((c) => c.id === finishCardId);
    hand.splice(finishIdx, 1);
    this.finishRound(room, player, finishCard, declareRes.resolvedGroups ?? mappedGroups);
    return true;
  }

  private finishRound(
    room: RoomInstance,
    winner: ServerPlayer,
    finishCard: Card,
    winnerExplicitGroups?: Card[][]
  ): void {
    this.clearTimers(room);
    room.status = 'round_end';
    room.roundWinnerId = winner.id;
    room.finishCard = finishCard;
    winner.wins += 1;

    const revealed: Record<string, RevealedHandSummary> = {};
    for (const p of room.players) {
      const pHand = room.hands.get(p.id) ?? [];
      if (p.id === winner.id) {
        const groups =
          winnerExplicitGroups ?? findBestGrouping(pHand, room.settings).groups;
        revealed[p.id] = { groups, roundDeadwood: 0 };
      } else {
        const best = findBestGrouping(pHand, room.settings);
        const pts = best.evaluation.deadwoodPoints;
        p.totalDeadwood += pts;
        revealed[p.id] = { groups: best.groups, roundDeadwood: pts };
      }
    }

    room.revealedHands = revealed;
    room.lastActionText = `🏆 ${winner.name} MENANG Ronde ${room.roundNumber} (Penutup: ${formatCardShort(finishCard)})!`;
    this.callbacks.onBroadcastAnimation(room.roomCode, {
      type: 'WIN',
      actorId: winner.id,
      card: finishCard,
    });
    this.syncAllPlayers(room);
  }

  public requestRematch(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;

    if (room.status !== 'round_end') return;
    room.rematchVotes.add(player.id);

    const connectedHumans = room.players.filter((p) => !p.isBot && p.isConnected);
    const allVoted = connectedHumans.every((h) => room.rematchVotes.has(h.id));

    if (player.isHost || allVoted) {
      this.startRound(room, false);
    } else {
      room.lastActionText = `${player.name} siap Main Lagi (${room.rematchVotes.size}/${connectedHumans.length})`;
      this.syncAllPlayers(room);
    }
  }

  public takeOverFromAutoBot(socketId: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    player.isAutoBot = false;
    player.consecutiveTimeouts = 0;
    room.lastActionText = `${player.name} mengambil alih kendali manual`;
    this.syncAllPlayers(room);
  }

  public handleDisconnect(socketId: string): void {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(mapping.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === mapping.playerId);
    if (!player) return;

    player.isConnected = false;
    player.isMicOn = false;
    player.socketId = null;

    if (room.status === 'playing') {
      player.isAutoBot = true;
      room.lastActionText = `${player.name} terputus (Auto-Bot sementara, 60dtk reconnect)`;
      if (room.turnPlayerId === player.id) {
        this.scheduleTurn(room);
      }
    }

    // Jendela Auto-Reconnect 60 detik
    player.disconnectTimer = setTimeout(() => {
      this.finalizeDisconnectedPlayer(room, player.id);
    }, this.reconnectGraceMs);

    this.syncAllPlayers(room);
  }

  public leaveCurrentRoom(socketId: string, silent = false): void {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(mapping.roomCode);
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === mapping.playerId);
    if (idx === -1) return;
    const [removed] = room.players.splice(idx, 1);
    if (removed.disconnectTimer) clearTimeout(removed.disconnectTimer);

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      this.clearTimers(room);
      this.rooms.delete(room.roomCode);
      return;
    }

    if (removed.isHost) {
      remainingHumans[0].isHost = true;
    }

    if (room.status === 'playing' && room.turnPlayerId === removed.id) {
      const nextPlayer = room.players[idx % room.players.length];
      room.turnPlayerId = nextPlayer.id;
      room.phase = 'draw';
      this.scheduleTurn(room);
    }

    if (!silent) {
      room.lastActionText = `${removed.name} meninggalkan room`;
      this.syncAllPlayers(room);
    }
  }

  private finalizeDisconnectedPlayer(room: RoomInstance, playerId: string): void {
    const p = room.players.find((x) => x.id === playerId);
    if (!p || p.isConnected) return;

    if (room.status === 'lobby') {
      const idx = room.players.findIndex((x) => x.id === playerId);
      if (idx !== -1) {
        const [removed] = room.players.splice(idx, 1);
        const humans = room.players.filter((x) => !x.isBot);
        if (humans.length === 0) {
          this.clearTimers(room);
          this.rooms.delete(room.roomCode);
          return;
        }
        if (removed.isHost) humans[0].isHost = true;
        room.lastActionText = `${removed.name} keluar (timeout lobby)`;
        this.syncAllPlayers(room);
      }
    } else {
      // Saat bermain: cek jika semua manusia terputus > 60s -> bersihkan room
      const anyConnectedHuman = room.players.some((x) => !x.isBot && x.isConnected);
      if (!anyConnectedHuman) {
        this.clearTimers(room);
        this.rooms.delete(room.roomCode);
      }
    }
  }

  public sendChat(socketId: string, rawText: string): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const cleaned = rawText.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 140);
    if (!cleaned) return;

    const msg: ChatMessagePayload = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: ctx.player.id,
      senderName: ctx.player.name,
      senderAvatar: ctx.player.avatarId,
      text: cleaned,
      createdAt: Date.now(),
    };
    this.callbacks.onBroadcastChat?.(ctx.room.roomCode, msg);
  }

  public setMicState(socketId: string, isMicOn: boolean): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    const next = Boolean(isMicOn);
    if (ctx.player.isMicOn === next) return;
    ctx.player.isMicOn = next;
    this.syncAllPlayers(ctx.room);
  }

  public relayVoiceSignal(
    socketId: string,
    toPlayerId: string,
    signalType: 'offer' | 'answer' | 'ice',
    data: unknown
  ): void {
    const ctx = this.getContext(socketId);
    if (!ctx) return;
    if (signalType !== 'offer' && signalType !== 'answer' && signalType !== 'ice') return;
    const target = ctx.room.players.find(
      (p) => p.id === toPlayerId && !p.isBot && p.isConnected && p.socketId
    );
    if (!target || !target.socketId || target.id === ctx.player.id) return;

    this.callbacks.onRelayVoiceSignal?.(target.socketId, {
      fromPlayerId: ctx.player.id,
      toPlayerId,
      signalType,
      data,
    });
  }

  private getContext(socketId: string): { room: RoomInstance; player: ServerPlayer } | null {
    const mapping = this.socketToPlayer.get(socketId);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === mapping.playerId);
    if (!player) return null;
    return { room, player };
  }
}
