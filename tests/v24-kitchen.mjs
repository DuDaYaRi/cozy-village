// Run against tests/local-server.mjs with a fresh local village.
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://127.0.0.1:8787';
const post = async (path,body) => (await fetch(base+path,{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
})).json();
const cfg = (await (await fetch(base+'/api/config')).json()).config;
assert.equal(Object.keys(cfg.recipes).length,16);
const a = await post('/api/village/create',{name:'가람',character:'boy'});
const b = await post('/api/village/join',{name:'다솜',character:'girl',code:a.code});
assert.ok(a.ok && b.ok);
const act = (type,payload,who=a) => post('/api/action',{
  v:a.code,p:who.playerId,t:who.token,type,payload
});
const grant = (item,qty=1,who=a)=>act('grant',{item,qty},who);
const cook = (item,who=a)=>act('cook',{item,qty:99,needs:{}},who);
for (const item of ['__proto__','wood','constructor',null,['turnipSoup']]) {
  assert.equal((await cook(item)).error,'unknown_recipe');
}
await grant('potato');
assert.equal((await cook('potatoCake')).error,'locked_recipe');
await grant('fish2');
await act('sethall',{stage:1});
assert.equal((await cook('riverSoup')).error,'no_item');
const before = (await grant('turnip')).state;
assert.equal(before.inventory.fish2,1);
assert.equal(before.inventory.potato,1);
assert.ok(!before.life.collection.riverSoup);
assert.equal((await cook('riverSoup',b)).error,'no_item');
const race = await Promise.all(Array.from({length:12},()=>cook('riverSoup')));
assert.equal(race.filter(r=>r.ok).length,1);
const state = (await act('grant',{setStamina:10})).state;
assert.equal(state.inventory.riverSoup,1);
assert.equal(state.life.collection.riverSoup.count,1);
for (const id of ['fish2','turnip']) assert.equal(state.inventory[id]??0,0);
const eaten = await act('eat',{item:'riverSoup'});
assert.equal(eaten.state.me.stamina,88);
assert.equal((await act('eat',{item:'riverSoup'})).error,'no_item');
await act('sethall',{stage:5});
for(const [item,r] of Object.entries(cfg.recipes)) {
  assert.ok(!Object.hasOwn(r.needs,item));
  assert.ok(!cfg.shopStock.includes(item));
  let old;
  for(const [id,n] of Object.entries(r.needs)) old=(await grant(id,n)).state;
  const result=await cook(item);
  assert.equal(result.cooked,item);
  const s=result.state;
  assert.equal(s.inventory[item],(old.inventory[item]||0)+1);
  for(const [id,n] of Object.entries(r.needs)) assert.equal(s.inventory[id]??0,old.inventory[id]-n);
  assert.equal(s.life.collection[item].count,item==='riverSoup'?2:1);
  assert.equal(s.life.collection[item].first,1);
}
const gift=await act('gift',{npc:'dal',item:'shortcake'});
assert.equal(gift.gift.taste,'loved');
const ship=await act('ship',{item:'feast',qty:1});
assert.ok(ship.ok);
assert.equal(ship.state.inventory.feast??0,0);
await Promise.all([grant('turnip'),grant('turnip',1,b)]);
const pair=await Promise.all([cook('turnipSoup'),cook('turnipSoup',b)]);
assert.deepEqual(pair.map(r=>r.state.inventory.turnipSoup),[2,1]);
console.log('Kitchen OK: 16 dishes, inventory, journal, stage, eat, gift, ship, 12-way race, two players');