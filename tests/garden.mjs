import assert from 'node:assert/strict';
import { puzzle, watered, rotate } from '../public/js/garden.js';
for(let day=1;day<=1120;day++) for(const n of [3,4,5]){
  const {tiles,goal}=puzzle(day,n);
  assert.deepEqual(tiles,puzzle(day,n).tiles);
  assert.ok(watered(tiles,n).size<n*n);
  assert.equal(watered(goal,n).size,n*n);
  tiles.forEach((m,i)=>{
    const r=rotate(m);
    assert.ok([m,r,rotate(r),rotate(rotate(r))].includes(goal[i]));
  });
}
assert.equal(watered([2,2,1,1],2).size,1);
assert.equal(watered([4,4,2,1],2).size,1);
console.log('3360 puzzles passed');
