// 포근한 마을 v21 — 머리 위 이모티콘 (코드로 그리는 도트 말풍선)
// 외부 그림 파일 없이 10×10 픽셀 표를 찍어 올립니다. 캐릭터 시트는 건드리지 않습니다.
import { G } from './core.js';
import { ws } from './net.js';
import { sfx } from './audio.js';

export const EMOTES = [
  { id: 'heart', name: '하트', tip: '고마워!' },
  { id: 'hi', name: '인사', tip: '안녕!' },
  { id: 'wow', name: '느낌표', tip: '우와!' },
  { id: 'star', name: '별', tip: '좋아!' },
  { id: 'note', name: '음표', tip: '신나!' },
];
export const EMOTE_MS = 1300;

const ICON_COLOR = { heart: '#e2574c', hi: '#3f7fbf', wow: '#df8a1e', star: '#e6b93a', note: '#5a4b8a' };
const PIXELS = {
  heart: [
    '..........',
    '..XX..XX..',
    '.XXXX.XXXX',
    'XXXXXXXXXX',
    'XXXXXXXXXX',
    '.XXXXXXXX.',
    '..XXXXXX..',
    '...XXXX...',
    '....XX....',
    '..........',
  ],
  hi: [
    '...X......',
    '..XXX.....',
    '..X.XX....',
    '..X.XXX...',
    '.XXX.XX...',
    '.XXXXXX...',
    '..XXXX....',
    '...XXX....',
    '..........',
    '..........',
  ],
  wow: [
    '....XX....',
    '....XX....',
    '....XX....',
    '....XX....',
    '....XX....',
    '..........',
    '....XX....',
    '....XX....',
    '..........',
    '..........',
  ],
  star: [
    '....XX....',
    '....XX....',
    '...XXXX...',
    'XXXXXXXXXX',
    '.XXXXXXXX.',
    '..XXXXXX..',
    '..XXXXXX..',
    '.XXX..XXX.',
    '.XX....XX.',
    '..........',
  ],
  note: [
    '......XXX.',
    '......X.X.',
    '......X...',
    '......X...',
    '..XXXXX...',
    '.XXXXXX...',
    '.XXXXX....',
    '..XXX.....',
    '..........',
    '..........',
  ],
};

/** 머리 위 말풍선 하나. (cx, footY) 는 캐릭터 중심·발 위치(월드 좌표). */
export function drawEmoteBubble(ctx, id, cx, footY, startAt, now) {
  const px = PIXELS[id];
  if (!px) return;
  const life = EMOTE_MS;
  const age = now - startAt;
  if (age < 0 || age > life) return;
  // 톡 튀어나왔다가 끝에서 사라짐
  const pop = Math.min(1, age / 140);
  const fade = age > life - 260 ? Math.max(0, (life - age) / 260) : 1;
  const scale = 0.7 + 0.3 * pop;
  const bob = Math.round(Math.sin(age / 120) * 1);
  const w = 22, h = 18;               // 말풍선(꼬리 포함)
  const bx = Math.round(cx - w / 2) + (0);
  // 캐릭터 시트는 80px 칸이지만 실제 머리 꼭대기는 발에서 약 52px 위입니다(몸 높이 52px).
  // 그래서 말풍선 아랫변을 발에서 56px 위에 둡니다 — 머리 위 4px.
  const by = Math.round(footY - 56 - h) + bob;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(cx, by + h);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -(by + h));
  // 말풍선 바탕 + 테두리
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(bx + 1, by, w - 2, h - 5);
  ctx.fillRect(bx, by + 1, w, h - 7);
  ctx.fillRect(bx + 7, by + h - 5, 4, 2);
  ctx.fillRect(bx + 8, by + h - 3, 2, 2);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(bx + 1, by, w - 2, 1);
  ctx.fillRect(bx, by + 1, 1, h - 7);
  ctx.fillRect(bx + w - 1, by + 1, 1, h - 7);
  ctx.fillRect(bx + 1, by + h - 5, 6, 1);
  ctx.fillRect(bx + 11, by + h - 5, w - 12, 1);
  ctx.fillRect(bx + 7, by + h - 4, 1, 2);
  ctx.fillRect(bx + 10, by + h - 4, 1, 2);
  ctx.fillRect(bx + 8, by + h - 2, 2, 1);
  // 아이콘 10×10 — 1픽셀씩
  const col = ICON_COLOR[id] || '#5a4632';
  ctx.fillStyle = col;
  const ix = Math.round(cx - 5), iy = by + 2;
  for (let y = 0; y < px.length; y++) {
    for (let x = 0; x < px[y].length; x++) {
      if (px[y][x] === 'X') ctx.fillRect(ix + x, iy + y, 1, 1);
    }
  }
  ctx.restore();
}

/** 내 이모티콘 — 바로 내 화면에 띄우고 친구에게도 알립니다. */
export function sendEmote(e) {
  const info = EMOTES.find((x) => x.id === e);
  if (!info) return;
  G.myEmote = { e, until: performance.now() + EMOTE_MS };
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify({ t: 'emote', e })); } catch { /* noop */ }
  }
  sfx('ui');
}
