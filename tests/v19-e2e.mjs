// v19 브라우저 E2E — 지역 배너·칩 · 콩이 등장/코드 판 대체 · 장면 재생기(입력 잠금·넘기기·건너뛰기)
//  · 초상화 없을 때 지금 대화창 그대로 · 초상화가 있으면 표정 칸 · 규격이 틀리면 무시 · 휴대폰 가로 64px · 이야기 일 버튼
// 사용: sh tests/run-v17.sh tests/v19-e2e.mjs
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function enter(page, name, errors, requests, bad = []) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden);
}
const g = (page, fn, arg) => page.evaluate(fn, arg);
const endDay = (page) => g(page, async () => {
  const s = JSON.parse(localStorage.getItem('cozy-v6-session'));
  await fetch('/api/debug/endday', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(s) });
});

console.log('v19 E2E (데스크톱)');
const errors = [], requests = [], bad = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
await enter(page, '유준', errors, requests, bad);
await sleep(600);

// ── 지역 배너 · 칩 ──────────────────────────────────────
const banner = await g(page, () => {
  const el = document.querySelector('#place-banner');
  return { shown: !el.hidden && el.classList.contains('on'), name: document.querySelector('#place-banner-name').textContent,
    size: parseFloat(getComputedStyle(document.querySelector('#place-banner-name')).fontSize) };
});
check('접속 직후 지역 배너 1회(볕든들)', banner.shown && banner.name === '볕든들', JSON.stringify(banner));
check('배너 글씨 20px 이상', banner.size >= 20, `${banner.size}px`);
await sleep(2300);
check('배너는 1.8초 뒤 사라짐', await g(page, () => document.querySelector('#place-banner').hidden));
const chip = await g(page, () => {
  const el = document.querySelector('.zone-chip');
  return { size: parseFloat(getComputedStyle(el).fontSize), text: el.textContent };
});
check('지역 칩 13px', chip.size === 13, `${chip.size}px · ${chip.text}`);

// ── 콩이: E1 전엔 없음 · 시트가 없으면 코드 판 ────────────
check('콩이 걷기 판(코드 판 대체)', await g(page, () => !!window.__game.chars.kong?.down?.length));
check('E1 전엔 콩이가 보이지 않음', await g(page, () => !window.__game.story.villagerVisible('kong')));
check('목록에 있는 초상화 4장·콩이 시트를 실제로 요청', requests.some((u) => /\/assets\/portraits\/dal\.png/.test(u))
  && requests.some((u) => /\/assets\/npcs\/kong\.png/.test(u)));
check('초상화·시트 404 없음', bad.length === 0, bad.slice(0, 3).join(' | '));
check('초상화 4명 불러옴', await g(page, () => Object.keys(window.__game.portraits).length === 4), await g(page, () => Object.keys(window.__game.portraits).join()));
check('초상화 표정 칸 4개씩', await g(page, () => Object.values(window.__game.portraits).every((p) => ['base', 'smile', 'worry', 'surprise'].every((f) => p[f]))));

// ── 초상화가 있으면 대화창에 표정 칸 ──────────────────────
await g(page, () => window.__game.showDialogue('달이', '잡화점 주인', '어서 와요.', 'dal', { face: 'smile' }));
const plain = await g(page, () => ({
  hidden: document.querySelector('#dlg-portrait').hidden,
  grid: document.querySelector('#dialogue').classList.contains('has-portrait'),
  display: getComputedStyle(document.querySelector('#dialogue')).display,
  face: document.querySelector('#dialogue').dataset.face,
}));
check('초상화 칸이 대화창에 붙고 웃음 표정', !plain.hidden && plain.grid && plain.display === 'grid' && plain.face === 'smile', JSON.stringify(plain));
await g(page, () => { document.querySelector('#dialogue').hidden = true; });

// ── E1: 3일차 → 마을 입구에서 장면 ───────────────────────
await endDay(page); await endDay(page);
await g(page, () => window.__game.refresh());
await sleep(300);
await g(page, () => { const m = document.querySelector('#morning'); if (!m.hidden) document.querySelector('#morning-ok').click(); });
check('3일차 E1 시작', await g(page, () => window.__game.story.storyStarted('E1')));
check('E1 뒤 콩이가 보임', await g(page, () => window.__game.story.villagerVisible('kong')));
await g(page, () => window.__game.goScene('village', 8 * 16 + 8, 33 * 16 + 12, 'left'));
await sleep(700);
await g(page, () => window.__game.teleportTile(4, 33));
await page.waitForFunction(() => window.__game.story.sceneOpen(), null, { timeout: 4000 }).catch(() => {});
check('그 장소에 가면 장면 재생', await g(page, () => window.__game.story.sceneOpen()));
const first = await g(page, () => ({ text: document.querySelector('#dlg-text').textContent, name: document.querySelector('#dlg-name').textContent,
  narr: document.querySelector('#dialogue').classList.contains('narration') }));
check('첫 줄은 해설(제안서 3.5 원문)', first.narr && first.text === '큰길 입구에 처음 보는 우편 가방이 서성입니다.', first.text);
// 입력 잠금 — 방향키를 눌러도 움직이지 않음
const before = await g(page, () => ({ x: window.__game.G.player.x, y: window.__game.G.player.y }));
await page.keyboard.down('ArrowUp'); await sleep(400); await page.keyboard.up('ArrowUp');
const after = await g(page, () => ({ x: window.__game.G.player.x, y: window.__game.G.player.y }));
check('장면 중 이동 잠금', before.x === after.x && before.y === after.y, `${JSON.stringify(before)}→${JSON.stringify(after)}`);
await page.keyboard.press('Space'); await sleep(80);
const second = await g(page, () => ({ name: document.querySelector('#dlg-name').textContent, text: document.querySelector('#dlg-text').textContent,
  portraitHidden: document.querySelector('#dlg-portrait').hidden }));
check('Space 로 다음 줄(콩이)', second.name === '콩이' && second.text.startsWith('어라'), JSON.stringify(second));
check('장면에서도 콩이 초상화(곤란 표정)', !second.portraitHidden && await g(page, () => document.querySelector('#dialogue').dataset.face) === 'worry');
// 혼자 하는 마을 — p1 줄은 건너뜀
const seenNames = new Set();
for (let i = 0; i < 12 && await g(page, () => window.__game.story.sceneOpen()); i++) {
  seenNames.add(await g(page, () => document.querySelector('#dlg-text').textContent));
  await page.keyboard.press('Space'); await sleep(60);
}
check('장면 끝까지 넘김', !(await g(page, () => window.__game.story.sceneOpen())));
check('혼자면 친구 줄은 나오지 않음', ![...seenNames].some((t) => t === '길 잃으셨어요?'));
await sleep(500);
await g(page, () => window.__game.refresh());
check('본 장면은 서버에 기록', await g(page, () => window.__game.state.life.story.events.find((e) => e.id === 'E1').seenStart));
await g(page, () => window.__game.teleportTile(6, 33)); await sleep(150);
await g(page, () => window.__game.teleportTile(4, 33)); await sleep(400);
check('본 장면은 다시 나오지 않음', !(await g(page, () => window.__game.story.sceneOpen())));

// ── 건너뛰기(Esc) ───────────────────────────────────────
await g(page, () => { window.__p = window.__game.story.playScene([{ who: 'momo', face: 'base', text: '하나' }, { who: 'momo', face: 'smile', text: '둘' }]); });
await page.keyboard.press('Escape'); await sleep(50);
check('Esc 로 장면 건너뛰기', !(await g(page, () => window.__game.story.sceneOpen())) && (await g(page, () => window.__p)) === false);

// ── 이야기 일 버튼 (모모에게 편지) ───────────────────────
await g(page, () => window.__game.showDialogue('모모', '낚시꾼', '응?', 'momo'));
const job = await g(page, () => ({ hidden: document.querySelector('#dlg-story').hidden, text: document.querySelector('#dlg-story').textContent }));
check('모모 대화에 〈편지 건네기〉 버튼', !job.hidden && job.text === '편지 건네기', JSON.stringify(job));
await page.click('#dlg-story'); await sleep(600);
check('편지 건네기 → 일 A 기록', await g(page, () => !!window.__game.state.life.story.events.find((e) => e.id === 'E1').parts.A));

// ── 콩이와 대화(하트 0 대사) ─────────────────────────────
await g(page, () => {
  const n = window.__game.npcs.find((x) => x.id === 'kong');
  window.__game.teleportTile(Math.round((n.x - 8) / 16), Math.round((n.y - 12) / 16) + 1);
  window.__game.face('up');
});
await sleep(150);
const kongNear = await g(page, () => window.__game.npcNear()?.id);
check('콩이에게 다가가면 대화 대상', kongNear === 'kong', kongNear);
check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await page.close();

// ── 초상화가 있을 때 (테스트 전용 가짜 그림: 브라우저 캔버스로 칸 색만 칠한 256×64) ───────────
console.log('v19 E2E (초상화 있음 · 휴대폰 가로)');
const maker = await browser.newPage();
await maker.goto('about:blank');
const mk = (w, h) => maker.evaluate(([w, h]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  ['#c33', '#3c3', '#33c', '#cc3'].forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 64 + 16, 8, 32, 52); });
  return c.toDataURL('image/png').split(',')[1];
}, [w, h]);
const good = Buffer.from(await mk(256, 64), 'base64');
const wrong = Buffer.from(await mk(64, 64), 'base64');
await maker.close();

const mob = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await mob.route('**/assets/v19-assets.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ chars: [], portraits: ['dal', 'momo'], objs: [] }) }));
await mob.route('**/assets/portraits/dal.png*', (r) => r.fulfill({ contentType: 'image/png', body: good }));
await mob.route('**/assets/portraits/momo.png*', (r) => r.fulfill({ contentType: 'image/png', body: wrong }));
const e2 = [], q2 = [];
await enter(mob, '지은', e2, q2);
await sleep(400);
check('규격 맞는 초상화만 불러옴(모모 64×64 는 무시)', await g(mob, () => Object.keys(window.__game.portraits).join()) === 'dal');
await g(mob, () => window.__game.showDialogue('달이', '잡화점 주인', '고마워요!', 'dal', { face: 'smile' }));
const pv = await g(mob, () => {
  const cv = document.querySelector('#dlg-portrait');
  const px = cv.getContext('2d').getImageData(32, 32, 1, 1).data;
  return { hidden: cv.hidden, w: cv.getBoundingClientRect().width, face: document.querySelector('#dialogue').dataset.face,
    grid: document.querySelector('#dialogue').classList.contains('has-portrait'), rgb: [px[0], px[1], px[2]],
    pix: getComputedStyle(cv).imageRendering };
});
check('초상화 표시 + 웃음 칸(두 번째 칸 색)', !pv.hidden && pv.grid && pv.face === 'smile' && pv.rgb[1] > 150 && pv.rgb[0] < 100, JSON.stringify(pv));
check('휴대폰 가로에선 64px · 픽셀 그대로', Math.round(pv.w) === 64 && /pixelated|crisp/.test(pv.pix), `${pv.w}px ${pv.pix}`);
await g(mob, () => window.__game.story.setFace('surprise', 'dal'));
check('setFace 로 표정 바꾸기', await g(mob, () => document.querySelector('#dialogue').dataset.face) === 'surprise');
await g(mob, () => window.__game.showDialogue('모모', '낚시꾼', '응?', 'momo'));
check('그림 없는 주민은 그 자리에서 초상화 숨김', await g(mob, () => document.querySelector('#dlg-portrait').hidden && !document.querySelector('#dialogue').classList.contains('has-portrait')));
check('페이지 오류 없음(휴대폰)', e2.filter((m) => !/portraits|규격/.test(m)).length === 0, e2.slice(0, 3).join(' | '));
await mob.close();

const desk = await browser.newPage({ viewport: { width: 1280, height: 760 } });
await desk.route('**/assets/v19-assets.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ chars: [], portraits: ['dal'], objs: [] }) }));
await desk.route('**/assets/portraits/dal.png*', (r) => r.fulfill({ contentType: 'image/png', body: good }));
await enter(desk, '유준', [], []);
await g(desk, () => window.__game.showDialogue('달이', '잡화점 주인', '어서 와요.', 'dal'));
const dw = await g(desk, () => document.querySelector('#dlg-portrait').getBoundingClientRect().width);
check('데스크톱 초상화 128px', Math.round(dw) === 128, `${dw}px`);
await desk.close();

await browser.close();
console.log(`\n${pass}/${pass + failN} 통과`);
if (failN) process.exit(1);
