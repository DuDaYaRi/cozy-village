// 포근한 마을 — 서버 통신: REST API · 세션 · 웹소켓 · 시계 동기화
import { CLK, G, clamp } from './core.js';
import { CFG, S, applyState } from './state.js';
import { onNewDay, setDreamText } from './days.js';
import { pushChat, toast } from './hud.js';

export let session = null;        // { v, p, t }

// ── 서버 통신 ────────────────────────────────────────────
export async function api(path, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  const url = new URL(path, location.origin);
  let body = opts.body;
  if (method === 'GET') {
    if (session) { url.searchParams.set('v', session.v); url.searchParams.set('p', session.p); url.searchParams.set('t', session.t); }
  } else if (body && session) {
    body = { v: session.v, p: session.p, t: session.t, ...body };
  }
  const res = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) throw new Error('network');
  return data;
}

export function saveSession(s) { session = s; localStorage.setItem('cozy-v6-session', JSON.stringify(s)); }
/** 저장해 둔 세션을 다시 씁니다(localStorage 는 그대로 둡니다). */
export function restoreSession(s) { session = s; }
export function clearSession() { session = null; localStorage.removeItem('cozy-v6-session'); }

export let ws = null, wsRetry = 0, wsTimer = null;
export function connectWS() {
  if (!session) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const q = new URLSearchParams({
    v: session.v, p: session.p, t: session.t,
    ch: S?.me.character || 'boy', sh: S?.me.shirt || 'blue', s: String(S?.me.slot ?? 0),
    n: S?.me.name || '',
  });
  ws = new WebSocket(`${proto}://${location.host}/ws?${q}`);
  ws.onopen = () => { wsRetry = 0; };
  ws.onclose = () => {
    ws = null;
    if (!session) return;
    wsRetry++;
    wsTimer = setTimeout(connectWS, Math.min(15000, 800 * wsRetry));
  };
  ws.onerror = () => {};
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'welcome') {
      G.peers.clear();
      for (const p of m.peers || []) G.peers.set(p.id, { ...p, rx: p.x, ry: p.y });
      applyClock(m.clock);
    } else if (m.t === 'pos') {
      const prev = G.peers.get(m.p.id);
      const p = prev || { ...m.p, rx: m.p.x, ry: m.p.y, online: true };
      const wasSwing = !!p.swinging;
      Object.assign(p, m.p);
      p.online = true;
      p.swinging = !!m.p.swing;
      if (p.swinging && !wasSwing) p.swingAt = performance.now();
      G.peers.set(p.id, p);
    } else if (m.t === 'join') {
      if (m.player.id !== S?.me.id) {
        G.peers.set(m.player.id, { ...m.player, rx: m.player.x, ry: m.player.y, online: true });
        toast(`${m.player.name} 님이 마을에 들어왔어요`);
      }
    } else if (m.t === 'leave') {
      G.peers.delete(m.id);
    } else if (m.t === 'clock') {
      applyClock(m.clock);
    } else if (m.t === 'pong') {
      applyClock(m.clock);
    } else if (m.t === 'hour') {
      G.hourPing = performance.now();
    } else if (m.t === 'state') {
      refreshStateSoon();
    } else if (m.t === 'day') {
      onNewDay(m.day, m.reason);
    } else if (m.t === 'slept') {
      if (m.mode === 'dream' && m.from !== S?.me.id) {
        // 친구가 잠들었어요 — 나도 자면 아침
        if (G.dream) setDreamText('친구가 잠들었어요. 이제 침대에서 자면 아침이 와요.');
      }
    } else if (m.t === 'chat') {
      pushChat(m.name, m.text, m.from === S?.me.id);
    } else if (m.t === 'wave') {
      const p = G.peers.get(m.from);
      if (p) p.waveUntil = performance.now() + 1400;
    } else if (m.t === 'emote') {
      // v21 — 친구 머리 위 이모티콘. 이벤트로만 오므로 새로 접속한 사람에게는 안 보입니다.
      const p = G.peers.get(m.from);
      if (p) { p.emote = m.e; p.emoteUntil = performance.now() + 1300; }
    } else if (m.t === 'bonus') {
      // 협동 보너스 — 두 사람 사이에 작은 하트가 떠오릅니다(꾸밈용).
      const p = G.peers.get(m.from);
      if (p) (G.coopFx || (G.coopFx = [])).push({ x: (p.rx + G.player.x) / 2, y: (p.ry + G.player.y) / 2 - 30, at: performance.now(), kind: m.kind || 'bonus' });
    } else if (m.t === 'gift') {
      // 내가 받은 선물만 알림 — 재고는 state 새로고침이 반영합니다.
      if (m.to === S?.me?.id) {
        toast(`${m.name} 님이 ${(CFG.items[m.item] || {}).name || m.item} ${m.qty}개를 건넸어요`, 2600);
      }
    }
  };
}

/** v21 — 친구 화면에 협동 보너스 연출을 알립니다. */
export function sendBonus(kind) {
  try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'bonus', kind })); } catch { /* noop */ }
}

/** v21 — 아이템을 건넨 사실을 친구 화면에 알립니다(서버 상태는 응답이 따로 반영). */
export function sendGiftMsg(to, item, qty) {
  try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'gift', to, item, qty })); } catch { /* noop */ }
}

export function sendPos(force = false) {
  if (!ws || ws.readyState !== 1) return;
  const now = performance.now();
  if (!force && now - (sendPos.last || 0) < 100) return;
  sendPos.last = now;
  const p = G.player;
  ws.send(JSON.stringify({
    t: 'pos', x: Math.round(p.x), y: Math.round(p.y), dir: p.dir,
    moving: p.moving, scene: G.scene, tool: G.tool, swing: G.swing > 0 ? 1 : 0,
  }));
}

export function applyClock(c) {
  if (!c) return;
  CLK.day = c.day;
  CLK.minuteAt = c.minute;
  CLK.at = c.at;
  CLK.running = c.running;
  CLK.synced = true;
}

export function clockMinute() {
  const m = CLK.minuteAt + (CLK.running ? (Date.now() - CLK.at) / 700 : 0);
  return clamp(m, 360, 1560);
}

export let refreshTimer = null;
export function refreshStateSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    // 내 동작 응답을 기다리는 중이면 미룹니다 — 그 응답이 더 새 상태를 가져오고,
    // 옛 상태가 방금 즉시 반영한 화면을 잠깐 되돌리는 깜빡임을 막습니다.
    if (G.inflight > 0) { refreshStateSoon(); return; }
    // v19 — 받아 오는 사이에 새 동작을 보냈으면(seq 가 바뀌면) 이 상태는 그 동작 전 것이라 버립니다.
    const seq = G.actSeq || 0;
    try {
      const st = await api('/api/state');
      if (st.ok && !(G.inflight > 0) && (G.actSeq || 0) === seq) applyState(st);
      else if (st.ok) refreshStateSoon();
    } catch { /* noop */ }
  }, 160);
}

/** 내가 농장을 바꿨다고 친구에게 알립니다 — 친구 화면이 15초 폴링을 기다리지 않고 바로 새로 받습니다. */
export function notifyPeers() {
  try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'state' })); } catch { /* noop */ }
}
