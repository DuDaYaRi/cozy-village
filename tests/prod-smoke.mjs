// 실서버 스모크 테스트 — 데모 마을(RGAQB)을 읽기 전용으로 열어 모바일/데스크톱 화면을 확인합니다.
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v2';
const sess = JSON.parse(fs.readFileSync(new URL('./demo-session.json', import.meta.url))).a;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
let failed = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

async function open(viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await ctx.addInitScript((s) => {
    localStorage.setItem('cozy-village-session', JSON.stringify({ v: s.v, p: s.p, t: s.t }));
  }, sess);
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(t);
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(3300);
  // 새 날 아침 시트가 떠 있으면 닫고 HUD를 확인합니다.
  if (await page.evaluate(() => !document.querySelector('#modal').hidden)) {
    await page.tap('#modal .modal-close').catch(() => {});
    await page.waitForTimeout(500);
  }
  return { ctx, page };
}

const M = await open({ width: 390, height: 844 }, true);
const m = M.page;
const ms = await m.evaluate(() => ({
  code: window.__cozy.state?.village.code,
  players: window.__cozy.state?.players.map((p) => p.name),
  mobile: window.__cozy.mobile,
  fab: getComputedStyle(document.querySelector('.chat-fab')).display,
  bar: getComputedStyle(document.querySelector('.chatbar')).display,
  act: document.querySelector('#action-btn').innerText.replace(/\n/g, ' '),
  overflow: document.documentElement.scrollWidth - innerWidth,
}));
check('실서버 모바일: 데모 마을(RGAQB)이 열린다', ms.code === 'RGAQB' && ms.players.length === 2, JSON.stringify(ms.players));
check('실서버 모바일: 접이식 채팅과 컨텍스트 A 버튼이 동작한다', ms.mobile && ms.fab === 'grid' && ms.bar === 'none' && ms.overflow <= 0, `${ms.fab}/${ms.bar}/${ms.act}`);
await m.screenshot({ path: `${OUT}/12-실서버-모바일.png` });
await M.ctx.close();

const D = await open({ width: 1280, height: 800 }, false);
const dp = D.page;
const ds = await dp.evaluate(() => ({
  mobile: window.__cozy.mobile,
  bar: getComputedStyle(document.querySelector('.chatbar')).display,
  fab: getComputedStyle(document.querySelector('.chat-fab')).display,
  zoom: window.__cozy.G.zoom,
  overflow: document.documentElement.scrollWidth - innerWidth,
}));
check('실서버 데스크톱: 기존 상시 채팅창 레이아웃', !ds.mobile && ds.bar === 'flex' && ds.fab === 'none' && ds.overflow <= 0, JSON.stringify(ds));
await dp.screenshot({ path: `${OUT}/13-실서버-데스크톱.png` });
await D.ctx.close();

check('실서버 콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed}개 실패` : '\n실서버 스모크 통과');
process.exit(failed ? 1 : 0);
