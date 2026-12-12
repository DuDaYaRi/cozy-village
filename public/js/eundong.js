// 김은동 — 발 위치 기준 16px 타일. 농장 안에서만 로컬로 산책한다.
const home = {x:168,y:152};
export function puppy() {
  return {...home, route:[], mode:'sit', wait:1.3, time:0, phase:0, facing:1, trips:0};
}
export const dog = puppy();
export function stepDog(d,dt,player,path,clear,random=Math.random) {
  d.time+=dt;
  if (!clear(d.x,d.y)) Object.assign(d,puppy());
  if ((d.wait-=dt)>0) return;
  if (!d.route.length) {
    const greet = d.trips%3===2;
    const center = greet ? player : home;
    const radius = greet ? 3 : 9;
    for(let i=0;i<6;i++){
      const x=Math.floor(center.x/16+random()*2*radius-radius);
      const y=Math.floor(center.y/16+random()*radius*1.5-radius/2);
      if(!clear(x*16+8,y*16+8)) continue;
      const route=path(Math.floor(d.x/16),Math.floor(d.y/16),x,y);
      if (!route?.length) continue;
      d.route=route;
      d.mode=d.trips++%2===0 || greet?'run':'walk';
      break;
    }
    if (!d.route.length) { d.wait=0.8; d.trips++; return; }
  }
  const next=d.route[0], dx=next.gx*16+8-d.x, dy=next.gy*16+8-d.y;
  const length=Math.hypot(dx,dy), step=Math.min(length,dt*(d.mode==='run'?71:28));
  const x=d.x+dx*step/(length||1), y=d.y+dy*step/(length||1);
  if(clear(x,y)) {
    if(Math.abs(dx)>0.1)d.facing=Math.sign(dx);
    d.x=x; d.y=y; d.phase+=step*0.38;
    if(step===length)d.route.shift();
  } else d.route=[];
  if(!d.route.length){
    d.wait=1.4+random()*2.2;
    d.mode=d.trips%2?'sniff':'sit';
  }
}

// Hand-pixelled fur, dropped ears, white blaze and striped jersey.
const ink = {k:'#49312b',b:'#896044',t:'#c89464',h:'#e6bb88',c:'#f5ddb6',
  w:'#fff6dd',s:'#d6c4ad',e:'#201c25',p:'#f4878d',n:'#27354a',r:'#b93944',a:'#83c4df',y:'#eca940'};
const face=[
'       b  bbb      ',
'     bbcbbwcbb     ',
'   bbhcwccwwchbb   ',
' bbtchcwwwwwchctbb ',
'btthhhcwwwwwchhhttb',
'kttbhhcwwwwwchhbttk',
' ktbhbbhcwchbbhbtk ',
' kbchewecwcewehcbk ',
'  bcheeeccceeehcb  ',
'  bcwckcwwwckcwcb  ',
'  bcwwwkekkwwwccb  ',
'   bwwwkeekwwwcb   ',
'   bscwweewwcwsb   ',
'    bwckppkcwwb    ',
'     bswppwwsb     ',
'       bbbbb       '];
const coat=[
' bwwwwwwwwwwwwb ',
'bwwwnwrwawnywwwb',
'bwwwnwrwawnywwwb',
'bswwnwrwawnywwwb',
'bswwnwrwawnywwwb',
'bsswnwrwawnywwwb',
' bswnwrwawnbyyyb',
'  bsnwrwawnbyyyb',
'   bbbbbbbbbbbb '];
const chest=[' bwwwwwwwb ','bnwwwwwwwnb','bwnnnnnnnwb','bwwwwwwwwwb','brrrrrrrrrb','bwwwwwwwwwb','baaaaaaaaab','byywwwwwyyb','byynnnnnyyb',' bbwwwwwbb ','   bbbbb   '];
export function drawDog(ctx,d,near=false) {
  const sit=d.mode==='sit', sniff=d.mode==='sniff', run=d.mode==='run';
  const gait=sit||sniff?0:Math.sin(d.phase);
  const lift=Math.round(Math.abs(gait)*(run?3:1));
  ctx.save();
  ctx.translate(Math.round(d.x),Math.round(d.y));
  ctx.scale(sit?1:d.facing,1);
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=ink[c];ctx.fillRect(x,y,w,h);};
  function sprite(rows,x,y){
    rows.forEach((row,i)=>{
      for(let j=0;j<row.length;){
        let end=j+1;
        while(row[end]===row[j])end++;
        if(ink[row[j]])rect(x+j,y+i,end-j,1,row[j]);
        j=end;
      }
    });
  }
  const wag=Math.round(Math.sin(d.time*(near?17:9))*2);
  sprite([' bbb ','bwwwb','bwwsb',' bwsb','  bsb','  bwsb','   bsb','    bb'],sit?-9:-13,-14+wag-lift);
  for(let i=0;i<4;i++){
    const offset=(i===0||i===3?1:-1)*gait;
    const x=(sit?[-6,2,-5,1]:[-8,1,-6,3])[i]+Math.round(offset*(run?3:1));
    const y=-7-lift+Math.round(Math.min(0,offset)*2);
    rect(x,y,4,7,'b');rect(x+1,y,2,6,i<2?'s':'w');rect(x+1,y+5,3,1,'w');
  }
  sprite(sit?chest:coat,sit?-5:-9,(sit?-14:-13)-lift);
  const hy=(sit?-25:sniff?-17:-23)-lift+(sniff?Math.round(Math.sin(d.time*8)):0);
  const hx=sit?-9:sniff?0:-2;
  sprite(face,hx,hy);
  if(d.time%3.6<0.15) for(const x of [5,11]){
    rect(hx+x,hy+7,3,2,'c');rect(hx+x,hy+8,3,1,'e');
  }
  ctx.restore();
  if(near){
    ctx.save();ctx.font='bold 7px sans-serif';ctx.textAlign='center';
    ctx.fillStyle='#533c30';ctx.fillRect(Math.round(d.x)-17,Math.round(d.y)-39,34,10);
    ctx.fillStyle='#fff6df';ctx.fillText('김은동 ♥',Math.round(d.x),Math.round(d.y)-31);ctx.restore();
  }
}
