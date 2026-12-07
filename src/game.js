// 포근한 마을 — 게임 규칙과 세계 설정 (서버·클라이언트 공용 데이터)

export const WORLD = { w: 1800, h: 1300 };

export const VILLAGE_NAME = '포근한 마을';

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

// 채집물: 상점 판매가
export const COLLECT = {
  'i-flower': { name: '들꽃', sell: 12 },
  'i-berry': { name: '들딸기', sell: 10 },
  'i-shell': { name: '조개껍데기', sell: 15 },
  'i-mushroom': { name: '버섯', sell: 18 },
  'i-butterfly': { name: '나비', sell: 25 },
};

// 마을에 피어나는 채집 자리 (30초마다 다시 돕니다)
export const COLLECT_COOLDOWN = 30 * 1000;
export const SPOTS = [
  { id: 's1', item: 'i-flower', x: 470, y: 640 },
  { id: 's2', item: 'i-flower', x: 640, y: 760 },
  { id: 's3', item: 'i-flower', x: 1010, y: 690 },
  { id: 's4', item: 'i-berry', x: 245, y: 300 },
  { id: 's5', item: 'i-berry', x: 700, y: 225 },
  { id: 's6', item: 'i-berry', x: 1585, y: 300 },
  { id: 's7', item: 'i-shell', x: 520, y: 1060 },
  { id: 's8', item: 'i-shell', x: 1270, y: 1060 },
  { id: 's9', item: 'i-mushroom', x: 320, y: 1090 },
  { id: 's10', item: 'i-mushroom', x: 1420, y: 1105 },
  { id: 's11', item: 'i-butterfly', x: 900, y: 760 },
  { id: 's12', item: 'i-butterfly', x: 1240, y: 250 },
];

export const VILLAGERS = {
  dari: {
    name: '달이',
    role: '정원지기',
    x: 590, y: 800,
    likes: ['i-flower', 'i-mushroom'],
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
    likes: ['i-berry', 'i-shell'],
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
    likes: ['i-mushroom', 'i-berry'],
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
export const LOFT_ROWS = 3; // 2단계 다락(위쪽 3줄) — 바닥과 같은 높이로 놓을 수 있습니다

export function roomSize(tier) {
  const r = ROOM[tier] || ROOM[1];
  return { w: r.cols * TILE, h: r.rows * TILE, cols: r.cols, rows: r.rows };
}

export function publicConfig() {
  return {
    world: WORLD,
    spots: SPOTS,
    villagers: Object.fromEntries(
      Object.entries(VILLAGERS).map(([k, v]) => [k, { name: v.name, role: v.role, x: v.x, y: v.y }])
    ),
    furniture: FURNITURE,
    collect: COLLECT,
    expandCost: EXPAND_COST,
    tile: TILE,
    loftRows: LOFT_ROWS,
  };
}
