// 포근한 마을 v5 — 내 농장(마당) 공용 설정
// 서버(Worker·DO)와 클라이언트가 같은 좌표·가격·규칙을 씁니다.

// 내 농장은 마을과 별개의 넓은 부지입니다. 집·밭·문이 늘 같은 자리에 있어
// 친구가 놀러 와도 어디가 어딘지 금방 익숙해집니다.
export const FARM_WORLD = { w: 1280, h: 1120 };

export const FARM_SPOTS = {
  house: { x: 300, y: 470 },      // 내 집 외관 (발밑 기준)
  gate: { x: 640, y: 1078 },      // 마을로 나가는 문
  field: { x: 560, y: 640 },      // 경작지 왼쪽 위
};

export const FARM_GRID = { cols: 7, rows: 4, tile: 48 };

// 마당 경작지는 8×5 = 40칸. 원하는 칸만 골라 갈아서 밭으로 만들 수 있습니다.
export const FARM_TILES = FARM_GRID.cols * FARM_GRID.rows;

// 짓는 건물 — 상점 '농장' 탭에서 사서 마당에 세웁니다.
export const FARM_BUILDINGS = {
  'b-coop': {
    name: '아기 닭장', price: 450, w: 132, h: 122, animalCap: 3,
    desc: '닭 세 마리까지 기를 수 있는 목조 닭장. 병아리를 입양하려면 먼저 지어야 해요.',
  },
  'b-shed': {
    name: '나무 창고', price: 320, w: 116, h: 122,
    desc: '곡식과 농기구를 넣어 두는 작은 목조 창고. 마당이 한결 농장다워져요.',
  },
};

// 마당 꾸미기 소품 — 울타리·벤치·등불·화단 같은 야외 소품
export const FARM_PROPS = {
  'o-fence': { name: '나무 울타리', price: 40, w: 116, h: 54, solid: true, img: 'g-fence', desc: '낮은 나무 울타리 한 칸. 밭 둘레를 두르면 예뻐요.' },
  'o-bench': { name: '나무 벤치', price: 120, w: 124, h: 60, solid: true, desc: '해 질 때 앉아 쉬기 좋은 나무 벤치.' },
  'o-lamp': { name: '정원 등불', price: 140, w: 40, h: 104, solid: true, glow: true, desc: '저녁이면 은은하게 불이 켜지는 정원 등불.' },
  'o-planter': { name: '꽃 화단', price: 90, w: 116, h: 76, solid: true, desc: '분홍·흰 꽃이 가득한 나무 화단.' },
  'o-hay': { name: '건초 더미', price: 60, w: 96, h: 84, solid: true, desc: '닭들이 좋아하는 둥근 건초 더미.' },
  'o-trough': { name: '먹이 통', price: 70, w: 116, h: 62, solid: true, desc: '곡식을 담아 두는 나무 먹이 통.' },
};

// 기르는 동물 — 닭은 닭장 주변을 아장아장 걸어 다닙니다.
export const FARM_ANIMALS = {
  hen: {
    name: '암탉', price: 150, kind: 'hen', egg: 'p-egg', golden: 'p-golden-egg',
    desc: '마당을 거니는 얌전한 암탉. 쓰다듬고 밥을 주면 다음 날 아침 달걀을 낳아요.',
  },
};

export const ANIMAL_NAMES = ['콩이', '조이', '참깨', '두부', '밤톨', '솜이'];

// 농장에서만 쓰는 물건 (가방·상점·판매 공용)
export const FARM_ITEMS = {
  'feed': { name: '닭 모이', price: 8, sell: 2, desc: '닭이 좋아하는 곡식 한 봉지. 하루에 한 번 먹이면 달걀을 잘 낳아요.' },
  'p-egg': { name: '달걀', sell: 45, desc: '아침에 갓 낳은 따뜻한 달걀. 상점에 팔거나 주민에게 선물할 수 있어요.' },
  'p-golden-egg': { name: '황금 달걀', sell: 160, desc: '마음이 깊어진 닭이 낳았다는 노란 달걀. 빛을 받으면 반짝여요.' },
};

export const FARM_TOOLS = ['hand', 'hoe', 'water', 'seed'];

export function farmTileRect(gx, gy) {
  return {
    x: FARM_SPOTS.field.x + gx * FARM_GRID.tile,
    y: FARM_SPOTS.field.y + gy * FARM_GRID.tile,
    w: FARM_GRID.tile,
    h: FARM_GRID.tile,
  };
}

export function farmTileAt(x, y) {
  const gx = Math.floor((x - FARM_SPOTS.field.x) / FARM_GRID.tile);
  const gy = Math.floor((y - FARM_SPOTS.field.y) / FARM_GRID.tile);
  if (gx < 0 || gy < 0 || gx >= FARM_GRID.cols || gy >= FARM_GRID.rows) return null;
  return { gx, gy };
}

export function animalHearts(points) {
  return Math.max(1, Math.min(5, Math.floor((Number(points) || 0) / 20) + 1));
}

// 황금 달걀은 마음이 4단계 이상인 닭이 가끔 낳습니다.
export function goldenEggChance(hearts) {
  if (hearts >= 5) return 0.45;
  if (hearts >= 4) return 0.25;
  return 0;
}

export function publicFarmConfig() {
  return {
    world: FARM_WORLD,
    spots: FARM_SPOTS,
    grid: FARM_GRID,
    buildings: FARM_BUILDINGS,
    props: FARM_PROPS,
    animals: FARM_ANIMALS,
    items: FARM_ITEMS,
    tools: FARM_TOOLS,
  };
}
