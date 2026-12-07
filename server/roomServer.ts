import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { WsRoomBridge } from './wsProtocol.js';

const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(cors());

const httpServer = http.createServer(app);
const bridge = new WsRoomBridge();

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    activeRooms: bridge.manager.getRoomCount(),
    uptimeSec: Math.round(process.uptime()),
  });
});

// Fallback production lokal/VPS: serve client/dist jika sudah di-build
const clientDistDir = path.resolve(import.meta.dirname, '../client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/ws') || req.path === '/health') {
      next();
      return;
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws) => {
  const socketId = crypto.randomUUID();
  bridge.registerSocket(socketId, ws);

  ws.on('message', (data) => {
    bridge.handleMessage(socketId, data.toString());
  });

  ws.on('close', () => {
    bridge.unregisterSocket(socketId);
  });

  ws.on('error', () => {
    bridge.unregisterSocket(socketId);
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[Remi Nusantara Server] Authoritative WebSocket server listening on 0.0.0.0:${PORT}`);
});
