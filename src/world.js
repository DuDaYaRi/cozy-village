// 포근한 마을 v6 — 픽셀 도트 세계 데이터
// 서버와 클라이언트가 같은 지도를 쓰도록 /api/config 로 그대로 내려 줍니다.

export const TILE = 16;
export const MAP_W = 64;
export const MAP_H = 46;

export const FARM = { x1: 3, y1: 11, x2: 31, y2: 32 };

export const HOUSES = [
  { slot: 0, x: 5, y: 3, w: 6, h: 5, doorX: 7, roof: 'red' },
  { slot: 1, x: 13, y: 3, w: 6, h: 5, doorX: 15, roof: 'blue' },
];

export const SHOP = { x: 43, y: 9, w: 6, h: 5, doorX: 45 };
export const BIN = { x: 11, y: 10 };

export const NPC_HOUSES = [
  { id: 'dal', name: '달이네', x: 37, y: 6, w: 5, h: 5, doorX: 39 },
  { id: 'momo', name: '모모네', x: 46, y: 27, w: 5, h: 5, doorX: 48 },
  { id: 'bori', name: '보리네', x: 38, y: 27, w: 5, h: 5, doorX: 40 },
];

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
  wood: { name: '나뭇가지', price: 5, icon: 'wood' },
  stone: { name: '돌멩이', price: 6, icon: 'stone' },
  fiber: { name: '풀섬유', price: 3, icon: 'fiber' },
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
];

export const START_ITEMS = {
  'seed-turnip': 5,
  'seed-potato': 3,
  bread: 1,
  wood: 2,
};

export const TOOLS = ['hoe', 'water', 'axe', 'pickaxe', 'scythe', 'seeds', 'hand'];

export const STAMINA_COST = {
  till: 2, water: 1, chop: 4, mine: 4, weed: 1, harvest: 1, plant: 0, ship: 0,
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
      home: { x: 39, y: 12, dir: 'down' },
      shop: { x: 45, y: 14, dir: 'down' },
      plaza: { x: 41, y: 23, dir: 'down' },
      river: { x: 52, y: 20, dir: 'right' },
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
      bridge: { x: 56, y: 21, dir: 'right' },
      river: { x: 52, y: 25, dir: 'right' },
      plaza: { x: 41, y: 20, dir: 'down' },
      home: { x: 48, y: 33, dir: 'down' },
    },
    schedule: [
      { from: 360, to: 600, spot: 'river' },
      { from: 600, to: 780, spot: 'bridge' },
      { from: 780, to: 900, spot: 'plaza' },
      { from: 900, to: 1140, spot: 'bridge' },
      { from: 1140, to: 1260, spot: 'river' },
      { from: 1260, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['아침 물빛이 제일 맑아. 물고기가 잘 보여.', '다리 위에서 낚싯줄 늘어뜨리면 하루가 금방 가.'],
      day: ['오늘은 입질이 뜸하네. 너는 밭일 하러 가?', '강 건너편엔 아직 아무도 안 살아. 언젠가 다리 하나 더 놓으면 좋겠다.'],
      evening: ['해 질 무렵 물고기가 제일 많이 올라와.'],
      night: ['조용하지? 이 시간 물소리가 제일 크게 들려.'],
    },
  },
  bori: {
    name: '보리', role: '이웃 농부',
    look: { hair: '#5a3a22', shirt: '#7f9a54', pants: '#5a4632', hat: null, apron: '#ded2b0' },
    spots: {
      field: { x: 29, y: 24, dir: 'left' },
      plaza: { x: 46, y: 24, dir: 'down' },
      river: { x: 52, y: 22, dir: 'right' },
      home: { x: 40, y: 33, dir: 'down' },
    },
    schedule: [
      { from: 360, to: 540, spot: 'field' },
      { from: 540, to: 720, spot: 'plaza' },
      { from: 720, to: 1020, spot: 'field' },
      { from: 1020, to: 1200, spot: 'river' },
      { from: 1200, to: 1320, spot: 'plaza' },
      { from: 1320, to: 1560, spot: 'home' },
    ],
    lines: {
      morning: ['이 넓은 밭을 둘이 같이 가꾸는 거지? 부럽다, 나는 혼자서 허리 아파 죽겠어.', '잡초는 낫으로 한 번에 벨 수 있어. 돌은 곡괭이로.'],
      day: ['나무는 도끼로 베면 나뭇가지가 나와. 울타리 만들 때 써.', '밭을 판 다음 날 물을 주면 작물이 하루씩 자라.'],
      evening: ['출하 상자에 넣어 두면 다음 날 아침에 돈이 들어와. 잊지 마.'],
      night: ['늦었어. 불 끄고 자자.'],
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

export function buildGround() {
  const g = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('.'));
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const r = h2(x, y);
      if (r < 0.055) g[y][x] = ',';          // 들꽃
      else if (r < 0.075) g[y][x] = ';';     // 마른 풀
    }
  }
  // 테두리 절벽
  for (let x = 0; x < MAP_W; x++) { g[0][x] = '#'; g[1][x] = '#'; g[MAP_H - 1][x] = '#'; g[MAP_H - 2][x] = '#'; }
  for (let y = 0; y < MAP_H; y++) { g[y][0] = '#'; g[y][1] = '#'; g[y][MAP_W - 1] = '#'; g[y][MAP_W - 2] = '#'; }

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

  return g.map((row) => row.join(''));
}

export const GROUND = buildGround();

export const BLOCKED_GROUND = new Set(['~', '#']);

export function groundAt(gx, gy) {
  if (gy < 0 || gy >= MAP_H || gx < 0 || gx >= MAP_W) return '#';
  return GROUND[gy][gx];
}

export function inFarm(gx, gy) {
  return gx >= FARM.x1 && gx <= FARM.x2 && gy >= FARM.y1 && gy <= FARM.y2;
}

export function farmGroundOk(gx, gy) {
  const c = groundAt(gx, gy);
  return inFarm(gx, gy) && (c === '.' || c === ',' || c === ';');
}

// 장식물(충돌 포함) — 지도 전체에 고정
export function buildObjects() {
  const objs = [];
  const add = (type, x, y, extra = {}) => objs.push({ type, x, y, ...extra });

  for (const h of HOUSES) add('house', h.x, h.y, { w: h.w, h: h.h, slot: h.slot, roof: h.roof, doorX: h.doorX });
  add('shop', SHOP.x, SHOP.y, { w: SHOP.w, h: SHOP.h, doorX: SHOP.doorX });
  for (const nh of NPC_HOUSES) add('npc-house', nh.x, nh.y, { w: nh.w, h: nh.h, id: nh.id, doorX: nh.doorX });
  add('bin', BIN.x, BIN.y);

  // 농장 입구 표지판 · 허수아비 · 건초
  add('sign', 13, 11);
  add('scarecrow', 17, 15);
  add('hay', 12, 12);
  add('hay', 13, 12);

  // 마을 나무
  const trees = [
    [34, 12], [35, 16], [33, 20], [35, 26], [33, 30],
    [40, 15], [50, 15], [37, 20], [37, 25], [52, 17], [52, 28],
    [42, 30], [44, 31], [51, 33], [36, 33], [35, 8], [50, 6],
    [21, 4], [27, 5], [32, 7], [33, 3], [52, 3], [60, 12], [60, 30],
    [4, 36], [18, 36], [25, 36], [30, 36], [8, 34], [60, 38], [36, 40], [44, 40],
    [20, 33], [24, 34], [28, 34],
  ];
  for (const [x, y] of trees) add('tree', x, y);
  // 다리 난간
  for (let x = 52; x <= 60; x++) { if (x % 2 === 0) add('post', x, 20); }
  // 광장 벤치 · 등불 · 화분
  add('bench', 39, 18); add('bench', 48, 25);
  add('fountain', 43, 20);
  add('stall', 37, 24);
  add('stall', 48, 18);
  add('pot', 39, 17); add('pot', 50, 17); add('pot', 39, 26); add('pot', 50, 26);
  add('lamp', 40, 17); add('lamp', 49, 17); add('lamp', 40, 26); add('lamp', 49, 26);
  add('pot', 44, 15); add('pot', 47, 15);
  // 강가 바위
  add('rock', 52, 30); add('rock', 52, 8); add('rock', 59, 35);
  return objs;
}

export const OBJECTS = buildObjects();

// ── 마을 생성 시 뿌리는 농장 장애물 ────────────────────────
export function initialObstacles(seed) {
  let n = 0;
  const rnd = () => {
    n += 1;
    return h2(seed.length + n * 7, Math.floor(seed.charCodeAt(n % seed.length)) + n * 13);
  };
  const banned = (gx, gy) => {
    if (gy < 13 && gx < 20) return true;
    if (Math.abs(gx - 15) < 2 && gy > 28) return true;
    if (Math.abs(gx - 29) <= 2 && Math.abs(gy - 24) <= 2) return true;
    if (gx === 17 && gy === 15) return true;
    if ((gx === 12 || gx === 13) && gy === 12) return true;
    return false;
  };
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
  const out = [];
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

export function publicConfig() {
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
    shopStock: SHOP_STOCK,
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
