// 포근한 마을 — wrangler 없이 돌아가는 로컬 서버 (테스트용)
// · D1 → node:sqlite, Durable Object → 메모리 인스턴스, WebSocket → 직접 구현한 RFC6455 프레임
// · 사용: node tests/local-server.mjs [port]   (TEST_MODE=1 로 디버그 API가 열립니다)
// 운영 배포에는 쓰이지 않습니다. 운영은 그대로 `wrangler deploy` 입니다.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8787);

// ── 101 응답을 허용하는 Response ─────────────────────────
const BaseResponse = globalThis.Response;
class CFResponse extends BaseResponse {
  constructor(body, init = {}) {
    if (init && init.status === 101) {
      super(null, { status: 200 });
      this._upgrade = init.webSocket;
    } else {
      super(body, init);
    }
  }
  get status() { return this._upgrade ? 101 : super.status; }
  get webSocket() { return this._upgrade || null; }
}
globalThis.Response = CFResponse;

// ── WebSocketPair ────────────────────────────────────────
class PairSocket {
  constructor() { this.peer = null; this.listeners = {}; this.attachment = null; this.readyState = 1; this.sink = null; }
  send(data) {
    if (this.readyState !== 1) throw new Error('closed');
    if (this.peer && this.peer.sink) this.peer.sink(data);
    else if (this.peer) (this.peer.queue || (this.peer.queue = [])).push(data); // 101 응답 전에 보낸 것(welcome 등)은 모아 둡니다
  }
  close() { this.readyState = 3; if (this.peer && this.peer.onclose) this.peer.onclose(); }
  serializeAttachment(v) { this.attachment = JSON.parse(JSON.stringify(v)); }
  deserializeAttachment() { return this.attachment; }
}
globalThis.WebSocketPair = class {
  constructor() {
    const a = new PairSocket(), b = new PairSocket();
    a.peer = b; b.peer = a;
    this[0] = a; this[1] = b;
  }
};

// ── D1 (node:sqlite) ─────────────────────────────────────
// DB_FILE 을 주면 파일 DB 를 씁니다(업그레이드 시나리오 검증용). MIGRATE_FROM=0006 이면 그 번호부터만 적용합니다.
const db = new DatabaseSync(process.env.DB_FILE || ':memory:');
for (const f of fs.readdirSync(path.join(ROOT, 'migrations')).sort()) {
  if (process.env.MIGRATE_FROM && f < process.env.MIGRATE_FROM) continue;
  if (f.endsWith('.sql')) db.exec(fs.readFileSync(path.join(ROOT, 'migrations', f), 'utf8'));
}
// 실제 D1 은 네트워크 왕복이라, 동시에 들어온 요청이 문장 사이사이에 끼어듭니다.
// 그 경합을 재현하도록 D1 호출마다 이벤트 루프를 한 번 양보합니다(D1_YIELD=0 이면 끔).
const D1_YIELD = process.env.D1_YIELD !== '0';
const tick = () => (D1_YIELD ? new Promise((r) => setImmediate(r)) : Promise.resolve());
class Stmt {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...args) {
    for (const a of args) if (a === undefined) throw new Error('D1_TYPE_ERROR: undefined bind in ' + this.sql);
    const s = new Stmt(this.sql); s.args = args.map((a) => (typeof a === 'boolean' ? (a ? 1 : 0) : a)); return s;
  }
  async first(col) {
    await tick();
    const row = db.prepare(this.sql).get(...this.args);
    if (!row) return null;
    const plain = { ...row };
    return col ? plain[col] : plain;
  }
  async all() { await tick(); return { results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })), success: true }; }
  async run() {
    await tick();
    const r = db.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  runSync() { return db.prepare(this.sql).run(...this.args); }
}
const D1 = {
  prepare: (sql) => new Stmt(sql),
  async batch(list) {
    await tick();
    db.exec('BEGIN');
    try {
      // D1 처럼 batch 안의 SELECT(·RETURNING)는 results 를 돌려줍니다(PR #2 의 buildState 가 batch 로 읽습니다).
      const out = list.map((s) => {
        if (/^\s*(SELECT|WITH)\b/i.test(s.sql) || /\bRETURNING\b/i.test(s.sql)) {
          const rows = db.prepare(s.sql).all(...s.args).map((r) => ({ ...r }));
          return { success: true, results: rows, meta: { changes: /^\s*(SELECT|WITH)\b/i.test(s.sql) ? 0 : rows.length } };
        }
        const r = s.runSync();
        return { success: true, results: [], meta: { changes: Number(r.changes) } };
      });
      db.exec('COMMIT');
      return out;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  },
  exec: async (sql) => db.exec(sql),
};

// ── Durable Object ───────────────────────────────────────
const env = { DB: D1, TEST_MODE: '1' };
const { default: worker, VillageHub } = await import(path.join(ROOT, 'src/worker.js'));
const hubs = new Map();
function hubInstance(name) {
  if (hubs.has(name)) return hubs.get(name);
  const store = new Map();
  const sockets = new Set();
  const state = {
    storage: {
      get: async (k) => (store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : undefined),
      put: async (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); },
      delete: async (k) => store.delete(k),
    },
    getWebSockets: () => [...sockets].filter((s) => s.readyState === 1),
    acceptWebSocket: (ws) => {
      sockets.add(ws);
      ws.sink = (data) => { inst.webSocketMessage(ws, data).catch((e) => console.error('[hub msg]', e)); };
      ws.onclose = () => { ws.readyState = 3; sockets.delete(ws); inst.webSocketClose(ws, 1000, 'bye', true).catch(() => {}); };
    },
  };
  const inst = new VillageHub(state, env);
  hubs.set(name, inst);
  return inst;
}
env.VILLAGE_HUB = {
  idFromName: (n) => n,
  get: (id) => ({
    fetch: (input, init) => {
      const req = input instanceof Request ? input : new Request(input, init);
      return hubInstance(id).fetch(req);
    },
  }),
};

// ── 정적 파일 ────────────────────────────────────────────
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
env.ASSETS = {
  fetch: async (req) => {
    const u = new URL(req.url);
    let p = path.join(ROOT, 'public', decodeURIComponent(u.pathname));
    if (!p.startsWith(path.join(ROOT, 'public'))) return new Response('no', { status: 403 });
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) p = path.join(ROOT, 'public', 'index.html');
    return new Response(fs.readFileSync(p), { headers: { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' } });
  },
};

// ── WebSocket 프레임 ─────────────────────────────────────
function encodeFrame(text, opcode = 1) {
  const payload = Buffer.from(text);
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}
function bridgeSocket(sock, client) {
  // client = 워커가 돌려준 쪽 소켓. 서버 쪽(DO)에서 보내면 client.sink 로 들어옵니다.
  client.sink = (data) => { try { sock.write(encodeFrame(String(data))); } catch { /* noop */ } };
  for (const data of client.queue || []) client.sink(data);
  client.queue = [];
  let buf = Buffer.alloc(0);
  let closed = false;
  const shut = () => { if (closed) return; closed = true; client.readyState = 3; if (client.peer && client.peer.onclose) client.peer.onclose(); };
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 0x80;
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) {
        const mask = buf.subarray(off, off + 4);
        payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
      }
      buf = buf.subarray(need);
      if (op === 8) { try { sock.write(encodeFrame('', 8)); } catch { /* noop */ } sock.end(); shut(); return; }
      if (op === 9) { try { sock.write(encodeFrame(payload.toString(), 10)); } catch { /* noop */ } continue; }
      if (op === 1 || op === 2) client.send(payload.toString());
    }
  });
  sock.on('close', shut);
  sock.on('error', shut);
}

function toRequest(req, body) {
  const url = `http://${req.headers.host || '127.0.0.1'}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  return new Request(url, { method: req.method, headers, body: body && body.length && req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined });
}

const server = http.createServer(async (req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    try {
      const out = await worker.fetch(toRequest(req, Buffer.concat(chunks)), env);
      const headers = {};
      out.headers.forEach((v, k) => { headers[k] = v; });
      res.writeHead(out.status, headers);
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) {
      console.error('[worker]', e);
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end(String(e && e.stack || e));
    }
  });
});
server.on('upgrade', async (req, sock) => {
  try {
    const out = await worker.fetch(toRequest(req), env);
    if (out.status !== 101 || !out.webSocket) {
      sock.end(`HTTP/1.1 ${out.status} X\r\nContent-Type: application/json\r\n\r\n${await out.text()}`);
      return;
    }
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    bridgeSocket(sock, out.webSocket);
  } catch (e) {
    console.error('[ws]', e);
    sock.destroy();
  }
});
server.listen(PORT, '127.0.0.1', () => console.log(`cozy-village local on http://127.0.0.1:${PORT}`));
