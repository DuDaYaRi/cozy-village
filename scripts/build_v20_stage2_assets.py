#!/usr/bin/env python3
"""v20 2단계 — 새 채집 소품(산딸기 덤불·묘목)을 게임 픽셀 크기로 굽는 빌더.

원화는 `images` 도구로 만든 `downloads/cozy-village-v20-stage2/src/` 의 마젠타 배경 PNG 입니다.
알파 매팅·톤 보정·정규화 후 `public/assets/world/objs/` 에 넣습니다.
  · berry_bush.png → berry_bush.png (34×28, 하단 가운데 앵커)
  · sapling.png    → sapling.png    (20×34, 하단 가운데 앵커)

사용:
  python3 scripts/build_v20_stage2_assets.py            # 굽기
  python3 scripts/build_v20_stage2_assets.py --check    # 원화·결과 크기만 확인
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cozy_art import fit_sprite, key_magenta  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-v20-stage2' / 'src'
OUT = ROOT / 'public' / 'assets' / 'world' / 'objs'

ITEMS = {
    'berry_bush': ('berry_bush.png', 34, 28, dict(sat=0.90, contrast=0.96, cream=0.04)),
    'sapling': ('sapling.png', 20, 34, dict(sat=0.92, contrast=0.97, cream=0.03)),
}


def main() -> int:
    dry = '--check' in sys.argv
    for out_name, (fname, w, h, tone) in ITEMS.items():
        path = SRC / fname
        if not path.exists():
            print(f'  ! 원화 없음: {path}')
            return 1
        img = fit_sprite(key_magenta(path), w, h, **tone)
        if dry:
            print(f'  {out_name}: 원화 {path.name} → 목표 {w}×{h}, 결과 {img.width}×{img.height}')
            continue
        OUT.mkdir(parents=True, exist_ok=True)
        img.save(OUT / f'{out_name}.png', optimize=True)
        print(f'  {out_name}.png {img.width}×{img.height}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
