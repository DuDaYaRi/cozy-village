import assert from 'node:assert/strict';
import fs from 'node:fs';
import {publicConfig,initialObstacles} from '../src/world.js';
import {puppy,stepDog,drawDog} from '../public/js/eundong.js';
const cfg=publicConfig();
const src=fs.readFileSync(new URL('../public/js/map.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/^export /gm,'');
const obs=new Map();
const map=Function('CFG','G','T','OBS','S',src+';buildCollision();return {findPath,canStand};')(cfg,{scene:'farm'},16,obs,{ranch:{hen:{},cow:{},sheep:{}}});
for(const {gx,gy} of Object.values(cfg.stock))assert.ok(!map.canStand(gx*16+8,gy*16+8));
let seed=43;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(let farm=0;farm<6;farm++){
  obs.clear();
  for(const o of initialObstacles('eundong'+farm))obs.set(o.gx+','+o.gy,o.kind);
  const d=puppy(), modes=new Set();
  for(let i=0;i<12000;i++){
    const {x,y}=d;
    stepDog(d,1/30,{x:248,y:152},map.findPath,map.canStand,rnd);
    assert.ok(map.canStand(d.x,d.y));
    assert.ok(Math.hypot(x-d.x,y-d.y)<2.38);
    modes.add(d.mode);
  }
  assert.equal(modes.size,4);
  assert.ok(d.trips>15);
}
console.log('6 farm maps · 72000 frames · four states passed');