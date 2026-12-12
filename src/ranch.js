export const STOCK = {
  hen:{gx:37,gy:5,name:'닭',symbol:'🐔',build:120,buy:90,feed:6,product:'egg'},
  cow:{gx:41,gy:5,name:'젖소',symbol:'🐄',build:450,buy:360,feed:15,product:'milk',requires:'hen'},
  sheep:{gx:45,gy:5,name:'양',symbol:'🐑',build:800,buy:600,feed:20,product:'wool',requires:'cow'},
};
export const PRODUCTS = {
  egg:{name:'달걀',dish:'🥚',price:24},
  milk:{name:'우유',dish:'🥛',price:64,stamina:45},
  wool:{name:'양털',dish:'🧶',price:102},
};
export async function ranchState(db,village) {
  try {
    const rows=await db.prepare('SELECT kind,owned,affection,fed,collected FROM ranch WHERE village=?').bind(village).all();
    return Object.fromEntries(rows.results.map(r=>[r.kind,r]));
  } catch(err) {
    if (/no such table: (?:main\.)?ranch/i.test(String(err))) {
      // A Workers Git deployment can precede Wrangler's additive migration 0011.
      await db.prepare(`CREATE TABLE IF NOT EXISTS ranch (
  village TEXT NOT NULL REFERENCES villages(code) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('hen','cow','sheep')),
  owned INTEGER NOT NULL DEFAULT 0,
  affection INTEGER NOT NULL DEFAULT 0,
  fed INTEGER NOT NULL DEFAULT 0,
  collected INTEGER NOT NULL DEFAULT 0,
  stamp TEXT NOT NULL,
  PRIMARY KEY(village,kind)
)`).run();
      return {};
    }
    throw err;
  }
}

// A unique stamp links the winning conditional mutation to its debit or reward.
// Both statements are in one D1 transaction. Clients cannot set cost, day or yield.
export async function tend(db,me,{kind,op}) {
  if(typeof kind!=='string'||!Object.hasOwn(STOCK,kind)) return false;
  const spec=STOCK[kind], v=me.village, token=crypto.randomUUID();
  const day='(SELECT day FROM villages WHERE code=?)';
  const enough='EXISTS(SELECT 1 FROM players WHERE id=? AND coins>=?)';
  let change, cost=0;
  if(op==='build'){
    cost=spec.build;
    change=db.prepare(`INSERT OR IGNORE INTO ranch(village,kind,stamp)
      SELECT ?,?,? WHERE ${enough} AND
      (?='' OR EXISTS(SELECT 1 FROM ranch WHERE village=? AND kind=? AND owned=1))`)
      .bind(v,kind,token,me.id,cost,spec.requires||'',v,spec.requires||'');
  } else if(op==='buy'){
    cost=spec.buy;
    change=db.prepare(`UPDATE ranch SET owned=1,stamp=? WHERE village=? AND kind=? AND owned=0 AND ${enough}`)
      .bind(token,v,kind,me.id,cost);
  } else if(op==='feed'){
    cost=spec.feed;
    change=db.prepare(`UPDATE ranch SET fed=${day},affection=MIN(5,affection+1),stamp=?
      WHERE village=? AND kind=? AND owned=1 AND fed=collected AND fed<${day} AND ${enough}`)
      .bind(v,token,v,kind,v,me.id,cost);
  } else if(op==='collect'){
    change=db.prepare(`UPDATE ranch SET collected=fed,stamp=?
      WHERE village=? AND kind=? AND owned=1 AND fed>collected AND fed<${day}`)
      .bind(token,v,kind,v);
  } else return false;
  const won='village=? AND kind=? AND stamp=?';
  const transfer=cost
    ? db.prepare(`UPDATE players SET coins=coins-? WHERE id=? AND EXISTS(SELECT 1 FROM ranch WHERE ${won})`)
        .bind(cost,me.id,v,kind,token)
    : db.prepare(`INSERT INTO inventory(player,item,qty)
        SELECT ?,?,CASE WHEN affection>=5 THEN 2 ELSE 1 END FROM ranch WHERE ${won}
        ON CONFLICT(player,item) DO UPDATE SET qty=qty+excluded.qty`)
        .bind(me.id,spec.product,v,kind,token);
  const [result]=await db.batch([change,transfer]);
  return result.meta.changes===1;
}