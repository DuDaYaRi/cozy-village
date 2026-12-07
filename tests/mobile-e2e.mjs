// 포근한 마을 — 모바일(iPhone 390×844 / 375×667) + 데스크톱 E2E
// 사용: BASE=http://127.0.0.1:8787 node tests/mobile-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v2';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

function watch(page, label) {
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(`[${label}] ${t}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] PAGEERROR ${e.message}`));
}

async function worldToScreen(page, wx, wy) {
  return page.evaluate(([x, y]) => {
    const G = window.__cozy.G;
    return { x: (x - G.cam.x) * G.zoom + innerWidth / 2, y: (y - G.cam.y) * G.zoom + innerHeight / 2 };
  }, [wx, wy]);
}

async function openMobile(label, viewport) {
  const ctx = await browser.newContext({
    viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

async function enter(page, name) {
  await page.fill('#name-input', name);
  await page.tap('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForTimeout(900);
}

async function teleport(page, x, y, scene = 'village') {
  await page.evaluate(([x, y, s]) => {
    const G = window.__cozy.G;
    G.scene = s;
    G.pos.x = x; G.pos.y = y;
    G.tapTarget = null;
    if (s === 'village') {
      if (G.mode === 'decor') G.mode = 'play';
      document.querySelector('#scene-chip').hidden = true;
      document.querySelector('#decor-btn').hidden = true;
      document.querySelector('#expand-btn').hidden = true;
      document.querySelector('#exit-house').hidden = true;
      document.querySelector('#decorbar').hidden = true;
      document.documentElement.classList.remove('decor-open');
    }
  }, [x, y, scene]);
  await page.waitForTimeout(320);
}

async function overflows(page) {
  return page.evaluate(() => {
    const d = document.documentElement;
    return {
      doc: d.scrollWidth - d.clientWidth,
      body: document.body.scrollWidth - document.body.clientWidth,
      right: Math.max(0, ...[...document.querySelectorAll('#hud *')].filter((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.position !== 'absolute' && cs.position !== 'fixed' && cs.display !== 'none';
      }).map((el) => Math.round(el.getBoundingClientRect().right - innerWidth))),
    };
  });
}

try {
  // ══════════════ 모바일 390×844 ══════════════
  console.log('\n[모바일 390×844]');
  const M = await openMobile('M', { width: 390, height: 844 });
  const mp = M.page;
  const intro = await mp.evaluate(() => {
    const c = document.querySelector('.intro-card').getBoundingClientRect();
    return { top: Math.round(c.top), bottom: Math.round(c.bottom), vh: innerHeight, w: Math.round(c.width) };
  });
  check('인트로 카드가 모바일 화면 안에 들어온다', intro.top >= 0 && intro.bottom <= intro.vh + 1, JSON.stringify(intro));
  await mp.screenshot({ path: `${OUT}/0-인트로.png` });
  await enter(mp, '유준');

  const base = await mp.evaluate(() => ({
    mobile: window.__cozy.mobile,
    cls: document.documentElement.className,
    chatBar: getComputedStyle(document.querySelector('.chatbar')).display,
    fab: getComputedStyle(document.querySelector('.chat-fab')).display,
    pad: !document.querySelector('#mobile-pad').hidden,
    zoom: window.__cozy.G.zoom,
  }));
  check('모바일 모드로 인식하고 모바일 레이아웃을 쓴다', base.mobile && /is-mobile/.test(base.cls), base.cls);
  check('평소엔 채팅 입력창이 접혀 있고 💬 버튼만 보인다', base.chatBar === 'none' && base.fab === 'grid', `bar=${base.chatBar}, fab=${base.fab}`);
  check('조이스틱과 A 버튼이 보인다', base.pad);
  check('모바일 카메라 줌이 캐릭터가 큼직한 근접 배율(0.8~0.95)이다', base.zoom >= 0.8 && base.zoom <= 0.95, String(base.zoom.toFixed(3)));

  const inputs = await mp.evaluate(() => [...document.querySelectorAll('input, textarea')].map((el) => ({
    id: el.id, size: parseFloat(getComputedStyle(el).fontSize),
  })));
  check('모든 입력창 글자가 16px 이상 (iOS 자동 확대 방지)', inputs.every((i) => i.size >= 16), inputs.map((i) => `${i.id}:${i.size}`).join(', '));

  const touchCss = await mp.evaluate(() => ({
    canvas: getComputedStyle(document.querySelector('#game')).touchAction,
    joy: getComputedStyle(document.querySelector('#joystick')).touchAction,
    select: getComputedStyle(document.body).webkitUserSelect || getComputedStyle(document.body).getPropertyValue('user-select'),
    callout: (() => {
      try {
        return [...document.styleSheets].some((s) => [...s.cssRules].some((r) => r.cssText.includes('-webkit-touch-callout')));
      } catch { return false; }
    })(),
    viewport: document.querySelector('meta[name=viewport]').content,
    apple: document.querySelector('meta[name=apple-mobile-web-app-capable]')?.content,
    icon: document.querySelector('link[rel=apple-touch-icon]')?.getAttribute('href'),
    manifest: document.querySelector('link[rel=manifest]')?.getAttribute('href'),
  }));
  check('캔버스·조이스틱 touch-action: none', touchCss.canvas === 'none' && touchCss.joy === 'none', `${touchCss.canvas}/${touchCss.joy}`);
  const cssSource = await mp.evaluate(async () => (await fetch('/styles.css')).text());
  check('길게 눌러도 텍스트 선택·컨텍스트 메뉴가 없다', touchCss.select === 'none' && /\.?\s*-webkit-touch-callout:\s*none/.test(cssSource), `${touchCss.select}/${/-webkit-touch-callout:\s*none/.test(cssSource)}`);
  check('viewport-fit=cover · PWA 메타/아이콘/매니페스트', /viewport-fit=cover/.test(touchCss.viewport) && touchCss.apple === 'yes' && touchCss.icon === '/icon-180.png' && touchCss.manifest === '/manifest.webmanifest');

  const of1 = await overflows(mp);
  check('390px에서 가로 넘침 없음', of1.doc <= 0 && of1.body <= 0 && of1.right <= 0, JSON.stringify(of1));
  await sleep(2100); // 환영 토스트가 사라진 뒤의 기본 화면
  await mp.screenshot({ path: `${OUT}/1-마을-기본.png` });

  // ── 채팅 열기 / 보내기 / 접기 ──
  await mp.tap('#chat-fab');
  await sleep(450);
  const chatOpen = await mp.evaluate(() => ({
    open: window.__cozy.G.chatOpen,
    visible: getComputedStyle(document.querySelector('.chatbar')).display,
    focused: document.activeElement?.id,
    padHidden: document.querySelector('#mobile-pad').hidden,
    kbVar: getComputedStyle(document.documentElement).getPropertyValue('--kb').trim(),
  }));
  check('💬을 누르면 채팅 입력창이 열리고 입력에 포커스된다', chatOpen.open && chatOpen.visible === 'flex' && chatOpen.focused === 'chat-input', `${chatOpen.visible}/${chatOpen.focused}`);
  check('채팅을 열면 조이스틱·A 버튼이 가려진다', chatOpen.padHidden);
  await mp.fill('#chat-input', '포근한 마을 좋다');
  await mp.tap('#chat-send');
  await sleep(500);
  const afterSend = await mp.evaluate(() => ({
    open: window.__cozy.G.chatOpen,
    visible: getComputedStyle(document.querySelector('.chatbar')).display,
    bubble: window.__cozy.G.myBubble?.text,
    value: document.querySelector('#chat-input').value,
  }));
  check('보내면 말풍선이 뜨고 입력창이 다시 접힌다', !afterSend.open && afterSend.visible === 'none' && afterSend.bubble === '포근한 마을 좋다', `${afterSend.visible}/${afterSend.bubble}`);
  check('보낸 뒤 입력창이 비워진다', afterSend.value === '');
  await mp.tap('#chat-fab');
  await sleep(350);
  await mp.screenshot({ path: `${OUT}/2-채팅-연-상태.png` });
  await mp.tap('#emoji-toggle');
  await sleep(200);
  const emojiOpen = await mp.evaluate(() => !document.querySelector('#emoji-row').hidden);
  await mp.tap('.emoji-row [data-emoji="🌸"]');
  await sleep(350);
  const emojiSent = await mp.evaluate(() => ({ k: window.__cozy.G.myEmoji?.k, row: document.querySelector('#emoji-row').hidden }));
  check('채팅을 열면 😊 빠른 이모지로 표정을 보낼 수 있다', emojiOpen && emojiSent.k === '🌸' && emojiSent.row, `${emojiOpen}/${emojiSent.k}`);
  await mp.tap('#chat-close');
  await sleep(300);
  check('✕로 채팅을 접을 수 있다', await mp.evaluate(() => !window.__cozy.G.chatOpen && getComputedStyle(document.querySelector('.chatbar')).display === 'none'));

  // ── 탭 이동 ──
  // v4 카메라가 가까워져 화면 안에 들어오는 가까운 땅을 찍습니다.
  const tapWorld = { x: 560, y: 700 };
  const target = await worldToScreen(mp, tapWorld.x, tapWorld.y);
  const p0 = await mp.evaluate(() => ({ ...window.__cozy.G.pos }));
  await mp.touchscreen.tap(target.x, target.y);
  await sleep(1100);
  const p1 = await mp.evaluate(() => ({ ...window.__cozy.G.pos }));
  const movedDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const closer = Math.hypot(p1.x - tapWorld.x, p1.y - tapWorld.y) < Math.hypot(p0.x - tapWorld.x, p0.y - tapWorld.y);
  check('땅을 한 번 탭하면 그쪽으로 걸어간다', movedDist > 25 && closer, `${Math.round(p0.x)},${Math.round(p0.y)} → ${Math.round(p1.x)},${Math.round(p1.y)}`);

  // 조이스틱을 잡으면 탭 이동을 양보
  await mp.touchscreen.tap((await worldToScreen(mp, 620, 700)).x, (await worldToScreen(mp, 620, 700)).y);
  await sleep(120);
  const jb = await mp.locator('#joystick').boundingBox();
  await mp.touchscreen.tap(jb.x + jb.width / 2, jb.y + jb.height / 2);
  await sleep(200);
  check('조이스틱을 잡으면 탭 이동이 곧바로 취소된다', await mp.evaluate(() => !window.__cozy.G.tapTarget));

  // 대상 탭 → 걸어가서 바로 상호작용
  await teleport(mp, 590, 930);
  const dariPt = await worldToScreen(mp, 590, 806);
  await mp.touchscreen.tap(dariPt.x, dariPt.y);
  await sleep(1600);
  const autoTalk = await mp.evaluate(() => ({ scene: window.__cozy.G.scene, dialogue: window.__cozy.G.dialogue, text: document.querySelector('#dlg-text').textContent }));
  check('주민을 탭하면 걸어가서 대화를 건다', autoTalk.dialogue === 'dari' && autoTalk.text.length > 5, `${autoTalk.dialogue}/${autoTalk.text.slice(0, 12)}`);
  await mp.evaluate(() => document.querySelector('#dlg-choices .close').click());
  await sleep(300);

  await teleport(mp, 420, 720);
  const doorPt = await worldToScreen(mp, 420, 540);
  await mp.touchscreen.tap(doorPt.x, doorPt.y);
  await sleep(1600);
  check('집을 탭하면 문 앞까지 걸어가 들어간다', (await mp.evaluate(() => window.__cozy.G.scene)).startsWith('house:'));
  await mp.evaluate(() => window.__cozy.leaveHouse());
  await sleep(600);

  // ── 컨텍스트 A 버튼 ──
  const actText = () => mp.locator('#action-btn').innerText();
  await teleport(mp, 590, 862);
  const nearDari = await actText();
  check('주민 곁에서는 A 버튼에 💬 달이가 뜬다', nearDari.includes('달이'), nearDari.replace(/\n/g, ' '));
  await teleport(mp, 480, 748);
  const nearFlower = await actText();
  check('꽃 곁에서는 A 버튼에 🌸 줍기가 뜬다', nearFlower.includes('줍기'), nearFlower.replace(/\n/g, ' '));
  const beforeCollect = await mp.evaluate(() => window.__cozy.state.inventory['i-flower'] || 0);
  await mp.tap('#action-btn');
  await sleep(600);
  const afterCollect = await mp.evaluate(() => window.__cozy.state.inventory['i-flower'] || 0);
  check('A 버튼으로 꽃을 줍는다', afterCollect === beforeCollect + 1, `${beforeCollect} → ${afterCollect}`);

  await teleport(mp, 420, 574);
  const nearDoor = await actText();
  check('집 문 앞에서는 A 버튼에 🚪 들어가기가 뜬다', nearDoor.includes('들어가기'), nearDoor.replace(/\n/g, ' '));
  await teleport(mp, 900, 620);
  const idle = await mp.evaluate(() => ({
    text: document.querySelector('#action-btn').innerText,
    cls: document.querySelector('#action-btn').className,
  }));
  check('대상이 없으면 A 버튼이 은은하게 비활성 표시된다', idle.text.trim() === 'A' && /idle/.test(idle.cls), `${idle.text}/${idle.cls}`);

  // ── 집 안 & 꾸미기 ──
  await mp.tap('#action-btn'); // idle 상태에선 아무 일도 없음
  await teleport(mp, 420, 574);
  await mp.tap('#action-btn');
  await sleep(900);
  const scene = await mp.evaluate(() => window.__cozy.G.scene);
  check('A 버튼으로 우리 집에 들어간다', scene.startsWith('house:'), scene);
  await mp.screenshot({ path: `${OUT}/3-집-안.png` });

  await mp.tap('#decor-btn');
  await sleep(400);
  const decorUI = await mp.evaluate(() => ({
    mode: window.__cozy.G.mode,
    pad: document.querySelector('#mobile-pad').hidden,
    fab: getComputedStyle(document.querySelector('.chat-fab')).display,
    bar: !document.querySelector('#decorbar').hidden,
    side: getComputedStyle(document.querySelector('.side-buttons')).display,
  }));
  check('꾸미기 모드에서는 조이스틱·A 버튼·채팅이 숨는다', decorUI.mode === 'decor' && decorUI.pad && decorUI.fab === 'none' && decorUI.side === 'none');

  const chair = mp.locator('.tray-item', { hasText: '의자' });
  await chair.tap();
  await sleep(250);
  const afterPick = await mp.evaluate(() => ({
    sel: window.__cozy.G.selItem,
    actions: !document.querySelector('#decor-actions').hidden,
    removeHidden: document.querySelector('#remove-btn').hidden,
    h: document.querySelector('#rotate-btn').getBoundingClientRect().height,
  }));
  check('가구를 고르면 큰 조작 버튼(회전/해제)이 뜬다', afterPick.sel === 'f-chair' && afterPick.actions && afterPick.removeHidden && afterPick.h >= 44, `h=${afterPick.h}`);

  const cell = await worldToScreen(mp, 120, 120);
  await mp.touchscreen.tap(cell.x, cell.y);
  await sleep(700);
  const placed = await mp.evaluate(() => {
    const s = window.__cozy.state;
    const h = window.__cozy.G.scene.slice(6);
    return s.furniture.filter((f) => f.house === h);
  });
  const chairF = placed.find((f) => f.item === 'f-chair');
  check('빈 칸을 탭하면 가구가 즉시 놓인다', !!chairF, `furniture ${placed.length}`);
  check('가구가 반 칸(24px) 그리드에 맞춰 놓인다', !!chairF && chairF.x % 24 === 0 && chairF.y % 24 === 0, chairF ? `${chairF.x},${chairF.y}` : '');

  const fp = await worldToScreen(mp, chairF.x, chairF.y - 12);
  await mp.touchscreen.tap(fp.x, fp.y);
  await sleep(350);
  const selected = await mp.evaluate(() => ({
    sel: window.__cozy.G.selFurn,
    actions: !document.querySelector('#decor-actions').hidden,
    removeHidden: document.querySelector('#remove-btn').hidden,
  }));
  check('놓인 가구를 탭하면 곁에 조작 버튼(회전·회수)이 뜬다', !!selected.sel && selected.actions && !selected.removeHidden);
  await mp.tap('#rotate-btn');
  await sleep(600);
  const rot = await mp.evaluate((id) => window.__cozy.state.furniture.find((f) => f.id === id)?.rot, selected.sel);
  check('회전 버튼으로 90도 돌린다', rot === 90, `rot ${rot}`);
  await mp.screenshot({ path: `${OUT}/4-꾸미기-모드.png` });

  await mp.tap('#remove-btn');
  await sleep(700);
  const removed = await mp.evaluate((id) => ({
    exists: !!window.__cozy.state.furniture.find((f) => f.id === id),
    bag: window.__cozy.state.inventory['f-chair'] || 0,
    actions: !document.querySelector('#decor-actions').hidden,
  }), selected.sel);
  check('회수 버튼으로 가구를 가방에 되돌린다', !removed.exists && removed.bag >= 1 && !removed.actions, `bag ${removed.bag}`);

  // 드래그 이동
  await mp.locator('.tray-item', { hasText: '의자' }).tap();
  await sleep(200);
  const c2 = await worldToScreen(mp, 168, 168);
  await mp.touchscreen.tap(c2.x, c2.y);
  await sleep(600);
  const chair2 = await mp.evaluate(() => {
    const h = window.__cozy.G.scene.slice(6);
    return window.__cozy.state.furniture.filter((f) => f.house === h).find((f) => f.item === 'f-chair');
  });
  const from = await worldToScreen(mp, chair2.x, chair2.y - 12);
  const to = await worldToScreen(mp, chair2.x + 96, chair2.y);
  const cdp = await mp.context().newCDPSession(mp);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 6, y: from.y + (to.y - from.y) * i / 6 }] });
    await sleep(40);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(700);
  const moved = await mp.evaluate((id) => window.__cozy.state.furniture.find((f) => f.id === id), chair2.id);
  check('손가락 한 번 드래그로 가구를 옮긴다', moved && Math.abs(moved.x - (chair2.x + 96)) <= 24, `${chair2.x} → ${moved && moved.x}`);

  await mp.tap('#decor-done');
  await sleep(400);

  // ── 상점/가방 바텀시트 ──
  await mp.tap('#shop-btn');
  await sleep(500);
  const sheet = await mp.evaluate(() => {
    const m = document.querySelector('#modal-body').getBoundingClientRect();
    const buys = [...document.querySelectorAll('.shop-item .buy')].map((b) => b.getBoundingClientRect().height);
    return {
      bottom: Math.round(innerHeight - m.bottom),
      width: Math.round(m.width),
      vw: innerWidth,
      minBuy: buys.length ? Math.min(...buys) : 0,
      open: !document.querySelector('#modal').hidden,
      pad: document.querySelector('#mobile-pad').hidden,
    };
  });
  check('상점이 바텀시트로 화면 아래에 붙는다', sheet.open && sheet.bottom <= 1 && sheet.width >= sheet.vw - 1, `bottom=${sheet.bottom}, w=${sheet.width}/${sheet.vw}`);
  check('상점 구매 버튼 높이가 44px 이상', sheet.minBuy >= 44, `${sheet.minBuy}px`);
  check('모달이 열리면 조이스틱이 숨는다', sheet.pad);
  await mp.screenshot({ path: `${OUT}/5-상점.png` });
  await mp.evaluate(() => document.querySelector('#modal-body [data-close]').click());
  await sleep(300);
  await mp.tap('#bag-btn');
  await sleep(450);
  await mp.screenshot({ path: `${OUT}/5-가방.png` });
  await mp.evaluate(() => document.querySelector('#modal-body [data-close]').click());
  await sleep(300);
  const of2 = await overflows(mp);
  check('모달을 여닫아도 가로 넘침 없음', of2.doc <= 0 && of2.body <= 0, JSON.stringify(of2));

  // ── 주민 대화 ──
  await teleport(mp, 590, 862);
  await mp.tap('#action-btn');
  await sleep(600);
  const dlg = await mp.evaluate(() => {
    const d = document.querySelector('#dialogue');
    const r = d.getBoundingClientRect();
    const btns = [...document.querySelectorAll('#dlg-choices button')].map((b) => b.getBoundingClientRect().height);
    return {
      open: !d.hidden,
      text: document.querySelector('#dlg-text').textContent,
      bottom: Math.round(innerHeight - r.bottom),
      minBtn: btns.length ? Math.min(...btns) : 0,
      padHidden: document.querySelector('#mobile-pad').hidden,
    };
  });
  check('주민 대화가 모바일 시트로 열리고 버튼이 44px 이상', dlg.open && dlg.bottom <= 14 && dlg.minBtn >= 44, `bottom=${dlg.bottom}, btn=${dlg.minBtn}`);
  check('대화 중에는 조이스틱이 숨는다', dlg.padHidden);
  await mp.screenshot({ path: `${OUT}/6-주민-대화.png` });
  await mp.evaluate(() => document.querySelector('#dlg-choices .close').click());
  await sleep(300);

  // ── 375px SE ──
  console.log('\n[모바일 375×667]');
  const S = await openMobile('S', { width: 375, height: 667 });
  const sp = S.page;
  await enter(sp, '유준');
  const of3 = await overflows(sp);
  check('375px(SE 폭)에서 가로 넘침 없음', of3.doc <= 0 && of3.body <= 0, JSON.stringify(of3));
  const seUi = await sp.evaluate(() => ({
    fab: getComputedStyle(document.querySelector('.chat-fab')).display,
    joy: document.querySelector('#joystick').getBoundingClientRect().width,
    action: document.querySelector('#action-btn').getBoundingClientRect().width,
    chatBar: getComputedStyle(document.querySelector('.chatbar')).display,
  }));
  check('375px에서도 채팅은 접혀 있고 터치 버튼이 충분히 크다', seUi.chatBar === 'none' && seUi.fab === 'grid' && seUi.joy >= 100 && seUi.action >= 74, JSON.stringify(seUi));
  await sleep(2100);
  await sp.screenshot({ path: `${OUT}/7-375px-SE.png` });
  await S.ctx.close();

  // ── 가로 화면 (아이폰 회전) ──
  console.log('\n[모바일 844×390 가로]');
  const L = await openMobile('L', { width: 844, height: 390 });
  const lp = L.page;
  await enter(lp, '유준');
  const land = await lp.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return {
      zoom: window.__cozy.G.zoom,
      joyTop: Math.round(r('#joystick').top), joyRight: Math.round(innerWidth - r('#joystick').right),
      actRight: Math.round(innerWidth - r('#action-btn').right), actBottom: Math.round(innerHeight - r('#action-btn').bottom),
      fab: getComputedStyle(document.querySelector('.chat-fab')).display,
      scrollW: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check('가로 화면에서도 조이스틱·A·채팅 버튼이 화면 안에 있다',
    land.joyTop >= 0 && land.joyRight >= 0 && land.actRight >= 0 && land.actBottom >= 0 && land.fab === 'grid' && land.scrollW <= 0,
    JSON.stringify(land));
  check('가로 화면 카메라 줌도 근접 배율(0.8~0.95)을 지킨다', land.zoom >= 0.8 && land.zoom <= 0.95, String(land.zoom));
  await lp.screenshot({ path: `${OUT}/11-가로-화면.png` });
  await L.ctx.close();

  check('모바일에서 콘솔 오류 없음', errors.filter((e) => e.startsWith('[M]') || e.startsWith('[S]')).length === 0, errors.slice(0, 3).join(' | '));
  await M.ctx.close();

  // ══════════════ 데스크톱 1280×800 ══════════════
  console.log('\n[데스크톱 1280×800]');
  const D = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await D.newPage();
  watch(dp, 'D');
  await dp.goto(BASE, { waitUntil: 'networkidle' });
  await dp.fill('#name-input', '유준');
  await dp.click('#enter-btn');
  await dp.waitForSelector('#hud:not([hidden])');
  await dp.waitForTimeout(900);

  const desk = await dp.evaluate(() => ({
    mobile: window.__cozy.mobile,
    cls: document.documentElement.className,
    chatBar: getComputedStyle(document.querySelector('.chatbar')).display,
    fab: getComputedStyle(document.querySelector('.chat-fab')).display,
    pad: document.querySelector('#mobile-pad').hidden,
    zoom: window.__cozy.G.zoom,
    chatW: Math.round(document.querySelector('.chatbar').getBoundingClientRect().width),
  }));
  check('데스크톱은 기존 레이아웃(하단 상시 채팅창)을 그대로 쓴다', !desk.mobile && desk.chatBar === 'flex' && desk.fab === 'none' && desk.pad, JSON.stringify(desk));
  check('데스크톱 카메라 줌이 근접 배율(폭/780, 1.5~2.2)이다', desk.zoom >= 1.5 && desk.zoom <= 2.2 && Math.abs(desk.zoom - 1280 / 780) < 0.01, String(desk.zoom));
  await dp.screenshot({ path: `${OUT}/8-데스크톱-마을.png` });

  // 키보드 이동
  const d0 = await dp.evaluate(() => ({ ...window.__cozy.G.pos }));
  await dp.keyboard.down('ArrowUp');
  await dp.waitForTimeout(700);
  await dp.keyboard.up('ArrowUp');
  await dp.waitForTimeout(200);
  const d1 = await dp.evaluate(() => ({ ...window.__cozy.G.pos }));
  check('데스크톱은 방향키로 움직인다', d0.y - d1.y > 40, `${Math.round(d0.y)} → ${Math.round(d1.y)}`);

  // 상시 채팅창으로 대화
  await dp.fill('#chat-input', '데스크톱도 잘 돼');
  await dp.press('#chat-input', 'Enter');
  await dp.waitForTimeout(400);
  const dBub = await dp.evaluate(() => window.__cozy.G.myBubble?.text);
  check('데스크톱 채팅창으로 말풍선을 보낸다', dBub === '데스크톱도 잘 돼', dBub || '');
  await dp.screenshot({ path: `${OUT}/9-데스크톱-채팅.png` });
  await dp.evaluate(() => document.querySelector('#chat-input').blur());

  // E로 집에 들어가 꾸미기 (마우스 드래그/회전)
  await dp.evaluate(() => {
    const G = window.__cozy.G; const s = window.__cozy.state;
    const h = s.houses.find((x) => x.id === s.me.houseId);
    const pos = h.slot === 0 ? { x: 420, y: 500 } : { x: 1380, y: 500 };
    G.scene = 'village'; G.pos.x = pos.x; G.pos.y = pos.y + 70;
  });
  await dp.waitForTimeout(300);
  await dp.keyboard.press('e');
  await dp.waitForTimeout(700);
  check('데스크톱은 E로 집에 들어간다', (await dp.evaluate(() => window.__cozy.G.scene)).startsWith('house:'));
  await dp.click('#decor-btn');
  await dp.waitForTimeout(350);
  await dp.click('.tray-item');
  const dcell = await worldToScreen(dp, 96, 96);
  await dp.mouse.click(dcell.x, dcell.y);
  await dp.waitForTimeout(600);
  const dPlaced = await dp.evaluate(() => {
    const h = window.__cozy.G.scene.slice(6);
    return window.__cozy.state.furniture.filter((f) => f.house === h);
  });
  check('데스크톱 꾸미기에서 마우스 클릭으로 가구를 놓는다', dPlaced.length >= 1, `furniture ${dPlaced.length}`);
  if (dPlaced.length) {
    const f = dPlaced[0];
    const sel = await worldToScreen(dp, f.x, f.y - 12);
    await dp.mouse.click(sel.x, sel.y);
    await dp.waitForTimeout(300);
    check('데스크톱에서 놓인 가구 조작 버튼이 뜬다', !(await dp.evaluate(() => document.querySelector('#decor-actions').hidden)));
    const rotBefore = (await dp.evaluate((id) => window.__cozy.state.furniture.find((f) => f.id === id)?.rot, f.id)) || 0;
    await dp.mouse.click(sel.x, sel.y, { button: 'right' });
    await dp.waitForTimeout(600);
    const rotAfter = await dp.evaluate((id) => window.__cozy.state.furniture.find((f) => f.id === id)?.rot, f.id);
    check('데스크톱은 가구 우클릭으로 90도 돌린다', rotAfter === (rotBefore + 90) % 360, `${rotBefore} → ${rotAfter}`);
    await dp.screenshot({ path: `${OUT}/10-데스크톱-꾸미기.png` });
  }
  const ofD = await overflows(dp);
  check('데스크톱에서 가로 넘침 없음', ofD.doc <= 0 && ofD.body <= 0, JSON.stringify(ofD));
  check('데스크톱 콘솔 오류 없음', errors.filter((e) => e.startsWith('[D]')).length === 0, errors.slice(0, 3).join(' | '));
  await D.close();
} catch (e) {
  check('테스트 실행', false, String(e && e.stack ? e.stack.split('\n')[0] : e));
  console.error(e);
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
if (failed.length) {
  console.log('실패:');
  for (const f of failed) console.log(' -', f.name, f.extra);
  process.exit(1);
}
