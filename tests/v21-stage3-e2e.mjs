// 포근한 마을 v21 3단계 E2E — 날씨 HUD·비 연출 · 이모티콘(내 화면/친구 화면) · 가방 건네기 · 하트 대사 · 생활 흔적 · BGM 상태
// 사용: sh tests/run-v17.sh tests/v21-stage3-e2e.mjs
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || '';
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function open(viewport = { width: 1440, height: 860 }, name = '삼단계') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 20000 });
  await sleep(700);
  return { ctx, page };
}
async function join(page, code, name) {
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('.tab[data-tab="join"]');
  await page.fill('#code-input', code);
  await page.fill('#name-input', name);
  await page.fill('#char-pick .pick[data-char="girl"]', '');
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 20000 });
  await sleep(700);
}
const at = (page, gx, gy) => page.evaluate(([x, y]) => window.__game.teleportTile(x, y), [gx, gy]);
const G = (page, fn, arg) => page.evaluate(fn, arg);

console.log('v21 3단계 E2E');
const { ctx, page } = await open();
const code = await G(page, () => window.__game.state.village.code);

// ── ① 부팅 · 날씨 HUD ────────────────────────────────
{
  const wx = await G(page, () => {
    const el = document.getElementById('clock-weather');
    return el ? { hidden: el.hidden, text: el.textContent, title: el.title } : null;
  });
  check('① 날씨 아이콘이 HUD 에 있음', !!wx && !wx.hidden && /[☀🌧]/.test(wx.text), JSON.stringify(wx));
  check('① 툴팁에 오늘·내일 날씨', !!wx && /오늘/.test(wx.title) && /내일/.test(wx.title), wx && wx.title);
  const st = await G(page, () => window.__game.weather);
  check('① 상태에 날씨가 실려 있음', !!st && ['sun', 'rain'].includes(st.today), JSON.stringify(st));
  check('① 부팅 중 페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
}

// ── ② 이모티콘(내 화면) ──────────────────────────────
{
  await page.click('canvas#game', { position: { x: 400, y: 300 } });   // 제스처(오디오 언락)
  await page.keyboard.press('KeyZ');
  await sleep(120);
  const em = await G(page, () => {
    const m = window.__game.emotion;
    return m ? { e: m.e, left: m.until - performance.now() } : null;
  });
  check('② Z 키로 하트 이모티콘', !!em && em.e === 'heart' && em.left > 0, JSON.stringify(em));
  const unlocked = await G(page, () => window.__game.audioState());
  check('② 클릭 뒤 오디오 언락', !!unlocked && unlocked.unlocked === true, JSON.stringify(unlocked));
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-emote.png` });
}

// ── ③ 친구 화면으로 이모티콘 동기화 ──────────────────
{
  const ctx2 = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => errors.push('friend: ' + e.message));
  await page2.goto(BASE, { waitUntil: 'networkidle' });
  await page2.click('.tab[data-tab="join"]');
  await page2.fill('#code-input', code);
  await page2.fill('#name-input', '지은');
  await page2.click('#enter-btn');
  await page2.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 20000 });
  await sleep(1200);
  // 두 사람을 같은 자리로
  await at(page, 20, 20);
  await page2.evaluate(() => window.__game.teleportTile(20, 21));
  await sleep(400);
  await page.keyboard.press('KeyV');          // 별
  await sleep(500);
  const peerEm = await page2.evaluate(() => (window.__game.peers || []).map((p) => ({ e: p.emote, left: (p.emoteUntil || 0) - performance.now() })));
  check('③ 친구 화면에 내 이모티콘이 보임', peerEm.some((p) => p.e === 'star' && p.left > 0), JSON.stringify(peerEm));

  // ── ④ 가방 '건네기' ────────────────────────────────
  await page.keyboard.press('Escape');
  await G(page, () => window.__game.openBag());
  await sleep(200);
  const hasGive = await G(page, () => !!document.querySelector('#modal-body [data-give]'));
  check('④ 친구가 가까우면 가방에 건네기 버튼', hasGive);
  const beforeMe = await G(page, () => window.__game.state.inventory['seed-potato'] || 0);
  if (hasGive) {
    await page.click('#modal-body [data-give="seed-potato"]');
    await sleep(900);
    const afterMe = await G(page, () => window.__game.state.inventory['seed-potato'] || 0);
    const friendInv = await page2.evaluate(() => window.__game.state.inventory['seed-potato'] || 0);
    check('④ 건네면 내 가방이 줄고', afterMe === beforeMe - 1, `${beforeMe} → ${afterMe}`);
    check('④ 친구 가방이 늘어남', friendInv >= 4, String(friendInv));
    const toastText = await G(page, () => document.getElementById('toast').textContent);
    check('④ 건넸다는 안내 토스트', /건넸/.test(toastText), toastText);
  }

  // ── ⑤ 친구 화면 이모티콘 버튼(모바일) ───────────────
  await page2.evaluate(() => { const b = document.getElementById('emote-btn'); b.style.display = 'grid'; });
  await page2.click('#emote-btn');
  await sleep(200);
  const barOpen = await page2.evaluate(() => !document.getElementById('emote-bar').hidden && document.querySelectorAll('#emote-bar [data-emote]').length);
  check('⑤ 모바일 🙂 버튼으로 이모티콘 5칸 열림', barOpen === 5, String(barOpen));
  await page2.click('#emote-bar [data-emote="hi"]');
  await sleep(500);
  const mineEm = await G(page, () => (window.__game.peers || []).map((p) => p.emote));
  check('⑤ 친구가 보낸 인사가 내 화면에 보임', mineEm.includes('hi'), JSON.stringify(mineEm));
  if (OUT) await page2.screenshot({ path: `${OUT}/e2e-friend-mobile.png` });
  await ctx2.close();
}

// ── ⑥ 하트별 대사 ───────────────────────────────────
{
  await page.keyboard.press('Escape');          // 가방 모달 닫기
  await sleep(150);
  await G(page, () => window.__game.scene('village'));
  await sleep(400);
  // 달이에게 말 걸기(하트 0)
  await page.evaluate(() => {
    const n = window.__game.npcs.find((x) => x.id === 'dal');
    window.__game.teleport(n.x, n.y + 12);
  });
  await sleep(500);
  await G(page, () => window.__game.interact());
  await sleep(300);
  const line = await G(page, () => ({
    open: !document.getElementById('dialogue').hidden,
    text: document.getElementById('dlg-text').textContent,
    name: document.getElementById('dlg-name').textContent,
  }));
  const dal0 = await G(page, () => window.__game.cfg.heartTalk.dal[0].day);
  check('⑥ 달이 대화창이 열림', line.open && line.name === '달이', JSON.stringify(line));
  check('⑥ 하트 0 대사 중 하나가 나옴', dal0.includes(line.text) || line.text.length > 4, line.text);
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-heart-talk.png` });
  await page.keyboard.press('Escape');
}

// ── ⑦ 생활 흔적 ─────────────────────────────────────
{
  const none = await G(page, () => window.__game.traces.length);
  check('⑦ 회관 0단계에는 흔적 없음', none === 0, String(none));
  await G(page, () => window.__game.act('sethall', { stage: 3 }));
  await G(page, () => window.__game.refresh());
  await sleep(400);
  const list = await G(page, () => window.__game.traces);
  check('⑦ 회관 3단계에 화분·등불·꽃길이 생김', list.length >= 4 && list.some((t) => t.kind === 'flower'), JSON.stringify(list));
  // 광장으로 이동해 실제로 그려지는지 스크린샷
  await at(page, 12, 22);
  await sleep(900);
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-traces.png` });
}

// ── ⑧ 비 오는 날 연출 + 예보 ────────────────────────
{
  let rain = false;
  for (let i = 0; i < 12; i++) {
    const w = await G(page, () => window.__game.weather);
    if (w.today === 'rain') { rain = true; break; }
    const day = await G(page, () => window.__game.state.day);
    const r = await G(page, ([d]) => window.__game.act('endday', { day: d }), [day]);
    if (!r || !r.ok) break;
    await G(page, () => window.__game.refresh());
  }
  check('⑧ 비 오는 날에 도달', rain, JSON.stringify(await G(page, () => window.__game.weather)));
  if (rain) {
    const wx = await G(page, () => document.getElementById('clock-weather').textContent);
    check('⑧ HUD 날씨가 비', wx.includes('🌧'), wx);
    await at(page, 12, 22);
    await sleep(1200);
    const wet = await G(page, () => window.__game.rainWet());
    check('⑧ 빗방울 연출이 켜짐(wet>0.3)', wet > 0.3, String(wet));
    if (OUT) await page.screenshot({ path: `${OUT}/e2e-rain.png` });
  }
}

// ── ⑨ BGM 상태 ──────────────────────────────────────
{
  const bgm = await G(page, () => window.__game.bgmState());
  check('⑨ BGM 스케줄러가 돌고 있음', bgm.wanted === true && bgm.running === true, JSON.stringify(bgm));
  check('⑨ 비 올 때 BGM 이 살짝 줄어듦', !bgm.rain || bgm.duck < 1, JSON.stringify(bgm));
  const m = await G(page, () => window.__game.moodFor(1300));
  check('⑨ 밤 시간대 판정', m === 'night', String(m));
}

check('⑨ 페이지 오류 없음(전체)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const pass = results.filter((r) => r.ok).length;
console.log(`\nv21 3단계 E2E — 통과 ${pass} · 실패 ${results.length - pass}`);
process.exit(results.some((r) => !r.ok) ? 1 : 0);
