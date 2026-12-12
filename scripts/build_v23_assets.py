#!/usr/bin/env python3
"""v23 — 빈 구역 생활 소품(모닥불·과일나무·상자·통·돗자리)을 게임 픽셀 크기로 굽는 빌더.

원화는 `images` 도구로 만든 마젠타 배경 PNG (`downloads/cozy-village-v23/src/`) 입니다.
알파 매팅·톤 보정·정규화 후 `public/assets/world/objs/` 에 넣습니다.
  · campfire.png    (32×28, 하단 가운데 앵커)
  · fruit_tree.png  (76×96, 하단 가운데 앵커)
  · crate.png       (18×16, 칸 안)
  · barrel.png      (16×20, 칸 안)
  · picnic.png      (48×32, 평면 · 충돌 없음) — 원화에서 잔디 테두리를 잘라 내고 천만 남깁니다.

사용:
  python3 scripts/build_v23_assets.py            # 굽기
  python3 scripts/build_v23_assets.py --check    # 원화·결과 크기만 확인
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cozy_art import fit_sprite, key_magenta  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-v23' / 'src'
OUT = ROOT / 'public' / 'assets' / 'world' / 'objs'

# 이름: (원화 파일, 목표 w, 목표 h, 톤, 자를 상자(px))
ITEMS = {
    'campfire': ('campfire.png', 32, 28, dict(sat=1.04, contrast=1.05, cream=0.02), None),
    'fruit_tree': ('fruit_tree.png', 72, 92, dict(sat=0.86, contrast=0.98, cream=0.07), None),
    'crate': ('crate.png', 18, 16, dict(sat=1.00, contrast=1.05, cream=0.02), None),
    'barrel': ('barrel.png', 16, 20, dict(sat=1.00, contrast=1.05, cream=0.02), None),
    # 돗자리 원화(picnic2)는 잔디 테두리가 함께 그려져 있어, 천+술 장식 안쪽만 잘라 씁니다.
    'picnic': ('picnic2.png', 48, 32, dict(sat=0.96, contrast=1.03, cream=0.04), (120, 202, 924, 818)),
}


def main() -> int:
    dry = '--check' in sys.argv
    for out_name, (fname, w, h, tone, crop) in ITEMS.items():
        path = SRC / fname
        if not path.exists():
            print(f'  ! 원화 없음: {path}')
            return 1
        img = key_magenta(path, crop=crop)
        img = fit_sprite(img, w, h, **tone)
        if dry:
            print(f'  {out_name}: 원화 {path.name} → 목표 {w}×{h}, 결과 {img.width}×{img.height}')
            continue
        OUT.mkdir(parents=True, exist_ok=True)
        img.save(OUT / f'{out_name}.png', optimize=True)
        print(f'  {out_name}.png {img.width}×{img.height}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
