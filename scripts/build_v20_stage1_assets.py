#!/usr/bin/env python3
"""v20 1단계 — 커진 오브젝트 원화를 게임 픽셀 크기로 굽는 빌더.

캐릭터 시트(64×80 셀 PNG)는 **손대지 않습니다**. 대신 캐릭터 몸 높이 52px 를 기준으로
나무·집·회관·상점·작물·분수를 키운 새 원화(`downloads/cozy-village-v20/src`)를
알파 매팅·톤 보정·정규화해 `public/assets/world` 에 넣습니다.

  · 구조물(집·잡화점·회관·이웃집·나무·분수) → objs/*.png (타일 하단 가운데 앵커)
  · 작물 4종 × 4단계 → crops/*.png (칸 하단 가운데 앵커, 다 자란 키 44px)

사용:
  python3 scripts/build_v20_stage1_assets.py            # 굽기
  python3 scripts/build_v20_stage1_assets.py --check    # 원화·결과 크기만 확인
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cozy_art import crop_alpha, fit_sprite, key_magenta, premul_resize, quantize, grade  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-v20' / 'src'
OUT = ROOT / 'public' / 'assets' / 'world'

# 원화 파일, 목표 가로, 목표 세로, 톤(채도·대비·크림 혼합)
OBJS = {
    'tree':        ('tree_big.png',  89, 124, dict(sat=0.92, contrast=0.97, cream=0.03)),
    'blossom':     ('blossom.png',   89, 124, dict(sat=0.86, contrast=0.94, cream=0.05)),
    'house_red':   ('house_red.png', 131, 152, None),
    'house_blue':  ('house_blue.png', 131, 152, None),
    'shop':        ('shop.png',      131, 152, None),
    'hall':        ('hall.png',      143, 150, None),
    'hall_ruin':   ('hall_ruin.png', 143, 150, dict(sat=0.82, contrast=0.92, cream=0.06)),
    'npc_house':   ('npc_house.png', 108, 128, None),
    'npc_house_b': ('npc_house_b.png', 108, 128, None),
    'npc_house_c': ('npc_house_c.png', 108, 128, None),
    'fountain':    ('fountain2.png', 80, 80, None),
}

CROPS = ['turnip', 'potato', 'strawberry', 'corn']
CROP_W, CROP_H = 24, 44


def bake_objs(dry: bool):
    made = []
    for name, (fname, w, h, tone) in OBJS.items():
        path = SRC / fname
        if not path.exists():
            print(f'  ! 원화 없음: {fname}')
            continue
        rgba = key_magenta(path)
        img = fit_sprite(rgba, w, h, **(tone or {}))
        if not dry:
            (OUT / 'objs' / f'{name}.png').parent.mkdir(parents=True, exist_ok=True)
            img.save(OUT / 'objs' / f'{name}.png', optimize=True)
        made.append((name, img.size, content_bottom(img)))
    return made


def content_bottom(img: Image.Image):
    """알파가 닿는 마지막 줄 — 발밑이 PNG 바닥에 붙었는지 확인용."""
    a = np.asarray(img)[:, :, 3]
    ys, xs = np.where(a > 16)
    if len(ys) == 0:
        return (0, 0, 0)
    return (int(xs.min()), int(xs.max() - xs.min() + 1), int(ys.max()) + 1)


def bake_crops(dry: bool):
    path = SRC / 'crops_big.png'
    if not path.exists():
        print(f'  ! 원화 없음: {path.name}')
        return []
    rgba = key_magenta(path)
    h, w = rgba.shape[:2]
    cw, ch = w // 4, h // 4
    made = []
    for ci, cid in enumerate(CROPS):
        for st in range(4):
            cell = rgba[st * ch:(st + 1) * ch, ci * cw:(ci + 1) * cw]
            piece = crop_alpha(cell, pad=1)
            ph, pw = piece.shape[:2]
            k = min(CROP_W / pw, CROP_H / ph)
            nw, nh = max(1, round(pw * k)), max(1, round(ph * k))
            small = premul_resize(piece, nw, nh)
            m = small[:, :, 3] > 0
            small[m, :3] = grade(small[m, :3][None, :, :])[0]
            small = quantize(small, 64)
            canvas = np.zeros((CROP_H, CROP_W, 4), dtype=np.float32)
            ox = (CROP_W - nw) // 2
            oy = CROP_H - nh
            canvas[oy:oy + nh, ox:ox + nw] = small
            img = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), 'RGBA')
            if not dry:
                (OUT / 'crops').mkdir(parents=True, exist_ok=True)
                img.save(OUT / f'crops/{cid}_{st}.png', optimize=True)
            made.append((f'{cid}_{st}', img.size, content_bottom(img)))
    return made


def main() -> int:
    dry = '--check' in sys.argv
    print(f'원화: {SRC}')
    objs = bake_objs(dry)
    crops = bake_crops(dry)
    print('\n[구조물] 이름 · 크기 · (내용 왼쪽, 내용 폭, 바닥 y)')
    for name, size, cb in objs:
        print(f'  {name:<13} {size[0]:>3}×{size[1]:<3}  {cb}')
    print('\n[작물]')
    for name, size, cb in crops:
        print(f'  {name:<13} {size[0]:>3}×{size[1]:<3}  {cb}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
