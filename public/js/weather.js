// 포근한 마을 v21 — 시드 기반 날씨 (서버·클라이언트 공용)
//
// 이 파일은 두 곳에서 함께 씁니다.
//  · Worker: src/worker.js · src/day.js · src/life.js 가 `../public/js/weather.js` 로 import
//  · 브라우저: public/js/state.js · hud.js 가 그대로 ES 모듈로 import
// 그래서 어느 쪽에도 다른 모듈을 import 하지 않는 순수 함수만 둡니다.
//
// 규칙
//  · 1일차는 늘 맑음(첫날 안내를 방해하지 않게).
//  · (마을, 날짜) 해시가 RAIN_PCT 미만이면 비.
//  · 비가 2일 넘게 이어지지 않습니다(3일째는 맑음) — 자동 물주기가 사흘씩 겹치지 않게.
//  · 같은 마을·같은 날이면 접속자 누구나, 서버도 클라이언트도 같은 결과를 봅니다.

export const RAIN_PCT = 25;      // ChatGPT·젬민 검토 반영: 25% (4일에 하루꼴)
export const MAX_RAIN_RUN = 2;   // 연속 비 최대 일수

/** FNV-1a 32비트 — 부호 없는 정수로 고정해야 서버(V8)·브라우저가 같은 값을 냅니다. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 그날의 '원래' 추첨 결과(연속 제한 전). */
function rollRain(village, day) {
  return (fnv1a(village + ':' + day) % 100) < RAIN_PCT;
}

/** 'sun' | 'rain' */
export function weatherOf(village, day) {
  const d = Math.floor(Number(day) || 0);
  if (d <= 1) return 'sun';
  if (!rollRain(village, d)) return 'sun';
  for (let n = 1; n <= MAX_RAIN_RUN; n++) {
    const p = d - n;
    if (p <= 1 || !rollRain(village, p)) return 'rain';   // 앞에서 비가 끊겼으니 오늘은 비
  }
  return 'sun';                                           // 앞 이틀이 모두 비 → 오늘은 맑음
}

export function isRain(village, day) {
  return weatherOf(village, day) === 'rain';
}
