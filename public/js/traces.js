// 포근한 마을 v21 — 마을 생활 흔적(등불·화분·꽃길·깃발)
//
// 회관 단계와 주민 호감도 합계에서 그대로 파생합니다(같은 상태면 늘 같은 자리·같은 그림).
// 충돌 판정에는 넣지 않습니다 — 길을 막으면 안 되니까요. 땅과 오브젝트 사이에 그립니다.
import { G, T } from './core.js';
import { CFG, OBJS, STORY_OBJS, S } from './state.js';
import { ctx } from './view.js';

function heartsTotal() {
  const f = S?.life?.friends || {};
  return Object.values(f).reduce((n, v) => n + (Number(v && v.hearts) || 0), 0);
}

/** 지금 상태에서 보여 줄 흔적 목록 — 최대 10개. 같은 상태면 늘 같은 순서. */
export function traceList() {
  const stage = Number(S?.life?.hall?.stage) || 0;
  const hearts = heartsTotal();
  const out = [];
  if (stage >= 1) out.push({ i: 0, kind: 'pot' });
  if (stage >= 2) out.push({ i: 1, kind: 'lamp' });
  if (stage >= 3) out.push({ i: 4, kind: 'flower' }, { i: 5, kind: 'flower2' });
  if (stage >= 4) out.push({ i: 2, kind: 'flag' });
  if (stage >= 5) out.push({ i: 3, kind: 'lamp' }, { i: 6, kind: 'flower' }, { i: 7, kind: 'flower2' });
  if (hearts >= 8) out.push({ i: 8, kind: 'pot' });
  if (hearts >= 14) out.push({ i: 9, kind: 'lamp' });
  return out;
}

function drawFlowers(cx, baseY, seed, palette) {
  for (let k = 0; k < 3; k++) {
    const ox = ((seed + k * 5) % 9) - 4;
    const oy = (k % 2) * 2;
    const x = Math.round(cx + ox), y = Math.round(baseY - 3 - oy);
    ctx.fillStyle = '#3f7a35';
    ctx.fillRect(x, y, 1, 4);                       // 줄기
    ctx.fillStyle = palette;
    ctx.fillRect(x - 1, y - 2, 3, 2);               // 꽃잎
    ctx.fillRect(x, y - 3, 1, 1);
    ctx.fillStyle = '#f6e7a8';
    ctx.fillRect(x, y - 2, 1, 1);                   // 꽃술
  }
}

function drawTrace(kind, cx, baseY, seed, minute) {
  if (kind === 'flower' || kind === 'flower2') {
    drawFlowers(cx, baseY, seed, kind === 'flower' ? '#e78aa8' : '#e8c14a');
    return;
  }
  const spr = kind === 'pot' ? OBJS.pot : kind === 'lamp' ? OBJS.lamp : kind === 'flag' ? STORY_OBJS.flag : null;
  if (!spr) return;
  const w = spr.width || 16, h = spr.height || 16;
  ctx.drawImage(spr, Math.round(cx - w / 2), Math.round(baseY - h));
  if (kind === 'lamp') {
    const m = minute % 1440;
    const dark = m >= 1140 || m < 420;
    if (dark) {
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 900 + cx);
      ctx.fillStyle = `rgba(255,214,130,${(0.16 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cx, baseY - h + 4, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawTraces(t, minute = 720) {
  if (G.scene !== 'village') return;
  const slots = CFG.traceSlots || [];
  const list = traceList();
  if (!list.length) return;
  for (const it of list) {
    const at = slots[it.i];
    if (!at) continue;
    const cx = at.x * T + T / 2;
    const baseY = (at.y + 1) * T;
    ctx.fillStyle = 'rgba(48,33,22,0.20)';
    ctx.fillRect(cx - 5, baseY - 2, 10, 2);          // 접지 그림자
    drawTrace(it.kind, cx, baseY, at.x * 3 + at.y, minute);
  }
}
