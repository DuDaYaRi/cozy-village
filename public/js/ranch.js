// Shared farm management. Never predict payments or harvests on the client.
export function ranchHTML(state,cfg) {
  const rows=Object.entries(cfg.stock).map(([kind,s])=>{
    const pen=state.ranch[kind];
    const product=cfg.items[s.product];
    const waiting=pen && pen.fed>pen.collected;
    const ready=waiting && state.day>pen.fed;
    const op=!pen?'build':!pen.owned?'buy':ready?'collect':'feed';
    const price=op==='collect'?0:s[op];
    const need=s.requires && !state.ranch[s.requires]?.owned;
    const blocked=need || (waiting&&!ready);
    const label=need?cfg.stock[s.requires].name+' 먼저 입양':
      waiting&&!ready?'내일 수확':({build:'축사 짓기',buy:'입양',collect:'수확',feed:'먹이 주기'})[op];
    const amount=pen?.affection>=5?2:1;
    const hearts=pen?.owned?'♥'.repeat(pen.affection)+'♡'.repeat(5-pen.affection):'';
    return `<div class="row"><span style="font-size:25px">${s.symbol}</span>
      <div class="nm"><b>${s.name}</b> <span style="color:#a13445">${hearts}</span>
      <small>${product.name} ×${amount} · 개당 ${product.price} G</small>
      <small>${!pen?'건설 후 입양 '+s.buy+' G':ready?'수확할 수 있어요':waiting?'오늘 돌봄 완료':'먹이 하루 '+s.feed+' G'}</small></div>
      <button data-ranch="${op}" data-kind="${kind}" ${blocked||state.me.coins<price?'disabled':''}>
        ${label}${!blocked&&price?' '+price+' G':''}</button></div>`;
  }).join('');
  return `<p>두 집에서 오른쪽으로 가면 농장 북동쪽에 공동 축사가 있어요. 버튼을 누른 사람이 비용을 내고, 수확한 사람이 생산물을 받아요.</p>
    ${rows}<p>하루에 한 번 먹이를 주면 다음 날 생산물이 나와요. 친밀도 ♥ 5개부터 두 개씩 받아요. 수확하지 않은 생산물은 계속 남아요.</p>
    <div class="shop-tabs"><button data-bag-tab="cook">요리와 가공</button><button data-bag-tab="items">가방으로</button></div>`;
}

// A three-tile shed with the animal visible in the open doorway.
export function drawPen(ctx,kind,x,y,pen,day,t) {
  ctx.save();
  ctx.translate(x,y);
  const box=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h);};
  const dark='#55362f', cream='#fff1ca', roof={hen:'#ba5140',cow:'#438375',sheep:'#6881a5'}[kind];
  box(1,-30,46,30,dark);
  for(let i=0;i<7;i++){
    box(3+i*6,-29,6,27,'#ae633d');box(3+i*6,-29,5,25,'#da9556');
  }
  box(2,-26,44,2,cream);box(2,-6,44,2,cream);
  box(9,-25,30,24,cream);box(11,-23,26,22,dark);
  for(let j=0;j<9;j++){
    box(-2+j*2,-30-j*2,52-j*4,3,dark);
    box(j*2,-30-j*2,48-j*4,2,roof);
  }
  box(0,-30,48,2,dark);box(14,-47,20,2,cream);
  box(5,-3,38,3,'#edb94d');
  if(pen.owned) {
    const bob=Math.round(Math.sin(t/410+x));
    ctx.translate(24,bob-3);
    if(kind==='hen'){
      box(-7,-9,12,7,cream);box(-9,-11,4,5,cream);box(0,-15,7,10,cream);
      box(1,-17,5,3,'#d14630');box(4,-13,2,2,dark);box(7,-11,3,2,'#ffbc39');
      box(-5,-8,6,4,'#e7c785');box(-2,-2,2,2,'#ffbc39');box(2,-2,2,2,'#ffbc39');
    }else{
      const cow=kind==='cow', face=cow?cream:'#996549';
      box(-11,-15,22,5,cow?'#b67552':'#d6bfa1');
      box(-8,-17,16,15,face);
      if(cow){
        box(-8,-17,7,8,'#47383a');box(-10,-19,3,5,cream);box(7,-19,3,5,cream);
      }else{
        for(let k=0;k<4;k++)box(-9+4*k,-19+(k%2),6,6,cream);
        box(-10,-12,3,8,cream);box(7,-12,3,8,cream);
      }
      for(const dx of [-5,3]){box(dx,-12,2,3,'#201820');box(dx,-12,1,1,'white');}
      box(-6,-7,12,6,cow?'#e89d88':'#f1c699');
      box(-4,-5,2,2,dark);box(2,-5,2,2,dark);
    }
    if(pen.fed>pen.collected && pen.fed<day){
      box(-5,-53,10,10,cream);box(-1,-52,2,5,dark);box(-1,-46,2,2,dark);
    }
  }
  ctx.restore();
}
