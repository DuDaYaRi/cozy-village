// 로컬 화면 점검: 마을/대화/집 안/꾸미기/두 사람/모바일
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || 'tests/shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const mk = async (viewport) => {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  return { ctx, page };
};

const a = await mk({ width: 1280, height: 800 });
await a.page.goto(BASE, { waitUntil: 'networkidle' });
await a.page.fill('#name-input', '유준');
await a.page.click('#enter-btn');
await a.page.waitForTimeout(1500);
await a.page.screenshot({ path: `${OUT}/01-village.png` });

const st = await a.page.evaluate(() => window.__cozy.state);
const code = st.village.code;
const meId = st.me.id;
console.log('village', code, 'players', st.players.length);

// 달이에게 말 걸기
await a.page.evaluate(() => { window.__cozy.G.pos.x = 590; window.__cozy.G.pos.y = 862; });
await a.page.waitForTimeout(250);
await a.page.keyboard.press('e');
await a.page.waitForTimeout(450);
const dlg = await a.page.evaluate(() => document.querySelector('#dlg-text').textContent);
console.log('dialogue:', dlg);
await a.page.screenshot({ path: `${OUT}/02-dialogue.png` });
await a.page.evaluate(() => document.querySelector('#dialogue .close').click());

// 집 안
await a.page.evaluate(() => { const s = window.__cozy.state; window.__cozy.enterHouse(s.houses[0]); });
await a.page.waitForTimeout(600);
await a.page.screenshot({ path: `${OUT}/03-interior-empty.png` });
console.log('scene', await a.page.evaluate(() => window.__cozy.G.scene));

// 꾸미기 모드
await a.page.click('#decor-btn');
await a.page.waitForTimeout(400);
await a.page.screenshot({ path: `${OUT}/04-decor.png` });
console.log('tray items', await a.page.evaluate(() => document.querySelectorAll('.tray-item').length));

// 두 번째 사람 입장
const b = await mk({ width: 1280, height: 800 });
await b.page.goto(BASE, { waitUntil: 'networkidle' });
await b.page.click('.tab[data-tab="join"]');
await b.page.fill('#code-input', code);
await b.page.fill('#name-input', '지우');
await b.page.click('.pick[data-char="girl"]');
await b.page.click('#enter-btn');
await b.page.waitForTimeout(1800);
console.log('players now', await b.page.evaluate(() => window.__cozy.state.players.map((p) => p.name)));

// 지우를 유준 근처로 보내고 채팅
await b.page.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 470; G.pos.y = 640; });
await a.page.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 900; G.pos.y = 660; });
await b.page.waitForTimeout(600);
await b.page.fill('#chat-input', '유준아, 나 왔어!');
await b.page.press('#chat-input', 'Enter');
await a.page.waitForTimeout(900);
console.log('remote bubble', await a.page.evaluate(() => [...window.__cozy.G.remotes.values()].map((r) => r.bubble?.text)));
await a.page.screenshot({ path: `${OUT}/05-two-players.png` });

// 모바일
const m = await mk({ width: 390, height: 844 });
await m.page.goto(BASE, { waitUntil: 'networkidle' });
await m.page.fill('#name-input', '모바일');
await m.page.click('#enter-btn');
await m.page.waitForTimeout(1400);
await m.page.screenshot({ path: `${OUT}/06-mobile.png` });

console.log('errors', errors.slice(0, 10));
console.log('ME', meId);
await browser.close();
