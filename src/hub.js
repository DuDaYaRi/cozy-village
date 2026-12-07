// 마을 하나에 붙는 실시간 허브 — Durable Object (WebSocket Hibernation)
export class VillageHub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('websocket only', { status: 426 });
    }
    const url = new URL(request.url);
    const id = url.searchParams.get('p') || '';
    const name = url.searchParams.get('n') || '';
    const character = url.searchParams.get('ch') === 'girl' ? 'girl' : 'boy';
    const color = url.searchParams.get('co') || 'blue';
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);
    server.serializeAttachment({ id, name, character, color, scene: 'village', x: 900, y: 640, dir: 'down', moving: false });

    const peers = [];
    for (const ws of this.state.getWebSockets()) {
      if (ws === server) continue;
      const a = ws.deserializeAttachment();
      if (a) peers.push({ ...a, online: true });
    }
    server.send(JSON.stringify({ t: 'welcome', you: id, peers }));
    this.broadcast({ t: 'join', player: { id, name, character, color, scene: 'village', x: 900, y: 640, dir: 'down' } }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(msg, except) {
    const text = JSON.stringify(msg);
    for (const ws of this.state.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(text);
      } catch {
        // 닫힌 소켓은 무시
      }
    }
  }

  peerOf(ws) {
    return ws.deserializeAttachment() || {};
  }

  async webSocketMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    const me = this.peerOf(ws);
    if (!me.id) return;

    if (msg.t === 'pos') {
      const a = {
        ...me,
        x: Math.round(Number(msg.x) || 0),
        y: Math.round(Number(msg.y) || 0),
        scene: String(msg.scene || 'village').slice(0, 24),
        dir: ['up', 'down', 'left', 'right'].includes(msg.dir) ? msg.dir : 'down',
        moving: !!msg.moving,
        house: msg.house || null,
      };
      ws.serializeAttachment(a);
      this.broadcast({ t: 'pos', p: a }, ws);
    } else if (msg.t === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 60);
      if (!text) return;
      this.broadcast({ t: 'chat', from: me.id, name: me.name, text, scene: me.scene }, ws);
    } else if (msg.t === 'emoji') {
      const k = String(msg.k || '').slice(0, 8);
      if (!k) return;
      this.broadcast({ t: 'emoji', from: me.id, name: me.name, k, scene: me.scene }, ws);
    } else if (msg.t === 'state') {
      this.broadcast({ t: 'state', from: me.id }, ws);
    } else if (msg.t === 'ping') {
      ws.send(JSON.stringify({ t: 'pong', now: Date.now() }));
    }
  }

  async webSocketClose(ws) {
    const me = this.peerOf(ws);
    this.broadcast({ t: 'leave', id: me.id });
    try {
      ws.close(1000, 'bye');
    } catch {
      // 이미 닫힘
    }
  }

  async webSocketError(ws) {
    const me = this.peerOf(ws);
    this.broadcast({ t: 'leave', id: me.id });
  }
}
