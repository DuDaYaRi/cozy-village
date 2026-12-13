// 포근한 마을 v6 — 픽셀 도트 세계 데이터
// 서버와 클라이언트가 같은 지도를 쓰도록 /api/config 로 그대로 내려 줍니다.
import { STOCK, PRODUCTS } from './ranch.js';
import { RECIPES } from './kitchen.js';
import { HEART_TALK, GIFT_REPLY } from './talk.js';

export const TILE = 16;
// v17 — 농장과 마을을 서로 다른 지도로 나눴습니다(스타듀밸리처럼 큰길 끝에서 넘어갑니다).
//   · 농장 지도(36×46)는 옛 통합 지도의 왼쪽을 그대로 씁니다 → 밭·장애물 좌표가 바뀌지 않아 운영 데이터가 그대로 이어집니다.
//   · 마을 지도(34×46)는 옛 지도의 x 30~63 을 왼쪽으로 30칸 옮긴 것입니다.
const LEGACY_W = 64;
// v22 — 지도를 크게 넓혔습니다(유준 님 피드백: "맵이 너무 좁다, 광장→회관 동선이 불편하다").
//   · 농장 36×46 → 52×58, 마을 34×46 → 52×58. **원점(0,0)은 그대로** 두고 동·남쪽으로만 늘려
//     운영 D1의 밭(plots)·장애물(obstacles) 좌표가 한 칸도 옮겨지지 않게 했습니다.
//   · 마을 지도는 옛 통합 지도 슬라이스 대신 새 배치를 직접 그립니다(회관을 광장 북쪽 정면 축에).
export const FARM_MAP_W = 52;
export const VILLAGE_MAP_W = 52;
export const MAP_W = FARM_MAP_W;  // 서버 판정(밭·장애물)은 모두 농장 지도 기준
export const MAP_H = 58;
export const ROAD_ROWS = [33, 34, 35]; // 두 지도를 잇는 큰길(3칸)

export const FARM = { x1: 3, y1: 11, x2: 45, y2: 44 };   // v22 — 늘어난 땅도 밭으로 씁니다.

export const HOUSES = [
  { slot: 0, x: 5, y: 3, w: 6, h: 5, doorX: 7, roof: 'red' },
  { slot: 1, x: 13, y: 3, w: 6, h: 5, doorX: 15, roof: 'blue' },
];

// ── 마을 지도 좌표 (v22 새 배치) ──
// 회관은 광장 북쪽 정면 축(x19)에 그대로 두고, 잡화점을 광장 서쪽 아래로 내려 회관 앞을 비웠습니다.
//   · 회관 문 앞 (19,9) → 광장 북쪽 (19,17) 까지 **폭 5칸(x17~21) 직선 큰길**, 사이에 막는 것 없음.
export const HALL = { x: 16, y: 4, w: 7, h: 5, doorX: 19 };
export const SHOP = { x: 4, y: 17, w: 7, h: 6, doorX: 7 };
export const BOARD = { x: 14, y: 16, w: 2 };
export const PLAZA = { x1: 12, y1: 17, x2: 26, y2: 27 };
export const RIVER = { x1: 32, x2: 35, bridge: [21, 22, 23] };
export const BIN = { x: 11, y: 10 };            // 농장 지도
export const JAR_SLOTS = [{ x: 17, y: 10 }, { x: 18, y: 10 }, { x: 19, y: 10 }, { x: 20, y: 10 }]; // 농장 지도

export const NPC_HOUSES = [
  { id: 'dal', name: '달이네', x: 4, y: 5, w: 6, h: 5, doorX: 7 },
  { id: 'bori', name: '보리네', x: 25, y: 8, w: 6, h: 5, doorX: 28 },
  { id: 'momo', name: '모모네', x: 39, y: 15, w: 6, h: 5, doorX: 42 },
  { id: 'kong', name: '콩이네', x: 39, y: 35, w: 6, h: 5, doorX: 42 },
];

export const WARPS = {
  farm: { edge: 'east', x: FARM_MAP_W - 1, rows: ROAD_ROWS, to: 'village', tx: 3 },
  village: { edge: 'west', x: 0, rows: ROAD_ROWS, to: 'farm', tx: FARM_MAP_W - 4 },
};

export const SPAWN = { x: 7 * TILE + 8, y: 9 * TILE + 12 };
export const SPAWN2 = { x: 15 * TILE + 8, y: 9 * TILE + 12 };

export const CLOCK = {
  dayStart: 360,   // 06:00
  dayEnd: 1560,    // 26:00
  msPerMinute: 700,
  sleepFrom: 1200, // 20:00
  maxStamina: 100,
};

export const CROPS = {
  turnip: { name: '순무', seed: 'seed-turnip', growDays: 3, price: 42, leaf: '#4f9a3d', body: '#f2e7d6' },
  potato: { name: '감자', seed: 'seed-potato', growDays: 4, price: 68, leaf: '#3f8a36', body: '#c79a5c' },
  strawberry: { name: '딸기', seed: 'seed-strawberry', growDays: 5, price: 98, leaf: '#3f8a36', body: '#d94b46' },
  corn: { name: '옥수수', seed: 'seed-corn', growDays: 6, price: 136, leaf: '#4f9a3d', body: '#e8c24a' },
};

export const ITEMS = {
  ...RECIPES,
  ...PRODUCTS,
  wood: { name: '나뭇가지', price: 5, icon: 'wood' },
  stone: { name: '돌멩이', price: 6, icon: 'stone' },
  fiber: { name: '풀섬유', price: 3, icon: 'fiber' },
  berry: { name: '산딸기', price: 8, stamina: 12, icon: 'strawberry' },
  bread: { name: '빵', price: 40, stamina: 35, icon: 'bread' },
  coffee: { name: '커피', price: 70, stamina: 70, icon: 'coffee' },
  ...Object.fromEntries(
    Object.entries(CROPS).map(([id, c]) => [id, { name: c.name, price: c.price, icon: id }])
  ),
  ...Object.fromEntries(
    Object.entries(CROPS).map(([id, c]) => [c.seed, { name: c.name + ' 씨앗', price: Math.round(c.price * 0.5), seed: id, icon: 'seed' }])
  ),
};

export const SHOP_STOCK = [
  'seed-turnip', 'seed-potato', 'seed-strawberry', 'seed-corn', 'bread', 'coffee',
  // v20 2단계 — 회관에 필요한 돌·나무를 살 수 있게. 구매가는 출하가보다 비싸서 사서 파는 이득은 없습니다.
  'stone', 'wood',
];
/** 구매가 — 없는 품목은 ITEMS.price(출하가)를 그대로 씁니다. */
export const SHOP_PRICES = { stone: 12, wood: 10 };
export const buyPrice = (id) => (SHOP_PRICES[id] != null ? SHOP_PRICES[id] : (ITEMS[id] || {}).price || 0);

export const START_ITEMS = {
  'seed-turnip': 5,
  'seed-potato': 3,
  bread: 1,
  wood: 2,
};

export const TOOLS = ['hoe', 'water', 'axe', 'pickaxe', 'scythe', 'seeds', 'hand'];

export const STAMINA_COST = {
  till: 2, water: 1, chop: 4, mine: 4, weed: 1, harvest: 1, plant: 0, ship: 0,
  sapling: 2,   // v20 2단계 — 묘목 베기
};

// ── v12 도구 업그레이드 ────────────────────────────────────
// 기본 → 구리(1,200) → 철(3,000) → 금(7,000)
// shape: single 1칸 · line3 가로 3칸 · line5 가로 5칸 · square9 3×3 9칸
export const TOOL_GRADES = [
  { lv: 0, name: '기본', color: '#9a8f80' },
  { lv: 1, name: '구리', color: '#c9803e' },
  { lv: 2, name: '철', color: '#a9b6c4' },
  { lv: 3, name: '금', color: '#e8c24a' },
];

export const TOOL_LEVELS = {
  hoe: [
    { lv: 0, stamina: 2, shape: 'single', coins: 0, label: '1칸' },
    { lv: 1, stamina: 2, shape: 'line3', coins: 1200, label: '가로 3칸' },
    { lv: 2, stamina: 3, shape: 'line5', coins: 3000, label: '가로 5칸' },
    { lv: 3, stamina: 5, shape: 'square9', coins: 7000, label: '3×3 9칸' },
  ],
  water: [
    { lv: 0, stamina: 1, shape: 'single', coins: 0, label: '1칸' },
    { lv: 1, stamina: 2, shape: 'line3', coins: 1200, label: '가로 3칸' },
    { lv: 2, stamina: 3, shape: 'line5', coins: 3000, label: '가로 5칸' },
    { lv: 3, stamina: 5, shape: 'square9', coins: 7000, label: '3×3 9칸' },
  ],
};

export const TOOL_KINDS = ['hoe', 'water'];
export const TOOL_NAMES = { hoe: '괭이', water: '물뿌리개' };

/** 도구 등급(0~3)에 맞는 한 번 사용 범위를 돌려줍니다. fx/fy 는 바라보는 앞 칸. */
export function toolTiles(shape, fx, fy, dir) {
  const front = { gx: fx, gy: fy };
  if (shape === 'single' || !shape) return [front];
  const vertical = dir === 'up' || dir === 'down';
  if (shape === 'line3') {
    const out = [];
    for (const d of [-1, 0, 1]) out.push(vertical ? { gx: fx + d, gy: fy } : { gx: fx, gy: fy + d });
    return out;
  }
  if (shape === 'line5') {
    const out = [];
    for (const d of [-2, -1, 0, 1, 2]) out.push(vertical ? { gx: fx + d, gy: fy } : { gx: fx, gy: fy + d });
    return out;
  }
  if (shape === 'square9') {
    const out = [];
    const fwd = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    for (let depth = 0; depth < 3; depth++) {
      for (const side of [-1, 0, 1]) {
        out.push(vertical ? { gx: fx + side, gy: fy + fwd * depth } : { gx: fx + fwd * depth, gy: fy + side });
      }
    }
    return out;
  }
  return [front];
}

export function toolSpec(tool, level) {
  const list = TOOL_LEVELS[tool] || TOOL_LEVELS.hoe;
  return list[Math.max(0, Math.min(list.length - 1, Number(level) || 0))];
}

// ── v12 농사 스킬 ─────────────────────────────────────────
// XP: 밭 갈기 +2 · 심기 +1 · 물주기 +1 · 수확 +4 (칸마다)
// 누적 임계값 40 / 120 / 260 / 480 / 800 → Lv.1~Lv.5
// 매 레벨 기력 10% 절약(최대 50%), Lv.3·5 에 수확 보너스.
export const FARMING = {
  name: '농사',
  maxLevel: 5,
  thresholds: [40, 120, 260, 480, 800],
  xp: { till: 2, plant: 1, water: 1, harvest: 4 },
};

export function farmingLevel(xp) {
  let lv = 0;
  for (const t of FARMING.thresholds) if ((Number(xp) || 0) >= t) lv++;
  return lv;
}

export function farmingSave(level) {
  return Math.min(0.5, Math.max(0, Number(level) || 0) * 0.1);
}

export function farmingBonusChance(level) {
  const lv = Number(level) || 0;
  if (lv >= 5) return 0.2;
  if (lv >= 3) return 0.1;
  return 0;
}

export function farmingRewardText(level) {
  const lv = Number(level) || 0;
  const pct = Math.min(50, Math.max(0, lv) * 10);
  const bonus = Math.round(farmingBonusChance(lv) * 100);
  if (!lv) return '기력 절약 없음';
  return bonus ? `기력 ${pct}% 절약 · 수확 보너스 ${bonus}%` : `기력 ${pct}% 절약`;
}

/** 기력 소모: 도구 등급 비용에서 농사 레벨만큼 깎습니다(최소 1). */
export function staminaForTool(tool, toolLevel, farmLevel) {
  const spec = toolSpec(tool, toolLevel);
  return Math.max(1, Math.floor(spec.stamina * (1 - farmingSave(farmLevel))));
}

// 다음 레벨까지 남은 XP / 진행률
export function farmingProgress(xp) {
  const x = Math.max(0, Number(xp) || 0);
  const lv = farmingLevel(x);
  const next = FARMING.thresholds[lv];
  const prev = lv > 0 ? FARMING.thresholds[lv - 1] : 0;
  return {
    level: lv,
    xp: x,
    next: next ?? null,
    need: next == null ? 0 : next - x,
    base: prev,
    pct: next == null ? 100 : Math.round(((x - prev) / (next - prev)) * 100),
  };
}

export const START_COINS = 320;

// ── 마을 주민과 시간대별 일과 ──────────────────────────────
// spot: 타일 좌표. from/to 는 06:00=360 부터의 게임 분.
export const VILLAGERS = {
  dal: {
    name: '달이', role: '잡화점 주인',
    look: { hair: '#7a3f2a', shirt: '#c9694a', pants: '#4a3a52', hat: null, apron: '#f2e2c8' },
    spots: {
      home: { x: 7, y: 11, dir: 'down' },
      shop: { x: 7, y: 23, dir: 'down' },
      plaza: { x: 19, y: 26, dir: 'down' },
      river: { x: 30, y: 27, dir: 'right' },
    },
    schedule: [
      { from: 360, to: 540, spot: 'home' },
      { from: 540, to: 690, spot: 'shop' },
      { from: 690, to: 750, spot: 'plaza' },
      { from: 750, to: 1050, spot: 'shop' },
      { from: 1050, to: 1200, spot: 'plaza' },
      { from: 1200, to: 1340, spot: 'river' },
      { from: 1340, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['아침엔 역시 따뜻한 차 한 잔이지.', '밭 갈기엔 좋은 날씨야. 흙이 부드럽거든.'],
      day: ['씨앗은 계산대에서 바로 살 수 있어. 필요한 게 있으면 말해.', '순무는 사흘만 물을 주면 푹 자라. 잊지 말고 아침마다 물 줘.'],
      evening: ['오늘 출하한 건 내일 아침에 정산돼. 상자에 넣어 두면 돼.', '해가 지면 물가가 참 좋아. 강 쪽으로 산책이라도 해 봐.'],
      night: ['벌써 이 시간이네. 난 이만 들어갈게.'],
    },
  },
  momo: {
    name: '모모', role: '낚시꾼',
    look: { hair: '#33363f', shirt: '#5f86b8', pants: '#33414f', hat: '#d8b06a', apron: null },
    spots: {
      bridge: { x: 34, y: 22, dir: 'right' },
      river: { x: 37, y: 12, dir: 'left' },
      plaza: { x: 16, y: 20, dir: 'down' },
      deck: { x: 35, y: 28, dir: 'left' },   // v23 — 저녁엔 새 낚시 데크에서
      home: { x: 42, y: 20, dir: 'down' },
    },
    schedule: [
      { from: 360, to: 600, spot: 'river' },
      { from: 600, to: 780, spot: 'bridge' },
      { from: 780, to: 900, spot: 'plaza' },
      { from: 900, to: 1140, spot: 'bridge' },
      { from: 1140, to: 1260, spot: 'deck' },
      { from: 1260, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['아침 물빛이 제일 맑아. 물고기가 잘 보여.', '다리 위에서 낚싯줄 늘어뜨리면 하루가 금방 가.',
        '장마 끝나고 처음 맑은 아침엔 다리 밑을 한번 들여다봐. 옛말이 있거든.'],
      day: ['오늘은 입질이 뜸하네. 너는 밭일 하러 가?', '강 건너도 이제 사람 사는 동네 같지? 다리 하나로 다 다녀서 좋아.'],
      evening: ['해 질 무렵 물고기가 제일 많이 올라와.', '데크 끝에 앉으면 발밑으로 물결이 보여. 그게 제일 좋아.'],
      night: ['조용하지? 이 시간 물소리가 제일 크게 들려.'],
      // v23 — 그 자리에 서 있을 때만 하는 말
      at_deck: ['여기 앉으면 줄 늘어뜨리기도 편해. 발이 안 저리거든.', '발밑으로 물결이 일면 고기가 바로 아래에 있다는 뜻이야.'],
    },
  },
  bori: {
    name: '보리', role: '이웃 농부',
    look: { hair: '#5a3a22', shirt: '#7f9a54', pants: '#5a4632', hat: null, apron: '#ded2b0' },
    spots: {
      field: { x: 12, y: 29, dir: 'left' },
      plaza: { x: 22, y: 22, dir: 'down' },
      orchard: { x: 41, y: 50, dir: 'up' },   // v23 — 오후엔 새 과수원에서
      home: { x: 28, y: 13, dir: 'down' },
    },
    schedule: [
      { from: 360, to: 540, spot: 'field' },
      { from: 540, to: 720, spot: 'plaza' },
      { from: 720, to: 1020, spot: 'field' },
      { from: 1020, to: 1200, spot: 'orchard' },
      { from: 1200, to: 1320, spot: 'plaza' },
      { from: 1320, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['이 넓은 밭을 둘이 같이 가꾸는 거지? 부럽다, 나는 혼자서 허리 아파 죽겠어.', '잡초는 낫으로 한 번에 벨 수 있어. 돌은 곡괭이로.'],
      day: ['나무는 도끼로 베면 나뭇가지가 나와. 울타리 만들 때 써.', '밭을 판 다음 날 물을 주면 작물이 하루씩 자라.'],
      evening: ['출하 상자에 넣어 두면 다음 날 아침에 돈이 들어와. 잊지 마.', '해 질 때 과수원 바람이 좋아. 일 끝나고 한 바퀴 돌고 들어와.'],
      night: ['늦었어. 불 끄고 자자.'],
      // v23 — 과수원에 서 있을 때만 하는 말
      at_orchard: ['사과는 서두르면 시어. 볕을 더 먹어야 달아져.', '여기 바람이 좋아서 낮에 한 번씩 와. 일하다 보면 허리가 아파서 말이야.'],
    },
  },
  // v19 — 제안서 4.2 좌표·일과 그대로. E1(새 우체부)이 시작되어야 마을에 나타납니다(appear).
  kong: { // 1차 · 다람쥐 견습 우체부
    name: '콩이', role: '견습 우체부', appear: 'E1',
    look: { hair: '#8a5a32', shirt: '#c98a4a', pants: '#5a4632', hat: '#3f5f8a', apron: null },
    spots: {
      road: { x: 4, y: 34, dir: 'down' },    // 농장에서 오는 큰길 입구
      office: { x: 19, y: 10, dir: 'down' }, // 회관 앞 임시 우체국(회관 문 앞마당)
      board: { x: 15, y: 17, dir: 'up' },    // 게시판 바로 앞
      home: { x: 42, y: 40, dir: 'down' },   // 강 건너 남동쪽 집(2차에 집 안까지)
    },
    schedule: [
      { from: 360, to: 480, spot: 'road' },
      { from: 480, to: 660, spot: 'office' },
      { from: 660, to: 780, spot: 'board' },
      { from: 780, to: 1020, spot: 'road' },
      { from: 1020, to: 1200, spot: 'office' },
      { from: 1200, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['아침 우편은 제가 제일 먼저 챙겨요. 늦으면 큰일 나거든요!'],
      day: ['회관 앞에 임시 우체국을 차렸어요. 상자 하나뿐이지만요.', '배달 다니면서 길을 외우는 중이에요. 다리 건너 둑은 아직 헷갈려요.'],
      evening: ['오늘 배달 끝! 가방이 가벼우니까 발도 가볍네요.'],
      night: ['내일 아침 우편 정리하고 일찍 잘게요. 안녕히 주무세요!'],
    },
  },
};

export const BAND_LABEL = { morning: '아침', day: '낮', evening: '저녁', night: '밤' };

export function bandOf(minute) {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440;
  if (m < 360) return 'night';
  if (m < 660) return 'morning';   // 06:00–11:00
  if (m < 1080) return 'day';      // 11:00–18:00
  if (m < 1320) return 'evening';  // 18:00–22:00
  return 'night';
}

export function scheduleSpot(v, minute) {
  const s = v.schedule;
  const m = Math.max(360, Math.min(1560, Math.floor(minute)));
  for (const entry of s) if (m >= entry.from && m < entry.to) return entry.spot;
  return s[s.length - 1].spot;
}

// ── 지도 ────────────────────────────────────────────────
const h2 = (x, y) => {
  let n = x * 374761393 + y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
};

// 옛 통합 지도(64×46) — 두 지도를 잘라 내는 원본입니다.
function buildLegacyGround() {
  const W = LEGACY_W;
  const g = Array.from({ length: MAP_H }, () => Array(W).fill('.'));
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < W; x++) {
      const r = h2(x, y);
      if (r < 0.055) g[y][x] = ',';          // 들꽃
      else if (r < 0.075) g[y][x] = ';';     // 마른 풀
    }
  }
  // 테두리 절벽
  for (let x = 0; x < W; x++) { g[0][x] = '#'; g[1][x] = '#'; g[MAP_H - 1][x] = '#'; g[MAP_H - 2][x] = '#'; }
  for (let y = 0; y < MAP_H; y++) { g[y][0] = '#'; g[y][1] = '#'; g[y][W - 1] = '#'; g[y][W - 2] = '#'; }

  // 강 (오른쪽)
  for (let y = 2; y < MAP_H - 2; y++) {
    for (let x = 54; x <= 57; x++) g[y][x] = '~';
    g[y][53] = 's'; g[y][58] = 's';
  }
  // 다리
  for (let y = 21; y <= 22; y++) for (let x = 52; x <= 60; x++) g[y][x] = 'B';

  // 광장
  for (let y = 17; y <= 26; y++) for (let x = 38; x <= 50; x++) g[y][x] = '=';

  // 큰 길
  for (let y = 33; y <= 34; y++) for (let x = 2; x <= 52; x++) g[y][x] = ':';

  // 집 마당 · 길
  for (let x = 5; x <= 18; x++) for (let y = 8; y <= 9; y++) g[y][x] = ':';
  for (let y = 8; y <= 33; y++) { g[y][7] = ':'; g[y][15] = ':'; }
  // 출하 상자 자리
  for (let x = 10; x <= 12; x++) for (let y = 9; y <= 11; y++) g[y][x] = ':';
  // 상점 앞길
  for (let y = 14; y <= 17; y++) { g[y][45] = ':'; g[y][46] = ':'; }
  // 주민 집 앞길
  for (let y = 11; y <= 17; y++) g[y][39] = ':';
  for (let y = 32; y <= 33; y++) { g[y][40] = ':'; g[y][48] = ':'; }
  // 광장에서 큰 길로
  for (let y = 26; y <= 33; y++) { g[y][43] = ':'; g[y][44] = ':'; }
  // 농장 안 흙길
  for (let y = 11; y <= 32; y++) { g[y][3] = ':'; }
  for (let x = 3; x <= 7; x++) g[12][x] = ':';
  return g;
}

const LEGACY = buildLegacyGround();

/** 농장 지도 — 옛 농장(x0~35, y0~45)은 그대로 두고 동·남쪽에 새 땅을 붙였습니다. */
export function buildFarmGround() {
  const g = Array.from({ length: MAP_H }, () => Array(FARM_MAP_W).fill('.'));
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < FARM_MAP_W; x++) {
      const r = h2(x + 311, y + 977);
      if (r < 0.05) g[y][x] = ',';
      else if (r < 0.072) g[y][x] = ';';
    }
  }
  // 옛 농장 땅(36×46)은 예전 그대로 — 운영 중인 밭·장애물 좌표가 그대로 맞습니다.
  for (let y = 0; y < 46; y++) {
    for (let x = 0; x < 36; x++) g[y][x] = LEGACY[y][x];
  }
  // 늘어난 오른쪽·아래 끝 절벽
  for (let y = 0; y < MAP_H; y++) {
    for (const x of [FARM_MAP_W - 2, FARM_MAP_W - 1]) g[y][x] = ROAD_ROWS.includes(y) ? ':' : '#';
  }
  for (const y of [MAP_H - 2, MAP_H - 1]) {
    for (let x = 0; x < FARM_MAP_W; x++) g[y][x] = '#';
  }
  // 큰길(y33~35)을 새 오른쪽 끝까지
  for (const y of ROAD_ROWS) for (let x = 2; x < FARM_MAP_W; x++) g[y][x] = ':';
  // 절임통 자리 앞 작은 마당
  for (let x = 17; x <= 20; x++) g[9][x] = ':';
  return g.map((r) => r.join(''));
}

/** 마을 지도 (52×58) — v22에 새로 그린 배치.
 *  광장(x12~26, y17~27) 북쪽 정면에 회관, 서쪽 아래에 잡화점, 동쪽에 맑은여울 강과 돌다리. */
export function buildVillageGround() {
  const g = Array.from({ length: MAP_H }, () => Array(VILLAGE_MAP_W).fill('.'));
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < VILLAGE_MAP_W; x++) {
      const r = h2(x + 1207, y + 431);
      if (r < 0.058) g[y][x] = ',';
      else if (r < 0.082) g[y][x] = ';';
    }
  }
  // 테두리 절벽(큰길이 지나가는 줄만 길로 틔웁니다)
  for (let y = 0; y < MAP_H; y++) {
    for (const x of [0, 1, VILLAGE_MAP_W - 2, VILLAGE_MAP_W - 1]) g[y][x] = ROAD_ROWS.includes(y) ? ':' : '#';
  }
  for (const y of [0, 1, MAP_H - 2, MAP_H - 1]) for (let x = 0; x < VILLAGE_MAP_W; x++) g[y][x] = '#';

  // 맑은여울 강 — 남북으로 흐르고, 돌다리 자리만 뚫립니다.
  for (let y = 2; y < MAP_H - 2; y++) {
    for (let x = RIVER.x1; x <= RIVER.x2; x++) g[y][x] = '~';
    g[y][RIVER.x1 - 1] = 's';
    g[y][RIVER.x2 + 1] = 's';
  }
  for (const y of RIVER.bridge) for (let x = RIVER.x1 - 1; x <= RIVER.x2 + 1; x++) g[y][x] = 'B';

  // 광장 · 회관 앞마당 · 회관 진입로
  for (let y = PLAZA.y1; y <= PLAZA.y2; y++) for (let x = PLAZA.x1; x <= PLAZA.x2; x++) g[y][x] = '=';
  for (let y = HALL.y + HALL.h; y <= 11; y++) for (let x = 14; x <= 24; x++) g[y][x] = '=';
  // **광장 → 회관 직선 큰길 (폭 5칸, x17~21, y9~16)**
  for (let y = HALL.y + HALL.h; y <= PLAZA.y1 - 1; y++) for (let x = 17; x <= 21; x++) g[y][x] = ':';
  // 광장 남쪽 큰길 연결(폭 5칸)
  for (let y = PLAZA.y2 + 1; y < ROAD_ROWS[0]; y++) for (let x = 17; x <= 21; x++) g[y][x] = ':';
  // 마을 입구 큰길 — 농장에서 오는 길이 강 서쪽까지
  for (const y of ROAD_ROWS) for (let x = 2; x <= 31; x++) g[y][x] = ':';
  // 잡화점 앞길 · 서쪽 골목(달이네 문 → 잡화점 서쪽을 돌아 앞길로)
  for (let y = 23; y <= 25; y++) for (let x = 3; x <= 11; x++) g[y][x] = ':';
  for (let y = 10; y <= 25; y++) g[y][3] = ':';
  for (let x = 3; x <= 7; x++) g[10][x] = ':';
  // 서강 길 — 큰길에서 다리 서쪽 끝까지(2칸)
  for (let y = RIVER.bridge[0]; y < ROAD_ROWS[0]; y++) for (const x of [29, 30]) g[y][x] = ':';
  // 광장 동쪽 길 (분수 광장 → 다리) · 다리 건너 동쪽 큰길
  for (let y = RIVER.bridge[0]; y <= RIVER.bridge[2]; y++) {
    for (let x = PLAZA.x2 + 1; x <= RIVER.x1 - 1; x++) g[y][x] = ':';
    for (let x = RIVER.x2 + 1; x <= 47; x++) g[y][x] = ':';
  }
  // 동쪽 집 연결로 · 강변 산책로
  for (let y = RIVER.bridge[2] + 1; y <= 41; y++) for (const x of [46, 47, 48]) g[y][x] = ':';
  for (let x = 41; x <= 45; x++) g[41][x] = ':';
  // 남쪽 들판 산책길 — 큰길에서 남쪽 쉼터까지
  for (let y = ROAD_ROWS[ROAD_ROWS.length - 1] + 1; y <= 42; y++) for (let x = 17; x <= 21; x++) g[y][x] = ':';
  for (let y = 43; y <= 45; y++) for (let x = 14; x <= 24; x++) g[y][x] = '=';
  for (let y = 2; y < MAP_H - 2; y++) {
    if (RIVER.bridge.includes(y)) continue;
    g[y][RIVER.x2 + 2] = ':';
  }
  // 보리네 집 앞길(회관 동쪽 집 → 광장 북동)
  for (let y = 13; y <= 15; y++) for (const x of [26, 27, 28]) g[y][x] = ':';
  for (let y = 13; y <= 16; y++) g[y][28] = ':';
  // ── v23 생활 공간 ────────────────────────────────────
  // 넓히기만 하고 비어 있던 곳(강 동쪽·남쪽 들판·서쪽)을 실제로 쓸 수 있는 자리로 채웁니다.
  // ① 동쪽 강가 낚시 데크 — 나무 널판(B)을 물 위로 내밀고, 육지 쪽에 데크 마당(돌길).
  //    널판은 x34~36: 물을 한 줄(x33) 남겨 두어야 찌가 모래톱이 아니라 물에 떨어집니다.
  for (let y = 28; y <= 29; y++) for (let x = 34; x <= 36; x++) g[y][x] = 'B';
  for (let y = 28; y <= 29; y++) for (let x = 38; x <= 40; x++) g[y][x] = ':';
  // ② 남쪽 들판 — 쉼터 아래 산책길 → 모닥불 마당, 그 옆으로 꽃밭·돗자리
  for (let y = 46; y <= 48; y++) for (let x = 18; x <= 20; x++) g[y][x] = ':';
  for (let y = 49; y <= 52; y++) for (let x = 16; x <= 22; x++) g[y][x] = ':';
  for (let y = 50; y <= 51; y++) for (let x = 11; x <= 15; x++) g[y][x] = ':';
  for (let y = 47; y <= 48; y++) for (let x = 6; x <= 12; x++) g[y][x] = '*';
  for (let y = 53; y <= 54; y++) for (let x = 6; x <= 11; x++) g[y][x] = '*';
  // ③ 과수원 진입로 — 콩이네 앞 동쪽 길에서 남쪽으로
  for (let y = 42; y <= 46; y++) for (let x = 40; x <= 41; x++) g[y][x] = ':';
  // ④ 잡화점 짐마당 — 앞길에서 조금만 들어간 골목
  for (let y = 26; y <= 28; y++) for (let x = 6; x <= 8; x++) g[y][x] = ':';
  for (let x = 6; x <= 8; x++) g[29][x] = ':';
  // ⑤ 동북쪽 바람자리 — 강을 마주 보는 벤치와 꽃밭 (강변 둑길 x37 에 바로 붙습니다)
  for (let y = 4; y <= 5; y++) for (let x = 41; x <= 43; x++) g[y][x] = '*';
  for (let x = 38; x <= 40; x++) g[7][x] = ':';
  // 집 문 앞 한 칸은 늘 길로
  for (const h of NPC_HOUSES) {
    const y = h.y + h.h;
    for (let x = h.doorX - 1; x <= h.doorX + 1; x++) if (y < MAP_H - 2) g[y][x] = ':';
  }
  return g.map((r) => r.join(''));
}

export const GROUND = buildFarmGround();          // 농장 (서버 판정 기준)
export const VILLAGE_GROUND = buildVillageGround();

export const BLOCKED_GROUND = new Set(['~', '#']);

export function groundAt(gx, gy) {
  if (gy < 0 || gy >= MAP_H || gx < 0 || gx >= MAP_W) return '#';
  return GROUND[gy][gx];
}

export function villageGroundAt(gx, gy) {
  if (gy < 0 || gy >= MAP_H || gx < 0 || gx >= VILLAGE_MAP_W) return '#';
  return VILLAGE_GROUND[gy][gx];
}

export function inFarm(gx, gy) {
  return gx >= FARM.x1 && gx <= FARM.x2 && gy >= FARM.y1 && gy <= FARM.y2;
}

export function farmGroundOk(gx, gy) {
  const c = groundAt(gx, gy);
  return inFarm(gx, gy) && (c === '.' || c === ',' || c === ';');
}

// 옛 지도에 있던 나무 자리 (옛 좌표)
const LEGACY_TREES = [
  [34, 12], [35, 16], [33, 20], [35, 26], [33, 30],
  [40, 15], [50, 15], [37, 20], [37, 25], [52, 17], [52, 28],
  [42, 30], [44, 31], [51, 33], [36, 33], [35, 8], [50, 6],
  [21, 4], [27, 5], [32, 7], [33, 3], [52, 3], [60, 12], [60, 30],
  // v20 2단계 — 큰길(y=33,34) 위에 서 있던 나무 4그루를 길에서 비켜 세웠습니다(3일 막힘 해소).
  //   [8,34] (20,33) (24,34) (28,34) → (10,38) (14,39) (21,38) (28,39)
  [4, 36], [18, 36], [25, 36], [30, 36], [60, 38], [36, 40], [44, 40],
  [10, 38], [14, 39], [21, 38], [28, 39],
];

/** 농장에 늘 서 있는 나무 14그루 — 1단계에서 **모두 벌목할 수 있는 장애물**로 통일했습니다.
 *  (예전에는 지도 장식물이라 똑같이 생겼는데도 베어지지 않았습니다.) */
export const FARM_TREES = LEGACY_TREES.filter(([x, y]) => x < FARM_MAP_W - 2 && !ROAD_ROWS.includes(y));

/** 농장 지도 장식물(충돌 포함) */
export function buildFarmObjects() {
  const objs = [];
  const add = (type, x, y, extra = {}) => objs.push({ type, x, y, ...extra });
  for (const h of HOUSES) add('house', h.x, h.y, { w: h.w, h: h.h, slot: h.slot, roof: h.roof, doorX: h.doorX });
  add('bin', BIN.x, BIN.y);
  // 농장 입구 표지판 · 허수아비 · 건초
  add('sign', 13, 11, { label: '볕든들 우리 농장' });
  add('scarecrow', 17, 15);
  add('hay', 12, 12);
  add('hay', 13, 12);
  // 마을 가는 길 표지판
  add('sign', 32, 32, { label: '솔바람골 마을 →' });
  // v22 — 넓어진 동쪽·남쪽 들: 건초 · 허수아비 · 쉼터
  add('hay', 38, 12); add('hay', 39, 12);
  add('scarecrow', 41, 20);
  add('bench', 38, 25);
  add('sign', 43, 32, { label: '솔바람골 마을 →' });
  return objs;
}

// v22 — 마을 장식 나무 자리(1칸 충돌). 큰길·골목·물가·건물을 피해 골랐습니다.
const VILLAGE_TREES = [
  [4, 2], [8, 2], [12, 2], [24, 2], [28, 3], [48, 2],
  [2, 6], [2, 12], [2, 18], [2, 24], [2, 30], [2, 38], [2, 44], [2, 50],
  [10, 13], [10, 15], [12, 7], [13, 13],
  [47, 12], [46, 14],
  [44, 27], [44, 31],
  [4, 38], [22, 38], [26, 39], [30, 45], [24, 48], [5, 46],
  [3, 52], [16, 54], [28, 50],
  [49, 16], [49, 28], [49, 31], [49, 46], [49, 52],
];

/** 마을 지도 장식물(충돌 포함) — v22 새 배치 */
export function buildVillageObjects() {
  const objs = [];
  const add = (type, x, y, extra = {}) => objs.push({ type, x, y, ...extra });
  add('shop', SHOP.x, SHOP.y, { w: SHOP.w, h: SHOP.h, doorX: SHOP.doorX });
  add('hall', HALL.x, HALL.y, { w: HALL.w, h: HALL.h, doorX: HALL.doorX });
  add('board', BOARD.x, BOARD.y, { w: BOARD.w });
  for (const nh of NPC_HOUSES) add('npc-house', nh.x, nh.y, { w: nh.w, h: nh.h, id: nh.id, doorX: nh.doorX });
  // 광장 — 분수는 회관 축(x17~21)을 비켜 동쪽에 두었습니다.
  add('fountain', 23, 23);
  add('bench', 15, 18); add('bench', 24, 18);
  add('stall', 12, 19); add('stall', 25, 26);
  add('lamp', 16, 17); add('lamp', 22, 17); add('lamp', 16, 27); add('lamp', 22, 27);
  add('pot', 12, 27); add('pot', 26, 18); add('pot', 14, 26); add('pot', 24, 26);
  // 돌다리 난간 — 다리 좌우 끝 땅에 세움(물 위에는 놓지 않습니다)
  for (const x of [RIVER.x1 - 1, RIVER.x2 + 1]) { add('post', x, 20); add('post', x, 24); }
  // 표지판 — 길 찾기가 쉬워지게
  add('sign', 4, 32, { label: '볕든들 우리 농장 ←' });
  add('sign', 16, 32, { label: '솔바람골 광장 ↑' });
  add('sign', 15, 12, { label: '솔바람골 회관' });
  add('sign', 5, 24, { label: '달이의 잡화점' });
  add('sign', 28, 20, { label: '맑은여울 다리 →' });
  add('sign', 37, 25, { label: '동쪽 마을길' });
  add('sign', 29, 28, { label: '맑은여울 낚시터' });
  // 나무 · 강가 바위 · 남쪽 들의 소품
  for (const [x, y] of VILLAGE_TREES) add('tree', x, y);
  add('hay', 5, 39); add('hay', 6, 39); add('scarecrow', 23, 41);
  // 남쪽 들판 쉼터 — 넓어진 땅에 한 번은 들를 이유를 둘니다
  add('bench', 15, 44); add('bench', 22, 44);
  add('lamp', 14, 43); add('lamp', 24, 43);
  add('sign', 13, 42, { label: '남쪽 들판 쉼터' });
  add('rock', 24, 13); add('rock', 38, 26); add('rock', 30, 47); add('rock', 48, 54);

  // ── v23 생활 공간 소품 ────────────────────────────────
  // ① 낚시 데크 (강 동쪽) — 널판 끝에서 강을 바라보면 낚시가 됩니다
  add('sign', 39, 27, { label: '맑은여울 낚시 데크' });
  add('bench', 41, 28);
  add('lamp', 40, 27); add('lamp', 41, 30);
  add('crate', 39, 30); add('barrel', 36, 30); add('barrel', 42, 27);
  // ② 남쪽 들판 — 모닥불 마당 · 돗자리 · 꽃밭
  add('sign', 17, 48, { label: '모닥불 쉼터' });
  add('campfire', 19, 50);
  add('bench', 16, 51); add('bench', 21, 51);
  add('lamp', 15, 49); add('lamp', 23, 49);
  add('picnic', 8, 50, { w: 3, h: 2 });
  // ③ 과수원 (강 동쪽 남부) — 가운데 한 칸은 보리 자리로 비워 둡니다
  add('sign', 42, 45, { label: '보리네 과수원' });
  for (const [fx, fy] of [[38, 47], [44, 47], [38, 53], [44, 53]]) {
    add('fruit-tree', fx, fy);
  }
  add('barrel', 44, 45);
  add('crate', 45, 52);
  // ④ 잡화점 짐마당
  add('sign', 9, 30, { label: '달이네 짐마당' });
  add('hay', 3, 28); add('hay', 4, 28);
  add('crate', 9, 27); add('crate', 10, 28); add('crate', 11, 29);
  add('barrel', 9, 29);
  // ⑤ 동북쪽 바람자리 — 강을 마주 보는 작은 마당
  add('bench', 38, 6);
  add('lamp', 40, 6); add('lamp', 41, 4);
  add('sign', 39, 8, { label: '바람자리' });
  add('pot', 43, 7);
  add('rock', 44, 4);
  return objs;
}

export const OBJECTS = buildFarmObjects();
export const VILLAGE_OBJECTS = buildVillageObjects();

// v22 — 생활 흔적(등불·화분·꽃길·깃발)을 놓을 자리. 넓어진 광장 가장자리라 길을 막지 않습니다.
// 충돌 판정에는 넣지 않고(장식 전용) 그림만 그립니다. 좌표는 마을 지도 기준.
export const TRACE_SLOTS = [
  { x: 15, y: 19 }, { x: 23, y: 19 }, { x: 15, y: 26 }, { x: 25, y: 20 },
  { x: 13, y: 21 }, { x: 26, y: 22 }, { x: 14, y: 24 }, { x: 22, y: 26 },
  { x: 12, y: 17 }, { x: 24, y: 22 },
];

// v23 — 기력 회복 자리. 서버(life.js)와 화면(interact.js)이 같은 표를 써야 어긋나지 않습니다.
//   anchor 는 오브젝트 타일 좌표(o.x, o.y)에서 잰 중심 픽셀 오프셋입니다.
//   모닥불은 저녁(18:00~22:00)에 한 번 더 따뜻합니다(REST_EVENING_BONUS).
export const REST_GAIN = { bench: 18, fountain: 30, campfire: 24, picnic: 14 };
export const REST_ANCHOR = {
  bench: [16, 8], fountain: [24, 24], campfire: [16, 16], picnic: [24, 16],
};
// 쉴 수 있는 거리(px) — 화면과 서버가 같은 값을 씁니다.
export const REST_REACH = { bench: 30, fountain: 42, campfire: 34, picnic: 34 };
export const REST_EVENING_BONUS = { campfire: 8 };   // 18:00~22:00


// ── 마을 생성 시 뿌리는 농장 장애물 ────────────────────────
/** v20 2단계 — 농장 어디에 장애물·자원이 생기면 안 되는 자리(집·마당·출하 상자·표지판·허수아비·건초·출입로). */
export function farmSpawnBanned(gx, gy) {
  if (gy < 13 && gx < 20) return true;
  if (Math.abs(gx - 15) < 2 && gy > 28) return true;
  if (Math.abs(gx - 29) <= 2 && Math.abs(gy - 24) <= 2) return true;
  if (gx === 17 && gy === 15) return true;
  if ((gx === 12 || gx === 13) && gy === 12) return true;
  return false;
}

/** 하루가 바뀔 때 다시 자라는 자원 — 돌을 맨 앞에 두어 여유가 모자랄 때 돌이 먼저 들어갑니다. */
export const RESPAWN = {
  cap: 150,                     // 농장 안 장애물 상한(이보다 많으면 새로 뿌리지 않음)
  perDay: [
    ['stone', 6, 8], ['sapling', 2, 3], ['berry', 2, 3], ['branch', 3, 5], ['weed', 6, 10],
  ],
};

/**
 * 그날 다시 뿌릴 자원 배치 — 같은 (village, day)면 늘 같은 자리입니다(테스트·재현 가능).
 * taken = 이미 장애물이나 밭이 있는 'gx,gy' 집합, farmCount = 농장 안 장애물 수.
 */
export function respawnPlan(village, day, taken, farmCount) {
  let s = 0;
  for (const ch of `${village}:${day}`) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  let n = 0;
  const rnd = () => {
    n += 1;
    return h2((s % 9973) + n * 7, ((s >>> 8) % 7919) + n * 13);
  };
  const free = [];
  for (let gy = FARM.y1; gy <= FARM.y2; gy++) {
    for (let gx = FARM.x1; gx <= FARM.x2; gx++) {
      if (farmGroundOk(gx, gy) && !farmSpawnBanned(gx, gy) && !taken.has(gx + ',' + gy)) free.push({ gx, gy });
    }
  }
  let room = Math.max(0, RESPAWN.cap - (Number(farmCount) || 0));
  const out = [];
  for (const [kind, lo, hi] of RESPAWN.perDay) {
    const count = lo + Math.floor(rnd() * (hi - lo + 1));
    for (let i = 0; i < count && room > 0 && free.length; i++, room--) {
      const at = free.splice(Math.floor(rnd() * free.length), 1)[0];
      out.push({ gx: at.gx, gy: at.gy, kind });
    }
  }
  return out;
}

export function initialObstacles(seed) {
  let n = 0;
  const rnd = () => {
    n += 1;
    return h2(seed.length + n * 7, Math.floor(seed.charCodeAt(n % seed.length)) + n * 13);
  };
  const banned = farmSpawnBanned;
  const free = [];
  for (let gy = FARM.y1; gy <= FARM.y2; gy++) {
    for (let gx = FARM.x1; gx <= FARM.x2; gx++) {
      if (farmGroundOk(gx, gy) && !banned(gx, gy)) free.push({ gx, gy });
    }
  }
  // 덤불이 우거진 곳과 트인 곳이 섞이도록 무리 중심을 잡습니다
  const centers = [];
  for (let i = 0; i < 9 && free.length; i++) centers.push(free[Math.floor(rnd() * free.length)]);
  const used = new Set();
  const pick = () => {
    for (let k = 0; k < 60; k++) {
      let t;
      if (rnd() < 0.7) {
        const c = centers[Math.floor(rnd() * centers.length)];
        t = { gx: c.gx + Math.floor(rnd() * 7) - 3, gy: c.gy + Math.floor(rnd() * 5) - 2 };
      } else {
        t = free[Math.floor(rnd() * free.length)];
      }
      if (!farmGroundOk(t.gx, t.gy) || banned(t.gx, t.gy)) continue;
      const kk = t.gx + ',' + t.gy;
      if (used.has(kk)) continue;
      used.add(kk);
      return t;
    }
    for (const t of free) {
      const kk = t.gx + ',' + t.gy;
      if (!used.has(kk)) { used.add(kk); return t; }
    }
    return null;
  };
  const out = FARM_TREES.map(([gx, gy]) => ({ gx, gy, kind: 'tree' }));
  for (const t of out) used.add(t.gx + ',' + t.gy);
  const place = (kind, count) => {
    for (let i = 0; i < count; i++) {
      const t = pick();
      if (!t) return;
      out.push({ gx: t.gx, gy: t.gy, kind });
    }
  };
  place('weed', 40);
  place('stone', 20);
  place('branch', 20);
  place('tree', 10);
  return out;
}

// ── v17 마을 생활 · 낚시 · 회관 ───────────────────────────
// 글(물고기 이름·주민 대사·회관 단계·엔딩)은 Gemini가 쓰고, 수치·규칙은 Claude가 맞췄습니다.

// 물고기 8종 — tier 가 미니게임 난이도(막대 크기·마커 속도)를 정합니다.
export const FISH = {
  fish1: { name: '송사리', desc: '맑은 시냇물에서 떼 지어 헤엄친다.', tier: 'common', price: 30, time: 'any' },
  fish2: { name: '붕어', desc: '잔잔한 연못 바닥을 느긋하게 다닌다.', tier: 'common', price: 40, time: 'day' },
  fish3: { name: '은어', desc: '아침 햇살에 비늘이 은빛으로 빛난다.', tier: 'normal', price: 55, time: 'morning' },
  fish4: { name: '메기', desc: '긴 수염으로 어두운 물속을 더듬는다.', tier: 'normal', price: 65, time: 'night' },
  fish5: { name: '무지개송어', desc: '옆구리에 고운 무지갯빛 줄이 있다.', tier: 'hard', price: 80, time: 'morning' },
  fish6: { name: '뱀장어', desc: '미끄럽고 힘이 세서 놓치기 쉽다.', tier: 'hard', price: 90, time: 'evening' },
  fish7: { name: '황금잉어', desc: '마을 연못의 행운을 부르는 물고기.', tier: 'legend', price: 110, time: 'day' },
  fish8: { name: '별빛연어', desc: '밤하늘 별가루를 머금은 신비한 연어.', tier: 'legend', price: 120, time: 'night' },
};

// 릴 미니게임 수치 (기획서 6.1 — 막대 px · 마커 재선택 ms · 진행 증감/초)
export const FISH_TIERS = {
  common: { weight: 60, bar: 64, every: 780, gain: 0.30, loss: 0.17, label: '흔함' },
  normal: { weight: 28, bar: 56, every: 560, gain: 0.27, loss: 0.21, label: '보통' },
  hard: { weight: 9, bar: 48, every: 400, gain: 0.23, loss: 0.27, label: '어려움' },
  legend: { weight: 3, bar: 42, every: 300, gain: 0.19, loss: 0.33, label: '전설' },
};

export const FISHING = {
  capEarly: 4,        // 1~3일차 하루 어획 상한(사람마다)
  cap: 6,             // 4일차부터
  treasure: 0.07,     // 잡을 때 보물상자 확률
  minReelMs: 1200,    // 던지고 이만큼은 지나야 잡은 것으로 인정
  maxReelMs: 60000,
};

export function fishCap(day) { return day <= 3 ? FISHING.capEarly : FISHING.cap; }

/** 지금 시간대에 낚일 수 있는 물고기 중 하나를 고릅니다. legendOk 가 아니면 전설은 빼요.
 *  opts.rain — 비 오는 날에는 희귀(보통·어려움) 가중치를 두 배로(전설은 그대로, 상한·성공 처리 무변경). */
export function pickFish(minute, rnd, legendOk, opts = {}) {
  const band = bandOf(minute);
  const pool = Object.entries(FISH).filter(([, f]) =>
    (f.time === 'any' || f.time === band) && (legendOk || f.tier !== 'legend'));
  const weightOf = (f) => {
    const base = FISH_TIERS[f.tier].weight;
    return opts.rain && (f.tier === 'normal' || f.tier === 'hard') ? base * 2 : base;
  };
  const total = pool.reduce((n, [, f]) => n + weightOf(f), 0);
  let r = rnd() * total;
  for (const [id, f] of pool) {
    r -= weightOf(f);
    if (r <= 0) return id;
  }
  return pool[0][0];
}

// 절임통 — 작물 하나를 넣고 자면 다음 날 아침 절임(원물 ×3)이 됩니다.
export const PICKLES = Object.fromEntries(Object.entries(CROPS).map(([id, c]) => [
  'pickle-' + id, { name: c.name + ' 절임', from: id, price: c.price * 3 },
]));
export const JARS = { max: 4, prices: [800, 1200, 1800, 2700] };

Object.assign(ITEMS,
  Object.fromEntries(Object.entries(FISH).map(([id, f]) => [id, { name: f.name, price: f.price, icon: id, fish: true }])),
  Object.fromEntries(Object.entries(PICKLES).map(([id, p]) => [id, { name: p.name, price: p.price, icon: id, pickle: true }])),
);

// 주민 호감도 — 하트 1개 = 20점(최대 5개). 대화 하루 +2, 선물 하루 1번.
export const FRIENDSHIP = {
  perHeart: 20,
  maxHearts: 5,
  talk: 2,
  gift: { loved: 14, liked: 8, neutral: 4, disliked: 1 },
  request: 6,
};

export function heartsOf(points) {
  return Math.max(0, Math.min(FRIENDSHIP.maxHearts, Math.floor((Number(points) || 0) / FRIENDSHIP.perHeart)));
}

export const VILLAGER_LIFE = {
  dal: {
    loved: ['pudding', 'shortcake', 'berryJuice', 'coffee', 'strawberry', 'pickle-strawberry'],
    liked: ['bread', 'corn', 'fish7'],
    disliked: ['stone', 'fiber', 'fish4'],
    heartLines: [
      ['어서 오세요! 필요한 물건이 있으면 편하게 둘러보세요.', '아직 마을 길이 낯설죠? 궁금한 건 언제든 물어봐요.'],
      ['장부 정리하다가 창밖을 보면 두 분이 열심히 일하는 게 보여요.', '덕분에 요즘 잡화점에도 활기가 도는 기분이에요.'],
      ['오늘 들어온 원두 향이 참 좋죠? 일하다 지치면 잠깐 들러요.', '둘이서 함께 농장을 가꾸는 모습이 참 보기 좋아요.'],
      ['예전엔 조용하기만 하던 마을인데, 요즘은 웃음소리가 끊이질 않네요.', '두 분이 오고 나서부터 매일 가게 문을 여는 게 즐거워졌어요.'],
      ['밤늦게까지 불 켜진 농장을 보면 제가 다 든든해져요.', '항상 고마워요. 두 분은 이제 이 마을에 꼭 필요한 사람들이에요.'],
      ['우리가 함께 이룬 것들을 보면 가슴이 뭉클해져요.', '앞으로도 오래오래 이 따뜻한 마을에서 같이 지내요!'],
    ],
    requestLines: [
      '가게 진열대를 채우려는데 {item} {qty}개만 구해줄 수 있을까요?',
      '손님들이 {item} {qty}개를 찾으시네요. 혹시 여유가 있다면 부탁드려요!',
      '오늘따라 {item} {qty}개가 꼭 필요해요. 도와주시면 정말 감사하겠어요.',
    ],
    giftReplies: {
      loved: '어머, 제가 제일 좋아하는 거예요! 어떻게 아셨어요? 정말 고마워요!',
      liked: '와, 딱 필요하던 건데! 마음 써주셔서 정말 감사해요.',
      neutral: '선물인가요? 고마워요, 소중히 잘 쓸게요.',
      disliked: '아... 음, 마음은 고맙지만 이건 저한테 조금 어렵네요.',
    },
  },
  momo: {
    loved: ['riverSoup', 'picnic', 'fish5', 'fish8', 'pickle-turnip'],
    liked: ['fish3', 'fish6', 'coffee'],
    disliked: ['turnip', 'potato', 'fiber'],
    heartLines: [
      ['쉿, 물고기 도망가... 아, 새로 온 농부들이구나. 반가워.', '물가에선 조용히 기다리는 게 제일 중요해.'],
      ['낚싯대 잡는 폼이 제법인데? 강가 바람 쐬러 자주 나와.', '물결 소리 듣고 있으면 복잡하던 생각도 싹 사라져.'],
      ['오늘은 물때가 좋아서 찌가 유난히 잘 움직이네.', '농사일도 바쁠 텐데 강가까지 찾아와 줘서 고마워.'],
      ['사실 나, 누구랑 이렇게 오래 수다 떠는 거 처음이야.', '둘이 호흡 척척 맞추는 거 보면 왠지 부럽기도 하고 그래.'],
      ['내가 아끼는 비밀 낚시 포인트, 이제 너한테만 알려줄게.', '같이 물멍 때릴 친구가 생겨서 요즘 하루하루가 참 좋아.'],
      ['바다보다 이 강가가 좋아진 건 다 너희 둘 덕분이야.', '언제든 쉬고 싶을 땐 강가로 와. 내가 제일 좋은 자리 비워둘게.'],
    ],
    requestLines: [
      '미끼랑 간식으로 쓸 {item} {qty}개가 필요한데, 좀 구해줄래?',
      '강가에 오래 앉아 있으려니 {item} {qty}개가 아쉽네. 부탁해도 될까?',
      '혹시 농장에 {item} {qty}개 남는 거 있으면 나한테 좀 넘겨줘.',
    ],
    giftReplies: {
      loved: '우와, 이거 진짜 귀한 건데! 오늘 낚시 대박 날 예감이야, 고마워!',
      liked: '오, 센스 있는데? 강가에서 요긴하게 잘 쓸게.',
      neutral: '나 주는 거야? 고마워, 잘 받아둘게.',
      disliked: '으음... 이건 물고기들도 별로 안 좋아할 것 같아.',
    },
  },
  bori: {
    loved: ['potatoCake', 'turnipSoup', 'bread', 'potato', 'pickle-potato'],
    liked: ['turnip', 'corn', 'wood'],
    disliked: ['fish1', 'fish6', 'coffee'],
    heartLines: [
      ['허허, 옆집 새 식구들이구만! 흙 만지는 손이 야무져 보여.', '모르는 작물 있으면 언제든 울타리 너머로 부르게.'],
      ['새벽 이슬 맞으며 밭을 갈아야 곡식이 튼실하게 자라는 법이지.', '둘이서 힘을 합치니 잡초 뽑는 속도도 배는 빠르구만!'],
      ['자네들 밭에서 나는 흙냄새가 아주 구수해졌어.', '농사라는 게 정직해서, 땀 흘린 만큼 꼭 보답을 주거든.'],
      ['예전엔 혼자 밭을 매면 허리가 뻐근했는데, 요즘은 말벗이 있어 든든해.', '이웃사촌이 최고라더니, 자네들 덕분에 밭일할 맛이 나네.'],
      ['올해 수확은 마을이 생긴 이래 가장 풍성할 것 같구만!', '자네들처럼 성실한 젊은이들이 와줘서 이 늙은이가 참 고마워.'],
      ['이제 자네들 농장은 내 농장이나 다름없어. 언제든 기댈 곳이 되어줄게.', '함께 가꾼 이 땅에서 오래오래 행복하게 농사짓세나!'],
    ],
    requestLines: [
      '허허, 밭일을 하다 보니 {item} {qty}개가 모자라네. 좀 보태줄 수 있겠나?',
      '이웃끼리 돕고 살아야지! 혹시 {item} {qty}개만 빌려줄 수 있겠나?',
      '오늘 일과를 마치려면 {item} {qty}개가 꼭 필요하구만. 부탁 좀 하네.',
    ],
    giftReplies: {
      loved: '허허헛! 이걸 어찌 알았나! 밭일 고단함이 눈 녹듯 사라지는구만!',
      liked: '오호, 튼실하고 좋은 물건이군! 요긴하게 잘 쓰겠네.',
      neutral: '허허, 빈손으로 와도 되는데 뭘 이런 걸 다 챙겼나. 고맙네.',
      disliked: '음... 이건 내 취향과는 조금 거리가 멀구만, 허허.',
    },
  },
  // v19 — 하트 1·3·5 는 제안서 4.3 그대로, 0·2·4 는 같은 말투(밝은 해요체, 조금 덤벙대는 견습생)로 새로 썼습니다.
  kong: {
    loved: ['omelet', 'cornSoup', 'berryToast', 'corn', 'bread', 'pickle-corn'],
    liked: ['strawberry', 'turnip', 'coffee'],
    disliked: ['stone', 'fish4', 'fish6'],
    heartLines: [
      ['안녕하세요! 견습 우체부 콩이예요. 아직 길이 좀 서툴러요.', '기다리는 편지 있으시면 저한테 말씀해 주세요!'],
      ['앗, 봉투가 또 섞였어요. 빨리 가려다 그만…', '우편함은 매일 아침에 비울게요!'],
      ['이제 큰길에서 회관까지는 눈 감고도 가요. 아마도요.', '두 분 농장 앞을 지나면 흙냄새가 참 좋아요.'],
      ['요즘은 이 농장 오는 길이 제일 신나요.', '언젠가 진짜 우체부 모자를 쓰고 싶어요.'],
      ['오늘은 한 통도 안 섞였어요! 다 두 분 덕분이에요.', '배달 끝나면 여기 들르는 게 버릇이 됐어요.'],
      ['두 분 몫 우편, 오늘도 빠짐없이 챙겼어요.', '요새는 안 섞여요. 제법 우체부 같죠?'],
    ],
    requestLines: [],
    giftReplies: {
      loved: '우와, 제가 제일 좋아하는 거예요! 가방 맨 안쪽에 아껴 둘게요!',
      liked: '고맙습니다! 배달하다 출출할 때 딱이겠어요.',
      neutral: '저한테요? 고맙습니다, 잘 받을게요!',
      disliked: '앗… 이건 가방에 넣기가 좀 곤란한데요. 마음만 받을게요.',
    },
  },
};

// 의뢰 게시판에 의뢰를 내는 주민 — v17 그대로(콩이는 넣지 않습니다. 게시판 규칙·분포를 바꾸지 않기 위해).
export const REQUEST_NPCS = ['dal', 'momo', 'bori'];

// 선물 반응 → 초상화 표정 (제안서 5.3)
export const GIFT_FACES = { loved: 'smile', liked: 'smile', neutral: 'base', disliked: 'worry' };

export function giftTaste(villager, item) {
  const v = VILLAGER_LIFE[villager];
  if (!v) return 'neutral';
  if (v.loved.includes(item)) return 'loved';
  if (v.liked.includes(item)) return 'liked';
  if (v.disliked.includes(item)) return 'disliked';
  return 'neutral';
}

// 하트 보상 — 3·4·5하트에 처음 닿으면 한 번씩 받습니다. (bit 는 friendship.rewards 비트)
export const HEART_REWARDS = {
  dal: [
    { hearts: 3, bit: 1, items: { coffee: 3 }, text: '달이가 갓 볶은 원두로 커피 세 잔을 챙겨 줬어요.' },
    { hearts: 5, bit: 4, coins: 1000, text: '달이가 "단골 감사금"이라며 1,000동화를 건넸어요.' },
  ],
  momo: [
    { hearts: 3, bit: 1, items: { fish3: 2 }, text: '모모가 아침에 낚은 은어 두 마리를 나눠 줬어요.' },
    { hearts: 4, bit: 2, secret: true, text: '모모가 비밀 낚시 포인트를 알려 줬어요. 이제 전설의 물고기가 낚일지도 몰라요!' },
    { hearts: 5, bit: 4, coins: 600, text: '모모가 "낚시 대회 상금 나눠 줄게"라며 600동화를 줬어요.' },
  ],
  bori: [
    { hearts: 3, bit: 1, items: { 'seed-strawberry': 3, 'seed-corn': 3 }, text: '보리가 아껴 둔 딸기·옥수수 씨앗을 세 봉지씩 줬어요.' },
    { hearts: 5, bit: 4, items: { wood: 30, stone: 20 }, text: '보리가 회관 고치는 데 쓰라며 나무 30·돌 20을 실어 줬어요.' },
  ],
  kong: [
    { hearts: 3, bit: 1, items: { bread: 2 }, text: '콩이가 배달 가방에서 빵 두 개를 꺼내 줬어요.' },
    { hearts: 5, bit: 4, coins: 500, text: '콩이가 "첫 월급 기념이에요!"라며 500동화를 건넸어요.' },
  ],
};

// 마을 회관 5단계 — 둘이 함께 채우는 공동 목표. 혼자서도 끝까지 갈 수 있습니다.
export const HALL_STAGES = [
  {
    stage: 1, name: '지붕과 기둥 보수', desc: '낡은 회관의 뼈대와 지붕을 튼튼히 고친다.',
    unlockText: '마을 회관의 새는 지붕이 깔끔히 수리되었다!',
    effect: '최대 기력 +20', needs: { wood: 30, stone: 20, fiber: 15 },
  },
  {
    stage: 2, name: '따뜻한 벽난로와 창문', desc: '바람을 막아줄 새 창문과 벽난로를 설치한다.',
    unlockText: '회관 안에 온기가 감돌고 환한 빛이 든다!',
    effect: '의뢰 게시판 하루 4개', needs: { stone: 30, wood: 20, coins: 800 },
  },
  {
    stage: 3, name: '공동 주방과 긴 식탁', desc: '모두가 둘러앉아 음식을 나눌 공간을 만든다.',
    unlockText: '고소한 음식 냄새가 퍼지는 주방이 완성되었다!',
    effect: '절임통 구매 · 소풍 도시락과 딸기 케이크 만들기', needs: { turnip: 10, potato: 8, fish1: 3, coins: 1500 },
  },
  {
    stage: 4, name: '작은 도서관과 게시판', desc: '마을의 기록과 이야기를 모으는 서가를 채운다.',
    unlockText: '주민들의 추억이 담긴 아늑한 서가가 열렸다!',
    effect: '전설의 물고기가 나타나요', needs: { strawberry: 6, corn: 6, 'pickle-turnip': 3, fish3: 2, coins: 3000 },
  },
  {
    stage: 5, name: '축제 광장과 꽃길 조성', desc: '마을의 완성을 축하할 화려한 광장을 꾸민다.',
    unlockText: '마을 회관이 완벽히 되살아나 축제가 열린다!',
    effect: '마을 축제 (엔딩)', needs: { corn: 10, 'pickle-strawberry': 3, fish7: 1, coins: 6000 },
  },
];

export const ENDING = {
  title: '별빛 아래 피어난 우리 마을 축제',
  lines: [
    { who: 'narrator', text: '마지막 꽃등이 회관 처마에 걸리자, 조용하던 마을 광장이 환한 빛으로 물들었습니다.' },
    { who: 'dal', text: '와... 정말 해냈네요! 먼지 쌓였던 회관이 이렇게 따뜻하게 변할 줄은 상상도 못 했어요.' },
    { who: 'bori', text: '허허, 두 사람이 흘린 땀방울이 이 마을에 다시 숨을 불어넣었구만. 정말 장하네!' },
    { who: 'momo', text: '강바람 타고 음악 소리까지 들리니까... 왠지 가슴이 간질간질하고 기분이 좋아.' },
    { who: 'dal', text: '혼자였다면 절대 못 했을 거예요. 서로 도와가며 채운 시간이라 더 값진 것 같아요.' },
    { who: 'bori', text: '자, 자! 오늘만큼은 일 걱정 내려놓고 우리가 수확한 음식으로 배불리 즐기자고!' },
    { who: 'momo', text: '다음엔 내가 잡은 월척으로 맛있는 구이도 해줄게. 우리, 앞으로도 계속 함께하는 거다?' },
    { who: 'narrator', text: '두 농부가 함께 일군 작은 기적 속에서, 마을의 가장 따뜻하고 행복한 밤이 깊어갑니다.' },
  ],
};

// ── v19 세계관 · 스토리 (제안서 v18 2·3절) ─────────────────────
// 지명: 마을 = 솔바람골, 농장 = 볕든들. 지역 칩·전환 배너·표지판이 이 이름을 씁니다.
export const PLACES = {
  village: { name: '솔바람골 마을', short: '솔바람골' },
  farm: { name: '볕든들 우리 농장', short: '볕든들' },
  river: '맑은여울',
};

// 전설 〈다리 밑 황금빛〉 — 새 물고기 없이 기존 황금잉어(fish7)를 "반쯤 믿는 옛말"로 올립니다.
// 모모 대사·도감 힌트에만 쓰고, 농사 효과는 없습니다.
export const LEGEND = {
  fish: 'fish7',
  title: '다리 밑 황금빛',
  saying: '장마 뒤 처음 맑은 아침, 돌다리 밑에서 보이면 그해 풍년이라는 옛말이 있어요.',
  hint: '낮, 다리 근처',
};

// 표정 4종 — 초상화 시트 칸 순서와 같습니다(왼쪽부터).
export const FACES = ['base', 'smile', 'worry', 'surprise'];

/**
 * 이벤트 E1~E4 (회관 0~4단계 사이). 조건은 지금 있는 값만 씁니다(villages.day · village_meta.hall_stage · collection.first_day).
 *  · when  : day(이상) · hall(회관 단계 이상) · legend(마을 누군가의 도감에 그 물고기가 있고 처음 잡은 날 < 오늘)
 *  · parts : 일 A·B. npc(그 주민에게 건넴) 또는 at(그 자리에서) · needs(내는 것, anyFish = 아무 물고기, 전설 제외) ·
 *            fish(이벤트 중 낚으면 저절로) · heart(일을 한 사람의 작은 보상)
 *  · rewards: 완료 보상 — 마을 사람 모두가 한 번씩 받습니다. 먼저 한 사람 추가 보상은 없습니다.
 *  · scenes : 장면 대사(제안서 3.5 문장 그대로). who = narrator | p0 | p1 | 주민 id, face = FACES.
 *            {p0}·{p1} 은 슬롯 0·1 플레이어 이름. 혼자 하는 마을이면 p1 이 말하거나 {p1} 이 든 줄은 건너뜁니다.
 */
export const STORY = [
  {
    id: 'E1', title: '새 우체부', place: '마을 큰길 입구', at: { x: 4, y: 34 }, who: ['kong'],
    when: { day: 3 },
    parts: {
      A: { label: '모모에게 편지 전하기', npc: 'momo', verb: '편지 건네기', needs: {}, heart: { momo: 2 } },
      B: { label: '보리에게 편지 전하기', npc: 'bori', verb: '편지 건네기', needs: {}, heart: { bori: 2 } },
    },
    rewards: { hearts: { kong: 6 }, decor: 'mailbox', text: '콩이의 우편함이 농장 출하 상자 옆에 생겼어요.' },
    scenes: {
      start: [
        { who: 'narrator', face: 'base', text: '큰길 입구에 처음 보는 우편 가방이 서성입니다.' },
        { who: 'kong', face: 'worry', text: '어라, 지도엔 분명 이 근처였는데…' },
        { who: 'p1', face: 'base', text: '길 잃으셨어요?' },
        { who: 'kong', face: 'surprise', text: '앗, 안녕하세요! 견습 우체부 콩이예요!' },
        { who: 'kong', face: 'worry', text: '첫 배달인데 모모 님이랑 보리 님 편지가 섞였어요.' },
        { who: 'p0', face: 'smile', text: '저희가 한 통씩 들고 갈게요.' },
        { who: 'p1', face: 'smile', text: '난 강가 쪽, {p0} 씨는 밭 쪽.' },
        { who: 'kong', face: 'smile', text: '고맙습니다! 한 분이 두 통 다 가져가셔도 돼요!' },
      ],
    },
  },
  {
    id: 'E2', title: '다리 난간', place: '돌다리 서쪽 끝', at: { x: 30, y: 22 }, who: ['momo'],
    when: { hall: 1, day: 7 },
    parts: {
      A: { label: '다리 난간에 나뭇가지 10개 넣기', at: { x: 30, y: 22 }, verb: '난간 고치기', needs: { wood: 10 }, heart: { momo: 2 } },
      B: { label: '이벤트 중 물고기 1마리 낚기', fish: true, heart: { momo: 2 } },
    },
    rewards: { hearts: { momo: 6 }, decor: 'rail', legendHint: true, text: '다리 난간이 새것이 됐어요. 도감에 황금잉어 힌트가 생겼어요.' },
    scenes: {
      start: [
        { who: 'momo', face: 'base', text: '난간이 좀 삭았네. 기대지 마.' },
        { who: 'p0', face: 'base', text: '나무 좀 가져와서 고칠까요?' },
        { who: 'momo', face: 'smile', text: '그럼 고맙지.' },
        { who: 'momo', face: 'base', text: '장마 끝나고 처음 맑은 아침에 말이야.' },
        { who: 'momo', face: 'base', text: '다리 밑에 황금잉어가 보이면 그해 풍년이래.' },
        { who: 'p1', face: 'surprise', text: '진짜 있어요? 그 잉어?' },
        { who: 'momo', face: 'base', text: '옛말이야. 난 반쯤 믿어.' },
        { who: 'momo', face: 'smile', text: '오늘 아무거나 한 마리 낚아 와. 구경 좀 하게.' },
        { who: 'p1', face: 'smile', text: '그럼 저는 낚싯대 챙길게요.' },
        { who: 'p0', face: 'base', text: '난간은 제가 할게요. 나무 열 개면 되죠?' },
      ],
    },
  },
  {
    id: 'E3', title: '회관 첫 저녁', place: '회관 앞', at: { x: 19, y: 9 }, who: ['dal', 'bori'],
    when: { hall: 3 },
    parts: {
      A: { label: '달이에게 감자 4개', npc: 'dal', verb: '감자 건네기', needs: { potato: 4 }, heart: { dal: 6 } },
      B: { label: '보리에게 물고기 2마리', npc: 'bori', verb: '물고기 건네기', needs: { anyFish: 2 }, heart: { bori: 6 } },
    },
    rewards: { hearts: { dal: 2, momo: 2, bori: 2 }, items: { bread: 2 }, decor: 'smoke', text: '회관 굴뚝에서 연기가 올라요. 저녁 잔치에서 빵 두 개를 싸 왔어요.' },
    scenes: {
      start: [
        { who: 'dal', face: 'smile', text: '주방도 다 됐으니 오늘 저녁은 다 같이 먹어요.' },
        { who: 'bori', face: 'smile', text: '허허, 잔치구만. 큰 솥은 내가 걸어 두지.' },
        { who: 'dal', face: 'base', text: '감자 네 알이랑 생선 두 마리면 넉넉하겠어요.' },
        { who: 'p0', face: 'base', text: '감자는 제가 캐 올게요.' },
        { who: 'p1', face: 'smile', text: '생선은 제가 낚아 올게요.' },
        { who: 'bori', face: 'base', text: '서두를 거 없네. 되는 사람부터 가져오게.' },
        { who: 'narrator', face: 'base', text: '회관 굴뚝에서 오랜만에 연기가 오릅니다.' },
      ],
    },
  },
  {
    id: 'E4', title: '다리 밑 황금빛', place: '돌다리', at: { x: 30, y: 22 }, who: ['momo', 'bori', 'dal'],
    when: { legend: 'fish7' },
    parts: {
      A: { label: '보리에게 옥수수 3개', npc: 'bori', verb: '옥수수 건네기', needs: { corn: 3 }, heart: { bori: 6 } },
      B: { label: '달이에게 딸기 3개', npc: 'dal', verb: '딸기 건네기', needs: { strawberry: 3 }, heart: { dal: 6 } },
    },
    rewards: { coins: 300, decor: 'flag', text: '광장에 풍년 깃발이 올랐어요. 300동화를 받았어요.' },
    scenes: {
      start: [
        { who: 'bori', face: 'smile', text: '들었네. 다리 밑에서 황금빛을 봤다며?' },
        { who: 'momo', face: 'base', text: '옛말이 맞나 봐. 올해는 좀 기대해도 되겠어.' },
        { who: 'bori', face: 'base', text: '광장에 풍년 깃발 하나 거세. 옥수수 세 자루만 구해 주게.' },
        { who: 'dal', face: 'smile', text: '저는 축하 과자 구울게요. 딸기 세 알만 있으면 돼요.' },
        { who: 'p0', face: 'base', text: '옥수수는 밭에 있어요. 제가 갈게요.' },
        { who: 'p1', face: 'smile', text: '딸기는 제가 챙길게요.' },
        { who: 'momo', face: 'smile', text: '천천히 해. 깃발은 어디 안 가.' },
      ],
    },
  },
];
export const STORY_BY_ID = Object.fromEntries(STORY.map((e) => [e.id, e]));

// 완료 보상 장식 자리 (농장 우편함 · 마을 풍년 깃발). 난간·굴뚝은 기존 다리 기둥·회관 자리에 덧입힙니다.
export const STORY_DECOR = {
  mailbox: { map: 'farm', x: 9, y: 10 },
  flag: { map: 'village', x: 24, y: 19 },
};

/** 장면 줄을 이 마을 사람 이름으로 바꿉니다. 혼자 하는 마을이면 p1 줄은 건너뜁니다. names = [슬롯0 이름, 슬롯1 이름|null] */
export function sceneLines(lines, names) {
  const [p0, p1] = names;
  const out = [];
  for (const ln of lines || []) {
    if (!p1 && (ln.who === 'p1' || ln.text.includes('{p1}'))) continue;
    out.push({ ...ln, text: ln.text.replaceAll('{p0}', p0 || '').replaceAll('{p1}', p1 || '') });
  }
  return out;
}

export const BASE_STAMINA = 100;
export function maxStaminaFor(hallStage) { return BASE_STAMINA + (hallStage >= 1 ? 20 : 0); }
export function requestsPerDay(hallStage) { return hallStage >= 2 ? 4 : 3; }

/** 마을·날짜로 정해지는 오늘의 의뢰 (같은 날 두 사람이 보면 같은 의뢰입니다). */
export function makeRequests(village, day, hallStage) {
  // mulberry32 — 마을 코드와 날짜로 씨앗을 정해, 같은 날엔 두 사람이 같은 의뢰를 봅니다.
  let a = ([...String(village)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761), 2166136261) ^ Math.imul(day, 0x9e3779b1)) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // 날마다 열리는 품목: 1일차 재료 → 2일차 물고기 → 4일차 첫 수확 작물 → 6일차 비싼 작물
  const pool = [
    { item: 'wood', min: 4, max: 8, w: 3 },
    { item: 'fiber', min: 3, max: 6, w: 2 },
    { item: 'stone', min: 3, max: 6, w: 2 },
  ];
  if (day >= 2) pool.push({ item: 'fish1', min: 1, max: 2, w: 2 }, { item: 'fish2', min: 1, max: 1, w: 1 });
  if (day >= 4) pool.push({ item: 'turnip', min: 2, max: 4, w: 3 }, { item: 'potato', min: 2, max: 3, w: 2 });
  if (day >= 6) pool.push({ item: 'strawberry', min: 1, max: 3, w: 1 }, { item: 'corn', min: 1, max: 2, w: 1 }, { item: 'fish3', min: 1, max: 1, w: 1 });
  const npcs = REQUEST_NPCS;
  const count = requestsPerDay(hallStage);
  const out = [];
  const used = new Set();
  // 첫날 첫 의뢰는 시작 짐(나뭇가지 2)과 잡초·가지 몇 번이면 끝나도록 쉽게
  if (day === 1) used.add('wood');
  for (let slot = 0; slot < count; slot++) {
    let pick = null;
    if (day === 1 && slot === 0) pick = { item: 'wood', min: 4, max: 4 };
    for (let k = 0; k < 8 && !pick; k++) {
      const total = pool.reduce((a, p) => a + p.w, 0);
      let r = rnd() * total;
      for (const p of pool) { r -= p.w; if (r <= 0) { pick = p; break; } }
      if (pick && used.has(pick.item)) pick = null;
    }
    if (!pick) pick = pool.find((p) => !used.has(p.item)) || pool[slot % pool.length];
    used.add(pick.item);
    const qty = pick.min + Math.floor(rnd() * (pick.max - pick.min + 1));
    const item = pick.item;
    const price = (ITEMS[item] || { price: 5 }).price;
    const npc = npcs[Math.floor(rnd() * npcs.length)];
    out.push({
      slot, npc, item, qty,
      reward: Math.round((price * qty * 1.5 + 25) / 5) * 5,
      line: Math.floor(rnd() * 3),
    });
  }
  return out;
}

export function publicConfig() {
  // v21 — 하트 단계별 대사는 src/talk.js 가 정본. VILLAGER_LIFE.heartLines 는 폴백으로 남깁니다.
  for (const [id, rep] of Object.entries(GIFT_REPLY)) {
    if (VILLAGER_LIFE[id]) VILLAGER_LIFE[id].giftReplies = { ...VILLAGER_LIFE[id].giftReplies, ...rep };
  }
  return {
    tile: TILE,
    mapW: MAP_W,
    mapH: MAP_H,
    ground: GROUND,
    farm: FARM,
    houses: HOUSES,
    shop: SHOP,
    bin: BIN,
    npcHouses: NPC_HOUSES,
    spawn: SPAWN,
    spawn2: SPAWN2,
    objects: OBJECTS,
    clock: CLOCK,
    crops: CROPS,
    items: ITEMS,
    recipes: RECIPES,
    stock: STOCK,
    shopStock: SHOP_STOCK,
    shopPrices: Object.fromEntries(SHOP_STOCK.map((id) => [id, buyPrice(id)])),
    respawn: RESPAWN,
    villagers: VILLAGERS,
    tools: TOOLS,
    staminaCost: STAMINA_COST,
    toolGrades: TOOL_GRADES,
    toolLevels: TOOL_LEVELS,
    toolNames: TOOL_NAMES,
    farming: {
      name: FARMING.name,
      maxLevel: FARMING.maxLevel,
      thresholds: FARMING.thresholds,
      xp: FARMING.xp,
      rewards: Array.from({ length: FARMING.maxLevel }, (_, i) => ({
        level: i + 1, text: farmingRewardText(i + 1),
      })),
    },
    startCoins: START_COINS,
    startItems: START_ITEMS,
    interiors: buildInteriors(),
    // v17 — 두 지도
    maps: {
      farm: { w: FARM_MAP_W, h: MAP_H, ground: GROUND, objects: OBJECTS, warp: WARPS.farm },
      village: { w: VILLAGE_MAP_W, h: MAP_H, ground: VILLAGE_GROUND, objects: VILLAGE_OBJECTS, warp: WARPS.village },
    },
    hall: HALL,
    board: BOARD,
    jarSlots: JAR_SLOTS,
    jars: JARS,
    fish: FISH,
    fishTiers: FISH_TIERS,
    fishing: FISHING,
    pickles: PICKLES,
    friendship: FRIENDSHIP,
    villagerLife: VILLAGER_LIFE,
    heartTalk: HEART_TALK,
    traceSlots: TRACE_SLOTS,
    // v23 — 휴식 자리 표(서버 life.js 와 같은 값). 기력 회복량·중심 오프셋.
    restGain: REST_GAIN,
    restAnchor: REST_ANCHOR,
    restReach: REST_REACH,
    restEveningBonus: REST_EVENING_BONUS,
    heartRewards: HEART_REWARDS,
    hallStages: HALL_STAGES,
    ending: ENDING,
    // v19 — 세계관·스토리·초상화 표정
    places: PLACES,
    legend: LEGEND,
    faces: FACES,
    giftFaces: GIFT_FACES,
    story: STORY,
    storyDecor: STORY_DECOR,
    baseStamina: BASE_STAMINA,
  };
}

// ── 집안 ────────────────────────────────────────────────
// 12 x 9 타일. 위 2줄은 벽, 아래 가운데가 문.
export function buildInteriors() {
  const mk = (variant) => {
    const w = 12, h = 9;
    const g = Array.from({ length: h }, () => Array(w).fill('f'));
    for (let x = 0; x < w; x++) { g[0][x] = 'w'; g[1][x] = 'w'; }
    for (let y = 0; y < h; y++) { g[y][0] = 'w'; g[y][w - 1] = 'w'; }
    for (let x = 2; x <= 9; x++) g[h - 1][x] = 'f';
    return { w, h, ground: g.map((r) => r.join('')), variant };
  };
  return [mk('red'), mk('blue')];
}
