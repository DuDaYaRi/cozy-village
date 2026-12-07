// 포근한 마을 — 클라이언트
// 캔버스 렌더링 · 이동/충돌 · 실시간 동기화 · 꾸미기 · 주민 대화

// ─────────────────────────────────────────────────────────────
// 0. 기본 상수
// ─────────────────────────────────────────────────────────────
const WORLD = { w: 2500, h: 1880 };
const TILE = 48;
const LOFT_ROWS = 3;
// v4: 캐릭터를 한 뼘 크게 그려 주인공다운 존재감을 냅니다.
const PLAYER_H = 72;
const VILLAGER_H = 56;
// 한 걸음 박자 — 이동 거리(px)에 이 값을 곱해 보행 위상을 쌓습니다.
const WALK_STRIDE = 74;
const VILLAGER_STRIDE = 40;
const SEAT = { blue: '#7fa8d9', peach: '#e8a08a', green: '#8bb08a', lilac: '#b19cd0' };
const HOUSE_POS = [
  { x: 420, y: 500 },
  { x: 1380, y: 500 },
];
const VILLAGER_POS = { dari: { x: 590, y: 800 }, momo: { x: 1120, y: 600 }, bori: { x: 1400, y: 760 } };
// 주민은 제자리에 서 있지 않고, 자기 자리 근처를 천천히 거닐어요.
const VPOS = {};
for (const [key, p] of Object.entries(VILLAGER_POS)) {
  VPOS[key] = {
    x: p.x, y: p.y, ax: p.x, ay: p.y,
    tx: p.x, ty: p.y, dir: 'down', flip: false,
    phase: Math.random() * Math.PI * 2, blend: 0, step: -1,
    pause: 1 + Math.random() * 3, moving: false, txAt: 0,
  };
}
const CLOCK = { dayStart: 360, dayEnd: 1560, msPerMinute: 800, sleepFrom: 1200 };
const BANDS = [
  { id: 'dawn', name: '새벽', start: 360, end: 540, overlay: '#8fa7d9', alpha: 0.10, multiply: '#dbe2f4' },
  { id: 'morning', name: '아침', start: 540, end: 720, overlay: '#ffe9b8', alpha: 0.05, multiply: '#fff5e2' },
  { id: 'day', name: '낮', start: 720, end: 1020, overlay: '#fff6d8', alpha: 0.02, multiply: '#fffdf3' },
  { id: 'evening', name: '저녁', start: 1020, end: 1200, overlay: '#f2a86b', alpha: 0.10, multiply: '#ffd2ac' },
  { id: 'night', name: '밤', start: 1200, end: 1440, overlay: '#39456f', alpha: 0.10, multiply: '#8b97c2' },
  { id: 'lateNight', name: '늦은 밤', start: 1440, end: 1560, overlay: '#1c274d', alpha: 0.10, multiply: '#6b76a4' },
];
const FARM = { cols: 3, rows: 2, tile: 46, plots: [{ slot: 0, x: 250, y: 730 }, { slot: 1, x: 1462, y: 730 }] };
const SLEEP_SPOT = { x: 214, y: 96 };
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
const COLLECT = {
  'i-flower': { name: '들꽃', sell: 12, bands: ['dawn', 'morning', 'day'], desc: '길가에 아무렇게나 피어난 작은 꽃. 꺾어도 금방 다시 핀다.' },
  'i-berry': { name: '들딸기', sell: 10, bands: ['morning', 'day'], desc: '덤불 밑에 몰래 숨은 빨간 열매. 손끝이 새빨개진다.' },
  'i-shell': { name: '조개껍데기', sell: 15, bands: ['dawn', 'day', 'evening'], desc: '물가에 밀려온 소라. 귀에 대면 물소리가 난다.' },
  'i-mushroom': { name: '버섯', sell: 18, bands: ['dawn', 'evening', 'night'], desc: '나무 그늘에 동그랗게 앉은 갈색 버섯. 냄새가 좋다.' },
  'i-butterfly': { name: '나비', sell: 25, bands: ['day'], desc: '꽃밭을 어정쩡하게 오가는 노란 나비. 잡았다 놓아주면 더 예쁘다.' },
  'i-firefly': { name: '반딧불', sell: 30, bands: ['night', 'lateNight'], desc: '밤 풀숲에서 천천히 깜빡이는 작은 빛. 오래 보면 눈이 편안해진다.' },
  'i-seaglass': { name: '물유리', sell: 22, bands: ['day', 'evening'], desc: '물에 오래 닳아 둥글어진 유리 조각. 햇빛에 비추면 초록빛이 돈다.' },
  'i-herb': { name: '봄나물', sell: 14, bands: ['dawn', 'morning'], desc: '이슬을 머금은 연한 초록 잎. 차로 우려도 좋다.' },
  'i-acorn': { name: '도토리', sell: 12, bands: ['morning', 'day'], desc: '모자를 쓴 작은 도토리. 주머니에 넣으면 달그락거린다.' },
  'i-maple': { name: '단풍잎', sell: 16, bands: ['day', 'evening'], desc: '손바닥만 한 붉은 잎. 책 사이에 끼워 두면 오래 남는다.' },
  'i-star': { name: '별조각', sell: 40, bands: ['lateNight'], desc: '유성우가 지나간 밤, 풀밭에 떨어진 작은 빛. 아직 미지근하다.' },
};
const CROPS = {
  'c-turnip': { name: '순무', seed: 20, sell: 38, growDays: 3, desc: '동그랗고 단단한 봄 순무. 잎까지 국에 넣는다.' },
  'c-strawberry': { name: '딸기', seed: 40, sell: 28, growDays: 4, desc: '한 번 심으면 계속 열리는 작은 딸기. 모모가 좋아한다.' },
  'c-potato': { name: '감자', seed: 30, sell: 45, growDays: 4, desc: '땅속에서 묵묵히 자란 감자. 구우면 달다.' },
  'c-sunflower': { name: '해바라기', seed: 35, sell: 42, growDays: 5, desc: '고개를 들어 하루 종일 해를 따라가는 꽃.' },
  'c-pumpkin': { name: '호박', seed: 55, sell: 95, growDays: 5, desc: '가을 텃밭의 왕. 하나만 심어도 풍성해 보인다.' },
  'c-corn': { name: '옥수수', seed: 45, sell: 40, growDays: 4, desc: '키가 큰 줄기에 매달린 노란 알갱이.' },
};
const SEED_ITEMS = Object.fromEntries(Object.entries(CROPS).map(([id, c]) => ['seed-' + id, { name: c.name + ' 씨앗', crop: id, price: c.seed, desc: c.desc }]));
const COLLECT_NAMES = Object.fromEntries(Object.entries(COLLECT).map(([k, v]) => [k, v.name]));
const COLLECT_SELL = Object.fromEntries(Object.entries(COLLECT).map(([k, v]) => [k, v.sell]));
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
  // 보행 모션 상태 — 이동한 거리에 맞춰 위상을 쌓습니다.
  walk: { phase: 0, blend: 0, step: -1, lx: 0, ly: 0, turn: 0 },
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
  dream: false,
  day: 1,
  season: '봄',
};

// 발밑에 잠깐 피어나는 흙먼지 (월드 좌표)
const DUST = [];

// 마을 공용 시계 — 서버(DO)가 기준이고, 받은 시각부터 클라이언트가 이어서 셉니다.
const CLK = { day: 1, minuteAt: CLOCK.dayStart, at: 0, offset: 0, running: false, synced: false };
function applyClock(c) {
  if (!c) return;
  CLK.day = c.day || CLK.day;
  CLK.minuteAt = typeof c.minuteAt === 'number' ? c.minuteAt : CLK.minuteAt;
  CLK.at = c.at || Date.now();
  CLK.offset = (c.now || Date.now()) - Date.now();
  CLK.running = !!c.running;
  CLK.synced = true;
  // 마을 시계가 잠깐 뒤처져 있어도(하루 마감 직후 등) 이미 받은 날짜를 되돌리지 않습니다.
  if (S) { S.day = Math.max(S.day || 1, CLK.day || 1); }
}
function clockMinute() {
  let m = CLK.minuteAt;
  if (CLK.running) m += (Date.now() + CLK.offset - CLK.at) / CLOCK.msPerMinute;
  return m;
}
function bandAt(minute) {
  const abs = Math.min(CLOCK.dayEnd, Math.max(CLOCK.dayStart, minute));
  const b = BANDS.find((x) => abs >= x.start && abs < x.end);
  return b || BANDS[BANDS.length - 1];
}
function currentBand() { return bandAt(clockMinute()); }
function minuteOfDay(minute) { const m = Math.floor(minute) % 1440; return m < 360 ? m + 1440 : m; }
function clockText() {
  const m = minuteOfDay(clockMinute());
  const h = Math.floor(m / 60) % 24;
  const mi = Math.floor(m % 60);
  const ampm = h < 12 ? '오전' : '오후';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
function seasonOfDay(day) {
  const idx = Math.floor(((Math.max(1, day) - 1) % 112) / 28);
  return ['봄', '여름', '가을', '겨울'][idx];
}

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
  'i-firefly', 'i-seaglass', 'i-herb', 'i-acorn', 'i-maple', 'i-star',
  'c-strawberry', 'c-turnip', 'c-potato', 'c-sunflower', 'c-pumpkin', 'c-corn',
  'sprout', 'young-plant', 'bed-cosy', 'prop-mushrooms', 'prop-rock', 'prop-reed',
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
      applyClock(m.clock);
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
    } else if (m.t === 'clock') {
      applyClock(m.clock);
    } else if (m.t === 'day') {
      onNewDay(m.day, m.season, m.reason);
    } else if (m.t === 'slept') {
      if (m.mode === 'dream') setDream(true);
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

function requestClock() {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'clock' }));
}

// 하루가 넘어갔을 때 (잠자기 · 새벽 2시)
function onNewDay(day, season, reason) {
  const changed = Number(day) > Number(G.day || 1);
  if (day) { G.day = day; CLK.day = day; }
  if (season) G.season = season;
  if (!changed) return;
  const wasDream = G.dream;
  setDream(false);
  requestClock();
  refreshStateSoon();
  setTimeout(async () => {
    if (sleepResolve) { const r = sleepResolve; sleepResolve = null; r({ ok: true, mode: 'morning', day }); }
    showMorning(day, wasDream ? 'dream' : reason);
  }, 260);
}

function setDream(on) {
  G.dream = !!on;
  document.documentElement.classList.toggle('dreaming', G.dream);
  const chip = $('#dream-chip');
  if (chip) chip.hidden = !G.dream;
}

let sleepResolve = null;
async function sleepNow() {
  if (!S) return { ok: false };
  const h = myHouse();
  if (!h || G.scene !== 'house:' + h.id) return { ok: false, message: '우리 집 침대에서만 잘 수 있어요.' };
  const res = await fetch('/api/sleep', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ v: session.v, p: session.p, t: session.t }),
  }).then((r) => r.json()).catch(() => ({ ok: false }));
  if (!res.ok) { toast(res.message || '지금은 잘 수 없어요'); return res; }
  if (res.state) applyState(res.state);
  applyClock({ day: res.day, minuteAt: res.mode === 'morning' ? CLOCK.dayStart : clockMinute(), at: Date.now(), now: Date.now(), running: true });
  if (res.mode === 'dream') {
    setDream(true);
    toast('꿈결 산책 중이에요. 친구가 잠들면 아침이 와요.');
  } else {
    showMorning(res.day, 'sleep');
  }
  return res;
}

function showMorning(day, reason) {
  const crops = (S && S.crops ? S.crops : []);
  const ready = crops.filter((c) => c.player === (S.me && S.me.id) && c.ready).length;
  const grew = crops.filter((c) => c.player === (S.me && S.me.id) && !c.ready).length;
  const line = reason === 'dream'
    ? '둘이 함께 하루를 마쳤어요. 아침 광장에 작은 선물 상자가 놓였어요.'
    : '작물이 하루만큼 자랐고, 채집 자리와 가판대에 새것이 들어왔어요.';
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>${day}일차 아침</h2>
    <p class="sub">${seasonOfDay(day)} · ${line}</p>
    <div class="kv"><span>지금 시각</span><b>오전 6:00</b></div>
    <div class="kv"><span>자란 작물</span><b>${grew + ready}칸${ready ? ` · 거둘 수 있어요 ${ready}칸` : ''}</b></div>
    <div class="kv"><span>도감</span><b>${(S && S.discovered ? S.discovered.length : 0)}가지 발견</b></div>
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="mini primary" data-close>좋은 아침!</button>
    </div>`;
  openModal(html);
}

// ─────────────────────────────────────────────────────────────
// 5. 상태 적용
// ─────────────────────────────────────────────────────────────
function applyState(st) {
  S = st;
  if (st.day) {
    G.day = st.day;
    G.season = st.season || seasonOfDay(st.day);
    if (!CLK.synced || st.day > CLK.day) CLK.day = st.day;
  }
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
  // v4: 전지적 시점처럼 넓게 보이던 화각을 줄이고, 캐릭터가 주인공답게
  // 화면에서 큼직하게 보이는 근접 배율을 씁니다. (모바일 0.8~0.95, PC 1.5~2.2)
  G.baseZoom = IS_MOBILE
    ? Math.max(0.8, Math.min(0.95, VW / 420))
    : Math.max(1.5, Math.min(2.2, VW / 780));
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
    // 방 안은 가구와 캐릭터가 가깝게 느껴지도록 여백을 줄여 조금 더 당겨 봅니다.
    const availH = VH - 64 - (decor ? (IS_MOBILE ? 196 : 206) : (IS_MOBILE ? 44 : 88));
    const z = IS_MOBILE
      ? Math.min((VW - 16) / (w + 28), availH / totalH)
      : Math.min((VW - 40) / (w + 72), availH / totalH);
    G.zoom = Math.max(0.78, Math.min(2.15, z * 1.05));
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
function zoneAt(x, y) {
  if (y > 1300) return '남쪽 물가';
  if (x > 1800) return '동쪽 꽃언덕';
  if (x < 400) return '서쪽 숲길';
  return '';
}

function plotRect(slot, idx) {
  const base = FARM.plots[slot] || FARM.plots[0];
  const col = idx % FARM.cols, row = Math.floor(idx / FARM.cols);
  return { x: base.x + col * FARM.tile, y: base.y + row * FARM.tile, w: FARM.tile - 4, h: FARM.tile - 4 };
}
function slotOfPlayer(id) {
  const h = S && S.houses.find((x) => x.owner === id);
  return h ? h.slot : 0;
}
function cropAt(player, plot) {
  return S && S.crops ? S.crops.find((c) => c.player === player && c.plot === plot) : null;
}
function myCrops() {
  return S && S.crops ? S.crops.filter((c) => c.player === S.me.id) : [];
}

function drawVillage(now, dt) {
  // 화면보다 월드가 좁아도 여백이 생기지 않도록 잔디를 화면 전체에 깝니다.
  const gvx = G.cam.x - VW / 2 / G.zoom - 120;
  const gvy = G.cam.y - VH / 2 / G.zoom - 120;
  ctx.fillStyle = grassPat || '#cfe3b8';
  ctx.fillRect(gvx, gvy, VW / G.zoom + 240, VH / G.zoom + 240);

  // ── 바깥 구역 땅 ──
  ctx.save();
  // 서쪽 숲길: 짙은 이끼빛 땅
  ctx.fillStyle = 'rgba(84,118,70,.36)';
  ctx.beginPath();
  ctx.moveTo(0, 100);
  ctx.quadraticCurveTo(420, 240, 520, 620);
  ctx.quadraticCurveTo(560, 900, 430, 1130);
  ctx.quadraticCurveTo(370, 1250, 300, 1300);
  ctx.lineTo(0, 1300);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 46; i++) {
    const x = 20 + ((i * 97) % 420);
    const y = 160 + ((i * 173) % 1100);
    ctx.fillStyle = i % 3 ? 'rgba(108,146,88,.22)' : 'rgba(76,108,64,.2)';
    ctx.beginPath(); ctx.ellipse(x, y, 26 + (i % 5) * 8, 14 + (i % 4) * 5, i, 0, Math.PI * 2); ctx.fill();
  }
  // 동쪽 꽃언덕: 겹겹이 부드러운 둔덕
  ctx.fillStyle = 'rgba(172,202,138,.34)';
  ctx.beginPath(); ctx.ellipse(2160, 800, 380, 350, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(198,220,162,.26)';
  ctx.beginPath(); ctx.ellipse(2150, 770, 280, 250, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(224,236,196,.22)';
  ctx.beginPath(); ctx.ellipse(2135, 750, 170, 150, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 남쪽 물가: 모래사장 (물결치는 가장자리)
  ctx.save();
  ctx.fillStyle = '#f0dcae';
  ctx.beginPath();
  ctx.moveTo(0, 1312);
  for (let x = 0; x <= WORLD.w; x += 110) ctx.lineTo(x, 1312 + Math.sin(x / 150) * 9);
  ctx.lineTo(WORLD.w, 1414);
  for (let x = WORLD.w; x >= 0; x -= 120) ctx.lineTo(x, 1408 + Math.sin(x / 170) * 10);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 1698);
  for (let x = 0; x <= WORLD.w; x += 120) ctx.lineTo(x, 1698 + Math.sin(x / 160 + 1) * 9);
  ctx.lineTo(WORLD.w, WORLD.h);
  ctx.lineTo(0, WORLD.h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(210,186,142,.45)';
  ctx.fillRect(0, 1392, WORLD.w, 18);
  ctx.fillRect(0, 1702, WORLD.w, 14);
  // 모래알·조약돌·조개 결
  for (let i = 0; i < 120; i++) {
    const x = (i * 271) % WORLD.w;
    const y = i % 2 ? 1322 + (i * 37) % 72 : 1718 + (i * 41) % 140;
    ctx.fillStyle = i % 7 === 0 ? 'rgba(250,236,220,.85)' : i % 4 ? 'rgba(196,170,126,.26)' : 'rgba(255,252,240,.5)';
    ctx.beginPath(); ctx.ellipse(x, y, 2 + (i % 3), 1.4, i, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // 개울물 (남쪽 강)
  ctx.save();
  const rg = ctx.createLinearGradient(0, 1420, 0, 1698);
  rg.addColorStop(0, '#cfe9e4');
  rg.addColorStop(.5, '#b6dcdf');
  rg.addColorStop(1, '#a8d3d6');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(0, 1420);
  for (let x = 0; x <= WORLD.w; x += 120) ctx.lineTo(x, 1420 + Math.sin(x / 190) * 8);
  ctx.lineTo(WORLD.w, 1692);
  for (let x = WORLD.w; x >= 0; x -= 120) ctx.lineTo(x, 1692 + Math.sin(x / 160 + 2) * 7);
  ctx.closePath();
  ctx.fill();
  // 얕은 물가
  ctx.strokeStyle = 'rgba(233,248,240,.75)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.w; x += 80) ctx.lineTo(x, 1424 + Math.sin(x / 190) * 8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,150,110,.35)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.w; x += 80) ctx.lineTo(x, 1412 + Math.sin(x / 190) * 8);
  ctx.stroke();
  // 잔물결
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const x = (i * 233 + now / 90) % WORLD.w;
    const y = 1450 + (i % 7) * 34;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14, y - 3, x + 30, y);
    ctx.stroke();
  }
  // 밤에는 달빛이 물위에 잔잔하게 내려앉아요
  const bb = currentBand().id;
  if (bb === 'night' || bb === 'lateNight') {
    ctx.strokeStyle = 'rgba(240,246,255,.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 26; i++) {
      const x = (i * 311 + now / 40) % WORLD.w;
      const y = 1470 + (i % 9) * 26;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8 + (i % 5) * 3, y);
      ctx.stroke();
    }
  }
  ctx.restore();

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
  roundRect(ctx, 1330, 620, 800, 76, 20);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2040, 660);
  ctx.quadraticCurveTo(2090, 760, 2120, 900);
  ctx.lineTo(2180, 900);
  ctx.quadraticCurveTo(2140, 760, 2110, 660);
  ctx.closePath();
  ctx.fill();
  // 서쪽 숲길 오솔길
  ctx.beginPath();
  ctx.moveTo(430, 642);
  ctx.quadraticCurveTo(300, 640, 220, 690);
  ctx.quadraticCurveTo(150, 760, 150, 900);
  ctx.lineTo(190, 900);
  ctx.quadraticCurveTo(190, 780, 250, 715);
  ctx.quadraticCurveTo(320, 690, 430, 695);
  ctx.closePath();
  ctx.fill();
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

  // 꽃언덕의 꽃밭
  ctx.save();
  const flowerDots = ['#f3b8c4', '#f7e6a0', '#f6f2e6', '#d7b7e0'];
  const cluster = (cx, cy, s) => {
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.fillStyle = flowerDots[(k + Math.round(cx)) % flowerDots.length];
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 6 * s, cy + Math.sin(a) * 6 * s, 4.6 * s, 3.2 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2c35e';
    ctx.beginPath(); ctx.arc(cx, cy, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  };
  const beds = [[1970, 600, 130, 62], [2265, 690, 150, 70], [2050, 1000, 150, 76], [2360, 930, 120, 58], [2140, 860, 120, 60]];
  for (const [bx, by, bw2, bh2] of beds) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#9cc47d';
    ctx.beginPath(); ctx.ellipse(bx, by, bw2, bh2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#f6e7c4';
    ctx.beginPath(); ctx.ellipse(bx, by, bw2 * 0.72, bh2 * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 24; k++) {
      const a = k * 2.399;
      const rr = 0.25 + ((k * 37) % 100) / 130;
      cluster(bx + Math.cos(a) * bw2 * rr * 0.8, by + Math.sin(a) * bh2 * rr * 0.8, 0.85 + (k % 3) * 0.15);
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * 2.399 + 0.4) % (Math.PI * 2);
    const r = 120 + ((i * 53) % 260);
    const cx = 2160 + Math.cos(a) * r * 1.02;
    const cy = 790 + Math.sin(a) * r * 0.8;
    cluster(cx, cy, 0.85 + (i % 3) * 0.18);
    if (i % 5 === 0) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#7fae6c';
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy + 8, 20, 9, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 숲길 양치·풀숲 결
  ctx.save();
  ctx.strokeStyle = 'rgba(86,124,72,.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = 40 + ((i * 61) % 300);
    const y = 240 + ((i * 127) % 1000);
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + k * 5, y - 12, x + k * 10, y - 20 - Math.abs(k) * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  contextGlow(now);

  // 개울가 꽃가루 느낌의 잔디 결
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 60; i++) {
    const x = (i * 137) % WORLD.w;
    const y = (i * 271) % WORLD.h;
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  const items = [];
  // 다리 (물 위에 깔리도록 가장 먼저 그립니다)
  items.push({ y: -100, draw: () => {
    drawImageAnchor('bridge', 900, 1218, 180, 340);
    shadowEllipse(ctx, 2050, 1560, 120, 24, 0.16);
    drawImageAnchor('bridge', 2050, 1772, 200, 336);
  } });

  // 집
  for (const h of S.houses) {
    const pos = housePos(h);
    items.push({ y: pos.y, draw: () => drawHouse(h, pos, now) });
  }

  // 나무·덤불·울타리 (마을)
  const trees = [
    ['cherry-tree', 180, 300, 300], ['cherry-tree', 560, 180, 280], ['cherry-tree', 1240, 200, 280],
    ['cherry-tree', 1650, 320, 300], ['cherry-tree', 150, 760, 280], ['cherry-tree', 1680, 780, 290],
    ['cherry-tree', 280, 1130, 270], ['cherry-tree', 1540, 1140, 280],
    ['green-tree', 760, 300, 210], ['green-tree', 1040, 320, 200], ['green-tree', 480, 880, 190],
    ['green-tree', 1260, 900, 200], ['green-tree', 900, 170, 230], ['green-tree', 1720, 560, 200],
    ['green-tree', 80, 600, 200], ['green-tree', 1150, 1200, 210], ['green-tree', 640, 1190, 190],
    // 숲길·꽃언덕·물가 나무
    ['green-tree', 330, 250, 220], ['green-tree', 60, 1080, 210], ['green-tree', 300, 1240, 200],
    ['cherry-tree', 2320, 420, 260], ['cherry-tree', 2380, 1080, 280], ['green-tree', 1900, 1180, 220],
    ['green-tree', 1550, 1680, 180], ['green-tree', 500, 1760, 180], ['cherry-tree', 2300, 1660, 250],
    ['green-tree', 110, 430, 225], ['green-tree', 300, 540, 205], ['cherry-tree', 60, 1100, 235],
    ['green-tree', 300, 1180, 200], ['green-tree', 230, 980, 190],
    ['green-tree', 430, 260, 215], ['green-tree', 500, 430, 200], ['green-tree', 470, 900, 195],
    ['cherry-tree', 520, 1120, 240], ['green-tree', 420, 1230, 200],
  ];
  for (const [name, x, y, w] of trees) {
    items.push({ y, draw: () => {
      shadowEllipse(ctx, x, y - 2, w * 0.26, w * 0.09);
      drawImageAnchor(name, x, y, w);
    } });
  }
  for (const [x, y] of [[600, 660], [1200, 680], [720, 1120], [1080, 1120], [340, 880], [1460, 980], [1960, 700], [2350, 950], [700, 1700]]) {
    items.push({ y, draw: () => {
      shadowEllipse(ctx, x, y - 2, 30, 10);
      drawImageAnchor('g-bush', x, y, 90);
    } });
  }
  for (const [x, y] of [[318, 566], [522, 566], [1278, 566], [1482, 566]]) {
    items.push({ y, draw: () => drawImageAnchor('g-fence', x, y, 96) });
  }

  // 바깥 구역 소품
  for (const [name, x, y, w] of [
    ['prop-mushrooms', 140, 380, 96], ['prop-mushrooms', 260, 980, 84], ['prop-rock', 90, 860, 92],
    ['prop-rock', 330, 500, 76], ['prop-reed', 430, 1372, 96], ['prop-reed', 1180, 1368, 90],
    ['prop-reed', 1720, 1374, 88], ['prop-reed', 860, 1786, 92], ['prop-rock', 2250, 1520, 110],
    ['prop-rock', 1200, 1770, 92], ['prop-mushrooms', 2180, 1030, 82], ['prop-mushrooms', 210, 1160, 84],
    ['prop-mushrooms', 200, 1000, 78], ['prop-rock', 340, 420, 70],
  ]) {
    items.push({ y, draw: () => {
      shadowEllipse(ctx, x, y - 2, w * 0.3, w * 0.1);
      drawImageAnchor(name, x, y, w);
    } });
  }

  // 상점 가판대
  items.push({ y: 400, draw: () => {
    shadowEllipse(ctx, 900, 400, 110, 26);
    drawImageAnchor('stall', 900, 402, 240);
  } });

  // 밤이면 길을 비추는 가로등
  for (const [x, y] of [[450, 620], [1350, 620], [900, 900], [2050, 700], [150, 940], [1150, 1350]]) {
    items.push({ y: y + 4, draw: () => {
      shadowEllipse(ctx, x, y, 14, 5, 0.14);
      ctx.save();
      ctx.fillStyle = '#7c6247';
      ctx.fillRect(x - 3, y - 72, 6, 72);
      ctx.fillStyle = '#f7e3ad';
      roundRect(ctx, x - 11, y - 92, 22, 24, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,92,62,.5)';
      ctx.lineWidth = 2;
      roundRect(ctx, x - 11, y - 92, 22, 24, 7);
      ctx.stroke();
      ctx.restore();
    } });
  }

  // 텃밭
  for (const h of S.houses) {
    const base = FARM.plots[h.slot] || FARM.plots[0];
    const bw = FARM.cols * FARM.tile, bh = FARM.rows * FARM.tile;
    ctx.save();
    ctx.fillStyle = '#6b4e34';
    roundRect(ctx, base.x - 9, base.y - 9, bw + 18, bh + 18, 15);
    ctx.fill();
    ctx.fillStyle = '#7c5b3c';
    roundRect(ctx, base.x - 5, base.y - 5, bw + 10, bh + 10, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,214,.42)';
    ctx.lineWidth = 2;
    roundRect(ctx, base.x - 5, base.y - 5, bw + 10, bh + 10, 11);
    ctx.stroke();
    // 밭 모서리 기둥
    for (const [cx, cy] of [[base.x - 9, base.y - 9], [base.x + bw + 9, base.y - 9], [base.x - 9, base.y + bh + 9], [base.x + bw + 9, base.y + bh + 9]]) {
      ctx.fillStyle = '#a57a4e';
      ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,214,.4)';
      ctx.beginPath(); ctx.arc(cx - 1.5, cy - 1.5, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < FARM.cols * FARM.rows; i++) {
      const r = plotRect(h.slot, i);
      const crop = cropAt(h.owner, i);
      items.push({ y: r.y + r.h, draw: () => drawPlot(r, crop, h.owner === S.me.id, now) });
    }
  }

  // 채집 자리 (오늘 난 것 중, 지금 시간대에 나는 것)
  const band = currentBand().id;
  const spawns = (S.spawns && S.spawns.length ? S.spawns : SPOTS);
  for (const sp of spawns) {
    if (S.collected && S.collected[sp.id]) continue;
    if (sp.bands && !sp.bands.includes(band)) continue;
    const bob = Math.sin(now / 420 + sp.x) * 3;
    items.push({ y: sp.y + 2, draw: () => {
      shadowEllipse(ctx, sp.x, sp.y, 13, 5, .12);
      if (sp.item === 'i-firefly') {
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(now / 300 + sp.x) * 0.25;
        const g = ctx.createRadialGradient(sp.x, sp.y - 16, 1, sp.x, sp.y - 16, 22);
        g.addColorStop(0, 'rgba(220,255,150,.9)');
        g.addColorStop(1, 'rgba(190,255,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 16, 22, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      drawImageAnchor(sp.item, sp.x, sp.y - 4 + bob, 34);
    } });
  }

  // 주민 — 자기 자리 근처를 천천히 거닐며, 플레이어와 같은 보행 리듬을 씁니다.
  for (const [key, v] of Object.entries(VPOS)) {
    items.push({ y: v.y, draw: () => {
      drawVillager(key, v, now);
      drawHearts(key, v.x, v.y - 92);
      if (G.nearVillager === key) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,251,244,.92)';
        ctx.fillRect(v.x - 3, v.y - 128, 6, 6);
        ctx.restore();
      }
    } });
  }

  // 나
  items.push({ y: G.pos.y, draw: () => drawPlayer(G.pos.x, G.pos.y, S.me.character, G.dir, G.moving, S.me.name, S.me.color, false) });
  // 친구
  for (const r of G.remotes.values()) {
    if (r.scene !== G.scene || !r.online) continue;
    items.push({ y: r.y, draw: () => drawPlayer(r.x, r.y, r.character || 'boy', r.dir, r.moving, r.name, r.color, true, r) });
  }

  items.sort((a, b) => a.y - b.y);
  drawDust();
  for (const it of items) it.draw();

  drawAmbient(now);
  drawTapMarker(now);
}

function drawPlot(r, crop, mine, now) {
  const wet = crop && crop.watered;
  ctx.save();
  ctx.fillStyle = wet ? '#422f20' : '#5b4430';
  roundRect(ctx, r.x + 2, r.y + 2, r.w, r.h, 7);
  ctx.fill();
  // 이랑 결
  ctx.strokeStyle = wet ? 'rgba(30,20,12,.28)' : 'rgba(40,28,18,.22)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 3; i++) {
    const y = r.y + 6 + (i * (r.h - 12)) / 3;
    ctx.beginPath();
    ctx.moveTo(r.x + 7, y);
    ctx.quadraticCurveTo(r.x + r.w / 2, y + 1.5, r.x + r.w - 7, y);
    ctx.stroke();
  }
  ctx.fillStyle = wet ? 'rgba(28,20,14,.4)' : 'rgba(94,70,46,.55)';
  for (let i = 0; i < 6; i++) {
    const x = r.x + 7 + ((i * 13) % (r.w - 14));
    const y = r.y + 9 + ((i * 17) % (r.h - 18));
    ctx.beginPath(); ctx.ellipse(x, y, 2.6, 1.4, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = mine ? 'rgba(255,246,224,.55)' : 'rgba(255,246,224,.3)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, r.x + 2, r.y + 2, r.w, r.h, 7);
  ctx.stroke();
  if (crop) {
    const meta = CROPS[crop.item] || { growDays: 1 };
    const pct = Math.min(1, crop.growth / Math.max(1, meta.growDays));
    let name = 'sprout';
    let size = 16;
    if (crop.ready) { name = crop.item; size = 27; }
    else if (pct >= 0.55) { name = 'young-plant'; size = 23; }
    const bob = crop.ready ? Math.sin(now / 380 + r.x) * 1.6 : 0;
    shadowEllipse(ctx, r.x + r.w / 2, r.y + r.h - 5, size * 0.3, size * 0.1, 0.14);
    drawImageAnchor(name, r.x + r.w / 2, r.y + r.h - 4 + bob, size, size * 0.92);
    if (crop.ready) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(now / 260) * 0.25;
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.arc(r.x + r.w - 7, r.y + 8, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function contextGlow(now) {
  // 밤의 아주 작은 반딧불 (숲길·물가)
  const band = currentBand().id;
  if (band !== 'night' && band !== 'lateNight') return;
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const t = now / 1000;
    const x = 60 + ((i * 173 + t * 8) % 350);
    const y = 300 + ((i * 211 + Math.sin(t + i) * 18) % 900);
    ctx.globalAlpha = 0.35 + Math.sin(t * 2 + i) * 0.3;
    ctx.fillStyle = '#e9ffa8';
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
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
  const h = PLAYER_H;
  const now = performance.now();
  const ws = isRemote ? (remote?.walk || null) : G.walk;
  const phase = ws ? ws.phase : 0;
  const blend = Math.max(0, Math.min(1, ws ? ws.blend : (moving ? 1 : 0)));
  const step = Math.abs(Math.sin(phase));
  shadowEllipse(ctx, x, y, 20 - step * 1.6 * blend, 7, 0.2);
  if (im) {
    ctx.save();
    if (G.dream && !isRemote) ctx.globalAlpha = 0.45;
    drawWalker(im, x, y, h, dir, phase, blend, now, imName);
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

// v4 보행 모션 — 한 장 스프라이트를 몸통과 다리로 나눠,
// 걸음 위상에 맞춰 다리를 엇갈리게 딛고 상하로 가볍게 튑니다.
function drawWalker(im, x, y, h, dir, phase, blend, now, kind = '') {
  const w = (im.width / im.height) * h;
  const s = Math.sin(phase);
  const step = Math.abs(s);
  const bob = -step * 3.4 * blend;
  const sway = Math.cos(phase) * 1.5 * blend;
  const lean = s * 0.02 * blend;
  ctx.save();
  ctx.translate(x, y + bob);
  if (dir === 'left') ctx.scale(-1, 1);

  if (blend < 0.02) {
    // 정지 자세: 곧게 서서 아주 천천히 숨을 쉽니다.
    const breathe = 1 + Math.sin(now / 1500 + x * 0.01) * 0.006;
    ctx.rotate(Math.sin(now / 2600 + x * 0.02) * 0.004);
    ctx.scale(1, breathe);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
    return;
  }

  // 치마를 입은 캐릭터와 동물 주민은 아래를 한 덩어리로 흔들어 옷맵시를 살립니다.
  const skirt = /^girl/.test(kind);
  const villager = /^(dari|momo|bori)$/.test(kind);
  const soft = skirt || villager;
  // 좌우로 걸을 때는 옆모습 스프라이트를 쓰므로, 이미지 이름으로 판별합니다.
  const side = /-side$/.test(kind) || dir === 'side';
  const legTop = side ? 0.72 : (skirt ? 0.74 : (villager ? 0.68 : 0.64));
  const torsoCut = skirt ? 0.80 : (villager ? 0.74 : (side ? 0.76 : 0.72));
  const torsoH = h * torsoCut;
  const legDh = h * (1 - legTop);
  const legSh = im.height * (1 - legTop);
  const torso = () => ctx.drawImage(im, 0, 0, im.width, im.height * torsoCut, -w / 2 + sway * 0.4, -h, w, torsoH);

  if (side || soft) {
    // 옆모습·긴옷: 아래 몸통을 하나로 묶어 엉덩이 축으로 앞뒤로 흔듭니다.
    ctx.save();
    ctx.rotate(lean * 0.6);
    torso();
    ctx.restore();
    ctx.save();
    ctx.translate(sway * 0.12, -h + h * legTop);
    ctx.rotate(-s * (side ? 0.28 : (skirt ? 0.055 : 0.09)) * blend);
    // 옆모습은 뒤쪽 다리가 가느다란 조각으로 남아 막대기처럼 보이므로,
    // 뒤쪽 가장자리를 살짝 잘라 앞다리만 깔끔하게 흔듭니다.
    const cut = side ? im.width * 0.085 : 0;
    const flipped = dir === 'left';
    const sx = flipped ? 0 : cut;
    const sw = im.width - cut;
    const dx = flipped ? -w / 2 : -w / 2 + (w * cut) / im.width;
    ctx.drawImage(im, sx, im.height * legTop, sw, legSh, dx + (skirt ? s * 1.2 * blend : 0), 0, w * (1 - cut / im.width), legDh);
    ctx.restore();
  } else {
    // 앞/뒤모습: 왼발과 오른발을 반씩 나눠 번갈아 들어 올리고 벌립니다.
    const leftUp = Math.max(0, s) * 6.0 * blend;
    const rightUp = Math.max(0, -s) * 6.0 * blend;
    const leftRot = Math.max(0, s) * 0.18 * blend;
    const rightRot = -Math.max(0, -s) * 0.18 * blend;
    const pivotY = -h + h * legTop;
    const sw = im.width * 0.28;
    const destW = w * 0.28;
    const leg = (sx, cx, up, rot) => {
      ctx.save();
      ctx.translate(cx, pivotY - up);
      ctx.rotate(rot);
      ctx.drawImage(im, sx, im.height * legTop, sw, legSh, -destW / 2, 0, destW, legDh);
      ctx.restore();
    };
    leg(im.width * 0.20, -w * 0.16 - s * 0.9 * blend, leftUp, leftRot);
    leg(im.width * 0.52, w * 0.16 - s * 0.9 * blend, rightUp, rightRot);
    ctx.save();
    ctx.rotate(lean);
    torso();
    ctx.restore();
  }
  ctx.restore();
}

function drawVillager(key, v, now) {
  const im = IMG[key];
  if (!im) return;
  const s = Math.sin(v.phase);
  const step = Math.abs(s);
  shadowEllipse(ctx, v.x, v.y, 17 - step * 1.2 * v.blend, 6, 0.18);
  drawWalker(im, v.x, v.y, VILLAGER_H, v.flip ? 'left' : 'down', v.phase, v.blend, now, key);
}

function spawnDust(x, y, dir, count) {
  if (DUST.length > 110) return;
  const side = dir === 'left' ? 1 : dir === 'right' ? -1 : 0;
  for (let i = 0; i < count; i++) {
    DUST.push({
      x: x + (Math.random() - 0.5) * 16 + side * 4,
      y: y - 1 - Math.random() * 2,
      vx: (Math.random() - 0.5) * 16 + side * 10,
      vy: -7 - Math.random() * 9,
      r: 2.2 + Math.random() * 2.2,
      life: 0.4 + Math.random() * 0.22,
      max: 0.62,
      scene: G.scene,
    });
  }
}

function updateDust(dt) {
  for (let i = DUST.length - 1; i >= 0; i--) {
    const p = DUST[i];
    p.life -= dt;
    if (p.life <= 0) { DUST.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 2.2;
    p.vy += 16 * dt;
  }
}

function drawDust() {
  if (!DUST.length) return;
  ctx.save();
  for (const p of DUST) {
    if (p.scene !== G.scene) continue;
    const t = Math.max(0, p.life / p.max);
    ctx.fillStyle = `rgba(176,152,122,${0.44 * t})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1.6 - t * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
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
  items.push({ y: SLEEP_SPOT.y + 4, draw: () => {
    shadowEllipse(ctx, SLEEP_SPOT.x, SLEEP_SPOT.y, 44, 12, 0.2);
    drawImageAnchor('bed-cosy', SLEEP_SPOT.x, SLEEP_SPOT.y + 4, 92);
    const near = G.interact && G.interact.kind === 'sleep';
    if (near) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,251,244,.94)';
      roundRect(ctx, SLEEP_SPOT.x - 44, SLEEP_SPOT.y - 92, 88, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#6d5742';
      ctx.font = '700 11px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('내 잠자리', SLEEP_SPOT.x, SLEEP_SPOT.y - 77);
      ctx.restore();
    }
  } });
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
  drawDust();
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
  drawTimeOverlay();
  drawInteractHint();
}

// 시간대 색조와 밤의 등불
function drawTimeOverlay() {
  const m = clockMinute();
  const b = bandAt(m);
  const z = G.zoom;
  const vx = G.cam.x - VW / 2 / z - 80;
  const vy = G.cam.y - VH / 2 / z - 80;
  const vw = VW / z + 160;
  const vh = VH / z + 160;
  const indoor = G.scene !== 'village';
  const alpha = indoor ? b.alpha * 0.5 : b.alpha;
  // 곱하기 합성으로 은은하게 색을 깔면 그림자와 윤곽이 살아 있어요.
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = b.multiply;
  ctx.fillRect(vx, vy, vw, vh);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = b.overlay;
  ctx.fillRect(vx, vy, vw, vh);
  ctx.restore();

  const lit = b.id === 'evening' || b.id === 'night' || b.id === 'lateNight' || b.id === 'dawn';
  if (!lit) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, a = 0.5, color = 'rgba(255,214,140,') => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, color + a + ')');
    g.addColorStop(1, color + '0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (indoor) {
    const h = sceneHouse();
    const { w, h: rh } = roomSize(h ? h.tier : 1);
    glow(w * 0.3, rh * 0.5, Math.max(w, rh) * 0.55, 0.32);
    glow(SLEEP_SPOT.x, SLEEP_SPOT.y - 20, 60, 0.22);
  } else {
    for (const h of S.houses) {
      const pos = housePos(h);
      glow(pos.x - 56, pos.y - 96, 52, 0.55);
      glow(pos.x + 58, pos.y - 96, 52, 0.45);
    }
    for (const [x, y] of [[450, 620], [1350, 620], [900, 900], [2050, 700], [150, 940], [1150, 1350]]) {
      glow(x, y - 80, 62, 0.55);
    }
    glow(900, 380, 80, 0.3);
  }
  ctx.restore();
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
  [330, 250], [60, 1080], [300, 1240], [2320, 420], [2380, 1080], [1900, 1180], [1550, 1680], [500, 1760], [2300, 1660],
  [110, 430], [300, 540], [60, 1100], [300, 1180], [230, 980],
  [430, 260], [500, 430], [470, 900], [520, 1120], [420, 1230],
];
const rocks = [[90, 860], [330, 500], [2250, 1520], [1200, 1770]];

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
  for (const [tx, ty] of rocks) {
    if ((x - tx) ** 2 + (y - ty) ** 2 < 22 * 22) return true;
  }
  for (const v of Object.values(VPOS)) {
    if ((x - v.x) ** 2 + (y - v.y) ** 2 < 26 * 26) return true;
  }
  if (inPond(x, y) && Math.abs(x - 900) > 58) return true;
  // 남쪽 강 (다리 위만 건널 수 있어요)
  if (y > 1420 && y < 1694 && !(x > 1940 && x < 2160)) return true;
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

function approach(v, target, rate) {
  return v + (target - v) * Math.min(1, rate);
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
  // v4: 미끄러지는 느낌을 줄이기 위해 보폭에 맞는 걷기 속도로 살짝 낮췄습니다.
  const speed = (G.scene === 'village' ? 178 : 152) * dt;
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

  const nd = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  if (nd !== G.dir) {
    // 방향을 바꾸면 그 자리에서 발을 딛도록 보행 위상을 맞춥니다.
    G.dir = nd;
    G.walk.phase = Math.round(G.walk.phase / Math.PI) * Math.PI;
    G.walk.step = Math.floor(G.walk.phase / Math.PI);
  }
  sendPos();
}

// 이동한 거리로 보행 위상을 쌓고, 발이 땅에 닿는 순간 흙먼지를 피웁니다.
function tickPlayerWalk(dt) {
  const w = G.walk;
  const moved = Math.hypot(G.pos.x - w.lx, G.pos.y - w.ly);
  w.lx = G.pos.x; w.ly = G.pos.y;
  w.phase += moved * (Math.PI * 2 / WALK_STRIDE);
  // 벽에 막혀 제자리일 때는 걷는 시늉을 하지 않습니다.
  const target = G.moving && moved > 0.02 ? 1 : 0;
  w.blend = approach(w.blend, target, dt * (target ? 8 : 11));
  if (w.blend > 0.25 && moved > 0.02) {
    const stepIdx = Math.floor(w.phase / Math.PI);
    if (stepIdx !== w.step) {
      w.step = stepIdx;
      spawnDust(G.pos.x, G.pos.y, G.dir, 3);
    }
  } else if (!G.moving && w.blend < 0.05) {
    w.step = Math.floor(w.phase / Math.PI);
  }
}

// 주민들은 제자리 근처를 천천히 거닐어요. 대화 중에는 걸음을 멈춥니다.
function updateVillagers(dt) {
  if (G.scene !== 'village') return;
  for (const [key, v] of Object.entries(VPOS)) {
    const ox = v.x, oy = v.y;
    if (G.dialogue && G.dialogue === key) {
      v.moving = false;
    } else if (v.pause > 0) {
      v.pause -= dt;
      v.moving = false;
    } else {
      const dx = v.tx - v.x, dy = v.ty - v.y;
      const d = Math.hypot(dx, dy);
      if (d < 3) {
        v.pause = 2.5 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2;
        const r = 6 + Math.random() * 12;
        v.tx = v.ax + Math.cos(a) * r;
        v.ty = v.ay + Math.sin(a) * r * 0.5;
      } else {
        const sp = 24 * dt;
        v.x += (dx / d) * Math.min(sp, d);
        v.y += (dy / d) * Math.min(sp, d);
        v.moving = true;
        if (Math.abs(dx) > 1) v.flip = dx < 0;
      }
    }
    const moved = Math.hypot(v.x - ox, v.y - oy);
    v.phase += moved * (Math.PI * 2 / VILLAGER_STRIDE);
    v.blend = approach(v.blend, v.moving ? 1 : 0, dt * (v.moving ? 6 : 9));
    const stepIdx = Math.floor(v.phase / Math.PI);
    if (stepIdx !== v.step) {
      v.step = stepIdx;
      if (v.blend > 0.25 && moved > 0.005) spawnDust(v.x, v.y, v.flip ? 'left' : 'right', 2);
    }
  }
}

let _debugNoClip = false;

// ─────────────────────────────────────────────────────────────
// 8. 상호작용
// ─────────────────────────────────────────────────────────────
const SPOT_ICON = {
  'i-flower': '🌸', 'i-berry': '🍓', 'i-shell': '🐚', 'i-mushroom': '🍄', 'i-butterfly': '🦋',
  'i-firefly': '✨', 'i-seaglass': '🫧', 'i-herb': '🌿', 'i-acorn': '🌰', 'i-maple': '🍁', 'i-star': '⭐',
};
const ACT_ICON = { villager: '💬', shop: '🛒', door: '🚪', exit: '🚪' };

function computeInteract() {
  G.interact = null;
  G.nearVillager = null;
  if (!S) { syncActionBtn(); return; }
  const hint = IS_MOBILE ? '' : ` (${KEYHINT})`;
  if (G.scene === 'village') {
    for (const [key, pos] of Object.entries(VPOS)) {
      const d = Math.hypot(G.pos.x - pos.x, G.pos.y - pos.y);
      if (d < 84) {
        G.nearVillager = key;
        G.interact = {
          kind: 'villager', key, x: pos.x, y: pos.y - 44,
          label: `${VILLAGERS[key].name}와 이야기${hint}`,
          act: { icon: ACT_ICON.villager, label: VILLAGERS[key].name },
        };
        syncActionBtn();
        return;
      }
    }
    const band = currentBand().id;
    const spawns = (S.spawns && S.spawns.length ? S.spawns : SPOTS);
    for (const sp of spawns) {
      if (S.collected && S.collected[sp.id]) continue;
      if (sp.bands && !sp.bands.includes(band)) continue;
      const d = Math.hypot(G.pos.x - sp.x, G.pos.y - sp.y);
      if (d < 62) {
        G.interact = {
          kind: 'spot', id: sp.id, item: sp.item, x: sp.x, y: sp.y - 14,
          label: `${COLLECT_NAMES[sp.item] || '채집물'} 줍기${hint}`,
          act: { icon: SPOT_ICON[sp.item] || '🌸', label: '줍기' },
        };
        syncActionBtn();
        return;
      }
    }
    // 텃밭
    for (const h of S.houses) {
      for (let i = 0; i < FARM.cols * FARM.rows; i++) {
        const r = plotRect(h.slot, i);
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        if (Math.hypot(G.pos.x - cx, G.pos.y - cy) > 40) continue;
        const crop = cropAt(h.owner, i);
        const mine = h.owner === S.me.id;
        let label = '텃밭에 씨앗 심기';
        let icon = '🌱';
        let actLabel = '심기';
        if (crop) {
          const meta = CROPS[crop.item] || { name: '작물', growDays: 1 };
          if (crop.ready) { label = `${meta.name} 수확하기`; icon = '🧺'; actLabel = '수확'; }
          else if (!crop.watered) { label = `${meta.name}에 물 주기`; icon = '💧'; actLabel = '물 주기'; }
          else { label = `${meta.name} · ${Math.max(0, meta.growDays - crop.growth)}일 남음`; icon = '🌿'; actLabel = '돌보기'; }
        } else if (!mine) {
          label = '친구의 텃밭'; icon = '🌱'; actLabel = '텃밭';
        }
        G.interact = {
          kind: 'plot', plot: i, owner: h.owner, crop, mine,
          x: cx, y: cy - 16, label: label + hint,
          act: { icon, label: actLabel },
        };
        syncActionBtn();
        return;
      }
    }
    if (Math.hypot(G.pos.x - 900, G.pos.y - 440) < 90) {
      G.interact = {
        kind: 'shop', x: 900, y: 430, label: `가판대 열기${hint}`,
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
    if (h.id === S.me.houseId && Math.hypot(G.pos.x - SLEEP_SPOT.x, G.pos.y - SLEEP_SPOT.y) < 84) {
      const tired = clockMinute() >= CLOCK.sleepFrom;
      G.interact = {
        kind: 'sleep', x: SLEEP_SPOT.x, y: SLEEP_SPOT.y - 64,
        label: (G.dream ? '꿈결 산책 중…' : tired ? '잠자리에 들기' : '아직 해가 남았어요') + hint,
        act: { icon: '🛏️', label: G.dream ? '꿈결 산책' : '잠자기' },
      };
      syncActionBtn();
      return;
    }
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
  else if (t.kind === 'plot') interactPlot(t);
  else if (t.kind === 'sleep') trySleep();
}

async function collectSpot(id) {
  const res = await action('collect', { spot: id });
  if (!res.ok) { toast(res.message || '지금은 주울 수 없어요'); return; }
  const name = (res.picked && res.picked.name) || (COLLECT_NAMES[(S.spawns.find((s) => s.id === id) || {}).item]) || '채집물';
  toast(`${name}, 주웠어요`);
  notifyState();
}

function interactPlot(t) {
  const meta = t.crop ? CROPS[t.crop.item] : null;
  if (!t.crop) {
    if (!t.mine) { toast('친구의 텃밭이에요. 자기 집 앞 텃밭에 심어 보세요.'); return; }
    openSeedPicker(t.plot);
    return;
  }
  if (t.crop.ready) {
    if (!t.mine) { toast('친구가 거둘 작물이에요.'); return; }
    harvestPlot(t.plot);
    return;
  }
  if (!t.crop.watered) { waterPlot(t.owner, t.plot); return; }
  toast(`${meta ? meta.name : '작물'}이 자라는 중이에요. ${Math.max(0, (meta ? meta.growDays : 0) - t.crop.growth)}일 남았어요.`);
}

function openSeedPicker(plot) {
  const seeds = Object.entries(S.inventory).filter(([k, q]) => SEED_ITEMS[k] && q > 0);
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>텃밭에 심기</h2>
    <p class="sub">가방의 씨앗을 골라 주세요. 물을 주면 하루 더 빨리 자라요.</p>
    ${seeds.length ? `<div class="grid-bag">${seeds.map(([k, q]) => {
      const s = SEED_ITEMS[k];
      const c = CROPS[s.crop];
      return `<div class="bag-item">
        <img src="/assets/${s.crop}.png" alt="">
        <b>${s.name}</b>
        <small>${q}봉지 · ${c.growDays}일</small>
        <div class="row"><button class="sell" data-plant="${k}">심기</button></div>
      </div>`;
    }).join('')}</div>` : `<p class="empty-note">가진 씨앗이 없어요.<br>가판대에서 씨앗을 사 보세요.</p>`}
    <div style="display:flex;gap:8px;margin-top:14px">
      <button class="mini" data-shop>씨앗 사러 가기</button>
      <button class="mini" data-close style="margin-left:auto">닫기</button>
    </div>`;
  openModal(html);
  $('#modal-body').querySelectorAll('[data-plant]').forEach((b) => {
    b.onclick = () => plantSeed(plot, b.dataset.plant);
  });
  const shop = $('#modal-body').querySelector('[data-shop]');
  if (shop) shop.onclick = openShop;
}

async function plantSeed(plot, seed) {
  const res = await action('plant', { plot, seed });
  if (!res.ok) { toast(res.message || '심지 못했어요'); return; }
  closeModal();
  notifyState();
  toast(`${SEED_ITEMS[seed].name.replace(' 씨앗', '')}을 심었어요. 물을 주면 더 빨리 자라요`);
}

async function waterPlot(owner, plot) {
  const res = await action('water', { plot, player: owner });
  if (!res.ok) { toast(res.message || '물을 주지 못했어요'); return; }
  notifyState();
  toast('물을 듬뿍 줬어요. 내일 더 자랄 거예요');
}

async function harvestPlot(plot) {
  const res = await action('harvest', { plot });
  if (!res.ok) { toast(res.message || '아직 거둘 수 없어요'); return; }
  notifyState();
  toast(`${res.harvested.name}을 거뒀어요! 가판대에 팔거나 주민에게 선물해 보세요`);
}

function trySleep() {
  if (G.dream) { toast('꿈결 산책 중이에요. 친구가 잠들면 아침이 와요.'); return; }
  if (clockMinute() < CLOCK.sleepFrom) {
    toast('아직 해가 남았어요. 밤 8시부터 잠자리에 들 수 있어요');
    return;
  }
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>잠자리에 들까요?</h2>
    <p class="sub">오늘을 마치면 작물이 자라고, 채집 자리와 가판대에 새것이 들어와요. 친구가 아직 깨어 있으면 꿈결 산책으로 기다리지 않고 둘러볼 수 있어요.</p>
    <div class="kv"><span>지금</span><b>${G.day}일차 · ${G.season} · ${clockText()}</b></div>
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="mini primary" data-do-sleep>잘 자요</button>
      <button class="mini" data-close>아직은요</button>
    </div>`;
  openModal(html);
  const b = $('#modal-body').querySelector('[data-do-sleep]');
  if (b) b.onclick = async () => { closeModal(); await sleepNow(); };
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
  G.walk.lx = G.pos.x; G.walk.ly = G.pos.y;
  G.walk.phase = 0; G.walk.blend = 0;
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
  G.walk.lx = G.pos.x; G.walk.ly = G.pos.y;
  G.walk.phase = 0; G.walk.blend = 0;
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
  const items = Object.entries(S.inventory).filter(([k, q]) => (COLLECT[k] || CROPS[k]) && q > 0);
  if (!items.length) {
    toast('선물할 게 없어요. 마을에서 꽃이나 열매를 줍거나 텃밭을 거둬 보세요.');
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
          <b>${(COLLECT[k] || CROPS[k]).name}</b>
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
  tickHud();
  setFriendChips();
}

let lastClock = '';
let lastZone = '';
function tickHud() {
  if (!S) return;
  const day = CLK.day || G.day || 1;
  const season = G.season || seasonOfDay(day);
  const text = clockText();
  const key = `${day}|${season}|${text}`;
  if (key !== lastClock) {
    lastClock = key;
    const dEl = $('#clock-day');
    if (dEl) {
      dEl.textContent = `${day}일차`;
      $('#clock-season').textContent = season;
      $('#clock-time').textContent = text;
    }
  }
  const zone = G.scene === 'village' ? zoneAt(G.pos.x, G.pos.y) : '';
  if (zone !== lastZone) {
    lastZone = zone;
    const el = $('#zone-chip');
    if (el) { el.textContent = zone; el.hidden = !zone; }
  }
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
    <h2>광장 가판대</h2>
    <p class="sub">가구와 씨앗을 사고, 주운 것과 거둔 작물을 팔 수 있어요. 진열은 날마다 새로 들어와요.</p>
    <div class="tabs small">
      <button class="tab on" data-shoptab="buy">기본 진열</button>
      <button class="tab" data-shoptab="daily">오늘의 진열</button>
      <button class="tab" data-shoptab="sell">팔기</button>
    </div>
    <div id="shop-pane"></div>`;
  openModal(html);
  const pane = $('#shop-pane');
  const buyBtn = (id, price, extra = '', daily = false) =>
    `<button class="buy" data-buy="${id}" ${daily ? 'data-daily="1"' : ''} ${S.me.coins < price ? 'disabled' : ''}>
      <span>${price}벨</span><span>사기</span></button>${extra}`;

  const drawBuy = () => {
    const seeds = Object.entries(SEED_ITEMS).map(([k, v]) => `
      <div class="shop-item">
        <div class="thumb"><img src="/assets/${v.crop}.png" alt=""></div>
        <b>${v.name}</b><small>${CROPS[v.crop].growDays}일 자람 · ${v.desc}</small>
        ${buyBtn(k, v.price)}
      </div>`).join('');
    const furn = Object.entries(FURNITURE).map(([k, v]) => `
      <div class="shop-item">
        <div class="thumb"><img src="/assets/${k}.png" alt=""></div>
        <b>${v.name}</b><small>${descOf(k)}</small>
        ${buyBtn(k, v.price)}
      </div>`).join('');
    pane.innerHTML = `<h3 style="font-size:13px;margin:4px 0 6px">씨앗</h3>
      <div class="shop-grid">${seeds}</div>
      <h3 style="font-size:13px;margin:14px 0 6px">가구</h3>
      <div class="shop-grid">${furn}</div>`;
    wireBuy(drawBuy);
  };

  const drawDaily = () => {
    const slots = (S.shop && S.shop.slots) || [];
    pane.innerHTML = `<p class="sub">${G.day}일차에 들어온 네 칸이에요. 오늘의 추천은 벨 대신 다른 게 붙어 있어요. 내일 아침에 새로 바뀝니다.</p>
      <div class="shop-grid">${slots.map((s) => {
        const isFurn = s.kind === 'furniture';
        const meta = isFurn ? FURNITURE[s.item] : SEED_ITEMS[s.item];
        const img = isFurn ? s.item : SEED_ITEMS[s.item].crop;
        const name = meta ? meta.name : s.item;
        const desc = isFurn ? descOf(s.item) : `${CROPS[SEED_ITEMS[s.item].crop].growDays}일 자람`;
        return `<div class="shop-item">
          ${s.hot ? '<em class="hot">오늘의 추천</em>' : ''}
          <div class="thumb"><img src="/assets/${img}.png" alt=""></div>
          <b>${name}</b><small>${desc} · ${s.stock > 0 ? s.stock + '개 남음' : '다 팔렸어요'}</small>
          ${s.stock > 0 ? buyBtn(s.item, s.price, '', true).replace('data-buy', 'data-daily-buy') : ''}
        </div>`;
      }).join('')}</div>`;
    pane.querySelectorAll('[data-daily-buy]').forEach((b) => {
      b.onclick = () => doBuy(b, b.dataset.dailyBuy, true, drawDaily);
    });
  };

  const drawSell = () => {
    const items = Object.entries(S.inventory)
      .filter(([k, q]) => (COLLECT[k] || CROPS[k]) && q > 0);
    pane.innerHTML = items.length ? `<div class="grid-bag">${items.map(([k, q]) => {
      const meta = COLLECT[k] || CROPS[k];
      return `<div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${meta.name}</b>
      <small>${q}개 · 개당 ${meta.sell}벨</small>
      <div class="row"><button class="sell" data-sell="${k}">팔기</button></div></div>`;
    }).join('')}</div>`
      : `<p class="empty-note">팔 게 없어요.<br>마을을 돌며 꽃·열매·조개를 줍거나 텃밭 작물을 거둬 보세요.</p>`;
    pane.querySelectorAll('[data-sell]').forEach((b) => {
      b.onclick = async () => {
        const res = await action('sell', { item: b.dataset.sell });
        if (!res.ok) { toast(res.message || '팔 수 없어요'); return; }
        notifyState();
        const meta = COLLECT[b.dataset.sell] || CROPS[b.dataset.sell];
        toast(`${meta.name} 팔았어요 (+${meta.sell}벨)`);
        drawSell();
      };
    });
  };

  function wireBuy(redraw) {
    pane.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => doBuy(b, b.dataset.buy, false, redraw);
    });
  }

  async function doBuy(btn, item, daily, redraw) {
    const res = await action('buy', { item, daily });
    if (!res.ok) { toast(res.message || '살 수 없어요'); return; }
    notifyState();
    const meta = FURNITURE[item] || SEED_ITEMS[item];
    toast(`${meta ? meta.name : '물건'} 샀어요`);
    redraw();
    if (G.mode === 'decor') renderTray();
  }

  $('#modal-body').querySelectorAll('[data-shoptab]').forEach((tab) => {
    tab.onclick = () => {
      $('#modal-body').querySelectorAll('[data-shoptab]').forEach((t) => t.classList.toggle('on', t === tab));
      if (tab.dataset.shoptab === 'buy') drawBuy();
      else if (tab.dataset.shoptab === 'daily') drawDaily();
      else drawSell();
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
  const seeds = Object.entries(S.inventory).filter(([k, q]) => SEED_ITEMS[k] && q > 0);
  const cols = Object.entries(S.inventory).filter(([k, q]) => (COLLECT[k] || CROPS[k]) && q > 0);
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>가방</h2>
    <p class="sub">${S.me.name} 님의 가방 · ${S.me.coins}벨 · ${G.day}일차 ${G.season}</p>
    ${seeds.length ? `<h3 style="font-size:13px;margin:6px 0">씨앗</h3>
    <div class="grid-bag">${seeds.map(([k, q]) => `
      <div class="bag-item"><img src="/assets/${SEED_ITEMS[k].crop}.png" alt=""><b>${SEED_ITEMS[k].name}</b><small>${q}봉지</small></div>`).join('')}</div>` : ''}
    ${furn.length ? `<h3 style="font-size:13px;margin:14px 0 6px">가구</h3>
    <div class="grid-bag">${furn.map(([k, q]) => `
      <div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${FURNITURE[k].name}</b><small>${q}개</small></div>`).join('')}</div>` : ''}
    ${cols.length ? `<h3 style="font-size:13px;margin:14px 0 6px">채집물 · 작물</h3>
    <div class="grid-bag">${cols.map(([k, q]) => {
      const meta = COLLECT[k] || CROPS[k];
      return `<div class="bag-item"><img src="/assets/${k}.png" alt=""><b>${meta.name}</b><small>${q}개</small>
      <div class="row"><button class="sell" data-sell="${k}">팔기 (+${meta.sell})</button></div></div>`;
    }).join('')}</div>` : ''}
    ${!furn.length && !cols.length && !seeds.length ? '<p class="empty-note">가방이 비어 있어요.<br>마을에서 꽃을 줍거나 텃밭에 씨앗을 심어 보세요.</p>' : ''}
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

// ── 마을 기록 노트(도감) ──
function openCodex() {
  const disc = new Set(S.discovered || []);
  const groups = [
    { id: 'collect', label: '채집 노트', items: Object.keys(COLLECT), meta: COLLECT },
    { id: 'crop', label: '텃밭 노트', items: Object.keys(CROPS), meta: CROPS },
    { id: 'furniture', label: '집 노트', items: Object.keys(FURNITURE), meta: FURNITURE },
  ];
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const foundAll = groups.reduce((n, g) => n + g.items.filter((k) => disc.has(k)).length, 0);
  const pct = Math.round((foundAll / total) * 100);
  const html = `
    <button class="modal-close" data-close>✕</button>
    <h2>📖 마을 기록 노트</h2>
    <p class="sub">${S.me.name} 님이 발견하고 거둔 것들이에요. 빈칸은 다음에 만나면 채워져요.</p>
    <div class="codex-total"><b>${pct}%</b><span>${foundAll} / ${total}가지</span></div>
    ${groups.map((g) => {
      const found = g.items.filter((k) => disc.has(k)).length;
      return `<section class="codex-group">
        <h3>${g.label} <em>${found}/${g.items.length}</em></h3>
        <div class="codex-grid">${g.items.map((k) => {
          const has = disc.has(k);
          const meta = g.meta[k];
          return `<div class="codex-item${has ? '' : ' locked'}">
            <div class="thumb">${has ? `<img src="/assets/${k}.png" alt="">` : '<span>?</span>'}</div>
            <b>${has ? meta.name : '아직 못 봤어요'}</b>
            <small>${has ? (meta.desc || descOf(k) || '') : '다른 시간대나 바깥 구역에서 만날 수 있어요.'}</small>
          </div>`;
        }).join('')}</div>
      </section>`;
    }).join('')}
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="mini" data-close>닫기</button>
    </div>`;
  openModal(html);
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
    G.walk.lx = G.pos.x; G.walk.ly = G.pos.y;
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
      <li><b>하루가 흐르는 마을</b> — 마을 시계는 06:00에 시작해 새벽 02:00에 끝나요. 아침·낮·저녁·밤에 따라 빛과 채집물이 달라져요</li>
      <li><b>잠자기</b> — 우리 집 침대에서 밤 8시부터 잠자리에 들 수 있어요. 혼자면 바로 다음 날, 둘이면 둘 다 잠들거나 02:00에 아침이 와요. 먼저 잔 사람은 <b>꿈결 산책</b>으로 마을을 둘러볼 수 있어요</li>
      <li><b>텃밭</b> — 집 앞 텃밭에 씨앗을 심고 물을 주세요. 하루 지나면 자라고, 다 자라면 거둬서 팔거나 선물할 수 있어요. 물을 안 줘도 죽지 않고 조금 늦게 자라요</li>
      <li><b>탐험과 채집</b> — 서쪽 숲길·남쪽 물가·동쪽 꽃언덕으로 걸어가면 시간대마다 다른 것을 주울 수 있어요. 밤에는 반딧불, 늦은 밤에는 별조각이 나와요</li>
      <li><b>가판대와 도감</b> — 가판대는 날마다 네 칸이 새로 들어와요. 📖 마을 기록 노트에서 발견한 채집물·작물·가구를 확인해요</li>
      <li><b>집 꾸미기</b> — 우리 집에 들어가 🛋️ 꾸미기를 누르고, 가구를 골라 방을 누르면 놓여요. 증축으로 방을 넓힐 수 있어요</li>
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
$('#codex-btn').onclick = openCodex;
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
    for (const [key, v] of Object.entries(VPOS)) {
      if (Math.hypot(x - v.x, y - v.y) < 84) {
        return { x: v.x, y: Math.min(WORLD.h - 60, v.y + 46), interact: true };
      }
    }
    const band = currentBand().id;
    const spawns = (S.spawns && S.spawns.length ? S.spawns : SPOTS);
    for (const sp of spawns) {
      if (S.collected && S.collected[sp.id]) continue;
      if (sp.bands && !sp.bands.includes(band)) continue;
      if (Math.hypot(x - sp.x, y - sp.y) < 44) return { x: sp.x, y: sp.y + 10, interact: true };
    }
    for (const h of S.houses) {
      for (let i = 0; i < FARM.cols * FARM.rows; i++) {
        const r = plotRect(h.slot, i);
        if (x > r.x - 4 && x < r.x + r.w + 4 && y > r.y - 4 && y < r.y + r.h + 4) {
          return { x: r.x + r.w / 2, y: r.y + r.h + 26, interact: true };
        }
      }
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
  if (h.id === S.me.houseId && Math.hypot(x - SLEEP_SPOT.x, y - SLEEP_SPOT.y) < 80) {
    return { x: SLEEP_SPOT.x, y: SLEEP_SPOT.y + 46, interact: true };
  }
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

// 조이스틱 — 모서리에서 안쪽으로 옮기고, 왼쪽 아래 빈 곳을 터치하면
// 그 지점으로 받침이 따라오는 플로팅 히트박스를 함께 제공합니다.
(function joystick() {
  const el = $('#joystick');
  const stick = $('#stick');
  const zone = $('#joy-zone');
  let id = null, cx = 0, cy = 0;

  const placeBase = (clientX, clientY) => {
    const r = el.getBoundingClientRect();
    const rad = r.width / 2;
    const x = Math.max(rad + 10, Math.min(VW - rad - 10, clientX));
    const y = Math.max(rad + 64, Math.min(VH - rad - 16, clientY));
    el.classList.add('dragging');
    el.style.left = `${x - rad}px`;
    el.style.top = `${y - rad}px`;
    el.style.bottom = 'auto';
    return { x, y };
  };
  const resetBase = () => {
    el.classList.remove('dragging');
    el.classList.remove('floating');
    el.style.left = '';
    el.style.top = '';
    el.style.bottom = '';
    stick.style.transform = 'translate(0,0)';
  };
  const start = (e, fromZone) => {
    if (id !== null) return;
    id = e.pointerId;
    G.tapTarget = null; G.tapMarker = null; G.tapStuck = 0;
    if (fromZone) {
      const p = placeBase(e.clientX, e.clientY);
      el.classList.add('floating');
      cx = p.x; cy = p.y;
      zone.setPointerCapture(e.pointerId);
    } else {
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      el.setPointerCapture(e.pointerId);
    }
    move(e);
  };
  const move = (e) => {
    if (id !== e.pointerId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = Math.max(32, el.getBoundingClientRect().width * 0.33);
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
    resetBase();
    G.joy.x = G.joy.y = 0;
    G.joy.active = false;
  };
  el.addEventListener('pointerdown', (e) => start(e, false));
  zone.addEventListener('pointerdown', (e) => start(e, true));
  for (const target of [el, zone]) {
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }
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
  G.walk.lx = G.pos.x; G.walk.ly = G.pos.y;
  G.scene = 'village';
  G.day = S.day || 1;
  G.season = S.season || seasonOfDay(G.day);
  if (!CLK.synced) { CLK.day = G.day; CLK.minuteAt = CLOCK.dayStart; }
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
    get clock() { return { day: CLK.day, minute: clockMinute(), band: currentBand().id, text: clockText() }; },
    sendChat, sendEmoji, action, enterHouse, leaveHouse, interact, openShop, openBag, toggleDecor,
    setChatOpen, syncTouchUI, openCodex, sleepNow,
    refresh: refreshStateSoon,
    get vpos() { return VPOS; },
    get dustCount() { return DUST.length; },
    plotRect, plant: plantSeed, water: waterPlot, harvest: harvestPlot,
    bandAt, clockMinute,
    __noClip(v) { _debugNoClip = v; },
  };
}

let last = performance.now();
let pingAt = 0;
let clockAt = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S && G.ready) {
    if (now - pingAt > 15000) {
      pingAt = now;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping' }));
    }
    if (now - clockAt > 3000) {
      clockAt = now;
      requestClock();
    }
    updateMovement(dt);
    tickPlayerWalk(dt);
    updateVillagers(dt);
    updateDust(dt);
    computeInteract();
    tickHud();
    // 친구 위치 보간 + 같은 보행 리듬
    for (const r of G.remotes.values()) {
      const px = r.x, py = r.y;
      r.x += ((r.tx ?? r.x) - r.x) * Math.min(1, dt * 12);
      r.y += ((r.ty ?? r.y) - r.y) * Math.min(1, dt * 12);
      const moved = Math.hypot(r.x - px, r.y - py);
      if (!r.walk) r.walk = { phase: 0, blend: 0, step: -1 };
      r.walk.phase += moved * (Math.PI * 2 / WALK_STRIDE);
      r.walk.blend = approach(r.walk.blend, r.moving || moved > 0.08 ? 1 : 0, dt * 9);
      if (r.walk.blend > 0.25 && moved > 0.01) {
        const stepIdx = Math.floor(r.walk.phase / Math.PI);
        if (stepIdx !== r.walk.step) {
          r.walk.step = stepIdx;
          spawnDust(r.x, r.y, r.dir, 2);
        }
      }
    }
    render(now, dt);
  }
  requestAnimationFrame(loop);
}

boot();
