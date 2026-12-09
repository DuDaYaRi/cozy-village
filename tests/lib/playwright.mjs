// 이 프로젝트의 브라우저 테스트가 함께 쓰는 Playwright 로더.
// 프로젝트 node_modules → 전역 설치(NODE_PATH) 순서로 찾습니다.
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

function load() {
  try {
    return require('playwright');
  } catch {
    for (const dir of (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)) {
      try { return require(path.join(dir, 'playwright')); } catch { /* 다음 경로 */ }
    }
    throw new Error('playwright 를 찾지 못했습니다. `npm i -D playwright` 로 설치해 주세요.');
  }
}

export const { chromium } = load();
