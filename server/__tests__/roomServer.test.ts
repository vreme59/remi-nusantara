import { describe, expect, it, vi } from 'vitest';
import {
  Card,
  ChatMessagePayload,
  ClientViewState,
  NormalSuit,
  Rank,
  SocialNotifyPayload,
  SocialSyncState,
  VoiceSignalPayload,
} from '../../shared/types';
import { RoomManager } from '../roomEngine';
import { WsRoomBridge } from '../wsProtocol';

function mk(suit: NormalSuit, rank: Rank, id: string): Card {
  return { id, suit, rank, isJoker: false };
}

function setupHarness() {
  const statesBySocket = new Map<string, ClientViewState>();
  const errorsBySocket = new Map<string, string[]>();
  const chats: { roomCode: string; msg: ChatMessagePayload }[] = [];
  const voiceSignals: { targetSocketId: string; payload: VoiceSignalPayload }[] = [];

  const manager = new RoomManager(
    {
      onStateSync: (_code, socketId, state) => {
        statesBySocket.set(socketId, state);
      },
      onBroadcastAnimation: () => {},
      onErrorToast: (socketId, err) => {
        const list = errorsBySocket.get(socketId) ?? [];
        list.push(err.code);
        errorsBySocket.set(socketId, list);
      },
      onBroadcastChat: (roomCode, msg) => {
        chats.push({ roomCode, msg });
      },
      onRelayVoiceSignal: (targetSocketId, payload) => {
        voiceSignals.push({ targetSocketId, payload });
      },
    },
    { botTurnDelayMs: 10, reconnectGraceMs: 5000 }
  );

  return { manager, statesBySocket, errorsBySocket, chats, voiceSignals };
}

describe('RoomManager authoritative multiplayer engine', () => {
  it('deals 1 deck for 2 players (14 + 13 + 27 = 54) and hides opponent hands (anti-cheat)', () => {
    const { manager, statesBySocket } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-a',
      sessionToken: 'tok-a',
      name: 'Andi',
      avatarId: '😎',
      settings: { maxPlayers: 2, useJokers: true },
    });

    manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-b',
      sessionToken: 'tok-b',
      name: 'Budi',
      avatarId: '🐯',
    });

    manager.startGame('sock-a');

    const viewA = statesBySocket.get('sock-a')!;
    const viewB = statesBySocket.get('sock-b')!;

    expect(viewA.status).toBe('playing');
    expect(viewA.myHand).toHaveLength(14);
    expect(viewB.myHand).toHaveLength(13);
    expect(viewA.deckCount).toBe(27); // 54 - 14 - 13 = 27
    expect(viewA.revealedHands).toBeUndefined();

    // Anti-cheat: Andi tidak pernah menerima kartu milik Budi
    const bIds = new Set(viewB.myHand.map((c) => c.id));
    for (const c of viewA.myHand) {
      expect(bIds.has(c.id)).toBe(false);
    }
  });

  it('deals 2 decks for 3-4 players (104/108 cards)', () => {
    const { manager, statesBySocket } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-1',
      sessionToken: 'tok-1',
      name: 'Host',
      avatarId: '👑',
      settings: { maxPlayers: 4, useJokers: true },
    });
    manager.addBot('sock-1');
    manager.addBot('sock-1');
    manager.addBot('sock-1');
    manager.startGame('sock-1');

    const view = statesBySocket.get('sock-1')!;
    expect(view.players).toHaveLength(4);
    expect(view.myHand).toHaveLength(14);
    // 2 decks with jokers = 108; dealt = 14 + 13 + 13 + 13 = 53; remaining = 55
    expect(view.deckCount).toBe(55);
  });

  it('enforces anti-stall and strict Ace/Joker closing card validation on DECLARE_WIN', () => {
    const { manager, statesBySocket, errorsBySocket } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-a',
      sessionToken: 'tok-a',
      name: 'Andi',
      avatarId: '😎',
    });
    manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-b',
      sessionToken: 'tok-b',
      name: 'Budi',
      avatarId: '🦊',
    });
    manager.startGame('sock-a');

    // Inject known hand for Andi (13 valid cards + non-closing 5♦)
    const nonCloser = mk('D', 5, 'non-closer');
    const valid13 = [
      mk('S', 6, 's6'),
      mk('S', 7, 's7'),
      mk('S', 8, 's8'),
      mk('S', 9, 's9'),
      mk('H', 11, 'hj'),
      mk('C', 11, 'cj'),
      mk('D', 11, 'dj'),
      mk('H', 14, 'ha'),
      mk('H', 2, 'h2'),
      mk('H', 3, 'h3'),
      mk('C', 5, 'c5'),
      mk('C', 6, 'c6'),
      mk('C', 7, 'c7'),
    ];
    room.hands.set('tok-a', [...valid13, nonCloser]);

    // 1) Coba DECLARE_WIN dengan 5♦ -> wajib DITOLAK server!
    const badDeclare = manager.declareWin('sock-a', nonCloser.id, [
      ['s6', 's7', 's8', 's9'],
      ['hj', 'cj', 'dj'],
      ['ha', 'h2', 'h3'],
      ['c5', 'c6', 'c7'],
    ]);
    expect(badDeclare).toBe(false);
    expect(errorsBySocket.get('sock-a')).toContain('INVALID_DECLARE');
    expect(room.status).toBe('playing');

    // 2) Ganti kartu ke-14 dengan A♠ -> DECLARE_WIN wajib SAH & reveal hands!
    const aceCloser = mk('S', 14, 'ace-closer');
    room.hands.set('tok-a', [...valid13, aceCloser]);
    const okDeclare = manager.declareWin('sock-a', aceCloser.id, [
      ['s6', 's7', 's8', 's9'],
      ['hj', 'cj', 'dj'],
      ['ha', 'h2', 'h3'],
      ['c5', 'c6', 'c7'],
    ]);
    expect(okDeclare).toBe(true);
    expect(room.status).toBe('round_end');
    const endView = statesBySocket.get('sock-a')!;
    expect(endView.revealedHands).toBeDefined();
    expect(endView.roundWinnerId).toBe('tok-a');

    // 3) Rematch 1 klik -> mulai ronde 2, giliran 14 kartu berpindah ke Budi
    manager.requestRematch('sock-a');
    expect(room.status).toBe('playing');
    expect(room.roundNumber).toBe(2);
    expect(statesBySocket.get('sock-b')!.myHand).toHaveLength(14);
    expect(statesBySocket.get('sock-a')!.myHand).toHaveLength(13);
  });

  it('supports Auto-Reconnect via sessionToken keeping hand intact', () => {
    const { manager, statesBySocket } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-a1',
      sessionToken: 'tok-a',
      name: 'Andi',
      avatarId: '😎',
    });
    manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-b1',
      sessionToken: 'tok-b',
      name: 'Budi',
      avatarId: '🐯',
    });
    manager.startGame('sock-a1');

    const originalHandIds = statesBySocket.get('sock-b1')!.myHand.map((c) => c.id);

    // Budi putus sinyal
    manager.handleDisconnect('sock-b1');
    expect(room.players[1].isConnected).toBe(false);

    // Budi reconnect dengan socket baru & sessionToken sama
    const reconnected = manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-b2',
      sessionToken: 'tok-b',
      name: 'Budi',
      avatarId: '🐯',
    });
    expect(reconnected).toBe(true);
    expect(room.players[1].isConnected).toBe(true);
    expect(statesBySocket.get('sock-b2')!.myHand.map((c) => c.id)).toEqual(originalHandIds);
  });

  it('broadcasts sanitized in-game chat messages up to 140 chars and ignores empty text', () => {
    const { manager, chats } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-c',
      sessionToken: 'tok-c',
      name: 'Citra',
      avatarId: '🦊',
    });

    manager.sendChat('sock-c', '   \n\t  ');
    expect(chats).toHaveLength(0);

    manager.sendChat('sock-c', '  Mantap!\nGas terus!  ');
    expect(chats).toHaveLength(1);
    expect(chats[0].roomCode).toBe(room.roomCode);
    expect(chats[0].msg.senderName).toBe('Citra');
    expect(chats[0].msg.senderAvatar).toBe('🦊');
    expect(chats[0].msg.text).toBe('Mantap! Gas terus!');
  });

  it('allows returning accidentally drawn discard card, blocks Joker discard, and auto-wins on discard when complete', () => {
    const { manager, errorsBySocket } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-1',
      sessionToken: 'tok-1',
      name: 'Andi',
      avatarId: '😎',
    });
    manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-2',
      sessionToken: 'tok-2',
      name: 'Budi',
      avatarId: '🐯',
    });
    manager.startGame('sock-1');

    // 1) Tidak boleh buang Joker jika belum menang
    const jkrCard: Card = { id: 'jkr-test-1', suit: 'JOKER', rank: 0, isJoker: true };
    const hand1 = room.hands.get('tok-1')!;
    hand1[0] = jkrCard;
    expect(manager.discardCard('sock-1', jkrCard.id)).toBe(false);
    expect(errorsBySocket.get('sock-1')).toContain('JOKER_NO_DISCARD');

    // 2) Buang kartu normal untuk mulai giliran tok-2
    const normalCard = hand1.find((c) => !c.isJoker)!;
    expect(manager.discardCard('sock-1', normalCard.id)).toBe(true);
    expect(room.turnPlayerId).toBe('tok-2');
    expect(room.phase).toBe('draw');

    // 3) tok-2 ambil dari Buangan lalu mengembalikan kartu cabutan ke Buangan -> kembali ke phase 'draw'
    manager.drawFromDiscard('sock-2');
    expect(room.phase).toBe('discard');
    expect(room.justTakenDiscardId).toBe(normalCard.id);
    expect(manager.discardCard('sock-2', normalCard.id)).toBe(true);
    expect(room.phase).toBe('draw');
    expect(room.turnPlayerId).toBe('tok-2');
    expect(room.discardPile[room.discardPile.length - 1].id).toBe(normalCard.id);

    // 4) Jika tangan sudah lengkap 4+3+3+3 + penutup As, membuang kartu otomatis menang!
    const winHand: Card[] = [
      mk('S', 6, 'ws6'),
      mk('S', 7, 'ws7'),
      mk('S', 8, 'ws8'),
      mk('S', 9, 'ws9'),
      mk('H', 11, 'whj'),
      mk('C', 11, 'wcj'),
      mk('D', 11, 'wdj'),
      mk('H', 14, 'wha'),
      mk('H', 2, 'wh2'),
      mk('H', 3, 'wh3'),
      mk('C', 5, 'wc5'),
      mk('C', 6, 'wc6'),
      mk('C', 7, 'wc7'),
      mk('S', 14, 'w-ace'),
    ];
    room.phase = 'discard';
    room.hands.set('tok-2', winHand);
    expect(manager.discardCard('sock-2', 'w-ace')).toBe(true);
    expect(room.status).toBe('round_end');
    expect(room.roundWinnerId).toBe('tok-2');
  });

  it('syncs open-mic state (default OFF) and relays WebRTC voice signals between peers in room', () => {
    const { manager, statesBySocket, voiceSignals } = setupHarness();
    const room = manager.createRoom({
      socketId: 'sock-v1',
      sessionToken: 'tok-v1',
      name: 'Dina',
      avatarId: '😎',
    });
    manager.joinRoom({
      roomCode: room.roomCode,
      socketId: 'sock-v2',
      sessionToken: 'tok-v2',
      name: 'Eko',
      avatarId: '🐯',
    });

    // Default mic OFF
    expect(statesBySocket.get('sock-v2')!.players[0].isMicOn).toBe(false);
    expect(statesBySocket.get('sock-v2')!.players[1].isMicOn).toBe(false);

    // Dina toggles mic ON -> visible to Eko
    manager.setMicState('sock-v1', true);
    expect(statesBySocket.get('sock-v2')!.players.find((p) => p.id === 'tok-v1')!.isMicOn).toBe(
      true
    );

    // Relay SDP offer from Dina -> Eko
    manager.relayVoiceSignal('sock-v1', 'tok-v2', 'offer', { type: 'offer', sdp: 'dummy' });
    expect(voiceSignals).toHaveLength(1);
    expect(voiceSignals[0]).toEqual({
      targetSocketId: 'sock-v2',
      payload: {
        fromPlayerId: 'tok-v1',
        toPlayerId: 'tok-v2',
        signalType: 'offer',
        data: { type: 'offer', sdp: 'dummy' },
      },
    });
  });

  it('tracks recent co-players, manages friendships, and sends DM mabar room invites', () => {
    const sentA: { event: string; payload: unknown }[] = [];
    const sentB: { event: string; payload: unknown }[] = [];
    const bridge = new WsRoomBridge({ botTurnDelayMs: 10, reconnectGraceMs: 5000 });

    bridge.registerSocket('sa', { send: (raw) => sentA.push(JSON.parse(raw)) });
    bridge.registerSocket('sb', { send: (raw) => sentB.push(JSON.parse(raw)) });

    // 1) Andi buat room, Budi bergabung -> otomatis tercatat di Pernah Main (recentPlayers)
    bridge.handleMessage(
      'sa',
      JSON.stringify({
        event: 'CREATE_ROOM',
        payload: { sessionToken: 'ta', name: 'Andi', avatarId: '😎' },
      })
    );
    const createdState = sentA.find((m) => m.event === 'STATE_SYNC')?.payload as {
      state: ClientViewState;
    };
    const roomCode = createdState.state.roomCode;

    bridge.handleMessage(
      'sb',
      JSON.stringify({
        event: 'JOIN_ROOM',
        payload: { roomCode, sessionToken: 'tb', name: 'Budi', avatarId: '🐯' },
      })
    );

    const lastSocialA = [...sentA].reverse().find((m) => m.event === 'SOCIAL_SYNC')
      ?.payload as SocialSyncState;
    expect(lastSocialA.recentPlayers.some((p) => p.id === 'tb')).toBe(true);

    // 2) Kirim permintaan teman & terima
    bridge.handleMessage(
      'sa',
      JSON.stringify({ event: 'FRIEND_REQUEST', payload: { targetId: 'tb' } })
    );
    const reqNotifyB = [...sentB].reverse().find((m) => m.event === 'SOCIAL_NOTIFY')
      ?.payload as SocialNotifyPayload;
    expect(reqNotifyB.kind).toBe('FRIEND_REQUEST');
    expect(reqNotifyB.fromUser.id).toBe('ta');

    bridge.handleMessage(
      'sb',
      JSON.stringify({ event: 'FRIEND_RESPOND', payload: { requesterId: 'ta', accept: true } })
    );
    const afterAcceptA = [...sentA].reverse().find((m) => m.event === 'SOCIAL_SYNC')
      ?.payload as SocialSyncState;
    expect(afterAcceptA.friends.some((f) => f.id === 'tb')).toBe(true);

    // 3) Kirim pesan DM + ajakan mabar ke roomCode -> diterima real-time oleh Budi
    bridge.handleMessage(
      'sa',
      JSON.stringify({
        event: 'SEND_DM',
        payload: { toPlayerId: 'tb', text: 'Gas mabar!', inviteRoomCode: roomCode },
      })
    );
    const inviteNotifyB = [...sentB].reverse().find((m) => m.event === 'SOCIAL_NOTIFY')
      ?.payload as SocialNotifyPayload;
    expect(inviteNotifyB.kind).toBe('MABAR_INVITE');
    expect(inviteNotifyB.inviteRoomCode).toBe(roomCode);

    const socialB = [...sentB].reverse().find((m) => m.event === 'SOCIAL_SYNC')
      ?.payload as SocialSyncState;
    expect(socialB.unreadDmCount).toBe(1);
    expect(socialB.messagesByPeer['ta'][0].text).toBe('Gas mabar!');
  });
});
