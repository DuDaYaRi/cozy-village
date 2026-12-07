// 포근한 마을 — 클라이언트
// 캔버스 렌더링 · 이동/충돌 · 실시간 동기화 · 꾸미기 · 주민 대화

// ─────────────────────────────────────────────────────────────
// 0. 기본 상수
// ─────────────────────────────────────────────────────────────
const WORLD = { w: 1800, h: 1300 };
const TILE = 48;
const LOFT_ROWS = 3;
const SEAT = { blue: '#7fa8d9', peach: '#e8a08a', green: '#8bb08a', lilac: '#b19cd0' };
const HOUSE_POS = [
  { x: 420, y: 500 },
  { x: 1380, y: 500 },
];
const VILLAGER_POS = { dari: { x: 590, y: 800 }, momo: { x: 1120, y: 600 }, bori: { x: 1400, y: 760 } };
const SPOTS = [
  { id: 's1', item: 'i-flower', x: 480, y: 720 },
  { id: 's2', item: 'i-flower', x: 660, y: 900 },
  { id: 's3', item: 'i-flower', x: 1080, y: 760 },
  { id: 's4', item: 'i-berry', x: 300, y: 330 },
  { id: 's5', item: 'i-berry', x: 700, y: 250 },
  { id: 's6', item: 'i-berry', x: 1560, y: 330 },
  { id: 's7', item: 'i-shell', x: 520, y: 1060 },
  { id: 's8', item: 'i-shell', x: 1270, y: 1060 },
  { id: 's9', item: 'i-mushroom', x: 330, y: 1150 },
  { id: 's10', item: 'i-mushroom', x: 1440, y: 1130 },
  { id: 's11', item: 'i-butterfly', x: 980, y: 800 },
  { id: 's12', item: 'i-butterfly', x: 1250, y: 280 },
];
let KEYHINT = 'E';
const COLLECT_NAMES = { 'i-flower': '들꽃', 'i-berry': '들딸기', 'i-shell': '조개껍데기', 'i-mushroom': '버섯', 'i-butterfly': '나비' };
const COLLECT_SELL = { 'i-flower': 12, 'i-berry': 10, 'i-shell': 15, 'i-mushroom': 18, 'i-butterfly': 25 };
const FURNITURE = {
  'f-bed': { name: '포근한 침대', price: 220, w: 76, h: 96, solid: true },
  'f-sofa': { name: '연둣빛 소파', price: 260, w: 96, h: 48, solid: true },
  'f-table': { name: '둥근 원목 테이블', price: 180, w: 68, h: 68, solid: true },
  'f-shelf': { name: '책장', price: 240, w: 58, h: 30, solid: true },
  'f-plant': { name: '화분', price: 60, w: 40, h: 40, solid: true },
  'f-rug': { name: '둥근 러그', price: 90, w: 104, h: 70, solid: false },
  'f-lamp': { name: '스탠드 조명', price: 120, w: 34, h: 34, solid: true },
  'f-guitar': { name: '어쿠스틱 기타', price: 300, w: 34, h: 46, solid: true },
  'f-teatable': { name: '다과 테이블', price: 160, w: 62, h: 42, solid: true },
  'f-clock': { name: '벽시계', price: 110, w: 38, h: 12, solid: false },
  'f-chair': { name: '원목 의자', price: 70, w: 34, h: 34, solid: true },
  'f-dresser': { name: '서랍장', price: 200, w: 58, h: 36, solid: true },
};
const VILLAGERS = {
  dari: { name: '달이', role: '정원지기' },
  momo: { name: '모모', role: '찻집 주인' },
  bori: { name: '보리', role: '목수' },
};
const EXPAND_COST = 600;

// ─────────────────────────────────────────────────────────────
// 1. 대사 (자연스러운 한국어 — 마을 사람들의 말투)
// ─────────────────────────────────────────────────────────────
const LINES = {
  dari: {
    1: [
      '어서 와요. 발소리만 들어도 누가 왔는지 알 것 같아요.',
      '이 꽃밭, 아침마다 조금씩 달라져요. 어제는 안 보이던 새싹이 하나 올라왔더라고요.',
      '물은 한 번에 듬뿍 주는 것보다 조금씩 자주 주는 게 좋아요. 사람 마음도 그런 것 같고요.',
    ],
    2: [
      '요즘 연못가에 앉아 있으면 시간이 참 천천히 가요. 다음엔 같이 앉아 있어 봐요.',
      '지나간 자리마다 이상하게 꽃이 더 잘 피어요. …기분 탓일까요?',
      '손에 흙 묻는 게 싫으시면 제가 다 심어 놓을게요. 옆에서 봐 주기만 해도 좋아요.',
    ],
    3: [
      '오늘은 마음이 좀 들떠서 아침에 일찍 일어났어요. 왜인지는 비밀이에요.',
      '마을 사람들이 다정해서 좋아요. …특히 당신은 조금 더 다정하고요.',
      '이 화단에 새로 씨앗을 심었어요. 봄이 오면 제일 먼저 보여 드릴게요.',
    ],
    4: [
      '힘든 날에는 꼭 말해요. 들어주는 일이라면 저는 하루 종일도 괜찮으니까요.',
      '아끼는 씨앗이 하나 있는데, 직접 심어 주면 좋겠어요. 제 손보다 정성이 담길 것 같아서요.',
    ],
    5: [
      '이 마을에 살면서 제일 잘한 일은, 당신이 이웃이 된 거예요.',
      '우리 이렇게 오래오래 같이 살아요. 꽃이 지고 다시 피어도요.',
    ],
  },
  momo: {
    1: [
      '…왔어요? 앉든가 하세요. 차는 안 물어볼 거예요. 어차피 마실 거잖아요.',
      '오늘 케이크는 좀 실패했어요. 그래도 먹을 만하니까 한 조각 드세요.',
      '손님은 셋까지만 받아요. …당신이 마지막이에요. 이런 말은 원래 안 하는 건데.',
    ],
    2: [
      '딸기 타르트 연습 중이에요. 당신한테는 아직 안 보여 줄 거예요. 실패하면 창피하니까.',
      '요즘 다과 테이블을 자꾸 바꿔요. …당신이 좋아하는 자리에 두고 싶어서요. 아, 지금 건 그냥 흘려들어요.',
      '찻잔은 따뜻할 때 마셔야 해요. 식으면 맛이 없어요. 기다리는 건 그렇게 오래 하지 말고요.',
    ],
    3: [
      '흥, 요즘 우리 집 앞을 자꾸 지나가더라고요. …뭐, 싫다는 건 아니에요.',
      '이 차 이름은 ‘포근’이에요. 제가 지었어요. 당신한테 어울릴 것 같아서요.',
      '오늘은 손님이 없어서 조용해요. …그러니까 좀 더 앉아 있어도 돼요.',
    ],
    4: [
      '당신이 오면 뭘 만들어 줄지 먼저 생각하게 돼요. …아무한테나 그러는 건 아니에요.',
      '조금만 기다려요. 지금 웃으려고 하는 중이니까.',
    ],
    5: [
      '오늘은 왜 이렇게 기분이 좋지. …아, 방금 건 못 들은 걸로 해요.',
      '찻집 이름을 바꿀까 봐요. ‘모모의 찻집’ 대신… 당신이 자주 오는 집, 이런 이름으로요. …농담이에요. 반은.',
    ],
  },
  bori: {
    1: [
      '어이, 왔어? 마침 국 끓였는데 한 그릇할래? 밥은 아직 안 됐지만.',
      '나무는 말이야, 재촉하면 삐쳐. 천천히 다뤄야 결이 예쁘게 나와.',
      '이 의자, 세 번째 만드는 거야. 앞의 두 개는… 넘어졌어. ㅎㅎ',
    ],
    2: [
      '요즘 목공에 빠져서 하루가 금방 가. 손에 가시 박히는 건 아직도 아프고.',
      '밖에 나가면 다들 바빠 보이는데, 여기선 좀 느려도 괜찮잖아. 그게 좋아.',
      '너 요즘 얼굴 좋아 보인다. 뭐 좋은 일 있어?',
    ],
    3: [
      '너 보면 왠지 동생 생각이 나. …언젠가 얘기할게. 지금은 그냥 국이나 먹자.',
      '필요한 거 있으면 말해. 목재든 뭐든, 있는 건 다 나눠 줄게.',
      '이 마을에 사람이 늘어서 좋다. 나무만 보고 살았는데 말이야.',
    ],
    4: [
      '이 도마, 내가 만든 거야. 손잡이 부분이 좀 거칠어도… 잘 써 줘.',
      '힘들면 말 안 하고 찾아와도 돼. 앉아만 있어도 국은 나오니까.',
    ],
    5: [
      '여기 앉아. 국 끓여 놨어. …네가 오면 항상 끓여 놓게 되더라.',
      '이 마을은 네가 있어서 마을 같아. 나는 그냥 나무 깎는 사람이고, ㅎㅎ.',
    ],
  },
};

const REACTIONS = {
  dari: {
    love: '와아, 이거… 어디서 찾았어요? 마침 이걸 찾고 있었는데. 정말 고마워요.',
    like: '소중히 여길게요. 찾느라 고생했어요.',
    meh: '아, 이건 제가 잘 모르는 거라서요. 그래도 마음은 잘 받았어요.',
  },
  momo: {
    love: '…이거, 제가 좋아하는 거잖아요. 어떻게 알았어요? 뭐, 기분 좋으니까 받을게요.',
    like: '…받아 둘게요. 딱히 쓸 데는 없지만 버리진 않을 거예요.',
    meh: '흙 묻은 건 좀… 아니에요, 받을게요. 손 씻고 올게요.',
  },
  bori: {
    love: '오, 이거 좋은데? 국에 넣으면 딱이야. 고맙다, 진짜.',
    like: '이런 것도 주는구나. 고맙다, 잘 쓸게.',
    meh: '나비는… 그냥 날아가게 두자. ㅎㅎ 마음은 고맙다.',
  },
};

const LIKES = { dari: ['i-flower', 'i-mushroom'], momo: ['i-berry', 'i-shell'], bori: ['i-mushroom', 'i-berry'] };

// ─────────────────────────────────────────────────────────────
// 2. 상태
// ─────────────────────────────────────────────────────────────
let S = null;            // 서버 상태
let session = null;      // {v,p,t}
const G = {
  scene: 'village',
  houseId: null,
  pos: { x: 900, y: 660 },
  dir: 'down',
  moving: false,
  cam: { x: 900, y: 660 },
  zoom: 1,
  baseZoom: 1,
  placeRot: 0,
  remotes: new Map(),
  mode: 'play',
  selItem: null,
  selFurn: null,
  drag: null,
  ghost: null,
  dialogue: null,
  keys: new Set(),
  joy: { x: 0, y: 0, active: false },
  lastSent: 0,
  lastSentPos: null,
  lineIdx: {},
  ready: false,
  // 모바일 전용 상태
  chatOpen: false,
  tapTarget: null,
  tapInteract: false,
  tapMarker: null,
  tapStuck: 0,
  actKey: '',
};

const $ = (sel) => document.querySelector(sel);
const canvas = $('#game');
const ctx = canvas.getContext('2d');
let VW = window.innerWidth, VH = window.innerHeight, DPR = Math.min(2, window.devicePixelRatio || 1);
const MQ_COARSE = matchMedia('(pointer: coarse)');
let IS_MOBILE = false;

// ─────────────────────────────────────────────────────────────
// 3. 이미지
// ─────────────────────────────────────────────────────────────
const IMG = {};
const ASSET_LIST = [
  'house-blue-1', 'house-blue-2', 'house-orange-1', 'house-orange-2',
  'cherry-tree', 'green-tree', 'bridge', 'stall', 'g-fence', 'g-bush',
  'boy-front', 'boy-back', 'boy-side', 'girl-front', 'girl-back', 'girl-side',
  'dari', 'momo', 'bori', 'p-dari', 'p-momo', 'p-bori',
  'i-flower', 'i-berry', 'i-shell', 'i-mushroom', 'i-butterfly',
  ...Object.keys(FURNITURE),
  'tile-grass', 'tile-path', 'tile-water', 'tile-wood', 'tile-wall',
];

function loadImages() {
  return Promise.all(ASSET_LIST.map((name) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { IMG[name] = im; res(); };
    im.onerror = () => { console.warn('이미지 없음', name); res(); };
    im.src = `/assets/${name}.png`;
  })));
}

// ─────────────────────────────────────────────────────────────
// 4. 통신
// ─────────────────────────────────────────────────────────────
async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  return data;
}

async function createVillage(name, character, color) {
  return api('/api/village/create', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, character, color }),
  });
}
async function joinVillage(code, name, character, color) {
  return api('/api/village/join', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, name, character, color }),
  });
}
async function fetchState() {
  const q = new URLSearchParams({ v: session.v, p: session.p, t: session.t });
  return api('/api/state?' + q.toString());
}
async function action(type, payload = {}) {
  const data = await api('/api/action', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ v: session.v, p: session.p, t: session.t, type, payload }),
  });
  if (data.ok && data.state) applyState(data.state);
  return data;
}

function saveSession(s) {
  session = s;
  localStorage.setItem('cozy-village-session', JSON.stringify(s));
}
function clearSession() {
  session = null;
  localStorage.removeItem('cozy-village-session');
}

// ── 실시간 ──
let ws = null, wsRetry = 0;
function connectWS() {
  if (!session) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const q = new URLSearchParams({ v: session.v, p: session.p, t: session.t, n: S?.me?.name || '', ch: S?.me?.character || 'boy', co: S?.me?.color || 'blue' });
  ws = new WebSocket(`${proto}://${location.host}/ws?${q}`);
  ws.onopen = () => {
    wsRetry = 0;
    sendPos(true);
    setFriendChips();
  };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'pos') {
      const r = G.remotes.get(m.p.id);
      if (r) {
        r.tx = m.p.x; r.ty = m.p.y;
        if (Math.abs(r.x - m.p.x) > 220 || Math.abs(r.y - m.p.y) > 220) { r.x = m.p.x; r.y = m.p.y; }
        r.dir = m.p.dir; r.scene = m.p.scene; r.moving = m.p.moving; r.online = true; r.seen = performance.now();
      } else {
        G.remotes.set(m.p.id, {
          id: m.p.id, name: m.p.name || '친구', x: m.p.x, y: m.p.y, tx: m.p.x, ty: m.p.y,
          dir: m.p.dir, scene: m.p.scene, moving: m.p.moving, online: true, seen: performance.now(),
          bubble: null, emoji: null, character: m.p.character, color: m.p.color,
        });
      }
      setFriendChips();
    } else if (m.t === 'welcome') {
      for (const p of m.peers || []) {
        if (p.id === S.me.id) continue;
        G.remotes.set(p.id, {
          id: p.id, name: p.name || '친구', x: p.x, y: p.y, tx: p.x, ty: p.y,
          dir: p.dir, scene: p.scene, moving: false, online: true, seen: performance.now(),
          bubble: null, emoji: null, character: p.character, color: p.color,
        });
      }
      setFriendChips();
    } else if (m.t === 'join') {
      if (!G.remotes.has(m.player.id)) {
        G.remotes.set(m.player.id, {
          id: m.player.id, name: m.player.name || '친구', x: m.player.x, y: m.player.y,
          tx: m.player.x, ty: m.player.y, dir: 'down', scene: 'village', moving: false,
          online: true, seen: performance.now(), bubble: null, emoji: null,
          character: m.player.character, color: m.player.color,
        });
      }
      toast(`${m.player.name || '친구'} 님이 마을에 들어왔어요`);
      setFriendChips();
      refreshStateSoon();
    } else if (m.t === 'leave') {
      G.remotes.delete(m.id);
      setFriendChips();
    } else if (m.t === 'chat') {
      const r = G.remotes.get(m.from);
      if (r) r.bubble = { text: m.text, until: performance.now() + 5600 };
    } else if (m.t === 'emoji') {
      const r = G.remotes.get(m.from);
      if (r) r.emoji = { k: m.k, until: performance.now() + 2200, at: performance.now() };
    } else if (m.t === 'state') {
      refreshStateSoon();
    }
  };
  ws.onclose = () => {
    ws = null;
    for (const r of G.remotes.values()) r.online = false;
    setFriendChips();
    setTimeout(connectWS, Math.min(8000, 700 * Math.pow(2, wsRetry++)));
  };
}

function sendPos(force = false) {
  if (!ws || ws.readyState !== 1 || !S) return;
  const now = performance.now();
  if (!force && now - G.lastSent < 90) return;
  const p = G.lastSentPos;
  if (!force && p && Math.abs(p.x - G.pos.x) < 0.7 && Math.abs(p.y - G.pos.y) < 0.7 &&
      p.dir === G.dir && p.scene === G.scene && p.moving === G.moving) return;
  G.lastSent = now;
  G.lastSentPos = { x: G.pos.x, y: G.pos.y, dir: G.dir, scene: G.scene, moving: G.moving };
  ws.send(JSON.stringify({ t: 'pos', x: G.pos.x, y: G.pos.y, dir: G.dir, scene: G.scene, moving: G.moving }));
}
function sendChat(text) {
  if (!text.trim() || !S) return;
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'chat', text: text.slice(0, 60) }));
  G.myBubble = { text: text.slice(0, 60), until: performance.now() + 5600 };
}
function sendEmoji(k) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'emoji', k }));
  G.myEmoji = { k, until: performance.now() + 2200, at: performance.now() };
}
function notifyState() {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'state' }));
  setFriendChips();
}

let refreshTimer = null;
function refreshStateSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    if (!session) return;
    const st = await fetchState();
    if (st.ok) applyState(st);
  }, 220);
}

// ─────────────────────────────────────────────────────────────
// 5. 상태 적용
// ─────────────────────────────────────────────────────────────
function applyState(st) {
  S = st;
  if (G.ready) {
    for (const p of S.players) {
      if (p.id === S.me.id) continue;
      if (!G.remotes.has(p.id)) {
        G.remotes.set(p.id, {
          id: p.id, name: p.name, x: 900, y: 660, tx: 900, ty: 660, dir: 'down',
          scene: 'village', moving: false, online: false, seen: 0, bubble: null, emoji: null,
          character: p.character, color: p.color,
        });
      } else {
        const r = G.remotes.get(p.id);
        r.name = p.name;
        r.character = p.character || r.character;
        r.color = p.color || r.color;
      }
    }
    for (const [id, r] of G.remotes) if (!S.players.some((p) => p.id === id)) G.remotes.delete(id);
  }
  renderHUD();
  if (G.mode === 'decor') renderTray();
}

function myHouse() {
  return S ? S.houses.find((h) => h.id === S.me.houseId) : null;
}
function houseAt(slot) {
  return S.houses.find((h) => h.slot === slot) || null;
}
function housePos(h) {
  const p = HOUSE_POS[h.slot] || HOUSE_POS[0];
  return p;
}
function roomSize(tier) {
  const n = tier >= 2 ? 9 : 6;
  return { w: n * TILE, h: n * TILE };
}
function sceneHouse() {
  if (!G.scene.startsWith('house:')) return null;
  const id = G.scene.slice(6);
  return S.houses.find((h) => h.id === id) || null;
}

// ─────────────────────────────────────────────────────────────
// 6. 렌더링
// ─────────────────────────────────────────────────────────────
let grassPat = null, pathPat = null, waterPat = null, woodPat = null, wallPat = null;
function makePatterns() {
  const mk = (name, size) => {
    const im = IMG[name];
    if (!im) return null;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0, size, size);
    return ctx.createPattern(c, 'repeat');
  };
  grassPat = mk('tile-grass', 256);
  pathPat = mk('tile-path', 256);
  waterPat = mk('tile-water', 256);
  woodPat = mk('tile-wood', 256);
  wallPat = mk('tile-wall', 256);
}

function detectMobile() {
  return MQ_COARSE.matches || window.innerWidth < 820;
}

function resize() {
  VW = window.innerWidth;
  VH = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';

  IS_MOBILE = detectMobile();
  document.documentElement.classList.toggle('is-mobile', IS_MOBILE);
  document.body.classList.toggle('touch', IS_MOBILE);
  KEYHINT = IS_MOBILE ? 'A' : 'E';
  // 모바일은 세로 화면에서도 광장과 집이 답답하지 않게 조금 더 넓게 봅니다.
  G.baseZoom = IS_MOBILE
    ? Math.max(0.44, Math.min(0.75, VW / 850))
    : Math.max(0.55, Math.min(1.3, VW / 1280));
  G.zoom = G.baseZoom;
  $('#chat-input').placeholder = IS_MOBILE ? '하고 싶은 말' : '하고 싶은 말 (Enter)';
  if (!IS_MOBILE && G.chatOpen) { G.chatOpen = false; $('#emoji-row').hidden = true; }
  updateKeyboardInset();
  syncTouchUI();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 220));
MQ_COARSE.addEventListener?.('change', resize);

function updateKeyboardInset() {
  const vv = window.visualViewport;
  if (!vv) return;
  const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  document.documentElement.style.setProperty('--kb', (IS_MOBILE ? Math.min(kb, 460) : 0) + 'px');
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateKeyboardInset);
  window.visualViewport.addEventListener('scroll', updateKeyboardInset);
}

// 모바일/데스크톱에 맞춰 HUD를 정리합니다.
function syncTouchUI() {
  if (!IS_MOBILE) G.chatOpen = false;
  const root = document.documentElement;
  const modalOpen = !!$('#modal') && !$('#modal').hidden;
  root.classList.toggle('chat-open', !!G.chatOpen);
  root.classList.toggle('decor-open', G.mode === 'decor');
  root.classList.toggle('dialogue-open', !!G.dialogue);
  root.classList.toggle('modal-open', modalOpen);
  root.classList.toggle('short-screen', VH < 620);
  const showPad = IS_MOBILE && G.mode === 'play' && !G.chatOpen && !G.dialogue && !modalOpen;
  $('#mobile-pad').hidden = !showPad;
  $('#chat-fab').hidden = !IS_MOBILE || G.chatOpen || !!G.dialogue || G.mode === 'decor' || modalOpen;
  syncActionBtn();
}

// 모바일 채팅 접기/펴기
function setChatOpen(open, opts = {}) {
  if (!IS_MOBILE) return;
  G.chatOpen = !!open;
  if (G.chatOpen) {
    G.tapTarget = null;
    G.tapMarker = null;
    requestAnimationFrame(() => window.scrollTo(0, 0));
    if (opts.focus !== false) {
      setTimeout(() => {
        try { $('#chat-input').focus({ preventScroll: true }); } catch { $('#chat-input').focus(); }
      }, 30);
    }
  } else {
    $('#emoji-row').hidden = true;
    $('#chat-input').blur();
    window.scrollTo(0, 0);
  }
  syncTouchUI();
}

function setCamera() {
  if (G.scene === 'village') {
    G.zoom = G.baseZoom || 1;
    const halfW = VW / 2 / G.zoom;
    const halfH = VH / 2 / G.zoom;
    G.cam.x = Math.max(halfW, Math.min(WORLD.w - halfW, G.pos.x));
    G.cam.y = Math.max(halfH, Math.min(WORLD.h - halfH, G.pos.y));
    if (WORLD.w < halfW * 2) G.cam.x = WORLD.w / 2;
    if (WORLD.h < halfH * 2) G.cam.y = WORLD.h / 2;
  } else {
    const h = sceneHouse();
    const { w, h: rh } = roomSize(h ? h.tier : 1);
    const decor = G.mode === 'decor';
    const wallH = 110;
    const totalH = rh + wallH + 52;
    const availH = VH - 72 - (decor ? (IS_MOBILE ? 196 : 206) : 96);
    const z = IS_MOBILE
      ? Math.min((VW - 24) / (w + 40), availH / totalH)
      : Math.min((VW - 56) / (w + 96), availH / totalH);
    G.zoom = Math.max(0.7, Math.min(2.0, z));
    G.cam.x = w / 2;
    G.cam.y = (rh - wallH) / 2 + (decor ? 62 / G.zoom : 0);
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function shadowEllipse(g, x, y, rx, ry, a = 0.18) {
  g.save();
  g.fillStyle = `rgba(70,60,40,${a})`;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawImageAnchor(name, x, y, w, h, rot = 0, alpha = 1) {
  const im = IMG[name];
  if (!im) return;
  const aspect = im.height / im.width;
  let dw = w, dh = h || w * aspect;
  if (h) {
    // 지정 상자 안에 비율 유지로 맞춤
    const s = Math.min(w / im.width, h / im.height);
    dw = im.width * s;
    dh = im.height * s;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  if (rot) {
    ctx.translate(x, y - dh / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(im, x - dw / 2, y - dh, dw, dh);
  }
  ctx.restore();
}

// ── 마을 ──
function drawVillage(now, dt) {
  // 화면보다 월드가 좁아도 여백이 생기지 않도록 잔디를 화면 전체에 깝니다.
  const gvx = G.cam.x - VW / 2 / G.zoom - 120;
  const gvy = G.cam.y - VH / 2 / G.zoom - 120;
  ctx.fillStyle = grassPat || '#cfe3b8';
  ctx.fillRect(gvx, gvy, VW / G.zoom + 240, VH / G.zoom + 240);

  // 길
  ctx.save();
  ctx.fillStyle = pathPat || '#e5cfae';
  ctx.beginPath();
  ctx.arc(900, 660, 172, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(846, 360, 108, 320);
  roundRect(ctx, 420, 616, 960, 88, 22);
  ctx.fill();
  ctx.fillRect(392, 470, 56, 200);
  ctx.fillRect(1352, 470, 56, 200);
  ctx.restore();

  // 길 테두리
  ctx.save();
  ctx.strokeStyle = 'rgba(150,120,86,.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(900, 660, 172, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 연못
  ctx.save();
  const pond = { x: 900, y: 1040, rx: 300, ry: 140 };
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx + 14, pond.ry + 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(126,158,120,.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = waterPat || '#bfe0e2';
  ctx.fill();
  ctx.restore();

  // 개울가 꽃가루 느낌의 잔디 결
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) {
    const x = (i * 137) % WORLD.w;
    const y = (i * 271) % WORLD.h;
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  const items = [];
  // 다리 (물 위에 깔리도록 가장 먼저 그립니다)
  items.push({ y: -100, draw: () => {
    drawImageAnchor('bridge', 900, 1218, 180, 340);
  } });

  // 집
  for (const h of S.houses) {
    const pos = housePos(h);
    items.push({ y: pos.y, draw: () => drawHouse(h, pos, now) });
  }

  // 나무·덤불·울타리
  const trees = [
    ['cherry-tree', 180, 300, 300], ['cherry-tree', 560, 180, 280], ['cherry-tree', 1240, 200, 280],
    ['cherry-tree', 1650, 320, 300], ['cherry-tree', 150, 760, 280], ['cherry-tree', 1680, 780, 290],
    ['cherry-tree', 280, 1130, 270], ['cherry-tree', 1540, 1140, 280],
    ['green-tree', 760, 300, 210], ['green-tree', 1040, 320, 200], ['green-tree', 480, 880, 190],
    ['green-tree', 1260, 900, 200], ['green-tree', 900, 170, 230], ['green-tree', 1720, 560, 200],
    ['green-tree', 80, 600, 200], ['green-tree', 1150, 1200, 210], ['green-tree', 640, 1190, 190],
  ];
  for (const [name, x, y, w] of trees) {
    items.push({ y, draw: () => {
      shadowEllipse(ctx, x, y - 2, w * 0.26, w * 0.09);
      drawImageAnchor(name, x, y, w);
    } });
  }
  for (const [x, y] of [[600, 660], [1200, 680], [720, 1120], [1080, 1120], [340, 880], [1460, 980]]) {
    items.push({ y, draw: () => {
      shadowEllipse(ctx, x, y - 2, 30, 10);
      drawImageAnchor('g-bush', x, y, 90);
    } });
  }
  for (const [x, y] of [[318, 566], [522, 566], [1278, 566], [1482, 566]]) {
    items.push({ y, draw: () => drawImageAnchor('g-fence', x, y, 96) });
  }

  // 상점 가판대
  items.push({ y: 400, draw: () => {
    shadowEllipse(ctx, 900, 400, 110, 26);
    drawImageAnchor('stall', 900, 402, 240);
  } });

  // 채집 자리
  for (const sp of SPOTS) {
    const last = (S.collected && S.collected[sp.id]) || 0;
    if (Date.now() - last < 30000) continue;
    const bob = Math.sin(now / 420 + sp.x) * 3;
    items.push({ y: sp.y + 2, draw: () => {
      shadowEllipse(ctx, sp.x, sp.y, 13, 5, .12);
      drawImageAnchor(sp.item, sp.x, sp.y - 4 + bob, 34);
    } });
  }

  // 주민
  for (const [key, pos] of Object.entries(VILLAGER_POS)) {
    items.push({ y: pos.y, draw: () => {
      shadowEllipse(ctx, pos.x, pos.y - 1, 18, 6);
      drawImageAnchor(key, pos.x, pos.y, 44);
      drawHearts(key, pos.x, pos.y - 80);
      if (G.nearVillager === key) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,251,244,.92)';
        ctx.fillRect(pos.x - 3, pos.y - 118, 6, 6);
        ctx.restore();
      }
    } });
  }

  // 나
  items.push({ y: G.pos.y, draw: () => drawPlayer(G.pos.x, G.pos.y, S.me.character, G.dir, G.moving, S.me.name, S.me.color, false) });
  // 친구
  for (const r of G.remotes.values()) {
    if (r.scene !== G.scene || !r.online) continue;
    const p = r.name ? null : null;
    items.push({ y: r.y, draw: () => drawPlayer(r.x, r.y, r.character || 'boy', r.dir, r.moving, r.name, r.color, true, r) });
  }

  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  drawAmbient(now);
  drawTapMarker(now);
}

function drawTapMarker(now) {
  const m = G.tapMarker;
  if (!m) return;
  const t = (now - m.at) / 700;
  if (t >= 1) { G.tapMarker = null; return; }
  ctx.save();
  ctx.globalAlpha = Math.max(0, 0.75 * (1 - t));
  ctx.strokeStyle = '#fffaf0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(m.x, m.y, 16 - t * 6, 7 - t * 3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,150,110,.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(m.x, m.y, 10 - t * 4, 4.5 - t * 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHouse(h, pos, now) {
  const tier = h.tier >= 2 ? 2 : 1;
  const name = `house-${h.roof}-${tier}`;
  const w = tier === 2 ? 392 : 340;
  shadowEllipse(ctx, pos.x, pos.y + 6, w * 0.38, 22, 0.2);
  if (tier === 2) {
    // 2단계 테라스
    ctx.save();
    ctx.fillStyle = '#b08a63';
    roundRect(ctx, pos.x - 158, pos.y - 2, 316, 74, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,86,54,.35)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      const x = pos.x - 158 + (316 / 6) * i;
      ctx.beginPath(); ctx.moveTo(x, pos.y + 2); ctx.lineTo(x, pos.y + 70); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,246,232,.35)';
    roundRect(ctx, pos.x - 152, pos.y + 2, 304, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#b08a63';
    for (const side of [-1, 1]) {
      const x = pos.x + side * 150;
      ctx.fillRect(x - 4, pos.y + 56, 8, 26);
      ctx.beginPath(); ctx.arc(x, pos.y + 54, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  drawImageAnchor(name, pos.x, pos.y + 58, w);
  // 문 앞 표시
  const isMine = h.id === S.me.houseId;
  const owner = S.players.find((p) => p.id === h.owner);
  const near = G.interact && G.interact.kind === 'door' && G.interact.house.id === h.id;
  if (!isMine && near) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,251,244,.94)';
    roundRect(ctx, pos.x - 46, pos.y + 66, 92, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#6d5742';
    ctx.font = '700 12px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${owner ? owner.name : '친구'}의 집`, pos.x, pos.y + 82);
    ctx.restore();
  }
}

function drawHearts(key, x, y) {
  if (!S || !S.hearts) return;
  const n = S.hearts[key] || 1;
  ctx.save();
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  let s = '';
  for (let i = 0; i < 5; i++) s += i < n ? '♥' : '♡';
  ctx.fillStyle = 'rgba(120,80,60,.36)';
  ctx.fillText(s, x + 1, y + 1);
  ctx.fillStyle = '#e0836b';
  ctx.fillText(s, x, y);
  ctx.restore();
}

function drawPlayer(x, y, character, dir, moving, name, color, isRemote, remote) {
  const imName = `${character === 'girl' ? 'girl' : 'boy'}-${dir === 'up' ? 'back' : dir === 'down' ? 'front' : 'side'}`;
  const im = IMG[imName];
  const h = 64;
  const bob = moving ? Math.sin(performance.now() / 95) * 1.6 : 0;
  shadowEllipse(ctx, x, y, 20, 7, 0.2);
  if (im) {
    const w = (im.width / im.height) * h;
    ctx.save();
    ctx.translate(x, y - h + bob);
    if (moving) ctx.rotate(Math.sin(performance.now() / 95) * 0.03);
    if (dir === 'left') ctx.scale(-1, 1);
    ctx.drawImage(im, -w / 2, 0, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#d9c3a5';
    ctx.beginPath(); ctx.arc(x, y - 30, 18, 0, Math.PI * 2); ctx.fill();
  }

  // 이름표
  if (name) {
    ctx.save();
    ctx.font = '700 11px Pretendard, sans-serif';
    const tw = ctx.measureText(name).width;
    const bx = x - tw / 2 - 7, by = y - h - 20;
    ctx.fillStyle = 'rgba(255,251,244,.94)';
    roundRect(ctx, bx, by, tw + 14, 18, 9);
    ctx.fill();
    ctx.fillStyle = isRemote ? (SEAT[color] || '#7fa8d9') : '#6d5742';
    ctx.fillRect(bx + 2, by + 15, tw + 10, 2);
    ctx.fillStyle = '#5b4636';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x, by + 9.5);
    ctx.restore();
  }

  // 말풍선
  const bub = isRemote ? remote?.bubble : G.myBubble;
  if (bub && bub.until > performance.now()) drawBubble(x, y - h - 30, bub.text);

  // 이모지
  const em = isRemote ? remote?.emoji : G.myEmoji;
  if (em && em.until > performance.now()) {
    const t = (performance.now() - em.at) / 1000;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t / 2.2);
    ctx.font = '26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(em.k, x, y - h - 34 - t * 26);
    ctx.restore();
  }
}

function drawBubble(x, y, text) {
  ctx.save();
  ctx.font = '600 12.5px Pretendard, sans-serif';
  const maxW = 170;
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  const lh = 17;
  const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 20;
  const h = lines.length * lh + 14;
  const bx = Math.max(10, Math.min(WORLD.w - w - 10, x - w / 2));
  ctx.fillStyle = 'rgba(255,251,244,.97)';
  ctx.strokeStyle = 'rgba(190,160,125,.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, bx, y - h, w, h, 12);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 8);
  ctx.fill();
  ctx.fillStyle = '#5b4636';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, bx + 10, y - h + 8 + i * lh));
  ctx.restore();
}

function drawAmbient(now) {
  // 벚꽃 잎
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#f5c6d0';
  for (let i = 0; i < 26; i++) {
    const t = now / 1000;
    const x = ((i * 211 + t * (18 + (i % 5) * 5)) % (WORLD.w + 200)) - 100;
    const y = ((i * 143 + t * (26 + (i % 3) * 7)) % (WORLD.h + 100));
    ctx.beginPath();
    ctx.ellipse(x, y, 3.4, 2, t + i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── 집 안 ──
function drawInterior(now) {
  const h = sceneHouse();
  if (!h) return;
  const { w, h: rh } = roomSize(h.tier);
  const wallH = 110;
  const z = G.zoom;
  const vx = G.cam.x - VW / 2 / z - 60, vy = G.cam.y - VH / 2 / z - 60;
  const vw = VW / z + 120, vh = VH / z + 120;

  // 방 바깥: 따뜻한 어둠
  ctx.fillStyle = '#3d3327';
  ctx.fillRect(vx, vy, vw, vh);
  const glow = ctx.createRadialGradient(w / 2, rh / 2, 60, w / 2, rh / 2, Math.max(w, rh));
  glow.addColorStop(0, 'rgba(150,120,80,.22)');
  glow.addColorStop(1, 'rgba(40,32,24,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(vx, vy, vw, vh);

  // 나무 테두리(방 상자)
  ctx.save();
  ctx.fillStyle = 'rgba(20,14,10,.45)';
  roundRect(ctx, -30, -wallH - 22 + 8, w + 60, rh + wallH + 56, 20);
  ctx.fill();
  ctx.fillStyle = '#8b6b4c';
  roundRect(ctx, -30, -wallH - 22, w + 60, rh + wallH + 56, 20);
  ctx.fill();
  ctx.restore();

  // 바닥
  ctx.fillStyle = woodPat || '#d8b183';
  ctx.fillRect(0, 0, w, rh);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 226, .2)';
  ctx.fillRect(0, 0, w, rh);
  const edge = ctx.createRadialGradient(w / 2, rh / 2, Math.min(w, rh) * 0.28, w / 2, rh / 2, Math.max(w, rh) * 0.68);
  edge.addColorStop(0, 'rgba(255,240,215,0)');
  edge.addColorStop(1, 'rgba(120,86,52,.2)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, rh);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = 'rgba(110,78,48,.35)';
  ctx.lineWidth = 2;
  for (let x = TILE; x < w; x += TILE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rh); ctx.stroke(); }
  for (let y = TILE; y < rh; y += TILE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.restore();

  // 벽 (위 + 좌우)
  ctx.fillStyle = wallPat || '#f6ead8';
  ctx.fillRect(-16, -wallH, w + 32, wallH);
  ctx.fillRect(-16, -wallH, 16, rh + wallH);
  ctx.fillRect(w, -wallH, 16, rh + wallH);
  ctx.save();
  ctx.fillStyle = 'rgba(120,88,56,.18)';
  ctx.fillRect(-16, -wallH, w + 32, 6);
  ctx.fillRect(-16, -18, 16, rh + 18);
  ctx.fillRect(w, -18, 16, rh + 18);
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.fillRect(-16, -wallH + 6, w + 32, 5);
  // 걸레받이
  ctx.fillStyle = '#c9a67e';
  ctx.fillRect(-16, -14, w + 32, 14);
  ctx.fillStyle = 'rgba(90,64,40,.25)';
  ctx.fillRect(-16, -3, w + 32, 3);
  ctx.restore();

  // 창문 (왼쪽) — 바깥 풍경
  const wx = w * 0.24, wy = -wallH + 40;
  ctx.save();
  ctx.fillStyle = '#9fb98a';
  roundRect(ctx, wx - 62, wy - 28, 124, 56, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(245, 214, 196, .8)';
  ctx.beginPath(); ctx.arc(wx + 26, wy - 10, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(150, 190, 160, .9)';
  ctx.beginPath(); ctx.moveTo(wx - 62, wy + 4); ctx.quadraticCurveTo(wx - 20, wy - 24, wx + 10, wy + 6);
  ctx.quadraticCurveTo(wx + 40, wy - 14, wx + 62, wy + 4); ctx.lineTo(wx + 62, wy + 30); ctx.lineTo(wx - 62, wy + 30); ctx.fill();
  ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 5;
  roundRect(ctx, wx - 62, wy - 28, 124, 56, 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(140,110,80,.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(wx, wy - 28); ctx.lineTo(wx, wy + 28); ctx.stroke();
  ctx.restore();

  // 액자 (오른쪽)
  ctx.save();
  ctx.fillStyle = '#e7c9a4';
  roundRect(ctx, w * 0.66, -wallH + 30, 66, 50, 4);
  ctx.fill();
  ctx.fillStyle = '#cfe0c0';
  ctx.fillRect(w * 0.66 + 6, -wallH + 36, 54, 38);
  ctx.fillStyle = '#e8a0a0';
  ctx.beginPath(); ctx.arc(w * 0.66 + 28, -wallH + 52, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8fb08a';
  ctx.beginPath(); ctx.ellipse(w * 0.66 + 42, -wallH + 64, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 다락 (2단계)
  if (h.tier >= 2) {
    const loftH = LOFT_ROWS * TILE;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 241, 214, .42)';
    ctx.fillRect(0, 0, w, loftH);
    const sh = ctx.createLinearGradient(0, loftH, 0, loftH + 26);
    sh.addColorStop(0, 'rgba(80,54,30,.22)');
    sh.addColorStop(1, 'rgba(80,54,30,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, loftH, w, 26);
    // 난간 — 가운데 계단 자리는 비워 둔다
    const gap0 = w / 2 - 44, gap1 = w / 2 + 44;
    ctx.fillStyle = '#b08a60';
    for (let x = 8; x < w - 8; x += 26) {
      if (x > gap0 - 4 && x < gap1 + 4) continue;
      ctx.fillRect(x, loftH - 22, 7, 22);
    }
    ctx.fillRect(0, loftH - 26, gap0, 7);
    ctx.fillRect(gap1, loftH - 26, w - gap1, 7);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(0, loftH - 26, gap0, 2);
    ctx.fillRect(gap1, loftH - 26, w - gap1, 2);
    // 계단
    ctx.fillStyle = 'rgba(150,110,72,.4)';
    for (let i = 0; i < 3; i++) ctx.fillRect(gap0 + 8, loftH - 6 + i * 9, gap1 - gap0 - 16, 6);
    ctx.fillStyle = 'rgba(104,80,56,.55)';
    ctx.font = '700 12px Pretendard, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('다락', 14, 24);
    ctx.restore();
  }

  // 문 (아래)
  ctx.save();
  ctx.fillStyle = '#6f5138';
  ctx.fillRect(w / 2 - 56, rh, 112, 24);
  ctx.fillStyle = '#8f6a47';
  ctx.fillRect(w / 2 - 48, rh + 3, 96, 18);
  ctx.fillStyle = '#e8c98f';
  ctx.beginPath(); ctx.arc(w / 2 + 34, rh + 13, 3, 0, Math.PI * 2); ctx.fill();
  // 현관 매트 (줄무늬)
  ctx.save();
  roundRect(ctx, w / 2 - 46, rh - 34, 92, 24, 7);
  ctx.fillStyle = '#c98f78';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 238, 220, .55)';
  for (let i = 0; i < 5; i++) ctx.fillRect(w / 2 - 46, rh - 32 + i * 5, 92, 2.4);
  ctx.restore();
  ctx.strokeStyle = 'rgba(140, 96, 70, .4)';
  ctx.lineWidth = 2;
  roundRect(ctx, w / 2 - 46, rh - 34, 92, 24, 7);
  ctx.stroke();
  ctx.restore();

  // 가구 + 사람들
  const items = [];
  const list = S.furniture.filter((f) => f.house === h.id);
  for (const f of list) {
    const meta = FURNITURE[f.item];
    if (!meta) continue;
    items.push({ y: f.y + (f.item === 'f-rug' ? -200 : 0), draw: () => drawFurniture(f, meta, false) });
  }
  items.push({ y: G.pos.y, draw: () => drawPlayer(G.pos.x, G.pos.y, S.me.character, G.dir, G.moving, S.me.name, S.me.color, false) });
  for (const r of G.remotes.values()) {
    if (r.scene !== G.scene || !r.online) continue;
    items.push({ y: r.y, draw: () => drawPlayer(r.x, r.y, r.character || 'boy', r.dir, r.moving, r.name, r.color, true, r) });
  }
  if (G.ghost) items.push({ y: G.ghost.y, draw: () => drawFurniture(G.ghost, FURNITURE[G.ghost.item], true) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  if (G.mode === 'decor') {
    ctx.save();
    ctx.strokeStyle = 'rgba(231,159,127,.4)';
    ctx.lineWidth = 1.2;
    for (let x = 0; x <= w; x += TILE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rh); ctx.stroke(); }
    for (let y = 0; y <= rh; y += TILE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.restore();
  }
}

function drawFurniture(f, meta, ghost) {
  const im = IMG[f.item];
  if (!im) return;
  const rot = f.rot || 0;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.55;
  if (f.item !== 'f-rug') shadowEllipse(ctx, f.x, f.y, meta.w * 0.42, meta.h * 0.12, ghost ? 0.1 : 0.16);
  const bw = rot % 180 === 0 ? meta.w : meta.h;
  const bh = rot % 180 === 0 ? meta.h : meta.w;
  const s = Math.min(bw / im.width, (bh * 2.4) / im.height);
  const dw = im.width * s, dh = im.height * s;
  ctx.translate(f.x, f.y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(im, -dw / 2, -dh, dw, dh);
  if (G.mode === 'decor' && G.selFurn === f.id) {
    ctx.strokeStyle = '#e08f6d';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    roundRect(ctx, -dw / 2 - 5, -dh - 5, dw + 10, dh + 10, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function render(now, dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  setCamera();
  ctx.setTransform(DPR * G.zoom, 0, 0, DPR * G.zoom, DPR * (VW / 2 - G.cam.x * G.zoom), DPR * (VH / 2 - G.cam.y * G.zoom));
  if (G.scene === 'village') drawVillage(now, dt);
  else drawInterior(now);
  drawInteractHint();
}

function drawInteractHint() {
  // 모바일은 A 버튼이 같은 정보를 보여 주므로 캔버스 위 글자는 생략합니다.
  if (IS_MOBILE) return;
  const t = G.interact;
  if (!t) return;
  ctx.save();
  ctx.font = '700 12px Pretendard, sans-serif';
  const label = t.label;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(88,70,54,.88)';
  roundRect(ctx, t.x - tw / 2 - 12, t.y - 44, tw + 24, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#fff8ec';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, t.x, t.y - 32);
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────
// 7. 이동과 충돌
// ─────────────────────────────────────────────────────────────
const trees = [
  [180, 300], [560, 180], [1240, 200], [1650, 320], [150, 760], [1680, 780], [280, 1130], [1540, 1140],
  [760, 300], [1040, 320], [480, 880], [1260, 900], [900, 170], [1720, 560], [80, 600], [1150, 1200], [640, 1190],
];

function inPond(x, y) {
  const dx = (x - 900) / 300, dy = (y - 1040) / 140;
  return dx * dx + dy * dy < 1;
}
function blockedVillage(x, y) {
  if (x < 40 || x > WORLD.w - 40 || y < 60 || y > WORLD.h - 40) return true;
  for (const h of S.houses) {
    const p = housePos(h);
    if (x > p.x - 150 && x < p.x + 150 && y > p.y - 130 && y < p.y + 6) return true;
  }
  if (x > 812 && x < 988 && y > 330 && y < 420) return true; // 상점
  for (const [tx, ty] of trees) {
    if ((x - tx) ** 2 + (y - ty) ** 2 < 24 * 24) return true;
  }
  for (const pos of Object.values(VILLAGER_POS)) {
    if ((x - pos.x) ** 2 + (y - pos.y) ** 2 < 26 * 26) return true;
  }
  if (inPond(x, y) && Math.abs(x - 900) > 58) return true;
  return false;
}

function blockedRoom(x, y, house) {
  const { w, h } = roomSize(house.tier);
  if (x < 22 || x > w - 22 || y < 40 || y > h - 4) return true;
  for (const f of S.furniture) {
    if (f.house !== house.id) continue;
    const meta = FURNITURE[f.item];
    if (!meta || !meta.solid) continue;
    const rw = (f.rot % 180 === 0 ? meta.w : meta.h) * 0.62;
    const rhh = (f.rot % 180 === 0 ? meta.h : meta.w) * 0.5;
    if (x > f.x - rw && x < f.x + rw && y > f.y - rhh && y < f.y + rhh * 0.5) return true;
  }
  return false;
}

function updateMovement(dt) {
  if (!S || G.dialogue || G.chatOpen || $('#modal').hidden === false) {
    G.moving = false;
    G.tapTarget = null;
    return;
  }
  let dx = 0, dy = 0;
  if (G.keys.has('left')) dx -= 1;
  if (G.keys.has('right')) dx += 1;
  if (G.keys.has('up')) dy -= 1;
  if (G.keys.has('down')) dy += 1;
  if (G.joy.active) { dx += G.joy.x; dy += G.joy.y; }

  // 탭 이동: 조이스틱이나 키보드를 잡으면 즉시 양보합니다.
  if (G.tapTarget && !G.joy.active && !G.keys.size) {
    const tx = G.tapTarget.x - G.pos.x;
    const ty = G.tapTarget.y - G.pos.y;
    const d = Math.hypot(tx, ty);
    if (d <= 8) {
      const wanted = G.tapInteract;
      G.tapTarget = null;
      G.tapInteract = false;
      G.tapMarker = null;
      G.tapStuck = 0;
      dx = dy = 0;
      if (wanted) setTimeout(() => { if (S && !G.dialogue && $('#modal').hidden) interact(); }, 40);
      G.moving = false;
      return;
    }
    dx = tx / d;
    dy = ty / d;
  }

  const len = Math.hypot(dx, dy);
  G.moving = len > 0.08;
  if (!G.moving) {
    // 순간이동(집에 들어가기 등) 뒤에도 친구 화면이 따라오도록
    if (G.lastSentPos && Math.hypot(G.lastSentPos.x - G.pos.x, G.lastSentPos.y - G.pos.y) > 30) sendPos(true);
    return;
  }
  if (len > 1) { dx /= len; dy /= len; }
  const speed = (G.scene === 'village' ? 205 : 175) * dt;
  const house = sceneHouse();
  const check = (x, y) => (G.scene === 'village' ? blockedVillage(x, y) : blockedRoom(x, y, house));
  const ox = G.pos.x, oy = G.pos.y;
  const nx = G.pos.x + dx * speed;
  const ny = G.pos.y + dy * speed;
  if (!check(nx, G.pos.y)) G.pos.x = nx;
  if (!check(G.pos.x, ny)) G.pos.y = ny;
  if (_debugNoClip) { G.pos.x = nx; G.pos.y = ny; }

  if (G.tapTarget) {
    if (Math.hypot(G.pos.x - ox, G.pos.y - oy) < 0.3) {
      G.tapStuck += dt;
      if (G.tapStuck > 0.4) { G.tapTarget = null; G.tapInteract = false; G.tapMarker = null; G.tapStuck = 0; }
    } else G.tapStuck = 0;
  }

  if (Math.abs(dx) > Math.abs(dy)) G.dir = dx > 0 ? 'right' : 'left';
  else G.dir = dy > 0 ? 'down' : 'up';
  sendPos();
}

let _debugNoClip = false;

// ─────────────────────────────────────────────────────────────
// 8. 상호작용
// ─────────────────────────────────────────────────────────────
const SPOT_ICON = { 'i-flower': '🌸', 'i-berry': '🍓', 'i-shell': '🐚', 'i-mushroom': '🍄', 'i-butterfly': '🦋' };
const ACT_ICON = { villager: '💬', shop: '🛒', door: '🚪', exit: '🚪' };

function computeInteract() {
  G.interact = null;
  G.nearVillager = null;
  if (!S) { syncActionBtn(); return; }
  const hint = IS_MOBILE ? '' : ` (${KEYHINT})`;
  if (G.scene === 'village') {
    for (const [key, pos] of Object.entries(VILLAGER_POS)) {
      const d = Math.hypot(G.pos.x - pos.x, G.pos.y - pos.y);
      if (d < 78) {
        G.nearVillager = key;
        G.interact = {
          kind: 'villager', key, x: pos.x, y: pos.y - 40,
          label: `${VILLAGERS[key].name}와 이야기${hint}`,
          act: { icon: ACT_ICON.villager, label: VILLAGERS[key].name },
        };
        syncActionBtn();
        return;
      }
    }
    for (const sp of SPOTS) {
      const last = (S.collected && S.collected[sp.id]) || 0;
      if (Date.now() - last < 30000) continue;
      const d = Math.hypot(G.pos.x - sp.x, G.pos.y - sp.y);
      if (d < 62) {
        G.interact = {
          kind: 'spot', id: sp.id, item: sp.item, x: sp.x, y: sp.y - 14,
          label: `${COLLECT_NAMES[sp.item]} 줍기${hint}`,
          act: { icon: SPOT_ICON[sp.item] || '🌸', label: '줍기' },
        };
        syncActionBtn();
        return;
      }
    }
    if (Math.hypot(G.pos.x - 900, G.pos.y - 440) < 90) {
      G.interact = {
        kind: 'shop', x: 900, y: 430, label: `가구 상점 열기${hint}`,
        act: { icon: ACT_ICON.shop, label: '상점' },
      };
      syncActionBtn();
      return;
    }
    for (const h of S.houses) {
      const p = housePos(h);
      if (Math.hypot(G.pos.x - p.x, G.pos.y - (p.y + 54)) < 78) {
        const owner = S.players.find((pl) => pl.id === h.owner);
        const mine = h.id === S.me.houseId;
        G.interact = {
          kind: 'door', house: h, x: p.x, y: p.y + 58,
          label: (mine ? '우리 집 들어가기' : `${owner ? owner.name : '친구'}의 집 들어가기`) + hint,
          act: { icon: ACT_ICON.door, label: '들어가기' },
        };
        syncActionBtn();
        return;
      }
    }
  } else {
    const h = sceneHouse();
    const { w, h: rh } = roomSize(h.tier);
    if (Math.hypot(G.pos.x - w / 2, G.pos.y - rh) < 70) {
      G.interact = {
        kind: 'exit', x: w / 2, y: rh - 10, label: `밖으로 나가기${hint}`,
        act: { icon: ACT_ICON.exit, label: '나가기' },
      };
    }
  }
  syncActionBtn();
}

// A 버튼에 지금 할 수 있는 동작을 짧게 보여 줍니다.
function syncActionBtn() {
  const btn = $('#action-btn');
  if (!btn) return;
  const act = G.interact && G.interact.act;
  const key = act ? `${act.icon}|${act.label}` : '';
  if (key === G.actKey) return;
  G.actKey = key;
  if (act) {
    btn.classList.remove('idle');
    btn.innerHTML = `<i>${act.icon}</i><em>${act.label}</em>`;
    btn.setAttribute('aria-label', `${act.label} (동작 버튼)`);
  } else {
    btn.classList.add('idle');
    btn.innerHTML = '<i>A</i>';
    btn.setAttribute('aria-label', '지금은 할 수 있는 동작이 없어요');
  }
}

function interact() {
  if (!S) return;
  if (G.mode === 'decor') return;
  if (G.dialogue) { closeDialogue(); return; }
  computeInteract();
  const t = G.interact;
  if (!t) return;
  if (t.kind === 'villager') openDialogue(t.key);
  else if (t.kind === 'spot') collectSpot(t.id);
  else if (t.kind === 'shop') openShop();
  else if (t.kind === 'door') enterHouse(t.house);
  else if (t.kind === 'exit') leaveHouse();
}

async function collectSpot(id) {
  const res = await action('collect', { spot: id });
  if (!res.ok) { toast(res.message || '지금은 주울 수 없어요'); return; }
  const spot = SPOTS.find((s) => s.id === id);
  toast(`${COLLECT_NAMES[spot.item]}, 주웠어요`);
  notifyState();
}

function enterHouse(h) {
  if (!h) return;
  if (!h.tier) h.tier = 1;
  G.scene = 'house:' + h.id;
  G.houseId = h.id;
  G.tapTarget = null;
  G.tapMarker = null;
  const { w, h: rh } = roomSize(h.tier);
  G.pos = { x: w / 2, y: rh - 34 };
  G.dialogue = null;
  $('#scene-chip').hidden = false;
  const owner = S.players.find((p) => p.id === h.owner);
  const mine = h.id === S.me.houseId;
  $('#scene-chip').textContent = mine ? '우리 집' : `${owner ? owner.name : '친구'}의 집`;
  $('#decor-btn').hidden = !mine;
  $('#expand-btn').hidden = !mine || h.tier >= 2;
  $('#exit-house').hidden = false;
  syncTouchUI();
  sendPos(true);
}

function leaveHouse() {
  const h = sceneHouse();
  const p = h ? housePos(h) : { x: 900, y: 660 };
  G.scene = 'village';
  G.houseId = null;
  G.pos = { x: p.x, y: p.y + 100 };
  G.mode = 'play';
  G.tapTarget = null;
  G.tapMarker = null;
  exitDecorUI();
  $('#scene-chip').hidden = true;
  $('#decor-btn').hidden = true;
  $('#expand-btn').hidden = true;
  $('#exit-house').hidden = true;
  $('#decorbar').hidden = true;
  syncTouchUI();
  sendPos(true);
}

// ─────────────────────────────────────────────────────────────
// 9. 주민 대화
// ─────────────────────────────────────────────────────────────
function openDialogue(key) {
  G.dialogue = key;
  const hearts = S.hearts[key] || 1;
  const lines = LINES[key][hearts] || LINES[key][1];
  const idxKey = key + hearts;
  const i = G.lineIdx[idxKey] || 0;
  G.lineIdx[idxKey] = (i + 1) % lines.length;
  showDialogue(key, lines[i], hearts);
}

function showDialogue(key, text, hearts, extraChoices = []) {
  G.dialogue = key;
  $('#dialogue').hidden = false;
  $('#dlg-portrait').src = `/assets/p-${key}.png`;
  $('#dlg-name').textContent = VILLAGERS[key].name;
  $('#dlg-hearts').textContent = '♥'.repeat(hearts) + '♡'.repeat(5 - hearts);
  $('#dlg-text').textContent = text;
  const choices = $('#dlg-choices');
  choices.innerHTML = '';
  if (S.me && S.me.id !== key) {
    const give = document.createElement('button');
    give.className = 'give';
    give.textContent = '선물하기';
    give.onclick = () => openGift(key);
    choices.appendChild(give);
  }
  const more = document.createElement('button');
  more.textContent = '더 들어볼래';
  more.onclick = () => openDialogue(key);
  choices.appendChild(more);
  for (const [label, fn] of extraChoices) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    choices.appendChild(b);
  }
  const close = document.createElement('button');
  close.className = 'close';
  close.textContent = '그럼 이만';
  close.onclick = closeDialogue;
  choices.appendChild(close);
  syncTouchUI();
}

function closeDialogue() {
  G.dialogue = null;
  $('#dialogue').hidden = true;
  syncTouchUI();
}

function openGift(key) {
  const items = Object.entries(S.inventory).filter(([k, q]) => COLLECT_NAMES[k] && q > 0);
  if (!items.length) {
    toast('선물할 게 없어요. 마을에서 꽃이나 열매를 주워 보세요.');
    return;
  }
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>${VILLAGERS[key].name}에게 선물</h2>
    <p class="sub">가방에 있는 것 중에서 골라 주세요. 좋아하는 걸 주면 마음이 더 가까워져요.</p>
    <div class="grid-bag">
      ${items.map(([k, q]) => `
        <div class="bag-item">
          <img src="/assets/${k}.png" alt="">
          <b>${COLLECT_NAMES[k]}</b>
          <small>${q}개</small>
          <div class="row"><button class="sell" data-gift="${k}">선물하기</button></div>
        </div>`).join('')}
    </div>`;
  openModal(html);
  $('#modal-body').querySelectorAll('[data-gift]').forEach((b) => {
    b.onclick = () => giveGift(key, b.dataset.gift);
  });
}

async function giveGift(key, item) {
  closeModal();
  const prevLevel = (S.hearts && S.hearts[key]) || 1;
  const res = await action('gift', { villager: key, item });
  if (!res.ok) { toast(res.message || '선물을 건네지 못했어요'); return; }
  notifyState();
  const g = res.gift;
  const tone = g.gain >= 14 ? 'love' : g.gain >= 8 ? 'like' : 'meh';
  let text = REACTIONS[key][tone];
  if (g.reward.texts.length) text += ' ' + g.reward.texts.join(' ');
  showDialogue(key, text, S.hearts[key] || 1);
  if (g.reward.coins) toast(`답례로 ${g.reward.coins}벨을 받았어요`);
  else if (g.reward.items.length) toast(`답례로 ${FURNITURE[g.reward.items[0]]?.name || '가구'}를 받았어요`);
  if (g.level > prevLevel) {
    setTimeout(() => toast(`${VILLAGERS[key].name}와 마음이 더 가까워졌어요 (하트 ${g.level})`), 1400);
  }
}

// ─────────────────────────────────────────────────────────────
// 10. 꾸미기
// ─────────────────────────────────────────────────────────────
function toggleDecor() {
  const h = myHouse();
  if (!h || G.scene !== 'house:' + h.id) { toast('우리 집 안에서만 꾸밀 수 있어요'); return; }
  if (G.mode === 'decor') exitDecorUI();
  else enterDecor();
}

function enterDecor() {
  G.mode = 'decor';
  G.selItem = null;
  G.selFurn = null;
  G.drag = null;
  G.ghost = null;
  G.tapTarget = null;
  G.tapMarker = null;
  if (G.chatOpen) setChatOpen(false);
  $('#decorbar').hidden = false;
  $('#decor-btn').classList.add('on');
  renderTray();
  syncDecorActions();
  syncTouchUI();
  toast('방을 눌러 가구를 놓아 보세요');
}

function exitDecorUI() {
  G.mode = 'play';
  G.selItem = null;
  G.selFurn = null;
  G.drag = null;
  G.ghost = null;
  $('#decorbar').hidden = true;
  syncDecorActions();
  $('#decor-btn').classList.remove('on');
  syncTouchUI();
}

// 선택된 가구(또는 놓을 가구)에 따라 큰 조작 버튼을 보여 줍니다.
function syncDecorActions() {
  const el = $('#decor-actions');
  if (!el) return;
  const show = G.mode === 'decor' && !!(G.selFurn || G.selItem);
  el.hidden = !show;
  if (!show) return;
  $('#rotate-btn').hidden = false;
  $('#remove-btn').hidden = !G.selFurn;
  $('#deselect-btn').hidden = false;
}

function deselectDecor() {
  G.selItem = null;
  G.selFurn = null;
  G.drag = null;
  G.ghost = null;
  syncDecorActions();
  renderTray();
}

function renderTray() {
  const tray = $('#decor-tray');
  if (!tray || !S) return;
  tray.innerHTML = '';
  const owned = Object.entries(S.inventory).filter(([k, q]) => FURNITURE[k] && q > 0);
  for (const [k, q] of owned) {
    const el = document.createElement('button');
    el.className = 'tray-item' + (G.selItem === k ? ' on' : '');
    el.innerHTML = `<b>${q}</b><img src="/assets/${k}.png" alt=""><span>${FURNITURE[k].name}</span>`;
    el.onclick = () => {
      G.selItem = k;
      G.selFurn = null;
      G.drag = null;
      G.ghost = null;
      G.placeRot = 0;
      syncDecorActions();
      renderTray();
    };
    tray.appendChild(el);
  }
  if (!owned.length) {
    const el = document.createElement('div');
    el.className = 'tray-item empty';
    el.textContent = '가방에 가구가 없어요. 상점에서 사 보세요.';
    tray.appendChild(el);
  }
}

function roomPoint(clientX, clientY) {
  const h = sceneHouse();
  const { w, h: rh } = roomSize(h.tier);
  const wx = (clientX - VW / 2) / G.zoom + G.cam.x;
  const wy = (clientY - VH / 2) / G.zoom + G.cam.y;
  // 반 칸(24px) 단위 그리드 스냅 — 손가락으로 끌어도 가지런히 놓입니다.
  const sx = Math.round(wx / 24) * 24;
  const sy = Math.round(wy / 24) * 24;
  return { x: Math.max(24, Math.min(w - 24, sx)), y: Math.max(24, Math.min(rh - 8, sy)) };
}

function furnitureAt(x, y) {
  const h = sceneHouse();
  let best = null;
  for (const f of S.furniture) {
    if (f.house !== h.id) continue;
    const meta = FURNITURE[f.item];
    if (!meta) continue;
    const rw = (f.rot % 180 === 0 ? meta.w : meta.h) / 2 + 8;
    const rhh = meta.h * 0.9;
    if (x > f.x - rw && x < f.x + rw && y > f.y - rhh && y < f.y + 10) {
      if (!best || f.y > best.y) best = f;
    }
  }
  return best;
}

async function placeAt(pt) {
  if (!G.selItem) return;
  const res = await action('place', { item: G.selItem, x: pt.x, y: pt.y, rot: G.placeRot || 0 });
  if (!res.ok) { toast(res.message || '놓을 수 없어요'); return; }
  notifyState();
  toast(`${FURNITURE[G.selItem].name}, 잘 놓았어요`);
  if ((S.inventory[G.selItem] || 0) <= 0) G.selItem = null;
  G.ghost = null;
  syncDecorActions();
  renderTray();
}

async function moveFurniture(f, pt, rot) {
  const res = await action('move', { id: f.id, x: pt.x, y: pt.y, rot });
  if (!res.ok) { toast(res.message || '옮길 수 없어요'); return; }
  notifyState();
}

async function removeFurniture(f) {
  const res = await action('remove', { id: f.id });
  if (!res.ok) { toast(res.message || '치울 수 없어요'); return; }
  G.selFurn = null;
  syncDecorActions();
  notifyState();
  renderTray();
  toast('가방에 넣었어요');
}

function rotateSelected() {
  const h = sceneHouse();
  if (!h) return;
  if (G.selFurn) {
    const f = S.furniture.find((x) => x.id === G.selFurn);
    if (f) moveFurniture(f, { x: f.x, y: f.y }, (f.rot + 90) % 360);
  } else {
    G.placeRot = ((G.placeRot || 0) + 90) % 360;
    if (G.ghost) G.ghost.rot = G.placeRot;
  }
}

// ─────────────────────────────────────────────────────────────
// 11. UI
// ─────────────────────────────────────────────────────────────
let toastTimer = null;
function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function openModal(html) {
  $('#modal-body').innerHTML = html;
  $('#modal').hidden = false;
  G.tapTarget = null;
  $('#modal-body').querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeModal));
  syncTouchUI();
}
function closeModal() { $('#modal').hidden = true; syncTouchUI(); }

function renderHUD() {
  if (!S) return;
  $('#coins').textContent = S.me.coins;
  $('#code-chip').textContent = S.village.code;
  const h = sceneHouse();
  if (h) {
    const mine = h.id === S.me.houseId;
    $('#decor-btn').hidden = !mine;
    $('#expand-btn').hidden = !mine || h.tier >= 2;
  } else {
    $('#decor-btn').hidden = true;
    $('#expand-btn').hidden = true;
  }
  setFriendChips();
}

function setFriendChips() {
  const el = $('#friends');
  if (!el || !S) return;
  el.innerHTML = '';
  for (const p of S.players) {
    if (p.id === S.me.id) continue;
    const r = G.remotes.get(p.id);
    const online = r ? r.online : false;
    const div = document.createElement('div');
    div.className = 'friend' + (online ? '' : ' off');
    div.innerHTML = `<span class="swatch" style="background:${SEAT[p.color] || '#7fa8d9'}"></span>${p.name}${online ? '' : ' (자리 비움)'}`;
    el.appendChild(div);
  }
}

function openShop() {
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>마을 상점</h2>
    <p class="sub">가구를 사서 집을 꾸며 보세요. 주운 것들은 팔아서 벨로 바꿀 수 있어요.</p>
    <div class="tabs small">
      <button class="tab on" data-shoptab="buy">가구 사기</button>
      <button class="tab" data-shoptab="sell">채집물 팔기</button>
    </div>
    <div id="shop-pane"></div>`;
  openModal(html);
  const pane = $('#shop-pane');
  const drawBuy = () => {
    pane.innerHTML = `<div class="shop-grid">${Object.entries(FURNITURE).map(([k, v]) => `
      <div class="shop-item">
        <div class="thumb"><img src="/assets/${k}.png" alt=""></div>
        <b>${v.name}</b><small>${descOf(k)}</small>
        <button class="buy" data-buy="${k}" ${S.me.coins < v.price ? 'disabled' : ''}>
          <span>${v.price}벨</span><span>사기</span>
        </button>
      </div>`).join('')}</div>`;
    pane.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = async () => {
        const res = await action('buy', { item: b.dataset.buy });
        if (!res.ok) { toast(res.message || '살 수 없어요'); return; }
        notifyState();
        toast(`${FURNITURE[b.dataset.buy].name}, 샀어요`);
        drawBuy();
        if (G.mode === 'decor') renderTray();
      };
    });
  };
  const drawSell = () => {
    const items = Object.entries(S.inventory).filter(([k, q]) => COLLECT_NAMES[k] && q > 0);
    pane.innerHTML = items.length ? `<div class="grid-bag">${items.map(([k, q]) => `
      <div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${COLLECT_NAMES[k]}</b>
      <small>${q}개 · 개당 ${COLLECT_SELL[k]}벨</small>
      <div class="row"><button class="sell" data-sell="${k}">팔기</button></div></div>`).join('')}</div>`
      : `<p class="empty-note">팔 게 없어요.<br>마을을 돌며 꽃·열매·조개·버섯·나비를 주워 보세요.</p>`;
    pane.querySelectorAll('[data-sell]').forEach((b) => {
      b.onclick = async () => {
        const res = await action('sell', { item: b.dataset.sell });
        if (!res.ok) { toast(res.message || '팔 수 없어요'); return; }
        notifyState();
        toast(`${COLLECT_NAMES[b.dataset.sell]} 팔았어요 (+${COLLECT_SELL[b.dataset.sell]}벨)`);
        drawSell();
      };
    });
  };
  $('#modal-body').querySelectorAll('[data-shoptab]').forEach((tab) => {
    tab.onclick = () => {
      $('#modal-body').querySelectorAll('[data-shoptab]').forEach((t) => t.classList.toggle('on', t === tab));
      if (tab.dataset.shoptab === 'buy') drawBuy(); else drawSell();
    };
  });
  drawBuy();
}

function descOf(k) {
  const d = {
    'f-bed': '패치워크 이불이 포근한 나무 침대',
    'f-sofa': '두 사람이 나란히 앉기 좋은 소파',
    'f-table': '꽃 한 송이 올려두면 딱 좋은 식탁',
    'f-shelf': '책과 화분이 가지런한 나무 책장',
    'f-plant': '잎이 싱그러운 고사리 화분',
    'f-rug': '복숭아빛 꽃 테두리 러그',
    'f-lamp': '불을 켜면 방이 노랗게 물드는 조명',
    'f-guitar': '보리가 만든 나무 기타',
    'f-teatable': '케이크와 홍차가 준비된 낮은 상',
    'f-clock': '꽃무늬가 새겨진 둥근 시계',
    'f-chair': '앉으면 삐걱, 정겨운 소리가 나는 의자',
    'f-dresser': '작은 소품을 넣어두기 좋은 서랍장',
  };
  return d[k] || '';
}

function openBag() {
  const furn = Object.entries(S.inventory).filter(([k, q]) => FURNITURE[k] && q > 0);
  const cols = Object.entries(S.inventory).filter(([k, q]) => COLLECT_NAMES[k] && q > 0);
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>가방</h2>
    <p class="sub">${S.me.name} 님의 가방 · ${S.me.coins}벨</p>
    ${furn.length ? `<h3 style="font-size:13px;margin:6px 0">가구</h3>
    <div class="grid-bag">${furn.map(([k, q]) => `
      <div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${FURNITURE[k].name}</b><small>${q}개</small></div>`).join('')}</div>` : ''}
    ${cols.length ? `<h3 style="font-size:13px;margin:14px 0 6px">채집물</h3>
    <div class="grid-bag">${cols.map(([k, q]) => `
      <div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${COLLECT_NAMES[k]}</b><small>${q}개</small>
      <div class="row"><button class="sell" data-sell="${k}">팔기 (+${COLLECT_SELL[k]})</button></div></div>`).join('')}</div>` : ''}
    ${!furn.length && !cols.length ? '<p class="empty-note">가방이 비어 있어요.<br>마을에서 꽃을 줍거나 상점에서 가구를 사 보세요.</p>' : ''}
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="mini" data-shop>상점 열기</button>
      <button class="mini primary" data-close style="margin-left:auto">닫기</button>
    </div>`;
  openModal(html);
  $('#modal-body').querySelectorAll('[data-sell]').forEach((b) => {
    b.onclick = async () => {
      const res = await action('sell', { item: b.dataset.sell });
      if (!res.ok) { toast(res.message || '팔 수 없어요'); return; }
      notifyState();
      openBag();
    };
  });
  const shopBtn = $('#modal-body').querySelector('[data-shop]');
  if (shopBtn) shopBtn.onclick = openShop;
}

function openInvite() {
  const link = `${location.origin}/?code=${S.village.code}`;
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>초대 코드</h2>
    <p class="sub">친구에게 이 코드를 보내면 같은 마을에 들어올 수 있어요. 마을은 두 사람까지 함께 살 수 있어요.</p>
    <div class="codebox"><b>${S.village.code}</b><button class="mini" data-copy>복사</button></div>
    <p class="invite-link">${link}</p>
    <div style="margin-top:14px"><button class="mini" data-close>닫기</button></div>`;
  openModal(html);
  $('#modal-body').querySelector('[data-copy]').onclick = async () => {
    try {
      await navigator.clipboard.writeText(S.village.code);
      toast('초대 코드를 복사했어요');
    } catch {
      toast(`초대 코드: ${S.village.code}`);
    }
  };
}

function openExpand() {
  const h = myHouse();
  if (!h) return;
  if (h.tier >= 2) { toast('이미 넓은 집이에요'); return; }
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>집 증축</h2>
    <p class="sub">집을 넓히면 방이 6×6에서 9×9로 커지고, 다락과 2층 외관이 생겨요.</p>
    <div class="kv"><span>지금 방</span><b>6 × 6</b></div>
    <div class="kv"><span>증축 후</span><b>9 × 9 + 다락</b></div>
    <div class="kv"><span>필요한 벨</span><b>${EXPAND_COST}벨</b></div>
    <div class="kv"><span>지금 가진 벨</span><b>${S.me.coins}벨</b></div>
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="mini primary" data-expand ${S.me.coins < EXPAND_COST ? 'disabled' : ''}>증축하기</button>
      <button class="mini" data-close>다음에</button>
    </div>`;
  openModal(html);
  const btn = $('#modal-body').querySelector('[data-expand]');
  if (btn) btn.onclick = async () => {
    const res = await action('expand');
    if (!res.ok) { toast(res.message || '증축하지 못했어요'); return; }
    closeModal();
    notifyState();
    const { w, h: rh } = roomSize(2);
    G.pos = { x: w / 2, y: rh - 60 };
    toast('집이 넓어졌어요! 다락도 생겼어요');
    renderHUD();
  };
}

function openHelp() {
  openModal(`
    <button class="modal-close" data-close>✕</button>
    <h2>이렇게 놀아요</h2>
    <ul class="help-list">
      <li><b>움직이기</b> — 키보드 WASD / 방향키, 모바일은 왼쪽 조이스틱이나 <b>가고 싶은 땅을 톡</b> 누르면 걸어가요</li>
      <li><b>말 걸기·줍기·들어가기</b> — E 또는 Space, 모바일은 오른쪽 동그란 버튼(지금 할 수 있는 동작이 아이콘으로 보여요)</li>
      <li><b>대화</b> — 아래 입력창에 쓰고 Enter. 모바일은 💬 버튼을 눌러 입력창을 열고, 보내면 다시 접혀요. 친구 말풍선은 머리 위에 뜹니다</li>
      <li><b>집 꾸미기</b> — 우리 집에 들어가 🛋️ 꾸미기를 누르고, 가구를 골라 방을 누르면 놓여요. 놓인 가구를 끌어 옮기고, 골라서 돌리거나 회수할 수 있어요</li>
      <li><b>증축</b> — 🏠 증축을 누르면 600벨로 방이 9×9, 다락과 2층 외관으로 바뀌어요</li>
      <li><b>채집과 상점</b> — 마을의 꽃·열매·조개·버섯·나비를 주워 상점에서 팔거나 주민에게 선물하세요</li>
      <li><b>주민</b> — 달이·모모·보리에게 선물을 건네면 하트가 오르고, 하트에 따라 대사와 답례가 달라져요</li>
    </ul>`);
}

// ─────────────────────────────────────────────────────────────
// 12. 입력
// ─────────────────────────────────────────────────────────────
const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', a: 'left', s: 'down', d: 'right', W: 'up', A: 'left', S: 'down', D: 'right',
};
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') {
    if (e.key === 'Escape') { e.target.blur(); if (IS_MOBILE) setChatOpen(false); }
    return;
  }
  const k = KEYMAP[e.key];
  if (k) {
    G.keys.add(k);
    G.tapTarget = null; G.tapMarker = null; G.tapStuck = 0;
    e.preventDefault();
  }
  if (e.key === 'e' || e.key === 'E' || e.key === ' ') {
    e.preventDefault();
    if (G.mode === 'decor') return;
    interact();
  }
  if (e.key === 'r' || e.key === 'R') { if (G.mode === 'decor') rotateSelected(); }
  if (e.key === 'Escape') {
    if (!$('#modal').hidden) closeModal();
    else if (G.dialogue) closeDialogue();
    else if (G.chatOpen) setChatOpen(false);
    else if (G.mode === 'decor') exitDecorUI();
  }
});
window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.key];
  if (k) G.keys.delete(k);
});
window.addEventListener('blur', () => G.keys.clear());

$('#chat-send').onclick = submitChat;
$('#chat-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitChat();
  }
});
function submitChat() {
  const input = $('#chat-input');
  const v = input.value;
  if (!v.trim()) { if (IS_MOBILE) input.focus(); return; }
  sendChat(v.trim());
  input.value = '';
  if (IS_MOBILE) setChatOpen(false);
  else input.focus();
}
$('#chat-fab').onclick = () => setChatOpen(true);
$('#chat-close').onclick = () => setChatOpen(false);
// 버튼을 눌러도 입력 포커스가 풀리지 않게 (아이폰에서 키보드가 먼저 내려가는 것 방지)
for (const sel of ['#chat-send', '#chat-close', '#emoji-toggle']) {
  const el = $(sel);
  if (el) el.addEventListener('pointerdown', (e) => e.preventDefault());
}
$('#emoji-toggle').onclick = () => { $('#emoji-row').hidden = !$('#emoji-row').hidden; };
$('#emoji-row').querySelectorAll('button').forEach((b) => {
  b.onclick = () => {
    sendEmoji(b.dataset.emoji);
    $('#emoji-row').hidden = true;
    // 모바일에선 표정을 보낸 뒤에도 이어서 입력할 수 있게 입력창으로 돌아갑니다.
    if (IS_MOBILE && G.chatOpen) {
      setTimeout(() => { try { $('#chat-input').focus({ preventScroll: true }); } catch {} }, 0);
    }
  };
});
$('#code-chip').onclick = openInvite;
$('#shop-btn').onclick = openShop;
$('#bag-btn').onclick = openBag;
$('#coins-btn').onclick = openBag;
$('#help-btn').onclick = openHelp;
$('#decor-btn').onclick = toggleDecor;
$('#expand-btn').onclick = openExpand;
$('#exit-house').onclick = leaveHouse;
$('#decor-done').onclick = exitDecorUI;
$('#rotate-btn').onclick = rotateSelected;
$('#remove-btn').onclick = () => {
  const f = S.furniture.find((x) => x.id === G.selFurn);
  if (f) removeFurniture(f); else syncDecorActions();
};
$('#deselect-btn').onclick = deselectDecor;
$('#action-btn').onclick = interact;

$('#modal').addEventListener('pointerdown', (e) => {
  if (e.target === $('#modal')) closeModal();
});

// ── 캔버스 포인터: 꾸미기 조작 + 모바일 탭 이동 ──
let canvasDown = null;

function screenToWorld(clientX, clientY) {
  return {
    x: (clientX - VW / 2) / G.zoom + G.cam.x,
    y: (clientY - VH / 2) / G.zoom + G.cam.y,
  };
}

// 탭한 곳(또는 탭한 대상 곁)까지 걸어갈 목적지를 고릅니다.
function pickWalkTarget(x, y) {
  if (G.scene === 'village') {
    for (const [key, pos] of Object.entries(VILLAGER_POS)) {
      if (Math.hypot(x - pos.x, y - pos.y) < 64) {
        return { x: pos.x, y: Math.min(WORLD.h - 60, pos.y + 46), interact: true };
      }
    }
    for (const sp of SPOTS) {
      const last = (S.collected && S.collected[sp.id]) || 0;
      if (Date.now() - last < 30000) continue;
      if (Math.hypot(x - sp.x, y - sp.y) < 44) return { x: sp.x, y: sp.y + 10, interact: true };
    }
    if (x > 780 && x < 1020 && y > 285 && y < 480) return { x: 900, y: 452, interact: true };
    for (const h of S.houses) {
      const p = housePos(h);
      if (x > p.x - 175 && x < p.x + 175 && y > p.y - 150 && y < p.y + 82) {
        return { x: p.x, y: p.y + 58, interact: true };
      }
    }
    return { x, y };
  }
  const h = sceneHouse();
  if (!h) return { x, y };
  const { w, h: rh } = roomSize(h.tier);
  if (Math.hypot(x - w / 2, y - rh) < 90) return { x: w / 2, y: rh - 38, interact: true };
  return { x: Math.max(26, Math.min(w - 26, x)), y: Math.max(46, Math.min(rh - 8, y)) };
}

function handleTapMove(clientX, clientY) {
  if (!S || G.dialogue || !$('#modal').hidden || G.mode !== 'play') return;
  if (G.chatOpen) { setChatOpen(false); return; }
  const w = screenToWorld(clientX, clientY);
  const target = pickWalkTarget(w.x, w.y);
  G.tapTarget = { x: target.x, y: target.y };
  G.tapInteract = !!target.interact;
  G.tapMarker = { x: target.x, y: target.y, at: performance.now() };
  G.tapStuck = 0;
}

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  // 데스크톱: 꾸미기 중 가구를 우클릭하면 90도 돌립니다.
  if (!IS_MOBILE && G.mode === 'decor' && G.scene !== 'village') {
    const h = sceneHouse();
    if (!h || h.id !== S.me.houseId) return;
    const pt = roomPoint(e.clientX, e.clientY);
    const f = furnitureAt(pt.x, pt.y);
    if (f) {
      G.selFurn = f.id;
      G.selItem = null;
      syncDecorActions();
      renderTray();
      moveFurniture(f, { x: f.x, y: f.y }, (f.rot + 90) % 360);
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  canvasDown = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  if (e.button > 0) return; // 우클릭은 회전 메뉴가 맡습니다.
  if (G.mode !== 'decor' || G.scene === 'village') return;
  const h = sceneHouse();
  if (!h || h.id !== S.me.houseId) return;
  const pt = roomPoint(e.clientX, e.clientY);
  const f = furnitureAt(pt.x, pt.y);
  if (f) {
    G.selFurn = f.id;
    G.selItem = null;
    G.drag = { id: f.id, dx: pt.x - f.x, dy: pt.y - f.y, moved: false, sx: e.clientX, sy: e.clientY };
    G.ghost = { item: f.item, x: f.x, y: f.y, rot: f.rot };
    syncDecorActions();
    renderTray();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  } else if (G.selItem) {
    placeAt(pt);
  } else {
    G.selFurn = null;
    G.ghost = null;
    syncDecorActions();
    renderTray();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (G.mode !== 'decor') return;
  const pt = roomPoint(e.clientX, e.clientY);
  if (G.drag && G.ghost) {
    if (Math.hypot(e.clientX - (G.drag.sx ?? e.clientX), e.clientY - (G.drag.sy ?? e.clientY)) > 4) G.drag.moved = true;
    G.ghost.x = pt.x;
    G.ghost.y = pt.y;
  } else if (G.selItem && G.scene !== 'village') {
    G.ghost = { item: G.selItem, x: pt.x, y: pt.y, rot: G.placeRot || 0 };
  }
});
canvas.addEventListener('pointerup', async (e) => {
  const down = canvasDown;
  canvasDown = null;
  if (G.mode === 'decor') {
    if (G.drag) {
      const drag = G.drag;
      const f = S.furniture.find((x) => x.id === drag.id);
      const ghost = G.ghost;
      G.drag = null;
      G.ghost = null;
      if (f && ghost && drag.moved) await moveFurniture(f, { x: ghost.x, y: ghost.y }, f.rot);
    }
    return;
  }
  if (!IS_MOBILE || !down || down.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (moved > 14 || performance.now() - down.t > 900) return;
  handleTapMove(e.clientX, e.clientY);
});
canvas.addEventListener('pointercancel', () => {
  canvasDown = null;
  if (G.drag) { G.drag = null; G.ghost = null; }
});
canvas.addEventListener('pointerleave', () => {
  if (G.mode === 'decor' && !G.drag) G.ghost = null;
});

// 조이스틱
(function joystick() {
  const el = $('#joystick');
  const stick = $('#stick');
  let id = null, cx = 0, cy = 0;
  const start = (e) => {
    id = e.pointerId;
    G.tapTarget = null; G.tapMarker = null; G.tapStuck = 0;
    const r = el.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    el.setPointerCapture(e.pointerId);
    move(e);
  };
  const move = (e) => {
    if (id !== e.pointerId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = 38;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    stick.style.transform = `translate(${dx}px, ${dy}px)`;
    G.joy.x = dx / max;
    G.joy.y = dy / max;
    G.joy.active = Math.hypot(dx, dy) > 8;
  };
  const end = (e) => {
    if (id !== e.pointerId) return;
    id = null;
    stick.style.transform = 'translate(0,0)';
    G.joy.x = G.joy.y = 0;
    G.joy.active = false;
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
})();

// ─────────────────────────────────────────────────────────────
// 13. 인트로
// ─────────────────────────────────────────────────────────────
let entryChar = 'boy', entryColor = 'blue', entryTab = 'create';

function setEntryTab(tab) {
  entryTab = tab;
  document.querySelectorAll('.tab[data-tab]').forEach((t) => t.classList.toggle('on', t.dataset.tab === tab));
  $('#code-field').hidden = tab !== 'join';
  $('#entry-hint').textContent = tab === 'join'
    ? '친구에게 받은 다섯 글자 코드를 넣어 주세요.'
    : '새 마을을 만들면 초대 코드가 생겨요. 친구에게 코드를 보내면 둘이 함께 살 수 있어요.';
}

document.querySelectorAll('.tab[data-tab]').forEach((t) => {
  t.onclick = () => setEntryTab(t.dataset.tab);
});
document.querySelectorAll('.pick[data-char]').forEach((b) => {
  b.onclick = () => {
    entryChar = b.dataset.char;
    document.querySelectorAll('.pick[data-char]').forEach((x) => x.classList.toggle('on', x === b));
  };
});
document.querySelectorAll('.dot[data-color]').forEach((b) => {
  b.onclick = () => {
    entryColor = b.dataset.color;
    document.querySelectorAll('.dot[data-color]').forEach((x) => x.classList.toggle('on', x === b));
  };
});

$('#entry-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#name-input').value.trim();
  if (!name) { $('#name-input').focus(); return; }
  const btn = $('#enter-btn');
  btn.disabled = true;
  btn.textContent = '들어가는 중…';
  const hint = $('#entry-hint');
  hint.classList.remove('warn');
  let res;
  if (entryTab === 'create') {
    res = await createVillage(name, entryChar, entryColor);
  } else {
    const code = $('#code-input').value.trim().toUpperCase();
    if (code.length < 4) {
      hint.textContent = '초대 코드를 다시 확인해 주세요.';
      hint.classList.add('warn');
      btn.disabled = false; btn.textContent = '마을로 들어가기';
      return;
    }
    res = await joinVillage(code, name, entryChar, entryColor);
  }
  if (!res.ok) {
    hint.textContent = res.message || '입장하지 못했어요. 잠시 뒤 다시 해 보세요.';
    hint.classList.add('warn');
    btn.disabled = false; btn.textContent = '마을로 들어가기';
    return;
  }
  saveSession({ v: res.code, p: res.playerId, t: res.token });
  applyState(res.state);
  startGame();
});

async function startGame() {
  $('#intro').hidden = true;
  $('#intro').style.display = 'none';
  $('#hud').hidden = false;
  G.ready = true;
  const h = myHouse();
  const p = h ? housePos(h) : { x: 900, y: 660 };
  G.pos = { x: p.x, y: p.y + 110 };
  G.scene = 'village';
  connectWS();
  renderHUD();
  syncTouchUI();
  toast('포근한 마을에 오신 걸 환영해요');
}

// ─────────────────────────────────────────────────────────────
// 14. 부팅
// ─────────────────────────────────────────────────────────────
async function boot() {
  resize();
  await loadImages();
  makePatterns();
  const saved = localStorage.getItem('cozy-village-session');
  if (saved) {
    try { session = JSON.parse(saved); } catch { session = null; }
  }
  const codeFromLink = new URLSearchParams(location.search).get('code');
  if (codeFromLink) {
    setEntryTab('join');
    $('#code-input').value = codeFromLink.toUpperCase();
  }
  if (session) {
    const st = await fetchState();
    if (st.ok) {
      applyState(st);
      await startGame();
    } else {
      clearSession();
    }
  }
  requestAnimationFrame(loop);
  window.__cozy = {
    G,
    get state() { return S; },
    get mobile() { return IS_MOBILE; },
    sendChat, sendEmoji, action, enterHouse, leaveHouse, interact, openShop, openBag, toggleDecor,
    setChatOpen, syncTouchUI,
    __noClip(v) { _debugNoClip = v; },
  };
}

let last = performance.now();
let pingAt = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S && G.ready) {
    if (now - pingAt > 15000) {
      pingAt = now;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping' }));
    }
    updateMovement(dt);
    computeInteract();
    // 친구 위치 보간
    for (const r of G.remotes.values()) {
      r.x += ((r.tx ?? r.x) - r.x) * Math.min(1, dt * 12);
      r.y += ((r.ty ?? r.y) - r.y) * Math.min(1, dt * 12);
    }
    render(now, dt);
  }
  requestAnimationFrame(loop);
}

boot();
