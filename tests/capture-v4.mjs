// 포근한 마을 v4 — 보고용 스크린샷
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = '/workspace/downloads/cozy-village-v4';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function waitMidStep(page) {
  // 발을 딛는 순간(위상 π의 배수) 근처에서 한 장 찍습니다.
  for (let i = 0; i < 30; i++) {
    const ok = await page.evaluate(() => {
      const G = window.__cozy.G;
      const s = Math.abs(Math.sin(G.walk.phase));
      return G.walk.blend > 0.7 && s > 0.75 && window.__cozy.dustCount > 0;
    });
    if (ok) return true;
    await sleep(45);
  }
  return false;
}

try {
  // ── 데스크톱 ──
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', '유준');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])');
  await sleep(1500);
  await page.evaluate(() => {
    const G = window.__cozy.G;
    G.pos.x = 900; G.pos.y = 760; G.walk.lx = 900; G.walk.ly = 760;
  });
  await sleep(600);
  await page.screenshot({ path: `${OUT}/1-데스크톱-근접-화각.png` });

  // 걷는 순간 (흙먼지 + 보행 프레임)
  await page.keyboard.down('ArrowRight');
  const gotDust = await waitMidStep(page);
  await page.screenshot({ path: `${OUT}/2-데스크톱-걷기-모션.png` });
  await page.keyboard.up('ArrowRight');
  console.log('pc walk dust frame', gotDust);

  // 집 안
  await page.evaluate(() => {
    const h = window.__cozy.state.houses[0];
    window.__cozy.enterHouse(h);
    const G = window.__cozy.G;
    G.pos.x = 130; G.pos.y = 210;
  });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/3-집-안-포근한-화각.png` });

  // 주민이 걷는 모습
  await page.evaluate(() => {
    const G = window.__cozy.G;
    window.__cozy.leaveHouse();
    G.pos.x = 620; G.pos.y = 900;
  });
  await sleep(1400);
  await page.screenshot({ path: `${OUT}/4-주민-걷는-마을.png` });

  console.log('pc zoom', await page.evaluate(() => window.__cozy.G.zoom), 'errors', errs);
  await ctx.close();

  // ── 모바일 ──
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => errs.push('[m] ' + e.message));
  await mp.goto(BASE, { waitUntil: 'networkidle' });
  await mp.fill('#name-input', '지우');
  await mp.tap('#enter-btn');
  await mp.waitForSelector('#hud:not([hidden])');
  await sleep(1500);
  await mp.evaluate(() => {
    const G = window.__cozy.G;
    G.pos.x = 900; G.pos.y = 760; G.walk.lx = 900; G.walk.ly = 760;
  });
  await sleep(600);
  await mp.screenshot({ path: `${OUT}/5-모바일-근접화각-조이스틱.png` });

  // 플로팅 조이스틱 — 왼쪽 아래 빈 곳을 누른 채 걷기
  await mp.mouse.move(140, 600);
  await mp.mouse.down();
  await sleep(100);
  await mp.mouse.move(150, 522, { steps: 4 });
  await sleep(750);
  await mp.screenshot({ path: `${OUT}/6-모바일-플로팅-조이스틱-걷기.png` });
  await mp.mouse.up();
  await sleep(400);
  console.log('mobile zoom', await mp.evaluate(() => window.__cozy.G.zoom), 'errors', errs);
  await mctx.close();
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
await browser.close();
