// 출하가는 원재료 합계보다 조금 높게, 절임통의 장기 수익보다 낮게 설정.
export const RECIPES = {
  mayo: { name:'마요네즈', dish:'🫙', stage:0, needs:{egg:2}, stamina:42, price:56 },
  butter: { name:'버터', dish:'🧈', stage:1, needs:{milk:1}, stamina:48, price:72 },
  cheese: { name:'치즈', dish:'🧀', stage:1, needs:{milk:2}, stamina:85, price:148 },
  omelet: { name:'감자 오믈렛', dish:'🍳', stage:1, needs:{egg:2,potato:1,butter:1}, stamina:110, price:217 },
  pudding: { name:'딸기 푸딩', dish:'🍮', stage:2, needs:{egg:1,milk:1,strawberry:1}, stamina:115, price:220 },
  sandwich: { name:'목장 샌드위치', dish:'🥪', stage:3, needs:{mayo:1,cheese:1,bread:1}, stamina:120, price:295 },
  berryToast: { name:'산딸기 토스트', dish:'🍞', stage:0, needs:{berry:2,bread:1}, stamina:65, price:62 },
  grilledFish: { name:'송사리 꼬치', dish:'🍢', stage:0, needs:{fish1:2}, stamina:55, price:68 },
  turnipSoup: { name:'순무 수프', dish:'🍲', stage:0, needs:{turnip:1}, stamina:42, price:47 },
  potatoCake: { name:'감자전', dish:'🥞', stage:1, needs:{potato:1}, stamina:65, price:78 },
  riverSoup: { name:'붕어 무국', dish:'🥣', stage:1, needs:{fish2:1,turnip:1}, stamina:78, price:96 },
  berryJuice: { name:'두 가지 딸기 주스', dish:'🍹', stage:2, needs:{strawberry:1,berry:2}, stamina:90, price:134 },
  cornSoup: { name:'옥수수 감자죽', dish:'🥣', stage:2, needs:{corn:1,potato:1}, stamina:105, price:242 },
  picnic: { name:'강가 소풍 도시락', dish:'🍱', stage:3, needs:{fish3:1,potato:1,bread:1}, stamina:115, price:198 },
  shortcake: { name:'딸기 케이크', dish:'🍰', stage:3, needs:{strawberry:2,bread:1}, stamina:120, price:285 },
  feast: { name:'축제 한 상', dish:'🍽️', stage:5, needs:{corn:1,fish3:2,turnip:1,strawberry:1}, stamina:120, price:480 },
};

// D1 batch 안에서 도감·완성품은 같은 조건으로 기록하고 마지막에 재료를 한 번에 차감.
// 완성품은 자기 레시피의 재료가 될 수 없다. 재료 목록은 차감 전에 확정한다.
export async function cook(db, player, village, item) {
  if (typeof item !== 'string' || !Object.hasOwn(RECIPES,item)) return 'unknown_recipe';
  const { stage, needs } = RECIPES[item];
  const meta = await db.prepare('SELECT hall_stage FROM village_meta WHERE village=?').bind(village).first();
  if ((meta?.hall_stage ?? 0) < stage) return 'locked_recipe';
  const parts = Object.entries(needs);
  const gate = parts.map(() =>
    'EXISTS (SELECT 1 FROM inventory WHERE player=? AND item=? AND qty>=?)'
  ).join(' AND ');
  const args = parts.flatMap(([id,qty]) => [player,id,qty]);
  const cases = parts.map(()=>'WHEN ? THEN ?').join(' ');
  const marks = parts.map(()=>'?').join(',');
  const [entry] = await db.batch([
    db.prepare(`INSERT INTO collection(player,item,first_day,count)
      SELECT ?,?,day,1 FROM villages WHERE code=? AND ${gate}
      ON CONFLICT(player,item) DO UPDATE SET count=count+1`).bind(player,item,village,...args),
    db.prepare(`INSERT INTO inventory(player,item,qty) SELECT ?,?,1 WHERE ${gate}
      ON CONFLICT(player,item) DO UPDATE SET qty=qty+1`).bind(player,item,...args),
    db.prepare(`UPDATE inventory SET qty=qty-CASE item ${cases} ELSE 0 END
      WHERE player=? AND item IN (SELECT item FROM inventory WHERE player=?
        AND item IN (${marks}) AND ${gate})`)
      .bind(...parts.flat(),player,player,...Object.keys(needs),...args),
  ]);
  return entry.meta.changes ? null : 'no_item';
}