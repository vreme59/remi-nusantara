import { DurableObject } from 'cloudflare:workers';
import { WsRoomBridge } from './wsProtocol.js';

export interface Env {
  ROOMS: DurableObjectNamespace<RoomDurableObject>;
  ASSETS: Fetcher;
}

export class RoomDurableObject extends DurableObject<Env> {
  private bridge = new WsRoomBridge();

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
