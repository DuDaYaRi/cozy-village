// Four bits per tile, clockwise from north. A spanning tree guarantees a solution.
const dirs = ['위','오른쪽','아래','왼쪽'];
const flowers = ['제비꽃','민들레','복사꽃','수련','나팔꽃','해바라기','구절초','코스모스','국화','동백','복수초','설강화'];
export const rotate = m => (m << 1 & 15) | (m >> 3);
function neighbors(i,n) {
  return [i-n, i%n===n-1 ? -1 : i+1, i+n, i%n ? i-1 : -1];
}
export function puzzle(day,n) {
  let seed = day*137+n;
  const pick = k => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)*k/4294967296)|0;
  const goal = Array(n*n).fill(0), stack = [0];
  while (stack.length) {
    const i = stack.at(-1), next = neighbors(i,n);
    const options = [0,1,2,3].filter(d => goal[next[d]]===0);
    if (!options.length) { stack.pop(); continue; }
    const d = options[pick(options.length)], j = next[d];
    goal[i] |= 1<<d;
    goal[j] |= 1<<((d+2)%4);
    stack.push(j);
  }
  const tiles = goal.map((m,i) => {
    for (let r=i ? pick(4) : 1;r>0;r--) m=rotate(m);
    return m;
  });
  return {goal,tiles};
}
export function watered(tiles,n) {
  const seen = new Set([0]);
  for (const i of seen) neighbors(i,n).forEach((j,d) => {
    if ((tiles[i] & (1<<d)) && (tiles[j] & (1<<((d+2)%4)))) seen.add(j);
  });
  return seen;
}

export function garden(root,day,player,back,sound) {
  const key = 'cozy-garden-1:'+player;
  let book = {}, saved = true;
  try { book = JSON.parse(localStorage.getItem(key)) || {}; }
  catch { saved=false; }
  const season = Math.floor((day-1)/28)%4;
  function start(n) {
    const {goal,tiles} = puzzle(day,n);
    const id = season*3+n-3;
    const locked = new Set();
    let moves=0;
    root.innerHTML = `<h2>물길 정원 · ${'봄여름가을겨울'[season]} ${day}일차</h2>
      <div class="shop-tabs">${[3,4,5].map(k=>`<button data-size="${k}" class="${k===n?'on':''}">${k}×${k} ${flowers[season*3+k-3]}</button>`).join('')}</div>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        <div data-grid style="display:grid;grid-template-columns:repeat(${n},1fr);width:clamp(${n*38}px,49vh,245px);background:#795837;border:3px solid #795837"></div>
        <div style="flex:1;min-width:112px">
          <p>칸을 눌러 돌려요. 왼쪽 위 샘에서 모든 칸으로 물이 흐르게 이어 주세요.</p>
          <p data-info aria-live="polite"></p>
          <div class="shop-tabs"><button data-hint>한 칸 맞추기</button></div>
          <div class="shop-tabs"><button data-reset>다시</button><button data-back>게시판</button></div>
        </div>
      </div><details><summary style="font-size:12px;cursor:pointer" data-count></summary><p data-book></p></details>`;
    const el = name=>root.querySelector('[data-'+name+']');
    const buttons = tiles.map((_,i)=>{
      const b=document.createElement('button');
      b.style.cssText='position:relative;aspect-ratio:1;padding:0;border:0;box-shadow:inset 0 0 0 1px #69442455;touch-action:manipulation';
      b.onclick=()=>{tiles[i]=rotate(tiles[i]); moves++; render();};
      el('grid').append(b);
      return b;
    });
    function render() {
      const wet=watered(tiles,n), done=wet.size===tiles.length;
      if (done) {
        sound('harvest');
        book[id]=true;
        try {localStorage.setItem(key,JSON.stringify(book));} catch {saved=false;}
      }
      buttons.forEach((b,i)=>{
        const water=wet.has(i), m=tiles[i], color=water?'#147d99':'#725238';
        const arms=dirs.map((_,d)=>m&(1<<d) ?
          `<i style="position:absolute;left:37%;top:0;width:26%;height:50%;background:${color};transform-origin:50% 100%;transform:rotate(${90*d}deg)"></i>`:'').join('');
        b.disabled=done||locked.has(i);
        b.style.background=water?'#bce5bc':'#efd299';
        b.setAttribute('aria-label',`${Math.floor(i/n)+1}행 ${i%n+1}열 ${dirs.filter((_,d)=>m&(1<<d)).join(' ')} ${water?'물 흐름':'마름'}`);
        b.innerHTML=arms+`<span style="position:absolute;inset:32%;background:${color};display:grid;place-content:center;color:white;font-size:14px">${!i?'💧':locked.has(i)?'✓':done&&!(m&(m-1))?'🌼':''}</span>`;
      });
      el('info').textContent=done ? `🌼 ${flowers[id]} 개화! 회전 ${moves}회 · 도움 ${locked.size}칸` : `물길 ${wet.size}/${tiles.length} · 회전 ${moves}회`;
      el('hint').disabled=done;
      el('count').textContent=`꽃 수첩 ${flowers.filter((_,i)=>book[i]).length}/12 · ${saved?'이 기기에 저장':'저장 불가'}`;
      el('book').textContent=flowers.map((f,i)=>(i%3?'':' ['+'봄여름가을겨울'[i/3]+'] ')+(book[i]?'✿ '+f:'◇')).join(' ');
    }
    el('hint').onclick=()=>{
      const i=tiles.findIndex((m,j)=>m!==goal[j]);
      if(i<0)return;
      locked.add(i); tiles[i]=goal[i]; render();
    };
    el('reset').onclick=()=>start(n);
    el('back').onclick=back;
    root.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>start(Number(b.dataset.size)));
    render();
  }
  start(3);
}
