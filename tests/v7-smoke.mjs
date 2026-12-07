// 실서버 스모크 — 마을을 만들지 않고 화면·아트만 확인
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const SHOT = '/workspace/downloads/cozy-village-pixel-v3';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('desktop ' + e.message));
await page.goto(BASE + '?smoke=' + Date.now(), { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const desk = await page.evaluate(() => ({
  version: document.querySelector('meta[name="app-version"]').content,
  game: !!window.__game,
  charW: window.__game?.chars?.boy?.down?.[0]?.width,
  charH: window.__game?.chars?.boy?.down?.[0]?.height,
  preview: (() => {
    const c = document.querySelector('.char-prev');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n;
  })(),
  title: document.title,
}));
console.log('desktop', JSON.stringify(desk));
await page.screenshot({ path: `${SHOT}/15-production-desktop.png` });

const cm = await browser.newContext({
  viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const pm = await cm.newPage();
pm.on('pageerror', (e) => errors.push('mobile ' + e.message));
await pm.goto(BASE + '?smoke=' + Date.now(), { waitUntil: 'networkidle' });
await pm.waitForTimeout(700);
const mob = await pm.evaluate(() => ({
  rotateHidden: document.getElementById('rotate-hint').hidden,
  slots: document.querySelectorAll('#hotbar .slot').length,
  intro: !document.getElementById('intro').hidden,
}));
console.log('mobile-landscape', JSON.stringify(mob));
await pm.screenshot({ path: `${SHOT}/16-production-mobile-landscape.png` });

const cp = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const pp = await cp.newPage();
await pp.goto(BASE + '?smoke=' + Date.now(), { waitUntil: 'networkidle' });
await pp.waitForTimeout(700);
console.log('portrait-hint', await pp.evaluate(() => !document.getElementById('rotate-hint').hidden));

const health = await (await fetch(BASE + '/health', { cache: 'no-store' })).json();
console.log('health', JSON.stringify(health));
console.log('errors', errors.length ? errors : 'none');
await browser.close();
if (desk.version !== '8.0.0' || desk.charW !== 18 || desk.preview < 200 || !mob.rotateHidden || health.version !== 'v8-pixel') process.exit(1);
