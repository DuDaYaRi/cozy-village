// 포근한 마을 v6 — 마을 하나에 붙는 실시간 허브 (Durable Object)
// · 접속한 사람이 있을 때만 게임 시계가 흐릅니다.
// · 침대에서 잠들면 다음 날 아침 06:00 으로 넘어가며 출하 상자를 정산합니다.
import { CLOCK } from './world.js';
import { advanceDay, ensureVillage } from './day.js';

// v21 — 머리 위 이모티콘 5종. 서버는 이 목록 밖의 값을 버립니다(클라이언트 DOM/그림 오염 방지).
const EMOTES = new Set(['heart', 'hi', 'wow', 'star', 'note']);
const EMOTE_COOLDOWN = 1000;   // 1초에 한 번만 — 도배 방지

export class VillageHub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.clock = null;
    this.village = null;
    this.lastPersist = 0;
    this.dayBusy = false;
  }

  async loadClock() {
    if (this.clock) return this.clock;
    const saved = await this.state.storage.get('clock');
    this.clock = saved && typeof saved.day === 'number'
      ? { ...saved }
      : { day: 1, minute: CLOCK.dayStart, at: Date.now(), running: false };
    return this.clock;
  }

  async persist(force = false) {
    const now = Date.now();
    if (!force && now - this.lastPersist < 5000) return;
    this.lastPersist = now;
    await this.state.storage.put('clock', { ...this.clock });
    if (this.village) await this.state.storage.put('village', this.village);
  }

  /** 접속자가 없으면 시계를 멈춥니다. */
  async syncClock() {
    const c = await this.loadClock();
    const sockets = this.state.getWebSockets().length;
    if (!sockets) {
      if (c.running) {
        c.running = false;
        await this.persist(true);
      }
      return c;
    }
    if (!c.running) {
      c.running = true;
      c.at = Date.now();
    }
    const now = Date.now();
    if (now < c.at) c.at = now;
    const mins = Math.floor((now - c.at) / CLOCK.msPerMinute);
    if (mins > 0) {
      const before = c.minute;
      c.minute += mins;
      c.at += mins * CLOCK.msPerMinute;
      const bandBefore = Math.floor(before / 60);
      const bandAfter = Math.floor(c.minute / 60);
      if (bandAfter !== bandBefore) this.broadcast({ t: 'hour', minute: c.minute });
    }
    if (c.minute >= CLOCK.dayEnd && !this.dayBusy) {
      this.dayBusy = true;
      try {
        const res = await advanceDay(this.env, this.village, c.day, { passOut: true });
        if (res.ok) {
          c.day = res.day;
          c.minute = CLOCK.dayStart;
          c.at = now;
          this.broadcast({ t: 'day', day: c.day, reason: 'clock' });
        }
      } finally {
        this.dayBusy = false;
      }
    }
    await this.persist();
    return c;
  }

  publicClock() {
    const c = this.clock || { day: 1, minute: CLOCK.dayStart, at: Date.now(), running: false };
    return {
      day: c.day,
      minute: c.minute,
      at: c.at,
      running: c.running,
      now: Date.now(),
      dayStart: CLOCK.dayStart,
      dayEnd: CLOCK.dayEnd,
      msPerMinute: CLOCK.msPerMinute,
      sleepFrom: CLOCK.sleepFrom,
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const askedVillage = url.searchParams.get('v');
    if (askedVillage && !this.village) {
      this.village = askedVillage;
      const v = await ensureVillage(this.env, askedVillage);
      const c = await this.loadClock();
      if (c.day !== v.day) { c.day = v.day; c.minute = CLOCK.dayStart; c.at = Date.now(); }
      await this.persist(true);
    }

    if (path.endsWith('/clock')) {
      await this.loadClock();
      await this.syncClock();
      return this.json(this.publicClock());
    }
    // v21 — Worker(거리 판정)가 묻는 실시간 위치 목록. 토큰은 붙이지 않고 좌표·장면만 돌려줍니다.
    if (path.endsWith('/peers')) {
      return this.json({ peers: this.peerList() });
    }
    if (path.endsWith('/sleep') && request.method === 'POST') {
      const player = url.searchParams.get('p') || '';
      return this.json(await this.sleep(player));
    }
    if (path.endsWith('/setclock') && request.method === 'POST') {
      const c = await this.loadClock();
      const minute = Number(url.searchParams.get('m'));
      const day = Number(url.searchParams.get('d'));
      if (Number.isFinite(minute)) c.minute = Math.max(0, Math.min(CLOCK.dayEnd - 1, Math.round(minute)));
      if (Number.isFinite(day) && day > 0) c.day = Math.round(day);
      c.at = Date.now();
      await this.persist(true);
      return this.json(this.publicClock());
    }
    if (path.endsWith('/endday') && request.method === 'POST') {
      const c = await this.loadClock();
      const res = await advanceDay(this.env, this.village, c.day);
      if (res.ok) {
        c.day = res.day;
        c.minute = CLOCK.dayStart;
        c.at = Date.now();
        await this.persist(true);
        this.broadcast({ t: 'day', day: c.day, reason: 'test' });
      }
      return this.json({ ...res, clock: this.publicClock() });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('websocket only', { status: 426 });
    }

    const id = url.searchParams.get('p') || '';
    const village = url.searchParams.get('v') || this.village || '';
    const name = (url.searchParams.get('n') || '').slice(0, 12); // searchParams 가 이미 디코딩합니다
    const character = url.searchParams.get('ch') === 'girl' ? 'girl' : 'boy';
    const shirt = url.searchParams.get('sh') || 'blue';
    const slot = Number(url.searchParams.get('s') || 0);
    if (village) {
      this.village = village;
      const v = await ensureVillage(this.env, village);
      const c = await this.loadClock();
      if (c.day !== v.day) {
        c.day = v.day;
        c.minute = CLOCK.dayStart;
        c.at = Date.now();
      }
      c.running = true;
      c.at = Date.now();
      await this.persist(true);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);
    server.serializeAttachment({
      id, name, character, shirt, slot,
      x: slot === 1 ? 248 : 120, y: 156, dir: 'down', moving: false, scene: 'farm', tool: 'hoe', swing: 0,
    });

    const peers = [];
    for (const ws of this.state.getWebSockets()) {
      if (ws === server) continue;
      const a = ws.deserializeAttachment();
      if (a) peers.push({ ...a, online: true });
    }
    await this.syncClock();
    server.send(JSON.stringify({ t: 'welcome', you: id, peers, clock: this.publicClock() }));
    this.broadcast({ t: 'join', player: { id, name, character, shirt, slot, scene: 'farm', x: slot === 1 ? 248 : 120, y: 156, dir: 'down' } }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  json(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  broadcast(msg, except) {
    const text = JSON.stringify(msg);
    for (const ws of this.state.getWebSockets()) {
      if (ws === except) continue;
      try { ws.send(text); } catch { /* 닫힌 소켓 */ }
    }
  }

  peerOf(ws) {
    return ws.deserializeAttachment() || {};
  }

  /** 이 마을에 지금 붙어 있는 사람들의 위치 — 2인 협동 거리 판정용. */
  peerList() {
    const out = [];
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a || !a.id) continue;
      out.push({
        id: a.id, name: a.name || '', x: a.x, y: a.y,
        scene: a.scene || 'farm', dir: a.dir || 'down', workAt: Number(a.workAt) || 0,
      });
    }
    return out;
  }

  async sleptToday(day) {
    const rows = await this.env.DB.prepare('SELECT player FROM sleeps WHERE village = ? AND day = ?')
      .bind(this.village, day).all();
    return new Set(rows.results.map((r) => r.player));
  }

  async sleep(player) {
    const c = await this.syncClock();
    if (!player) return { ok: false, error: 'auth' };
    if (!this.village) return { ok: false, error: 'village' };
    const day = c.day;
    await this.env.DB.prepare(
      'INSERT INTO sleeps (village, day, player, ts) VALUES (?,?,?,?) ON CONFLICT(village,day,player) DO UPDATE SET ts = excluded.ts'
    ).bind(this.village, day, player, Date.now()).run();

    const players = await this.env.DB.prepare('SELECT id, slot FROM players WHERE village = ?').bind(this.village).all();
    const others = players.results.filter((r) => r.id !== player).map((r) => r.id);
    const online = new Set();
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id) online.add(a.id);
    }
    const slept = await this.sleptToday(day);
    const waiting = others.some((id) => online.has(id) && !slept.has(id));

    if (waiting) {
      this.broadcast({ t: 'slept', from: player, day, mode: 'dream' }, null);
      return { ok: true, mode: 'dream', day };
    }

    const res = await advanceDay(this.env, this.village, day);
    if (!res.ok) return { ok: false, error: 'day_busy', day };
    const cl = await this.loadClock();
    cl.day = res.day;
    cl.minute = CLOCK.dayStart;
    cl.at = Date.now();
    cl.running = this.state.getWebSockets().length > 0;
    await this.persist(true);
    this.broadcast({ t: 'day', day: res.day, reason: 'sleep' });
    return { ok: true, mode: 'morning', day: res.day, from: res.from };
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
      this.syncClock().catch(() => {});
      const a = {
        ...me,
        x: Math.round(Number(msg.x) || 0),
        y: Math.round(Number(msg.y) || 0),
        scene: String(msg.scene || 'farm').slice(0, 16),
        dir: ['up', 'down', 'left', 'right'].includes(msg.dir) ? msg.dir : 'down',
        moving: !!msg.moving,
        tool: String(msg.tool || 'hoe').slice(0, 10),
        swing: Math.max(0, Math.min(9, Number(msg.swing) || 0)),
      };
      // v21 — 도구를 휘두르는 순간을 '일하는 중'으로 기록(동시 작업 보너스 판정).
      if (a.swing) a.workAt = Date.now();
      ws.serializeAttachment(a);
      this.broadcast({ t: 'pos', p: a }, ws);
    } else if (msg.t === 'emote') {
      const e = String(msg.e || '');
      if (!EMOTES.has(e)) return;
      const a = this.peerOf(ws);
      const now = Date.now();
      if (now - (Number(a.lastEmote) || 0) < EMOTE_COOLDOWN) return;
      a.lastEmote = now;
      ws.serializeAttachment(a);
      this.broadcast({ t: 'emote', from: a.id, name: a.name || '', e }, ws);
    } else if (msg.t === 'bonus') {
      // 꾸밈용 — 협동 보너스가 났다는 사실만 알립니다(서버 상태는 따로 새로고침).
      const kind = String(msg.kind || '').slice(0, 12);
      this.broadcast({ t: 'bonus', from: me.id, name: me.name || '', kind, x: me.x, y: me.y }, ws);
    } else if (msg.t === 'gift') {
      const item = String(msg.item || '').slice(0, 24);
      const qty = Math.max(1, Math.min(999, Number(msg.qty) || 1));
      this.broadcast({ t: 'gift', from: me.id, name: me.name || '', to: String(msg.to || ''), item, qty }, ws);
    } else if (msg.t === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 80);
      if (!text) return;
      this.broadcast({ t: 'chat', from: me.id, name: me.name, text }, ws);
    } else if (msg.t === 'wave') {
      this.broadcast({ t: 'wave', from: me.id, name: me.name }, ws);
    } else if (msg.t === 'state') {
      this.broadcast({ t: 'state', from: me.id }, ws);
    } else if (msg.t === 'clock') {
      await this.syncClock();
      try { ws.send(JSON.stringify({ t: 'clock', clock: this.publicClock() })); } catch { /* noop */ }
    } else if (msg.t === 'sleep') {
      const res = await this.sleep(me.id);
      try { ws.send(JSON.stringify({ t: 'slept', ...res })); } catch { /* noop */ }
    } else if (msg.t === 'ping') {
      await this.syncClock();
      try { ws.send(JSON.stringify({ t: 'pong', now: Date.now(), clock: this.publicClock() })); } catch { /* noop */ }
    }
  }

  async webSocketClose(ws) {
    const me = this.peerOf(ws);
    this.broadcast({ t: 'leave', id: me.id });
    try { ws.close(1000, 'bye'); } catch { /* 이미 닫힘 */ }
    if (this.state.getWebSockets().length === 0) {
      await this.loadClock();
      this.clock.running = false;
      await this.persist(true);
    }
  }

  async webSocketError(ws) {
    const me = this.peerOf(ws);
    this.broadcast({ t: 'leave', id: me.id });
  }
}
