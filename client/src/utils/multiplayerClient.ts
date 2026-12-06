import { io, Socket } from 'socket.io-client';
import {
  ActionAnimationPayload,
  ClientViewState,
  ErrorToastPayload,
  RoomSettings,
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

function resolveSocketUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  // Di mode Vite dev (port 5173) kita sudah pasang proxy /socket.io -> :3001,
  // dan di production (1-service deploy) origin-nya sama!
  return window.location.origin;
}

export interface MultiplayerHandlers {
  onConnectChange: (connected: boolean) => void;
  onStateSync: (state: ClientViewState) => void;
  onActionAnimation: (anim: ActionAnimationPayload) => void;
  onErrorToast: (err: ErrorToastPayload) => void;
}

class MultiplayerClient {
  private socket: Socket | null = null;
  private handlers: MultiplayerHandlers | null = null;

  connect(handlers: MultiplayerHandlers): Socket {
    this.handlers = handlers;
    if (this.socket) {
      return this.socket;
    }

    const socket = io(resolveSocketUrl(), {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on('connect', () => {
      this.handlers?.onConnectChange(true);
    });

    socket.on('disconnect', () => {
      this.handlers?.onConnectChange(false);
    });

    socket.on('STATE_SYNC', (payload: { state: ClientViewState }) => {
      this.handlers?.onStateSync(payload.state);
    });

    socket.on('ACTION_ANIMATION', (payload: ActionAnimationPayload) => {
      this.handlers?.onActionAnimation(payload);
    });

    socket.on('ERROR_TOAST', (payload: ErrorToastPayload) => {
      this.handlers?.onErrorToast(payload);
    });

    this.socket = socket;
    return socket;
  }

  createRoom(profile: GuestProfile, settings: Partial<RoomSettings>): void {
    this.socket?.emit('CREATE_ROOM', {
      name: profile.name,
      avatarId: profile.avatarId,
      sessionToken: profile.sessionToken,
      settings,
    });
  }

  joinRoom(roomCode: string, profile: GuestProfile): void {
    this.socket?.emit('JOIN_ROOM', {
      roomCode: roomCode.trim().toUpperCase(),
      name: profile.name,
      avatarId: profile.avatarId,
      sessionToken: profile.sessionToken,
    });
  }

  updateRoomSettings(settings: Partial<RoomSettings>): void {
    this.socket?.emit('UPDATE_SETTINGS', { settings });
  }

  addBot(): void {
    this.socket?.emit('ADD_BOT');
  }

  removeBot(botId?: string): void {
    this.socket?.emit('REMOVE_BOT', { botId });
  }

  startGame(): void {
    this.socket?.emit('START_GAME');
  }

  drawFromDeck(): void {
    this.socket?.emit('DRAW_FROM_DECK');
  }

  drawFromDiscard(): void {
    this.socket?.emit('DRAW_FROM_DISCARD');
  }

  discardCard(cardId: string): void {
    this.socket?.emit('DISCARD_CARD', { cardId });
  }

  declareWin(finishCardId: string, groups: string[][]): void {
    this.socket?.emit('DECLARE_WIN', { finishCardId, groups });
  }

  requestRematch(): void {
    this.socket?.emit('REQUEST_REMATCH');
  }

  takeOverFromAutoBot(): void {
    this.socket?.emit('TAKE_OVER_FROM_AUTOBOT');
  }

  leaveRoom(): void {
    saveActiveRoomCode(null);
    this.socket?.emit('LEAVE_ROOM');
  }
}

export const multiplayerClient = new MultiplayerClient();
