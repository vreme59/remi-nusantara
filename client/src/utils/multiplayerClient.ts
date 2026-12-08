import {
  ActionAnimationPayload,
  ChatMessagePayload,
  ClientViewState,
  ErrorToastPayload,
  RoomSettings,
  SocialNotifyPayload,
  SocialSyncState,
  VoiceSignalPayload,
} from '@shared/types';

export interface GuestProfile {
  name: string;
  avatarId: string;
  sessionToken: string;
}

const PROFILE_KEY = 'remi_nusantara_profile_v1';
const ACTIVE_ROOM_KEY = 'remi_nusantara_active_room_v1';

export const AVATAR_OPTIONS = ['😎', '🐯', '🦊', '🦅', '🐉', '👑', '🃏', '🎩'] as const;

function randomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadGuestProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestProfile>;
      if (parsed.sessionToken) {
        return {
          name: parsed.name || 'Pemain',
          avatarId: parsed.avatarId || '😎',
          sessionToken: parsed.sessionToken,
        };
      }
    }
  } catch {
    // Ignore
  }
  const fresh: GuestProfile = {
    name: `Pemain${Math.floor(100 + Math.random() * 899)}`,
    avatarId: '😎',
    sessionToken: randomToken(),
  };
  saveGuestProfile(fresh);
  return fresh;
}

export function saveGuestProfile(profile: GuestProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function saveActiveRoomCode(roomCode: string | null): void {
  try {
    if (roomCode) {
      localStorage.setItem(ACTIVE_ROOM_KEY, roomCode.toUpperCase());
    } else {
      localStorage.removeItem(ACTIVE_ROOM_KEY);
    }
  } catch {
    // Ignore
  }
}

export function loadSavedActiveRoomCode(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ROOM_KEY);
  } catch {
    return null;
  }
}

export function getDeepLinkRoomCode(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room');
  return code ? code.trim().toUpperCase().slice(0, 5) : null;
}

export function clearDeepLinkRoomParam(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('room')) {
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }
}

function resolveWsUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
  const base =
    envUrl && envUrl.trim()
      ? envUrl.trim().replace(/^http/i, 'ws').replace(/\/+$/, '')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
  return `${base}/ws`;
}

export interface MultiplayerHandlers {
  onConnectChange: (connected: boolean) => void;
  onStateSync: (state: ClientViewState) => void;
  onActionAnimation: (anim: ActionAnimationPayload) => void;
  onErrorToast: (err: ErrorToastPayload) => void;
  onChatMessage?: (msg: ChatMessagePayload) => void;
  onVoiceSignal?: (signal: VoiceSignalPayload) => void;
  onSocialSync?: (state: SocialSyncState) => void;
  onSocialNotify?: (notify: SocialNotifyPayload) => void;
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerHandlers | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pendingQueue: string[] = [];
  private hasConnectedOnce = false;

  connect(handlers: MultiplayerHandlers): void {
    this.handlers = handlers;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.openSocket();
  }

  private openSocket(): void {
    if (typeof window === 'undefined') return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const ws = new WebSocket(resolveWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      const isReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;

      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift();
        if (msg) ws.send(msg);
      }

      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
      }
      // Heartbeat 25s agar WebSocket tidak diputus idle timeout proxy/Cloudflare (~100s)
      this.pingTimer = window.setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ event: 'PING' }));
        }
      }, 25_000);

      this.handlers?.onConnectChange(true);
      this.helloProfile(loadGuestProfile());

      // Auto-rejoin room aktif jika koneksi sempat putus saat sedang main di HP
      if (isReconnect) {
        const savedRoom = loadSavedActiveRoomCode();
        if (savedRoom) {
          this.joinRoom(savedRoom, loadGuestProfile());
        }
      }
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as { event: string; payload?: unknown };
        if (msg.event === 'STATE_SYNC') {
          const p = msg.payload as { state: ClientViewState };
          this.handlers?.onStateSync(p.state);
        } else if (msg.event === 'ACTION_ANIMATION') {
          this.handlers?.onActionAnimation(msg.payload as ActionAnimationPayload);
        } else if (msg.event === 'ERROR_TOAST') {
          this.handlers?.onErrorToast(msg.payload as ErrorToastPayload);
        } else if (msg.event === 'CHAT_MESSAGE') {
          this.handlers?.onChatMessage?.(msg.payload as ChatMessagePayload);
        } else if (msg.event === 'VOICE_SIGNAL') {
          this.handlers?.onVoiceSignal?.(msg.payload as VoiceSignalPayload);
        } else if (msg.event === 'SOCIAL_SYNC') {
          this.handlers?.onSocialSync?.(msg.payload as SocialSyncState);
        } else if (msg.event === 'SOCIAL_NOTIFY') {
          this.handlers?.onSocialNotify?.(msg.payload as SocialNotifyPayload);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    const scheduleReconnect = () => {
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      this.handlers?.onConnectChange(false);

      const delay = Math.min(5000, 1000 * Math.pow(1.4, this.reconnectAttempt));
      this.reconnectAttempt += 1;
      if (this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.openSocket();
        }, delay);
      }
    };

    ws.onclose = scheduleReconnect;
    ws.onerror = () => {
      // onclose akan menyusul otomatis; biarkan scheduleReconnect menangani
    };
  }

  private emit(event: string, payload?: unknown): void {
    const raw = JSON.stringify(payload === undefined ? { event } : { event, payload });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      if (this.pendingQueue.length > 20) this.pendingQueue.shift();
      this.pendingQueue.push(raw);
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        this.openSocket();
      }
    }
  }

  createRoom(profile: GuestProfile, settings: Partial<RoomSettings>): void {
    this.emit('CREATE_ROOM', {
      name: profile.name,
      avatarId: profile.avatarId,
      sessionToken: profile.sessionToken,
      settings,
    });
  }

  joinRoom(roomCode: string, profile: GuestProfile): void {
    this.emit('JOIN_ROOM', {
      roomCode: roomCode.trim().toUpperCase(),
      name: profile.name,
      avatarId: profile.avatarId,
      sessionToken: profile.sessionToken,
    });
  }

  updateRoomSettings(settings: Partial<RoomSettings>): void {
    this.emit('UPDATE_SETTINGS', { settings });
  }

  addBot(): void {
    this.emit('ADD_BOT');
  }

  removeBot(botId?: string): void {
    this.emit('REMOVE_BOT', { botId });
  }

  startGame(): void {
    this.emit('START_GAME');
  }

  drawFromDeck(): void {
    this.emit('DRAW_FROM_DECK');
  }

  drawFromDiscard(): void {
    this.emit('DRAW_FROM_DISCARD');
  }

  discardCard(cardId: string): void {
    this.emit('DISCARD_CARD', { cardId });
  }

  declareWin(finishCardId: string, groups: string[][]): void {
    this.emit('DECLARE_WIN', { finishCardId, groups });
  }

  requestRematch(): void {
    this.emit('REQUEST_REMATCH');
  }

  takeOverFromAutoBot(): void {
    this.emit('TAKE_OVER_FROM_AUTOBOT');
  }

  leaveRoom(): void {
    saveActiveRoomCode(null);
    this.emit('LEAVE_ROOM');
  }

  sendChat(text: string): void {
    const cleaned = text.trim().slice(0, 140);
    if (!cleaned) return;
    this.emit('SEND_CHAT', { text: cleaned });
  }

  sendVoiceState(isMicOn: boolean): void {
    this.emit('VOICE_STATE', { isMicOn });
  }

  sendVoiceSignal(
    toPlayerId: string,
    signalType: 'offer' | 'answer' | 'ice',
    data: unknown
  ): void {
    this.emit('VOICE_SIGNAL', { toPlayerId, signalType, data });
  }

  helloProfile(profile: GuestProfile): void {
    this.emit('HELLO_PROFILE', {
      sessionToken: profile.sessionToken,
      name: profile.name,
      avatarId: profile.avatarId,
    });
  }

  sendFriendRequest(targetId: string): void {
    this.emit('FRIEND_REQUEST', { targetId });
  }

  respondFriendRequest(requesterId: string, accept: boolean): void {
    this.emit('FRIEND_RESPOND', { requesterId, accept });
  }

  removeFriend(friendId: string): void {
    this.emit('REMOVE_FRIEND', { friendId });
  }

  sendDirectMessage(toPlayerId: string, text: string, inviteRoomCode?: string | null): void {
    this.emit('SEND_DM', { toPlayerId, text, inviteRoomCode: inviteRoomCode ?? null });
  }

  markDmRead(peerId: string): void {
    this.emit('MARK_DM_READ', { peerId });
  }
}

export const multiplayerClient = new MultiplayerClient();
