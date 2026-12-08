import { DurableObject } from 'cloudflare:workers';
import { DirectMessageItem } from '../shared/types.js';
import { SocialStorageBackend, StoredFriendshipRow, StoredUserRow } from './socialEngine.js';
import { WsRoomBridge } from './wsProtocol.js';

export interface Env {
  ROOMS: DurableObjectNamespace<RoomDurableObject>;
  ASSETS: Fetcher;
}

class SqliteSocialStorage implements SocialStorageBackend {
  private sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.sql = sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS social_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        avatar_id TEXT NOT NULL,
        last_seen_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS social_recent (
        user_id TEXT NOT NULL,
        peer_id TEXT NOT NULL,
        last_played_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, peer_id)
      );
      CREATE TABLE IF NOT EXISTS social_friendships (
        pair_key TEXT PRIMARY KEY,
        user_a TEXT NOT NULL,
        user_b TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS social_messages (
        id TEXT PRIMARY KEY,
        from_id TEXT NOT NULL,
        to_id TEXT NOT NULL,
        from_name TEXT NOT NULL,
        from_avatar TEXT NOT NULL,
        text TEXT NOT NULL,
        invite_room_code TEXT,
        created_at INTEGER NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0
      );
    `);
  }

  private pairKey(a: string, b: string): string {
    return a < b ? `${a}::${b}` : `${b}::${a}`;
  }

  upsertUser(user: StoredUserRow): void {
    this.sql.exec(
      `INSERT INTO social_users (id, name, avatar_id, last_seen_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         avatar_id = excluded.avatar_id,
         last_seen_at = excluded.last_seen_at`,
      user.id,
      user.name,
      user.avatarId,
      user.lastSeenAt
    );
  }

  getUser(id: string): StoredUserRow | null {
    const rows = Array.from(
      this.sql.exec<{ id: string; name: string; avatar_id: string; last_seen_at: number }>(
        `SELECT id, name, avatar_id, last_seen_at FROM social_users WHERE id = ?`,
        id
      )
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      avatarId: String(r.avatar_id),
      lastSeenAt: Number(r.last_seen_at),
    };
  }

  recordRecentPair(userId: string, peerId: string, playedAt: number): void {
    if (userId === peerId) return;
    this.sql.exec(
      `INSERT INTO social_recent (user_id, peer_id, last_played_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, peer_id) DO UPDATE SET last_played_at = excluded.last_played_at`,
      userId,
      peerId,
      playedAt
    );
    this.sql.exec(
      `DELETE FROM social_recent
       WHERE user_id = ? AND peer_id NOT IN (
         SELECT peer_id FROM social_recent WHERE user_id = ? ORDER BY last_played_at DESC LIMIT 20
       )`,
      userId,
      userId
    );
  }

  getRecentPeers(userId: string): { peerId: string; lastPlayedAt: number }[] {
    const rows = Array.from(
      this.sql.exec<{ peer_id: string; last_played_at: number }>(
        `SELECT peer_id, last_played_at FROM social_recent WHERE user_id = ? ORDER BY last_played_at DESC LIMIT 20`,
        userId
      )
    );
    return rows.map((r) => ({
      peerId: String(r.peer_id),
      lastPlayedAt: Number(r.last_played_at),
    }));
  }

  getFriendship(userA: string, userB: string): StoredFriendshipRow | null {
    const rows = Array.from(
      this.sql.exec<{ user_a: string; user_b: string; status: string; updated_at: number }>(
        `SELECT user_a, user_b, status, updated_at FROM social_friendships WHERE pair_key = ?`,
        this.pairKey(userA, userB)
      )
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      userA: String(r.user_a),
      userB: String(r.user_b),
      status: r.status === 'accepted' ? 'accepted' : 'pending',
      updatedAt: Number(r.updated_at),
    };
  }

  upsertFriendship(row: StoredFriendshipRow): void {
    this.sql.exec(
      `INSERT INTO social_friendships (pair_key, user_a, user_b, status, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(pair_key) DO UPDATE SET
         user_a = excluded.user_a,
         user_b = excluded.user_b,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      this.pairKey(row.userA, row.userB),
      row.userA,
      row.userB,
      row.status,
      row.updatedAt
    );
  }

  deleteFriendship(userA: string, userB: string): void {
    this.sql.exec(
      `DELETE FROM social_friendships WHERE pair_key = ?`,
      this.pairKey(userA, userB)
    );
  }

  getFriendshipsForUser(userId: string): StoredFriendshipRow[] {
    const rows = Array.from(
      this.sql.exec<{ user_a: string; user_b: string; status: string; updated_at: number }>(
        `SELECT user_a, user_b, status, updated_at FROM social_friendships WHERE user_a = ? OR user_b = ?`,
        userId,
        userId
      )
    );
    return rows.map((r) => ({
      userA: String(r.user_a),
      userB: String(r.user_b),
      status: r.status === 'accepted' ? 'accepted' : 'pending',
      updatedAt: Number(r.updated_at),
    }));
  }

  insertMessage(msg: DirectMessageItem): void {
    this.sql.exec(
      `INSERT INTO social_messages (id, from_id, to_id, from_name, from_avatar, text, invite_room_code, created_at, is_read)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      msg.id,
      msg.fromId,
      msg.toId,
      msg.fromName,
      msg.fromAvatar,
      msg.text,
      msg.inviteRoomCode ?? null,
      msg.createdAt,
      msg.read ? 1 : 0
    );
  }

  getMessagesForUser(userId: string): DirectMessageItem[] {
    const rows = Array.from(
      this.sql.exec<{
        id: string;
        from_id: string;
        to_id: string;
        from_name: string;
        from_avatar: string;
        text: string;
        invite_room_code: string | null;
        created_at: number;
        is_read: number;
      }>(
        `SELECT id, from_id, to_id, from_name, from_avatar, text, invite_room_code, created_at, is_read
         FROM social_messages
         WHERE from_id = ? OR to_id = ?
         ORDER BY created_at DESC
         LIMIT 200`,
        userId,
        userId
      )
    );
    return rows
      .reverse()
      .map((r) => ({
        id: String(r.id),
        fromId: String(r.from_id),
        toId: String(r.to_id),
        fromName: String(r.from_name),
        fromAvatar: String(r.from_avatar),
        text: String(r.text),
        inviteRoomCode: r.invite_room_code ? String(r.invite_room_code) : null,
        createdAt: Number(r.created_at),
        read: Number(r.is_read) === 1,
      }));
  }

  markThreadRead(viewerId: string, peerId: string): void {
    this.sql.exec(
      `UPDATE social_messages SET is_read = 1 WHERE to_id = ? AND from_id = ? AND is_read = 0`,
      viewerId,
      peerId
    );
  }
}

export class RoomDurableObject extends DurableObject<Env> {
  private bridge: WsRoomBridge;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const socialStorage = new SqliteSocialStorage(ctx.storage.sql);
    this.bridge = new WsRoomBridge({ socialStorage });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({
        ok: true,
        activeRooms: this.bridge.manager.getRoomCount(),
        runtime: 'cloudflare-durable-object',
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket Upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    server.accept();
    const socketId = crypto.randomUUID();
    this.bridge.registerSocket(socketId, server);

    server.addEventListener('message', (evt: MessageEvent) => {
      if (typeof evt.data === 'string') {
        this.bridge.handleMessage(socketId, evt.data);
      }
    });

    server.addEventListener('close', () => {
      this.bridge.unregisterSocket(socketId);
    });

    server.addEventListener('error', () => {
      this.bridge.unregisterSocket(socketId);
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/ws' || url.pathname === '/health') {
      const id = env.ROOMS.idFromName('global-lobby');
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};
