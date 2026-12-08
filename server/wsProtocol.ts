import { RoomSettings } from '../shared/types.js';
import { RoomManager } from './roomEngine.js';

export interface WsSendable {
  send(data: string): void;
  readyState?: number;
}

export interface ClientWsEnvelope {
  event: string;
  payload?: unknown;
}

/**
 * Hub transport WebSocket murni yang identik untuk Node (`ws`) maupun Cloudflare Durable Object.
 */
export class WsRoomBridge {
  public readonly manager: RoomManager;
  private sockets = new Map<string, WsSendable>();
  private socketRoom = new Map<string, string>();
  private roomSockets = new Map<string, Set<string>>();

  constructor(opts?: { botTurnDelayMs?: number; reconnectGraceMs?: number }) {
    this.manager = new RoomManager(
      {
        onStateSync: (roomCode, socketId, state) => {
          this.bindSocketToRoom(socketId, roomCode);
          this.sendToSocket(socketId, 'STATE_SYNC', { state });
        },
        onBroadcastAnimation: (roomCode, payload) => {
          this.broadcastToRoom(roomCode, 'ACTION_ANIMATION', payload);
        },
        onErrorToast: (socketId, err) => {
          this.sendToSocket(socketId, 'ERROR_TOAST', err);
        },
        onBroadcastChat: (roomCode, msg) => {
          this.broadcastToRoom(roomCode, 'CHAT_MESSAGE', msg);
        },
        onRelayVoiceSignal: (targetSocketId, payload) => {
          this.sendToSocket(targetSocketId, 'VOICE_SIGNAL', payload);
        },
      },
      opts
    );
  }

  public registerSocket(socketId: string, ws: WsSendable): void {
    this.sockets.set(socketId, ws);
  }

  public unregisterSocket(socketId: string): void {
    this.unbindSocketRoom(socketId);
    this.sockets.delete(socketId);
    this.manager.handleDisconnect(socketId);
  }

  public handleMessage(socketId: string, rawText: string): void {
    let msg: ClientWsEnvelope;
    try {
      msg = JSON.parse(rawText) as ClientWsEnvelope;
    } catch {
      return;
    }
    if (!msg || typeof msg.event !== 'string') return;

    const p = (msg.payload ?? {}) as Record<string, unknown>;

    switch (msg.event) {
      case 'PING':
        this.sendToSocket(socketId, 'PONG', { t: Date.now() });
        return;

      case 'CREATE_ROOM':
        this.manager.createRoom({
          socketId,
          sessionToken: String(p.sessionToken || ''),
          name: String(p.name || 'Pemain'),
          avatarId: String(p.avatarId || '😎'),
          settings: (p.settings as Partial<RoomSettings> | undefined) ?? undefined,
        });
        return;

      case 'JOIN_ROOM':
        this.manager.joinRoom({
          roomCode: String(p.roomCode || ''),
          socketId,
          sessionToken: String(p.sessionToken || ''),
          name: String(p.name || 'Pemain'),
          avatarId: String(p.avatarId || '😎'),
        });
        return;

      case 'UPDATE_SETTINGS':
        this.manager.updateSettings(
          socketId,
          (p.settings as Partial<RoomSettings> | undefined) ?? {}
        );
        return;

      case 'ADD_BOT':
        this.manager.addBot(socketId);
        return;

      case 'REMOVE_BOT':
        this.manager.removeBot(
          socketId,
          typeof p.botId === 'string' ? p.botId : undefined
        );
        return;

      case 'START_GAME':
        this.manager.startGame(socketId);
        return;

      case 'DRAW_FROM_DECK':
        this.manager.drawFromDeck(socketId);
        return;

      case 'DRAW_FROM_DISCARD':
        this.manager.drawFromDiscard(socketId);
        return;

      case 'DISCARD_CARD':
        this.manager.discardCard(socketId, String(p.cardId || ''));
        return;

      case 'DECLARE_WIN':
        this.manager.declareWin(
          socketId,
          String(p.finishCardId || ''),
          Array.isArray(p.groups) ? (p.groups as string[][]) : []
        );
        return;

      case 'REQUEST_REMATCH':
        this.manager.requestRematch(socketId);
        return;

      case 'TAKE_OVER_FROM_AUTOBOT':
        this.manager.takeOverFromAutoBot(socketId);
        return;

      case 'LEAVE_ROOM':
        this.unbindSocketRoom(socketId);
        this.manager.leaveCurrentRoom(socketId);
        return;

      case 'SEND_CHAT':
        this.manager.sendChat(socketId, String(p.text || ''));
        return;

      case 'VOICE_STATE':
        this.manager.setMicState(socketId, Boolean(p.isMicOn));
        return;

      case 'VOICE_SIGNAL':
        this.manager.relayVoiceSignal(
          socketId,
          String(p.toPlayerId || ''),
          p.signalType as 'offer' | 'answer' | 'ice',
          p.data
        );
        return;
    }
  }

  private broadcastToRoom(roomCode: string, event: string, payload: unknown): void {
    const members = this.roomSockets.get(roomCode);
    if (!members) return;
    const raw = JSON.stringify({ event, payload });
    for (const sid of members) {
      const ws = this.sockets.get(sid);
      if (ws) {
        try {
          ws.send(raw);
        } catch {
          // Socket sudah tertutup; dibersihkan oleh event close
        }
      }
    }
  }

  private bindSocketToRoom(socketId: string, roomCode: string): void {
    const prev = this.socketRoom.get(socketId);
    if (prev && prev !== roomCode) {
      this.roomSockets.get(prev)?.delete(socketId);
    }
    this.socketRoom.set(socketId, roomCode);
    let set = this.roomSockets.get(roomCode);
    if (!set) {
      set = new Set();
      this.roomSockets.set(roomCode, set);
    }
    set.add(socketId);
  }

  private unbindSocketRoom(socketId: string): void {
    const prev = this.socketRoom.get(socketId);
    if (prev) {
      this.roomSockets.get(prev)?.delete(socketId);
      this.socketRoom.delete(socketId);
    }
  }

  private sendToSocket(socketId: string, event: string, payload: unknown): void {
    const ws = this.sockets.get(socketId);
    if (!ws) return;
    try {
      ws.send(JSON.stringify({ event, payload }));
    } catch {
      // Abaikan socket yang sudah tutup
    }
  }
}
