// 마을 하나에 붙는 실시간 허브 — Durable Object (WebSocket Hibernation)
// 마을 공용 시계(06:00~02:00)와 잠자리(하루 마감)를 이 안에서 관리합니다.
import { CLOCK, seasonLabel } from './game.js';
import { advanceDay, ensureDay } from './day.js';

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

  async syncClock() {
    const c = await this.loadClock();
    if (!c.running) return c;
    const now = Date.now();
    if (now < c.at) c.at = now;
    const mins = Math.floor((now - c.at) / CLOCK.msPerMinute);
    if (mins > 0) {
      c.minute += mins;
      c.at += mins * CLOCK.msPerMinute;
    }
    while (c.minute >= CLOCK.dayEnd && this.village) {
      const overflow = c.minute - CLOCK.dayEnd;
      if (this.dayBusy) break;
      this.dayBusy = true;
      try {
        const res = await advanceDay(this.env, this.village, c.day);
        c.day = res.day || c.day + 1;
        c.minute = CLOCK.dayStart + overflow;
        c.at = now;
        this.broadcast({ t: 'day', day: c.day, season: seasonLabel(c.day), reason: 'clock' });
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
      minuteAt: c.minute,
      at: c.at,
      running: c.running,
      season: seasonLabel(c.day),
      now: Date.now(),
      sleepFrom: CLOCK.sleepFrom,
      dayEnd: CLOCK.dayEnd,
      dayStart: CLOCK.dayStart,
      msPerMinute: CLOCK.msPerMinute,
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ── 내부 HTTP: 시계 조회 / 잠자기 / 테스트용 시계 조정 ──
    if (path.endsWith('/clock')) {
      await this.loadClock();
      await this.syncClock();
      return this.json(this.publicClock());
    }
    if (path.endsWith('/sleep') && request.method === 'POST') {
      const player = url.searchParams.get('p') || '';
      return this.json(await this.sleep(player));
    }
    if (path.endsWith('/setclock') && request.method === 'POST') {
      const c = await this.loadClock();
      const minute = Number(url.searchParams.get('m'));
      const day = Number(url.searchParams.get('d'));
      if (Number.isFinite(minute)) c.minute = Math.max(0, Math.min(1560, Math.round(minute)));
      if (Number.isFinite(day) && day > 0) c.day = Math.round(day);
      c.at = Date.now();
      await this.persist(true);
      return this.json(this.publicClock());
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('websocket only', { status: 426 });
    }
    const id = url.searchParams.get('p') || '';
    const name = url.searchParams.get('n') || '';
    const character = url.searchParams.get('ch') === 'girl' ? 'girl' : 'boy';
    const color = url.searchParams.get('co') || 'blue';
    const village = url.searchParams.get('v') || this.village || '';
    if (village) {
      this.village = village;
      const d = await ensureDay(this.env, village);
      const c = await this.loadClock();
      if (c.day !== d.day) {
        c.day = d.day;
        c.minute = CLOCK.dayStart;
        c.at = Date.now();
      }
      c.running = true;
      await this.persist(true);
    }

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
    await this.syncClock();
    server.send(JSON.stringify({ t: 'welcome', you: id, peers, clock: this.publicClock() }));
    this.broadcast({ t: 'join', player: { id, name, character, color, scene: 'village', x: 900, y: 640, dir: 'down' } }, server);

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

  async sleptToday(day) {
    const rows = await this.env.DB.prepare('SELECT player FROM sleeps WHERE village = ? AND day = ?')
      .bind(this.village, day).all();
    return new Set(rows.results.map((r) => r.player));
  }

  async sleep(player) {
    const c = await this.syncClock();
    if (!player) return { ok: false, error: 'auth' };
    const day = c.day;
    await this.env.DB.prepare(
      'INSERT INTO sleeps (village, day, player, ts) VALUES (?,?,?,?) ON CONFLICT(village,day,player) DO UPDATE SET ts = excluded.ts'
    ).bind(this.village, day, player, Date.now()).run();

    const players = await this.env.DB.prepare('SELECT id FROM players WHERE village = ?').bind(this.village).all();
    const others = players.results.map((r) => r.id).filter((id) => id !== player);
    const online = new Set();
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id) online.add(a.id);
    }
    const slept = await this.sleptToday(day);
    const waiting = others.some((id) => online.has(id) && !slept.has(id));

    if (waiting) {
      this.broadcast({ t: 'slept', from: player, day, mode: 'dream' }, null);
      return { ok: true, mode: 'dream', day, season: seasonLabel(day) };
    }

    const res = await advanceDay(this.env, this.village, day);
    const nextDay = res.day || day + 1;
    const cl = await this.loadClock();
    cl.day = nextDay;
    cl.minute = CLOCK.dayStart;
    cl.at = Date.now();
    cl.running = true;
    await this.persist(true);
    this.broadcast({ t: 'day', day: nextDay, season: seasonLabel(nextDay), reason: 'sleep' });
    return { ok: true, mode: 'morning', day: nextDay, season: seasonLabel(nextDay) };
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
    } else if (msg.t === 'clock') {
      await this.syncClock();
      try {
        ws.send(JSON.stringify({ t: 'clock', clock: this.publicClock() }));
      } catch {
        // 닫힌 소켓
      }
    } else if (msg.t === 'sleep') {
      const res = await this.sleep(me.id);
      try {
        ws.send(JSON.stringify({ t: 'slept', ...res }));
      } catch {
        // 닫힌 소켓
      }
    } else if (msg.t === 'ping') {
      await this.syncClock();
      ws.send(JSON.stringify({ t: 'pong', now: Date.now(), clock: this.publicClock() }));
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
    if (this.state.getWebSockets().length === 0) {
      await this.loadClock();
      await this.syncClock();
      this.clock.running = false;
      await this.persist(true);
    }
  }

  async webSocketError(ws) {
    const me = this.peerOf(ws);
    this.broadcast({ t: 'leave', id: me.id });
  }
}
