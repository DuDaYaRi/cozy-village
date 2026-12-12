// 포근한 마을 v21 — 하트 단계별 대사 고르기 (클라이언트)
// 정본 데이터는 /api/config 의 `heartTalk`(서버 src/talk.js)로 내려옵니다.
// 같은 하트라도 매일 같은 말이 반복되지 않게 (날짜 + 하트 + 대화 횟수 + 주민) 로 고릅니다.

function salt(id) {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  return n % 7;
}

function fallbackLine(cfg, id, hearts) {
  const hl = cfg?.villagerLife?.[id]?.heartLines || [];
  if (!hl.length) return null;
  const i = Math.max(0, Math.min(hl.length - 1, Number(hearts) || 0));
  const arr = hl[i] || [];
  return arr.length ? arr : null;
}

/**
 * 오늘 첫 대화에 쓸 하트 대사 한 줄. (비·밤 전용은 그날 첫 대화에서만)
 * ctx: { day, talkN, rain, night }
 */
export function pickHeartLine(cfg, id, hearts, ctx = {}) {
  const h = Math.max(0, Math.min(5, Number(hearts) || 0));
  const day = Number(ctx.day) || 1;
  const talkN = Number(ctx.talkN) || 0;
  const tone = cfg?.heartTalk?.[id]?.[h];
  if (!tone) {
    const fb = fallbackLine(cfg, id, h);
    return fb ? fb[talkN % fb.length] : null;
  }
  if (talkN === 0 && ctx.rain && tone.rain?.length) return tone.rain[day % tone.rain.length];
  if (talkN === 0 && ctx.night && tone.night?.length) return tone.night[day % tone.night.length];
  const pool = tone.day?.length ? tone.day : fallbackLine(cfg, id, h);
  if (!pool || !pool.length) return null;
  return pool[(day * 3 + h + talkN + salt(id)) % pool.length];
}
