#!/usr/bin/env python3
"""v11 주민 시트 — v10 과 같은 파이프라인으로 유준·지은과 같은 밀도의 도트를 굽습니다.

입력: downloads/cozy-village-pixel-v11/src/{dal,momo,bori}-a.png (3행 정면·후면·좌측 × 4프레임)
출력: public/assets/chars/{dal,momo,bori}.png
      downloads/cozy-village-pixel-v11/review/<key>-x4.png
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_v10_char_sheets as B  # noqa: E402

B.SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v11' / 'src'
B.REVIEW = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v11' / 'review'

# key: (파일, 목표 높이 px) — 유준 52 · 지은 50 에 맞춥니다
CHARS = {
    'dal': ('dal-a.png', 46),
    'momo': ('momo-a.png', 44),
    'bori': ('bori-a.png', 47),
}

if __name__ == '__main__':
    for key in (sys.argv[1:] or list(CHARS)):
        fname, target = CHARS[key]
        B.build(key, fname, target)
