// 포근한 마을 — 게임 규칙과 세계 설정 (서버·클라이언트 공용 데이터)

// 마을 광장(0~1800 × 0~1300)은 1단계 그대로 두고, 서쪽 숲길·남쪽 물가·동쪽 꽃언덕을
// 바깥으로 넓혔습니다. 기존 좌표가 그대로라 저장된 집·가구·채집 자리가 흔들리지 않습니다.
export const WORLD = { w: 2500, h: 1880 };

export const VILLAGE_NAME = '포근한 마을';

export const SEASONS = ['봄', '여름', '가을', '겨울'];
export const DAYS_PER_SEASON = 28;

// 하루 경계: 06:00(360분) ~ 다음 날 02:00(1560분), 게임 1분 = 0.8초
export const CLOCK = {
  dayStart: 360,
  dayEnd: 1560,
  msPerMinute: 800,
  sleepFrom: 1200, // 20:00부터 잠자리에 들 수 있어요
};

export const BANDS = [
  { id: 'dawn', name: '새벽', start: 360, end: 540, label: '오전 06:00', overlay: '#8fa7d9', alpha: 0.20 },
  { id: 'morning', name: '아침', start: 540, end: 720, label: '오전 09:00', overlay: '#ffe9b8', alpha: 0.08 },
  { id: 'day', name: '낮', start: 720, end: 1020, label: '낮 12:00', overlay: '#fff6d8', alpha: 0.04 },
  { id: 'evening', name: '저녁', start: 1020, end: 1200, label: '저녁 17:00', overlay: '#f2a86b', alpha: 0.20 },
  { id: 'night', name: '밤', start: 1200, end: 1440, label: '밤 20:00', overlay: '#3d4a7a', alpha: 0.38 },
  { id: 'lateNight', name: '늦은 밤', start: 1440, end: 1560, label: '밤 00:00', overlay: '#1e2a55', alpha: 0.50 },
];

export function bandOf(minute) {
  const m = ((Number(minute) || 0) % 1440 + 1440) % 1440;
  const abs = m < 360 ? m + 1440 : m;
  for (const b of BANDS) if (abs >= b.start && abs < b.end) return b;
  return BANDS[3];
}

export function clockLabel(minute) {
  const abs = ((Number(minute) || 0) % 1440 + 1440) % 1440;
  let h = Math.floor(abs / 60);
  const mi = Math.floor(abs % 60);
  const ampm = h < 12 ? '오전' : h < 24 ? '오후' : '오전';
  let hh = h % 12;
  if (hh === 0) hh = 12;
  return `${ampm} ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

// 가구 도감: 가격, 설명, 설치 크기(px)
export const FURNITURE = {
  'f-bed': { name: '포근한 침대', price: 220, w: 76, h: 96, solid: true, desc: '패치워크 이불이 포근한 나무 침대' },
  'f-sofa': { name: '연둣빛 소파', price: 260, w: 96, h: 48, solid: true, desc: '두 사람이 나란히 앉기 좋은 소파' },
  'f-table': { name: '둥근 원목 테이블', price: 180, w: 68, h: 68, solid: true, desc: '꽃 한 송이 올려두면 딱 좋은 식탁' },
  'f-shelf': { name: '책장', price: 240, w: 58, h: 30, solid: true, desc: '책과 화분이 가지런한 나무 책장' },
  'f-plant': { name: '화분', price: 60, w: 40, h: 40, solid: true, desc: '잎이 싱그러운 고사리 화분' },
  'f-rug': { name: '둥근 러그', price: 90, w: 104, h: 70, solid: false, desc: '복숭아빛 꽃 테두리 러그' },
  'f-lamp': { name: '스탠드 조명', price: 120, w: 34, h: 34, solid: true, desc: '불을 켜면 방이 노랗게 물드는 조명' },
  'f-guitar': { name: '어쿠스틱 기타', price: 300, w: 34, h: 46, solid: true, desc: '보리가 만든 나무 기타' },
  'f-teatable': { name: '다과 테이블', price: 160, w: 62, h: 42, solid: true, desc: '케이크와 홍차가 준비된 낮은 상' },
  'f-clock': { name: '벽시계', price: 110, w: 38, h: 12, solid: false, desc: '꽃무늬가 새겨진 둥근 시계' },
  'f-chair': { name: '원목 의자', price: 70, w: 34, h: 34, solid: true, desc: '앉으면 삐걱, 정겨운 소리가 나는 의자' },
  'f-dresser': { name: '서랍장', price: 200, w: 58, h: 36, solid: true, desc: '작은 소품을 넣어두기 좋은 서랍장' },
};

// 채집물: 이름·판매가·설명·등장 시간대
export const COLLECT = {
  'i-flower': { name: '들꽃', sell: 12, zone: 'village', bands: ['dawn', 'morning', 'day'], desc: '길가에 아무렇게나 피어난 작은 꽃. 꺾어도 금방 다시 핀다.' },
  'i-berry': { name: '들딸기', sell: 10, zone: 'village', bands: ['morning', 'day'], desc: '덤불 밑에 몰래 숨은 빨간 열매. 손끝이 새빨개진다.' },
  'i-shell': { name: '조개껍데기', sell: 15, zone: 'shore', bands: ['dawn', 'day', 'evening'], desc: '물가에 밀려온 소라. 귀에 대면 물소리가 난다.' },
  'i-mushroom': { name: '버섯', sell: 18, zone: 'forest', bands: ['dawn', 'evening', 'night'], desc: '나무 그늘에 동그랗게 앉은 갈색 버섯. 냄새가 좋다.' },
  'i-butterfly': { name: '나비', sell: 25, zone: 'village', bands: ['day'], desc: '꽃밭을 어정쩡하게 오가는 노란 나비. 잡았다 놓아주면 더 예쁘다.' },
  'i-firefly': { name: '반딧불', sell: 30, zone: 'forest', bands: ['night', 'lateNight'], desc: '밤 풀숲에서 천천히 깜빡이는 작은 빛. 오래 보면 눈이 편안해진다.' },
  'i-seaglass': { name: '물유리', sell: 22, zone: 'shore', bands: ['day', 'evening'], desc: '물에 오래 닳아 둥글어진 유리 조각. 햇빛에 비추면 초록빛이 돈다.' },
  'i-herb': { name: '봄나물', sell: 14, zone: 'forest', bands: ['dawn', 'morning'], desc: '이슬을 머금은 연한 초록 잎. 차로 우려도 좋다.' },
  'i-acorn': { name: '도토리', sell: 12, zone: 'forest', bands: ['morning', 'day'], desc: '모자를 쓴 작은 도토리. 주머니에 넣으면 달그락거린다.' },
  'i-maple': { name: '단풍잎', sell: 16, zone: 'forest', bands: ['day', 'evening'], desc: '손바닥만 한 붉은 잎. 책 사이에 끼워 두면 오래 남는다.' },
  'i-star': { name: '별조각', sell: 40, zone: 'hill', bands: ['lateNight'], desc: '유성우가 지나간 밤, 풀밭에 떨어진 작은 빛. 아직 미지근하다.' },
};

// 작물: 씨앗 가격·수확 판매가·자라는 날
export const CROPS = {
  'c-turnip': { name: '순무', seed: 20, sell: 38, growDays: 3, desc: '동그랗고 단단한 봄 순무. 잎까지 국에 넣는다.' },
  'c-strawberry': { name: '딸기', seed: 40, sell: 28, growDays: 4, desc: '한 번 심으면 계속 열리는 작은 딸기. 모모가 좋아한다.' },
  'c-potato': { name: '감자', seed: 30, sell: 45, growDays: 4, desc: '땅속에서 묵묵히 자란 감자. 구우면 달다.' },
  'c-sunflower': { name: '해바라기', seed: 35, sell: 42, growDays: 5, desc: '고개를 들어 하루 종일 해를 따라가는 꽃.' },
  'c-pumpkin': { name: '호박', seed: 55, sell: 95, growDays: 5, desc: '가을 텃밭의 왕. 하나만 심어도 풍성해 보인다.' },
  'c-corn': { name: '옥수수', seed: 45, sell: 40, growDays: 4, desc: '키가 큰 줄기에 매달린 노란 알갱이.' },
};

export const SEED_ITEMS = Object.fromEntries(
  Object.entries(CROPS).map(([id, c]) => [
    'seed-' + id,
    { name: c.name + ' 씨앗', crop: id, price: c.seed, desc: c.desc },
  ])
);

export const FARM = {
  cols: 3,
  rows: 2,
  tile: 46,
  plots: [
    { slot: 0, x: 250, y: 730 },
    { slot: 1, x: 1462, y: 730 },
  ],
};

// 내 집 잠자리 (방 안 좌표). 가구를 놓지 않아도 늘 있는 침대입니다.
export const SLEEP_SPOT = { x: 214, y: 96 };

// 기존 마을 채집 자리 — 1단계와 같은 자리·같은 것 (저장 호환)
export const SPOTS = [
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

// 바깥 구역의 채집 후보 자리 — 하루마다 네 곳씩 새로 골라 피어납니다.
export const ZONE_SPOTS = {
  forest: {
    name: '서쪽 숲길',
    points: [
      [120, 320], [230, 420], [90, 520], [300, 560], [170, 700],
      [250, 860], [110, 980], [310, 1050], [200, 1180],
    ],
    pool: ['i-mushroom', 'i-herb', 'i-acorn', 'i-maple', 'i-berry', 'i-firefly'],
  },
  shore: {
    name: '남쪽 물가',
    points: [
      [300, 1362], [620, 1372], [1100, 1364], [1520, 1372], [1900, 1366],
      [2180, 1362], [350, 1782], [900, 1774], [1420, 1780], [2060, 1782],
    ],
    pool: ['i-shell', 'i-seaglass', 'i-firefly', 'i-star', 'i-shell'],
  },
  hill: {
    name: '동쪽 꽃언덕',
    points: [
      [1900, 560], [2010, 700], [1950, 900], [2110, 800], [2200, 620],
      [2310, 760], [2250, 980], [2380, 880], [2050, 1080], [2400, 600],
    ],
    pool: ['i-flower', 'i-butterfly', 'i-herb', 'i-firefly', 'i-star'],
  },
};

export const VILLAGERS = {
  dari: {
    name: '달이',
    role: '정원지기',
    x: 590, y: 800,
    likes: ['i-flower', 'i-mushroom', 'c-sunflower', 'i-herb', 'p-egg'],
    dislikes: ['i-shell'],
    rewards: {
      2: { coins: 120, text: '꽃을 좀 팔았는데, 혼자 쓰기 아까워서요. 받아 주세요.' },
      3: { item: 'f-plant', text: '새로 싹을 틔운 화분이에요. 창가에 두고 키워 주실래요?' },
      4: { coins: 200, text: '씨앗값으로 받은 건데, 나눠서 쓰자고요.' },
      5: { items: ['f-rug', 'f-lamp'], text: '제가 가장 좋아하는 것들이에요. 당신 집에 놓아 주세요.' },
    },
  },
  momo: {
    name: '모모',
    role: '찻집 주인',
    x: 1120, y: 600,
    likes: ['i-berry', 'i-shell', 'c-strawberry', 'i-seaglass', 'p-golden-egg'],
    dislikes: ['i-mushroom'],
    rewards: {
      2: { coins: 120, text: '…티백 값이에요. 딱히 고마워서 주는 건 아니고요.' },
      3: { item: 'f-teatable', text: '손님한테 쓰던 상인데… 새걸로 바꿨어요. 가져가요.' },
      4: { coins: 200, text: '이번 달 장부가 좀 남아서요. 필요하면 쓰세요.' },
      5: { items: ['f-dresser', 'f-clock'], text: '당신 집에 어울릴 것 같아서요. 아, 딱 한 번만 하는 말이에요.' },
    },
  },
  bori: {
    name: '보리',
    role: '목수',
    x: 1300, y: 800,
    likes: ['i-mushroom', 'i-berry', 'c-potato', 'c-corn', 'i-acorn', 'p-egg'],
    dislikes: ['i-butterfly'],
    rewards: {
      2: { coins: 150, text: '목재값으로 받은 건데, 나눠 쓰자고. ㅎㅎ' },
      3: { item: 'f-chair', text: '연습 삼아 만든 의자야. 앉아 봐, 삐걱거려도 튼튼해.' },
      4: { item: 'f-guitar', text: '이 기타, 나한테는 과분해서. 네가 쳐 줘.' },
      5: { coins: 300, text: '장작 팔아서 모은 돈이야. 마을에 써 줘.' },
    },
  },
};

export const EXPAND_COST = 600;
export const START_COINS = 350;
export const MAX_POINTS = 100; // 하트 5단계
export const POINTS_PER_HEART = 20;
export const GIFTS_PER_DAY = 3;

export function heartsOf(points) {
  return Math.max(1, Math.min(5, Math.floor(points / POINTS_PER_HEART) + 1));
}

export function levelOf(points) {
  return heartsOf(points);
}

// 집 배치: 슬롯 0 = 파란 지붕, 슬롯 1 = 주황 지붕
export const HOUSE_SPOTS = [
  { roof: 'blue', x: 450, y: 470, doorX: 450, doorY: 560 },
  { roof: 'orange', x: 1350, y: 470, doorX: 1350, doorY: 560 },
];

export const ROOM = {
  1: { cols: 6, rows: 6 },
  2: { cols: 9, rows: 9 },
};
export const TILE = 48;
export const LOFT_ROWS = 3;

export function roomSize(tier) {
  const r = ROOM[tier] || ROOM[1];
  return { w: r.cols * TILE, h: r.rows * TILE, cols: r.cols, rows: r.rows };
}

// ── 하루 채집 자리 만들기 (마을 + 날짜로 정해지므로 서버·클라이언트가 같은 결과) ──
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailySpawns(village, day) {
  const out = SPOTS.map((s) => ({
    id: s.id, item: s.item, x: s.x, y: s.y,
    zone: COLLECT[s.item] ? COLLECT[s.item].zone : 'village',
    bands: (COLLECT[s.item] && COLLECT[s.item].bands) || ['dawn', 'morning', 'day', 'evening', 'night', 'lateNight'],
    base: true,
  }));
  for (const [zone, def] of Object.entries(ZONE_SPOTS)) {
    const r = rng(hashStr(`${village}:${day}:${zone}`));
    const picked = [];
    const pool = def.points.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const count = 4;
    for (let i = 0; i < count && i < pool.length; i++) {
      const item = def.pool[Math.floor(r() * def.pool.length)];
      picked.push({
        id: `${zone}-${i + 1}`,
        item,
        x: pool[i][0],
        y: pool[i][1],
        zone,
        bands: (COLLECT[item] && COLLECT[item].bands) || ['day'],
      });
    }
    out.push(...picked);
  }
  return out;
}

export function seasonLabel(day) {
  const n = Math.max(1, Number(day) || 1);
  const idx = Math.floor(((n - 1) % (DAYS_PER_SEASON * 4)) / DAYS_PER_SEASON);
  return SEASONS[idx];
}

// 상점 오늘의 진열: 마을 + 날짜로 정해지는 가구 2 + 씨앗 2
export function rollShop(village, day) {
  const r = rng(hashStr(`shop:${village}:${day}`));
  const furnKeys = Object.keys(FURNITURE);
  const seedKeys = Object.keys(SEED_ITEMS);
  const pick = (arr, n) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, n);
  };
  const fs = pick(furnKeys, 2);
  const ss = pick(seedKeys, 2);
  const slots = [
    ...fs.map((k) => ({ kind: 'furniture', item: k, price: FURNITURE[k].price, stock: 1 })),
    ...ss.map((k) => ({ kind: 'seed', item: k, price: SEED_ITEMS[k].price, stock: 5 })),
  ];
  const hot = Math.floor(r() * slots.length);
  slots[hot].hot = true;
  return { day, slots, hot };
}

export function publicConfig() {
  return {
    world: WORLD,
    spots: SPOTS,
    zoneSpots: ZONE_SPOTS,
    bands: BANDS,
    clock: CLOCK,
    villagers: Object.fromEntries(
      Object.entries(VILLAGERS).map(([k, v]) => [k, { name: v.name, role: v.role, x: v.x, y: v.y }])
    ),
    furniture: FURNITURE,
    collect: COLLECT,
    crops: CROPS,
    seeds: SEED_ITEMS,
    farm: FARM,
    sleep: SLEEP_SPOT,
    expandCost: EXPAND_COST,
    tile: TILE,
    loftRows: LOFT_ROWS,
  };
}
