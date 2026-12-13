// 포근한 마을 — 모달: 상점 · 가방 · 출하 상자 · 씨앗 고르기 · 도움말 · 초대
import { ranchHTML } from './ranch.js';
import { $ } from './core.js';
import { CFG, ICONS, S } from './state.js';
import { session } from './net.js';
import { sfx } from './audio.js';
import { toolLevel } from './tools.js';
import { currentSeedList, nearbyPeer } from './interact.js';
import { bagTab, collectionHTML, villageTabHTML } from './life.js';

// ── 모달: 상점 · 가방 · 출하 ─────────────────────────────
export function openModal(html) {
  $('#modal-body').innerHTML = html;
  $('#modal').hidden = false;
}
export function closeModal() { $('#modal').hidden = true; }
export function icon(img, cls = '') {
  const dish = CFG?.items?.[img]?.dish;
  if (dish) return `<span aria-hidden="true" style="font-size:22px">${cls === 'unknown' ? '❔' : dish}</span>`;
  return `<canvas class="ic ${cls}" width="32" height="32" data-icon="${img}"></canvas>`; }
export function paintModalIcons() {
  for (const c of document.querySelectorAll('#modal-body canvas.ic, #morning-body canvas.ic, #hotbar canvas, .char-prev')) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const id = c.dataset.icon;
    if (id && ICONS[id]) {
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(ICONS[id], 0, 0, c.width, c.height);
    }
  }
}

export function itemName(id) { return (CFG.items[id] || {}).name || id; }

export let shopTab = 'goods';
export function openShop(tab) {
  if (tab) shopTab = tab;
  sfx('ui');
  const tabs = `<div class="shop-tabs">
      <button data-shop-tab="goods" class="${shopTab === 'goods' ? 'on' : ''}">🌱 씨앗·간식</button>
      <button data-shop-tab="tools" class="${shopTab === 'tools' ? 'on' : ''}">🔨 도구 강화</button>
    </div>`;
  const body = shopTab === 'tools' ? toolShopHTML() : goodsShopHTML();
  openModal(`<h2>달이의 잡화점</h2>
    <p>가진 동화: <b>${S.me.coins} G</b></p>
    ${tabs}
    ${body}
    <button class="close" data-close>나가기</button>`);
  paintModalIcons();
}

export function goodsShopHTML() {
  const priceOf = (id) => (CFG.shopPrices || {})[id] ?? CFG.items[id].price;
  const rows = CFG.shopStock.map((id) => {
    const meta = CFG.items[id];
    const have = S.inventory[id] || 0;
    const price = priceOf(id);
    const can = S.me.coins >= price;
    const can5 = S.me.coins >= price * 5;
    const note = id === 'stone' || id === 'wood'
      ? `<small>회관 수리에 쓰는 재료 · 출하하면 ${meta.price} G</small>`
      : `<small>가지고 있음 ${have}개</small>`;
    return `<div class="row">${icon(id)}
      <div class="nm">${meta.name}${note}</div>
      <div class="price">${price} G</div>
      <button data-buy="${id}" data-qty="1" ${can ? '' : 'disabled'}>1개</button>
      <button data-buy="${id}" data-qty="5" class="ghost" ${can5 ? '' : 'disabled'}>5개</button></div>`;
  }).join('');
  return `${rows}<p class="shop-note">돌·나무는 회관을 고칠 때 급하면 사요. 되팔면 손해예요.</p>`;
}

export function toolCostNow(tool) {
  const lv = toolLevel(tool);
  return (S?.me?.staminaCost || {})[tool] ?? (CFG.toolLevels[tool][lv] || {}).stamina ?? 1;
}

export function toolShopHTML() {
  const rows = ['hoe', 'water'].map((tool) => {
    const lv = toolLevel(tool);
    const list = CFG.toolLevels[tool];
    const cur = list[lv];
    const next = list[lv + 1];
    const grade = (CFG.toolGrades || [])[lv] || { name: '기본', color: '#9a8f80' };
    const iconId = tool === 'water' ? 'water' : 'hoe';
    const head = `<div class="nm">${CFG.toolNames[tool]} <b style="color:${grade.color}">${grade.name}</b>` +
      (next ? ` → <b style="color:${(CFG.toolGrades[lv + 1] || {}).color}">${(CFG.toolGrades[lv + 1] || {}).name}</b>` : '') +
      `<small>지금 ${cur.label} · 기력 ${toolCostNow(tool)}</small>` +
      (next ? `<small>강화하면 ${next.label} · 기력 ${next.stamina}</small>` : '<small>최고 등급이에요</small>') +
      `</div>`;
    if (!next) {
      return `<div class="row tool-row">${icon(iconId)}${head}<div class="price">MAX</div></div>`;
    }
    const can = S.me.coins >= next.coins;
    return `<div class="row tool-row">${icon(iconId)}${head}
      <div class="price">${next.coins.toLocaleString()} G</div>
      <button data-upgrade="${tool}" ${can ? '' : 'disabled'}>강화</button></div>`;
  }).join('');

  const jars = S.life?.jars || { unlocked: false, count: 0, max: 4, nextPrice: 800 };
  const jarRow = `<div class="row tool-row">${icon('pickle-turnip')}<div class="nm">절임통 <b>${jars.count}/${jars.max}</b>
      <small>${jars.unlocked ? '작물 하나 → 다음 날 아침 ×3 값 절임 · 농장 출하 상자 옆에 놓여요' : '회관 3단계(공동 주방)를 고치면 살 수 있어요'}</small></div>
      ${jars.nextPrice == null ? '<div class="price">MAX</div>' : `<div class="price">${jars.nextPrice.toLocaleString()} G</div>
      <button data-buy-jar ${jars.unlocked && S.me.coins >= jars.nextPrice ? '' : 'disabled'}>사기</button>`}</div>`;
  const f = S.me.farming || { level: 0, xp: 0, pct: 0, need: 0, next: null };
  const rewards = (CFG.farming.rewards || []).map((r) =>
    `<li class="${r.level <= f.level ? 'got' : ''}">Lv.${r.level} — ${r.text}</li>`).join('');
  return `<div class="tool-list">${rows}${S.life ? jarRow : ''}</div>
    <h3>🌱 농사 스킬</h3>
    <div class="skill-box">
      <div class="skill-head"><b>Lv.${f.level}</b><span>${f.next == null ? '최고 레벨' : `다음까지 ${f.need} XP`}</span></div>
      <div class="skill-bar"><i style="width:${f.pct}%"></i></div>
      <ul class="skill-rewards">${rewards}</ul>
    </div>`;
}

export function openBin() {
  sfx('ui');
  const sellable = Object.entries(S.inventory).filter(([id, qty]) => qty > 0 && CFG.items[id] && !CFG.items[id].seed);
  const rows = sellable.map(([id, qty]) => `<div class="row">${icon(id)}
    <div class="nm">${itemName(id)} ×${qty}<small>개당 ${CFG.items[id].price} G</small></div>
    <div class="price">${CFG.items[id].price * qty} G</div>
    <button data-ship="${id}" data-qty="1">1개</button>
    <button data-ship="${id}" data-qty="${qty}" class="ghost">전부</button></div>`).join('');
  const pending = (S.shipments || []).map((s) => `${itemName(s.item)} ×${s.qty}`).join(', ');
  openModal(`<h2>출하 상자</h2>
    <p>넣어 둔 물건은 <b>내일 아침 6시</b>에 정산돼요. 오늘 넣은 것: ${pending || '없음'} (${S.shipmentTotal || 0} G)</p>
    ${rows || '<div class="empty">출하할 수 있는 물건이 없어요. 농장에서 작물을 거두거나 나무를 베어 보세요.</div>'}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

function kitchenHTML() {
  const stage = S.life.hall.stage;
  const recipes = Object.entries(CFG.recipes);
  const count = recipes.filter(([id]) => S.life.collection[id]).length;
  const rows = recipes.map(([id,r]) => {
    const locked = stage < r.stage;
    const parts = Object.entries(r.needs);
    const enough = parts.every(([item,n]) => (S.inventory[item] || 0) >= n);
    const list = parts.map(([item,n]) => {
      const have = S.inventory[item] || 0;
      return `<span style="color:${have<n?'#9a3b29':'#365925'}">${itemName(item)} ${have}/${n}</span>`;
    }).join(' · ');
    return `<div class="row">${icon(id)}<div class="nm"><b>${r.name}</b> ${S.life.collection[id]?'✓':''}
      <small>${list}</small><small>기력 +${r.stamina} · 출하 ${r.price} G</small></div>
      <button data-cook="${id}" ${locked || !enough ? 'disabled' : ''}>${locked?'회관 '+r.stage+'단계 필요':enough?'만들기':'재료 부족'}</button></div>`;
  }).join('');
  return `<p>요리 도감 ${count}/${recipes.length} · 회관 ${stage}단계</p>
    <p>재료 수량은 보유량/필요량이에요. 한 번에 한 접시씩 가방에 담아요. 친구와 나누거나 주민에게 선물해 보세요.</p>${rows}`;
}

export function openBag() {
  sfx('ui');
  const items = Object.entries(S.inventory).filter(([, q]) => q > 0);
  const peer = nearbyPeer(72);   // v21 — 가까이에 친구가 있을 때만 '건네기' 버튼
  const rows = items.map(([id, qty]) => {
    const meta = CFG.items[id] || { name: id, price: 0 };
    const eat = meta.stamina ? `<button data-eat="${id}">먹기 +${meta.stamina}</button>` : '';
    const give = peer ? `<button class="give-btn" data-give="${id}" title="${peer.name} 님에게 1개 건네기">건네기</button>` : '';
    return `<div class="row">${icon(id)}<div class="nm">${itemName(id)} ×${qty}
      <small>${meta.stamina ? '기력 회복' : '출하 ' + meta.price + ' G'}</small></div>${eat}${give}</div>`;
  }).join('');
  const f = S.me.farming || { level: 0, pct: 0, need: 0, next: null };
  const grades = ['hoe', 'water'].map((tool) => {
    const lv = toolLevel(tool);
    const g = (CFG.toolGrades || [])[lv] || { name: '기본', color: '#9a8f80' };
    return `<span class="grade-pill" style="--gc:${g.color}">${CFG.toolNames[tool]} <b>${g.name}</b> · 기력 ${toolCostNow(tool)}</span>`;
  }).join('');
  const tabs = S.life ? `<div class="shop-tabs">
      <button data-bag-tab="items" class="${bagTab === 'items' ? 'on' : ''}">🎒 가방</button>
      ${CFG.recipes ? `<button data-bag-tab="cook" class="${bagTab === 'cook' ? 'on' : ''}">🍳 요리</button>` : ''}
      <button data-bag-tab="dex" class="${bagTab === 'dex' ? 'on' : ''}">📖 도감</button>
      <button data-bag-tab="town" class="${bagTab === 'town' ? 'on' : ''}">🏡 마을</button>
    </div>` : '';
  const tab = S.life ? bagTab : 'items';
  const inner = tab === 'ranch' && S.ranch ? ranchHTML(S,CFG) : tab === 'cook' && CFG.recipes ? kitchenHTML() : tab === 'dex' ? collectionHTML() : tab === 'town' ? villageTabHTML() : `
    ${S.ranch && CFG.stock ? '<div class="shop-tabs"><button data-bag-tab="ranch">🐾 공동 목장 · 축사 관리</button></div>' : ''}
    <div class="skill-box compact">
      <div class="skill-head"><b>🌱 농사 Lv.${f.level}</b><span>${f.next == null ? '최고 레벨' : `다음까지 ${f.need} XP`}</span></div>
      <div class="skill-bar"><i style="width:${f.pct}%"></i></div>
      <div class="grade-row">${grades}</div>
    </div>
    ${rows || '<div class="empty">가방이 비었어요.</div>'}`;
  openModal(`<h2>가방</h2><p>동화 <b>${S.me.coins} G</b> · 기력 <b>${S.me.stamina}</b>/${S.me.maxStamina || 100}</p>
    ${tabs}${inner}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

export function openSeedPicker(cb) {
  const seeds = currentSeedList();
  const rows = seeds.map((id) => `<div class="row">${icon('seeds')}
    <div class="nm">${itemName(id)} ×${S.inventory[id]}<small>${CFG.crops[CFG.items[id].seed].growDays}일</small></div>
    <button data-seed="${id}">심기</button></div>`).join('');
  openModal(`<h2>무엇을 심을까요?</h2>${rows}<button class="close" data-close>취소</button>`);
  paintModalIcons();
  openSeedPicker.cb = cb;
}

export function openHelp() {
  openModal(`<h2>조작 방법</h2>
    <p><b>PC</b> · WASD/방향키 이동 · Space 도구 사용 · E 상호작용 · 1~8 도구 · 클릭 이동/사용 · M 소리 · Enter 채팅 · <b>Z·X·C·V·B 이모티콘</b></p>
    <p><b>친구와 함께</b> · Z 하트 · X 인사 · C 느낌표 · V 별 · B 음표로 머리 위에 표시해요. 가까이서 같이 밭일하면 기력이 조금 덜 들고, 가방에서 '건네기'로 아이템을 나눌 수 있어요.</p>
    <p><b>날씨</b> · 비 오는 날은 밭에 물이 자동으로 들고, 낚시에 희귀한 물고기가 더 잘 물려요. 위쪽 날씨 아이콘에 커서를 올리면 내일 예보를 볼 수 있어요.</p>
    <p><b>PC 마우스</b> · 휠을 굴리면 도구가 바뀌어요(아래=오른쪽 칸, 위=왼쪽 칸) · Ctrl+휠이나 +/− 키로 화면 배율 2~4단계 · 0 키로 처음 배율 · 커서가 올라간 칸은 쓸 수 있으면 노란 테두리</p>
    <p><b>모바일</b> · 왼쪽 조이스틱 이동 · A 버튼 도구/대화 · 아래 핫바로 도구 전환 · 두 손가락 핀치로 화면 배율</p>
    <p><b>농사</b> · 괭이로 밭을 갈고 → 씨앗을 심고 → 매일 물을 주면 자라요 → 손으로 수확 → 출하 상자에 넣으면 다음 날 아침 정산!</p>
    <p><b>기력</b> · 도구를 쓸 때마다 줄어요. 빵·커피·산딸기를 먹거나, 침대에서 자거나, 마을 광장의 벤치·분수에서 한 번씩 쉬면 회복돼요.</p>
    <p><b>채집</b> · 묘목은 도끼로 베면 나뭇가지 2개, 산딸기 덤불은 그냥 다가가서 따면 돼요. 둘 다 날마다 조금씩 다시 자라요.</p>
    <p><b>마을</b> · 농장 아래쪽 큰길을 따라 오른쪽(동쪽) 끝까지 가면 마을이에요. 상점·회관·의뢰 게시판·강이 있어요.</p>
    <p><b>낚시</b> · 8번 낚싯대를 들고 강을 바라보며 A. 찌가 흔들리고 "!"가 뜨면 바로 누르고, 누르고 있으면 초록 막대가 올라가요. 물고기를 막대 안에 두면 끌려 와요.</p>
    <p><b>마을 회관</b> · 재료와 동화를 모아 5단계를 고치면 마을 축제가 열려요. 단계마다 기력·의뢰·절임통·전설의 물고기가 열려요.</p>
    <p><b>주민</b> · 하루 한 번 이야기하고 선물하면 친해져요. 하트 3·4·5개에 선물을 받아요.</p>
    <button class="close" data-close>알겠어요</button>`);
}

export function openInvite() {
  openModal(`<h2>초대 코드</h2>
    <p>친구에게 이 코드를 보내면 같은 농장에서 함께 살 수 있어요.</p>
    <div class="big" style="font-size:34px;letter-spacing:8px;text-align:center;color:#3d5a2e">${session?.v || '-----'}</div>
    <button class="close" data-copy>코드 복사</button>
    <button class="close" data-close>닫기</button>`);
}
