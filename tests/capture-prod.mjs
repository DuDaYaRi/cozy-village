// 실서버 스크린샷 캡처 (데모 마을 RGAQB)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v1';
const demo = JSON.parse(fs.readFileSync('tests/demo-session.json', 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function open(session, viewport, mobile = false) {
  const ctx = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
  });
  await ctx.addInitScript((s) => {
    localStorage.setItem('cozy-village-session', JSON.stringify(s));
  }, session);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(1200);
  return { ctx, page };
}

const A = await open(demo.a, { width: 1440, height: 900 });
const B = await open(demo.b, { width: 1440, height: 900 });
const pa = A.page, pb = B.page;

const setPos = (page, x, y, dir = 'down') => page.evaluate(([px, py, d]) => {
  const G = window.__cozy.G;
  G.scene = 'village';
  G.pos.x = px; G.pos.y = py; G.dir = d;
}, [x, y, dir]);

// 1. 마을 전경 + 두 사람 + 말풍선
await setPos(pa, 900, 700, 'up');
await setPos(pb, 1000, 706, 'left');
await pa.waitForTimeout(800);
await pb.fill('#chat-input', '여기 진짜 포근하다 🌸');
await pb.press('#chat-input', 'Enter');
await pa.waitForTimeout(700);
await pa.screenshot({ path: `${OUT}/1-마을-전경.png` });

// 2. 주민 대화
await setPos(pa, 590, 864, 'up');
await pa.waitForTimeout(600);
await pa.keyboard.press('e');
await pa.waitForTimeout(600);
await pa.screenshot({ path: `${OUT}/2-주민-대화.png` });
await pa.evaluate(() => document.querySelector('#dialogue .close').click());

// 3. 상점
await setPos(pa, 900, 470, 'up');
await pa.waitForTimeout(500);
await pa.click('#shop-btn');
await pa.waitForTimeout(500);
await pa.screenshot({ path: `${OUT}/3-가구-상점.png` });
await pa.click('#modal-body [data-close]');

// 4. 집 안 꾸미기 (둘 다 집에)
await pa.evaluate(() => { const s = window.__cozy.state; window.__cozy.enterHouse(s.houses.find(h => h.id === s.me.houseId)); });
await pa.waitForTimeout(700);
await pb.evaluate(() => { const s = window.__cozy.state; window.__cozy.enterHouse(s.houses.find(h => h.id !== s.me.houseId)); });
await pb.waitForTimeout(900);
await pb.evaluate(() => { const G = window.__cozy.G; G.pos.x = 300; G.pos.y = 330; G.dir = 'left'; });
await pa.evaluate(() => { const G = window.__cozy.G; G.pos.x = 210; G.pos.y = 250; G.dir = 'up'; });
await pa.waitForTimeout(900);
await pa.screenshot({ path: `${OUT}/4-집-안.png` });
await pa.click('#decor-btn');
await pa.waitForTimeout(600);
await pa.screenshot({ path: `${OUT}/5-꾸미기-모드.png` });
await pa.click('#decor-done');

// 5. 증축한 집 외관
await pa.evaluate(() => window.__cozy.leaveHouse());
await pb.evaluate(() => window.__cozy.leaveHouse());
await pa.waitForTimeout(600);
await setPos(pa, 420, 690, 'up');
await setPos(pb, 520, 680, 'left');
await pa.waitForTimeout(900);
await pa.screenshot({ path: `${OUT}/6-증축한-집.png` });

// 6. 넓은 방(다락)
await pa.evaluate(() => { const s = window.__cozy.state; window.__cozy.enterHouse(s.houses.find(h => h.id === s.me.houseId)); });
await pa.waitForTimeout(900);
await pa.evaluate(() => { const G = window.__cozy.G; G.pos.x = 216; G.pos.y = 250; });
await pa.waitForTimeout(600);
await pa.screenshot({ path: `${OUT}/7-넓은-방.png` });

// 7. 모바일
const M = await open(demo.a, { width: 390, height: 844 }, true);
const pm = M.page;
await pm.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 900; G.pos.y = 700; });
await pm.waitForTimeout(900);
await pm.screenshot({ path: `${OUT}/8-모바일.png` });

console.log('errors', errors.slice(0, 5));
console.log(fs.readdirSync(OUT).join('\n'));
await browser.close();
