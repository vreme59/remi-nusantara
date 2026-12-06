import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { RoomSettings } from '../shared/types.js';
import { RoomManager } from './roomEngine.js';

const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(cors());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

const roomManager = new RoomManager({
  onStateSync: (_roomCode, socketId, state) => {
    io.to(socketId).emit('STATE_SYNC', { state });
  },
  onBroadcastAnimation: (roomCode, payload) => {
    io.to(roomCode).emit('ACTION_ANIMATION', payload);
  },
  onErrorToast: (socketId, err) => {
    io.to(socketId).emit('ERROR_TOAST', err);
  },
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    activeRooms: roomManager.getRoomCount(),
    uptimeSec: Math.round(process.uptime()),
  });
});

// Opsional untuk deploy gratis 1-service (Render/Railway/Fly.io): serve client/dist jika sudah di-build
const clientDistDir = path.resolve(import.meta.dirname, '../client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path === '/health') {
      next();
      return;
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on(
    'CREATE_ROOM',
    (payload: {
      name: string;
      avatarId: string;
      sessionToken: string;
      settings?: Partial<RoomSettings>;
    }) => {
      const room = roomManager.createRoom({
        socketId: socket.id,
        sessionToken: payload.sessionToken,
        name: payload.name,
        avatarId: payload.avatarId,
        settings: payload.settings,
      });
      void socket.join(room.roomCode);
    }
  );

  socket.on(
    'JOIN_ROOM',
    (payload: {
      roomCode: string;
      name: string;
      avatarId: string;
      sessionToken: string;
    }) => {
      const ok = roomManager.joinRoom({
        roomCode: payload.roomCode,
        socketId: socket.id,
        sessionToken: payload.sessionToken,
        name: payload.name,
        avatarId: payload.avatarId,
      });
      if (ok) {
        void socket.join(payload.roomCode.trim().toUpperCase());
      }
    }
  );

  socket.on('UPDATE_SETTINGS', (payload: { settings: Partial<RoomSettings> }) => {
    roomManager.updateSettings(socket.id, payload.settings);
  });

  socket.on('ADD_BOT', () => {
    roomManager.addBot(socket.id);
  });

  socket.on('REMOVE_BOT', (payload?: { botId?: string }) => {
    roomManager.removeBot(socket.id, payload?.botId);
  });

  socket.on('START_GAME', () => {
    roomManager.startGame(socket.id);
  });

  socket.on('DRAW_FROM_DECK', () => {
    roomManager.drawFromDeck(socket.id);
  });

  socket.on('DRAW_FROM_DISCARD', () => {
    roomManager.drawFromDiscard(socket.id);
  });

  socket.on('DISCARD_CARD', (payload: { cardId: string }) => {
    roomManager.discardCard(socket.id, payload.cardId);
  });

  socket.on('DECLARE_WIN', (payload: { finishCardId: string; groups: string[][] }) => {
    roomManager.declareWin(socket.id, payload.finishCardId, payload.groups);
  });

  socket.on('REQUEST_REMATCH', () => {
    roomManager.requestRematch(socket.id);
  });

  socket.on('TAKE_OVER_FROM_AUTOBOT', () => {
    roomManager.takeOverFromAutoBot(socket.id);
  });

  socket.on('LEAVE_ROOM', () => {
    roomManager.leaveCurrentRoom(socket.id);
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket.id);
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[Remi Nusantara Server] Authoritative WebSocket server listening on 0.0.0.0:${PORT}`);
});
