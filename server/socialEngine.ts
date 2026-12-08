import {
  DirectMessageItem,
  ErrorToastPayload,
  RecentCoPlayer,
  SocialNotifyPayload,
  SocialSyncState,
  SocialUserProfile,
} from '../shared/types.js';

export interface StoredUserRow {
  id: string;
  name: string;
  avatarId: string;
  lastSeenAt: number;
}

export interface StoredFriendshipRow {
  userA: string; // requester bila status === 'pending'
  userB: string; // target bila status === 'pending'
  status: 'pending' | 'accepted';
  updatedAt: number;
}

export interface SocialStorageBackend {
  upsertUser(user: StoredUserRow): void;
  getUser(id: string): StoredUserRow | null;
  recordRecentPair(userId: string, peerId: string, playedAt: number): void;
  getRecentPeers(userId: string): { peerId: string; lastPlayedAt: number }[];
  getFriendship(userA: string, userB: string): StoredFriendshipRow | null;
  upsertFriendship(row: StoredFriendshipRow): void;
  deleteFriendship(userA: string, userB: string): void;
  getFriendshipsForUser(userId: string): StoredFriendshipRow[];
  insertMessage(msg: DirectMessageItem): void;
  getMessagesForUser(userId: string): DirectMessageItem[];
  markThreadRead(viewerId: string, peerId: string): void;
}

export class InMemorySocialStorage implements SocialStorageBackend {
  private users = new Map<string, StoredUserRow>();
  private recent = new Map<string, Map<string, number>>();
  private friendships: StoredFriendshipRow[] = [];
  private messages: DirectMessageItem[] = [];

  upsertUser(user: StoredUserRow): void {
    this.users.set(user.id, { ...user });
  }

  getUser(id: string): StoredUserRow | null {
    return this.users.get(id) ?? null;
  }

  recordRecentPair(userId: string, peerId: string, playedAt: number): void {
    if (userId === peerId) return;
    let map = this.recent.get(userId);
    if (!map) {
      map = new Map();
      this.recent.set(userId, map);
    }
    map.set(peerId, playedAt);
    if (map.size > 20) {
      const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20);
      this.recent.set(userId, new Map(sorted));
    }
  }

  getRecentPeers(userId: string): { peerId: string; lastPlayedAt: number }[] {
    const map = this.recent.get(userId);
    if (!map) return [];
    return Array.from(map.entries())
      .map(([peerId, lastPlayedAt]) => ({ peerId, lastPlayedAt }))
      .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  }

  getFriendship(userA: string, userB: string): StoredFriendshipRow | null {
    return (
      this.friendships.find(
        (f) => (f.userA === userA && f.userB === userB) || (f.userA === userB && f.userB === userA)
      ) ?? null
    );
  }

  upsertFriendship(row: StoredFriendshipRow): void {
    this.deleteFriendship(row.userA, row.userB);
    this.friendships.push({ ...row });
  }

  deleteFriendship(userA: string, userB: string): void {
    this.friendships = this.friendships.filter(
      (f) =>
        !((f.userA === userA && f.userB === userB) || (f.userA === userB && f.userB === userA))
    );
  }

  getFriendshipsForUser(userId: string): StoredFriendshipRow[] {
    return this.friendships.filter((f) => f.userA === userId || f.userB === userId);
  }

  insertMessage(msg: DirectMessageItem): void {
    this.messages.push({ ...msg });
    if (this.messages.length > 500) {
      this.messages = this.messages.slice(-500);
    }
  }

  getMessagesForUser(userId: string): DirectMessageItem[] {
    return this.messages.filter((m) => m.fromId === userId || m.toId === userId);
  }

  markThreadRead(viewerId: string, peerId: string): void {
    for (const m of this.messages) {
      if (m.toId === viewerId && m.fromId === peerId && !m.read) {
        m.read = true;
      }
    }
  }
}

export interface SocialCallbacks {
  onSocialSync: (socketId: string, state: SocialSyncState) => void;
  onSocialNotify: (socketId: string, payload: SocialNotifyPayload) => void;
  onErrorToast: (socketId: string, err: ErrorToastPayload) => void;
  getPlayerRoomCode?: (playerId: string) => string | null;
}

export class SocialManager {
  private storage: SocialStorageBackend;
  private callbacks: SocialCallbacks;
  private socketToUser = new Map<string, string>();
  private userToSockets = new Map<string, Set<string>>();

  constructor(callbacks: SocialCallbacks, storage?: SocialStorageBackend) {
    this.callbacks = callbacks;
    this.storage = storage ?? new InMemorySocialStorage();
  }

  public registerPresence(
    socketId: string,
    profile: { sessionToken: string; name: string; avatarId: string }
  ): void {
    const userId = profile.sessionToken.trim();
    if (!userId) return;

    const prevUserId = this.socketToUser.get(socketId);
    if (prevUserId && prevUserId !== userId) {
      this.userToSockets.get(prevUserId)?.delete(socketId);
    }

    this.socketToUser.set(socketId, userId);
    let set = this.userToSockets.get(userId);
    if (!set) {
      set = new Set();
      this.userToSockets.set(userId, set);
    }
    set.add(socketId);

    const now = Date.now();
    this.storage.upsertUser({
      id: userId,
      name: profile.name.trim().slice(0, 18) || 'Pemain',
      avatarId: profile.avatarId || '😎',
      lastSeenAt: now,
    });

    this.syncUserAndConnectedFriends(userId);
  }

  public unregisterSocket(socketId: string): void {
    const userId = this.socketToUser.get(socketId);
    if (!userId) return;
    this.socketToUser.delete(socketId);
    const set = this.userToSockets.get(userId);
    if (set) {
      set.delete(socketId);
      if (set.size === 0) {
        this.userToSockets.delete(userId);
        const existing = this.storage.getUser(userId);
        if (existing) {
          this.storage.upsertUser({ ...existing, lastSeenAt: Date.now() });
        }
      }
    }
    this.syncConnectedFriendsOf(userId);
  }

  public recordCoPlayers(humanPlayerIds: string[]): void {
    const unique = Array.from(new Set(humanPlayerIds.filter(Boolean)));
    if (unique.length < 2) return;
    const now = Date.now();
    for (let i = 0; i < unique.length; i++) {
      for (let j = i + 1; j < unique.length; j++) {
        this.storage.recordRecentPair(unique[i], unique[j], now);
        this.storage.recordRecentPair(unique[j], unique[i], now);
      }
    }
    for (const id of unique) {
      this.syncUser(id);
    }
  }

  public sendFriendRequest(socketId: string, targetId: string): void {
    const myId = this.socketToUser.get(socketId);
    if (!myId || !targetId || myId === targetId) return;

    const target = this.storage.getUser(targetId);
    if (!target) {
      this.callbacks.onErrorToast(socketId, {
        code: 'USER_NOT_FOUND',
        message: 'Pemain tidak ditemukan.',
      });
      return;
    }

    const existing = this.storage.getFriendship(myId, targetId);
    const now = Date.now();

    if (existing?.status === 'accepted') {
      this.callbacks.onErrorToast(socketId, {
        code: 'ALREADY_FRIENDS',
        message: `${target.name} sudah ada di daftar temanmu.`,
      });
      return;
    }

    // Jika target sudah pernah mengirim permintaan ke kita -> otomatis terima!
    if (existing?.status === 'pending' && existing.userA === targetId && existing.userB === myId) {
      this.storage.upsertFriendship({ userA: targetId, userB: myId, status: 'accepted', updatedAt: now });
      this.syncUser(myId);
      this.syncUser(targetId);
      this.notifyUser(targetId, {
        kind: 'FRIEND_ACCEPTED',
        fromUser: this.toPublicUser(myId),
        message: `${this.toPublicUser(myId).name} menerima permintaan berteman!`,
      });
      return;
    }

    if (existing?.status === 'pending' && existing.userA === myId) {
      this.syncUser(myId);
      return;
    }

    this.storage.upsertFriendship({ userA: myId, userB: targetId, status: 'pending', updatedAt: now });
    this.syncUser(myId);
    this.syncUser(targetId);
    this.notifyUser(targetId, {
      kind: 'FRIEND_REQUEST',
      fromUser: this.toPublicUser(myId),
      message: `${this.toPublicUser(myId).name} mengajak berteman!`,
    });
  }

  public respondFriendRequest(socketId: string, requesterId: string, accept: boolean): void {
    const myId = this.socketToUser.get(socketId);
    if (!myId || !requesterId) return;
    const existing = this.storage.getFriendship(myId, requesterId);
    if (!existing || existing.status !== 'pending' || existing.userB !== myId) return;

    if (accept) {
      this.storage.upsertFriendship({
        userA: requesterId,
        userB: myId,
        status: 'accepted',
        updatedAt: Date.now(),
      });
      this.notifyUser(requesterId, {
        kind: 'FRIEND_ACCEPTED',
        fromUser: this.toPublicUser(myId),
        message: `${this.toPublicUser(myId).name} sekarang berteman denganmu!`,
      });
    } else {
      this.storage.deleteFriendship(myId, requesterId);
    }

    this.syncUser(myId);
    this.syncUser(requesterId);
  }

  public removeFriend(socketId: string, friendId: string): void {
    const myId = this.socketToUser.get(socketId);
    if (!myId || !friendId) return;
    this.storage.deleteFriendship(myId, friendId);
    this.syncUser(myId);
    this.syncUser(friendId);
  }

  public sendDirectMessage(
    socketId: string,
    params: { toPlayerId: string; text: string; inviteRoomCode?: string | null }
  ): boolean {
    const myId = this.socketToUser.get(socketId);
    if (!myId) return false;
    const targetId = params.toPlayerId?.trim();
    if (!targetId || targetId === myId) return false;

    const fs = this.storage.getFriendship(myId, targetId);
    if (!fs || fs.status !== 'accepted') {
      this.callbacks.onErrorToast(socketId, {
        code: 'NOT_FRIENDS',
        message: 'Tambahkan sebagai teman dulu sebelum mengirim pesan / ajakan mabar.',
      });
      return false;
    }

    const inviteRoomCode = params.inviteRoomCode
      ? params.inviteRoomCode.trim().toUpperCase().slice(0, 5)
      : null;
    const cleaned = params.text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
    const finalText =
      cleaned || (inviteRoomCode ? `Ayo mabar bareng di room ${inviteRoomCode}! 🃏` : '');
    if (!finalText) return false;

    const me = this.toPublicUser(myId);
    const msg: DirectMessageItem = {
      id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fromId: myId,
      toId: targetId,
      fromName: me.name,
      fromAvatar: me.avatarId,
      text: finalText,
      inviteRoomCode,
      createdAt: Date.now(),
      read: false,
    };

    this.storage.insertMessage(msg);
    this.syncUser(myId);
    this.syncUser(targetId);

    this.notifyUser(targetId, {
      kind: inviteRoomCode ? 'MABAR_INVITE' : 'DIRECT_MESSAGE',
      fromUser: me,
      message: finalText,
      inviteRoomCode,
    });
    return true;
  }

  public markThreadRead(socketId: string, peerId: string): void {
    const myId = this.socketToUser.get(socketId);
    if (!myId || !peerId) return;
    this.storage.markThreadRead(myId, peerId);
    this.syncUser(myId);
  }

  public notifyRoomMembershipChanged(playerIds: string[]): void {
    for (const pid of playerIds) {
      this.syncUserAndConnectedFriends(pid);
    }
  }

  private toPublicUser(userId: string): SocialUserProfile {
    const row = this.storage.getUser(userId);
    const isOnline = (this.userToSockets.get(userId)?.size ?? 0) > 0;
    const roomCode = isOnline ? (this.callbacks.getPlayerRoomCode?.(userId) ?? null) : null;
    return {
      id: userId,
      name: row?.name ?? 'Pemain',
      avatarId: row?.avatarId ?? '😎',
      isOnline,
      roomCode,
      lastSeenAt: row?.lastSeenAt ?? Date.now(),
    };
  }

  public buildSyncState(myId: string): SocialSyncState {
    const friendships = this.storage.getFriendshipsForUser(myId);
    const friends: SocialUserProfile[] = [];
    const incomingRequests: SocialUserProfile[] = [];
    const outgoingRequests: SocialUserProfile[] = [];

    for (const f of friendships) {
      const peerId = f.userA === myId ? f.userB : f.userA;
      const profile = this.toPublicUser(peerId);
      if (f.status === 'accepted') {
        friends.push(profile);
      } else if (f.userB === myId) {
        incomingRequests.push(profile);
      } else {
        outgoingRequests.push(profile);
      }
    }

    friends.sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || b.lastSeenAt - a.lastSeenAt);

    const recentRows = this.storage.getRecentPeers(myId);
    const recentPlayers: RecentCoPlayer[] = recentRows.map((r) => ({
      ...this.toPublicUser(r.peerId),
      lastPlayedAt: r.lastPlayedAt,
    }));

    const allMsgs = this.storage.getMessagesForUser(myId);
    const messagesByPeer: Record<string, DirectMessageItem[]> = {};
    let unreadDmCount = 0;

    for (const m of allMsgs) {
      const peerId = m.fromId === myId ? m.toId : m.fromId;
      if (!messagesByPeer[peerId]) messagesByPeer[peerId] = [];
      messagesByPeer[peerId].push(m);
      if (m.toId === myId && !m.read) {
        unreadDmCount++;
      }
    }
    for (const peerId of Object.keys(messagesByPeer)) {
      messagesByPeer[peerId].sort((a, b) => a.createdAt - b.createdAt);
      if (messagesByPeer[peerId].length > 40) {
        messagesByPeer[peerId] = messagesByPeer[peerId].slice(-40);
      }
    }

    return {
      myId,
      friends,
      incomingRequests,
      outgoingRequests,
      recentPlayers,
      messagesByPeer,
      unreadDmCount,
    };
  }

  public syncUser(userId: string): void {
    const sockets = this.userToSockets.get(userId);
    if (!sockets || sockets.size === 0) return;
    const state = this.buildSyncState(userId);
    for (const sid of sockets) {
      this.callbacks.onSocialSync(sid, state);
    }
  }

  private syncConnectedFriendsOf(userId: string): void {
    const friendships = this.storage.getFriendshipsForUser(userId);
    for (const f of friendships) {
      const peerId = f.userA === userId ? f.userB : f.userA;
      this.syncUser(peerId);
    }
  }

  private syncUserAndConnectedFriends(userId: string): void {
    this.syncUser(userId);
    this.syncConnectedFriendsOf(userId);
  }

  private notifyUser(userId: string, payload: SocialNotifyPayload): void {
    const sockets = this.userToSockets.get(userId);
    if (!sockets || sockets.size === 0) return;
    for (const sid of sockets) {
      this.callbacks.onSocialNotify(sid, payload);
    }
  }
}
