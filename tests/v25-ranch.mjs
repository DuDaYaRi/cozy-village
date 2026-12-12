import assert from 'node:assert/strict';
import {ranchHTML} from '../public/js/ranch.js';
const base=process.env.BASE||'http://127.0.0.1:8787';
const post=async(path,body)=>(await fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json();
const cfg=(await (await fetch(base+'/api/config')).json()).config;
const a=await post('/api/village/create',{name:'은동이네',character:'boy'});
const b=await post('/api/village/join',{name:'친구',code:a.code,character:'girl'});
const act=(type,payload={},who=a)=>post('/api/action',{v:a.code,p:who.playerId,t:who.token,type,payload});
const job=(op,kind='hen',who=a)=>act('ranch',{op,kind,cost:0,day:99},who);
const state=async(who=a)=>(await act('grant',{},who)).state;
const race=async(op,kind)=>{
  const results=await Promise.all(Array.from({length:8},(_,i)=>job(op,kind,i%2?a:b)));
  assert.equal(results.filter(r=>r.ok).length,1,op);
};
assert.deepEqual(a.state.ranch,{});
assert.match(ranchHTML(a.state,cfg),/축사 짓기/);
assert.ok(!(await job('build','cow')).ok);
assert.ok(!(await job('buy')).ok);
assert.ok(!(await job('build','__proto__')).ok);
await race('build','hen');
await race('buy','hen');
await race('feed','hen');
assert.ok(!(await job('collect')).ok);
assert.equal((await state()).me.coins+(await state(b)).me.coins,640-120-90-6);
assert.match(ranchHTML(await state(),cfg),/내일 수확/);
assert.ok(!(await job('build','cow')).ok);
await act('grant',{coins:5000});
for(const kind of ['cow','sheep']){
  for(const op of ['build','buy','feed']) assert.ok((await job(op,kind)).ok);
}
for(let day=1;day<=5;day++){
  assert.ok((await act('endday',{day})).ok);
  await race('collect','hen');
  assert.ok(!(await job('collect')).ok);
  if(day<5) assert.ok((await job('feed')).ok);
}
const s=await state(), t=await state(b);
assert.equal((s.inventory.egg||0)+(t.inventory.egg||0),6);
assert.equal(s.ranch.hen.affection,5);
assert.equal((await job('collect','sheep')).state.inventory.wool,1);
assert.equal((await job('collect','cow')).state.inventory.milk,1);
await act('sethall',{stage:1});
assert.equal((await act('cook',{item:'butter'})).state.inventory.butter,1);
console.log('Ranch OK · 2 players · 3 species · 5 days · concurrency, fees, friendship, production, butter');
