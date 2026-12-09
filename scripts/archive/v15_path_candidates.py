#!/usr/bin/env python3
"""v15 조약돌 돌길 후보 시트를 굽습니다 (개발용 비교 스크립트).

같은 `cozy_art` 파이프라인(무봉제 주기 시트 · 코지 톤 커브 · 틈새 이끼)으로
여러 원화 후보를 256×256 path 시트로 구워 나란히 비교합니다.
평균색은 기존 path 시트에 맞춰, 이웃한 광장 타일 톤이 흔들리지 않게 합니다.

사용: python3 scripts/v15_path_candidates.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # archive/ 에서 scripts/ 의 cozy_art 를 씁니다
from cozy_art import flatten_cells, ground_sheet, match_mean, moss_joints  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]  # scripts/archive/ → 저장소 루트
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-cozy-tone-v3' / 'src'
OUT = ROOT.parent.parent / 'downloads' / 'cozy-village-cozy-tone-v3' / 'candidates'
REF = ROOT.parent.parent / 'downloads' / 'cozy-village-cozy-tone-v3' / '_before' / 'path-before.png'

# name: (원화, 옵션)
CANDS = {
    'a': dict(f='tex_path_small_a.png', moss=0.20, flat=0.0, colors=128, ramp=0.18),
    'b': dict(f='tex_path_small_b.png', moss=0.22, flat=0.0, colors=128, ramp=0.18),
    'c': dict(f='tex_path_small_c.png', moss=0.20, flat=0.0, colors=128, ramp=0.18),
    'b2': dict(f='tex_path_small_b.png', moss=0.22, flat=0.6, colors=128, ramp=0.18, crop=0.86),
}


def bake(name: str, opt: dict) -> Image.Image:
    path = SRC / opt['f']
    img = ground_sheet(path, base=256, crop_frac=opt.get('crop', 1.0), colors=opt['colors'],
                       ramp=opt['ramp'])
    if opt.get('moss'):
        img = moss_joints(img, amount=opt['moss'])
    if opt.get('flat'):
        img = flatten_cells(img, strength=opt['flat'])
    if REF.exists():
        img = match_mean(img, Image.open(REF).convert('RGB'), 1.0)
    dst = OUT / name / 'path.png'
    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, optimize=True)
    return img


if __name__ == '__main__':
    for name, opt in CANDS.items():
        p = bake(name, opt)
        print(name, p.size, (OUT / name / 'path.png'))
