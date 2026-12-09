#!/usr/bin/env python3
"""코지 톤 월드 에셋 빌더 (v13).

`images` 로 생성한 원화(downloads/cozy-village-cozy-tone/src)를
게임이 실제로 그리는 픽셀 크기의 PNG 로 구워 public/assets/world/ 에 넣습니다.

  · 구조물(집·잡화점·나무·분수·가판대·소품) → objs/*.png (알파 유지)
  · 바닥(잔디·길·광장·물·모래·다리·절벽·마루·벽지·밭) → ground/*.png (256×256 무봉제 시트)
  · 작물 4종 × 4단계 → crops/*.png
  · 아이템 아이콘 16종 → icons/*.png
  · 바닥 디테일 데칼 8종 → decor/*.png
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cozy_art import (  # noqa: E402
    darken, fit_sprite, flatten_cells, ground_sheet, highpass, key_magenta, match_mean,
    match_mean_rgb, moss_joints, soften, split_grid,
)

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-cozy-tone' / 'src'
OUT = ROOT / 'public' / 'assets' / 'world'

# ── 개별 구조물 ─────────────────────────────────────────
# 나무는 잎 하이라이트가 쨍해서 한 번 더 눌러 줍니다(채도·대비·크림 혼합).
TREE_TONE = dict(sat=0.78, contrast=0.90, cream=0.06)

# name: (원화 파일, 가로, 세로, 배율, 톤)
OBJS = {
    'house_red':  ('house_yujun.png', 96, 112, 1.0, None),
    'house_blue': ('house_jieun.png', 96, 112, 1.0, None),
    'shop':       ('shop.png',        96, 112, 1.0, None),
    'npc_house':  ('npc_house.png',   80,  96, 1.0, None),
    'npc_house_b': ('npc_house_b.png', 80, 96, 1.0, None),
    'npc_house_c': ('npc_house_c.png', 80, 96, 1.0, None),
    'tree':       ('tree2.png',       46,  64, 1.0, dict(sat=0.92, contrast=0.97, cream=0.03)),
    'blossom':    ('blossom.png',     46,  64, 1.0, dict(sat=0.84, contrast=0.92, cream=0.05)),
    'fountain':   ('fountain.png',    48,  48, 1.0, None),
    'stall':      ('stall.png',       44,  40, 1.0, None),
    'bin':        ('bin.png',         22,  22, 1.0, None),
    'hay':        ('hay.png',         18,  16, 1.0, dict(sat=0.86, contrast=0.94, cream=0.04)),
    'bed':        ('bed.png',         16,  32, 1.0, None),
}

# 소품 시트 (4열 × 3행) — 칸 순서대로 이름과 목표 크기
PROPS_GRID = (4, 3)
PROPS_TONE = {
    'rock': dict(sat=0.80, contrast=0.95, cream=0.12),   # 회색 바위를 따뜻한 삭스톤으로
}

PROPS = [
    ('bench', 32, 14), ('lamp', 16, 16), ('sign', 16, 16), ('scarecrow', 16, 30),
    (None, 0, 0), ('pot', 14, 14), (None, 0, 0), ('rock', 16, 14),
    ('stump', 16, 14), ('weed', 16, 14), ('branch', 16, 12), ('post', 6, 14),
]

# 작물 시트 (4열 × 4행) — 열이 작물, 행이 0~3단계
CROP_IDS = ['turnip', 'potato', 'strawberry', 'corn']

# 아이콘 시트 (4열 × 4행)
ICON_IDS = ['hoe', 'water', 'axe', 'pickaxe', 'scythe', 'seeds', 'hand', 'wood',
            'stone', 'fiber', 'bread', 'coffee', 'turnip', 'potato', 'strawberry', 'corn']

# 데칼 시트 (4열 × 2행)
DECALS = ['tuft', 'clover', 'flower_white', 'flower_pink',
          'flower_yellow', 'pebbles', 'leaves', 'twig']

# 바닥 텍스처 — f: 원화, crop: 원화에서 확대해 쓸 비율, soften: 대비 완화, mul: 마지막 색조
GROUND = {
    'grass': dict(f='tex_grass2.png', hp=30.0, flat=0.85),
    'grass_dry': dict(f='tex_grass.png', hp=22.0, mul=(1.03, 0.98, 0.84), warm=(12, 7, 0), flat=0.7),
    # v15 — 집·농장 쪽 좁은 돌길은 '작은 조약돌' 시트로 교체 (광장은 v14 그대로).
    #   · 돌 지름 약 6px → 16px 폭 한 칸 길에도 온전한 돌이 2~3개 들어가 반토막이 나지 않습니다.
    #   · tone_mean 은 v14 path 시트의 평균색 — 광장이 path 평균에 톤을 맞추므로 고정값으로 둬야
    #     광장 시트가 픽셀 하나 바뀌지 않습니다.
    'path': dict(f='tex_path_small.png', hp_post=26.0, moss=0.22, flat=0.7,
                 tone_mean=(180.3, 156.8, 112.5)),
    'plaza': dict(f='tex_plaza2.png', hp=30.0, moss=0.24, tone_to='path', tone=0.9),
    'water': dict(f='tex_water2.png'),
    'sand': dict(f='tex_sand.png', hp=18.0, soften=0.18, mul=(0.94, 0.92, 0.86), flat=0.5),
    'bridge': dict(f='tex_bridge.png', base=128, mul=(1.06, 1.03, 0.98), warm=(8, 5, 2)),
    'cliff': dict(f='tex_cliff.png', hp=24.0),
    'floor': dict(f='tex_floor.png'),
    'wall': dict(f='tex_wall.png', soften=0.45),
    'tilled': dict(f='tex_tilled.png', soften=0.42),
    'watered': dict(f='tex_tilled.png', soften=0.42, mul=(0.74, 0.76, 0.84)),
}


def save(img: Image.Image, rel: str):
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    img.save(p, optimize=True)
    return p


def build_objects():
    made = []
    for name, (fname, w, h, scale, tone) in OBJS.items():
        path = SRC / fname
        if not path.exists():
            print(f'  ! 원화 없음: {fname}')
            continue
        rgba = key_magenta(path)
        img = fit_sprite(rgba, w, h, scale=scale, **(tone or {}))
        save(img, f'objs/{name}.png')
        made.append((name, img.size))
    return made


def build_props():
    path = SRC / 'props.png'
    rgba = key_magenta(path)
    cells = split_grid(rgba, *PROPS_GRID)
    made = []
    for i, (name, w, h) in enumerate(PROPS):
        if name is None:
            continue  # 전용 원화로 따로 굽는 자리(건초·출하 상자)
        r, c = divmod(i, PROPS_GRID[0])
        piece = cells.get((r, c))
        if piece is None:
            print(f'  ! 소품 칸 비어 있음: {name} ({r},{c})')
            continue
        img = fit_sprite(piece, w, h, **PROPS_TONE.get(name, {}))
        save(img, f'objs/{name}.png')
        made.append((name, img.size))
    return made


def build_crops():
    path = SRC / 'crops.png'
    rgba = key_magenta(path)
    cells = split_grid(rgba, 4, 4)
    made = []
    for ci, cid in enumerate(CROP_IDS):
        for st in range(4):
            piece = cells.get((st, ci))
            if piece is None:
                print(f'  ! 작물 칸 비어 있음: {cid} {st}')
                continue
            img = fit_sprite(piece, 16, 16, colors=64)
            save(img, f'crops/{cid}_{st}.png')
        made.append(cid)
    return made


def build_icons():
    path = SRC / 'icons.png'
    rgba = key_magenta(path)
    cells = split_grid(rgba, 4, 4, min_area=800)
    made = []
    for i, iid in enumerate(ICON_IDS):
        r, c = divmod(i, 4)
        piece = cells.get((r, c))
        if piece is None:
            print(f'  ! 아이콘 칸 비어 있음: {iid} ({r},{c})')
            continue
        img = fit_sprite(piece, 16, 16, colors=64)
        save(img, f'icons/{iid}.png')
        made.append(iid)
    return made


def make_dry_tuft(src_decor: Path, out: Path):
    """풀포기 데칼을 마른 풀 색으로 옮긴 변형(모양은 그대로, 색만)."""
    im = Image.open(src_decor).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    m = a[:, :, 3] > 0
    rgb = a[m, :3]
    luma = (rgb * np.array([0.299, 0.587, 0.114])).sum(axis=1, keepdims=True)
    out_rgb = luma * np.array([1.10, 1.02, 0.66]) + np.array([6.0, 4.0, -2.0])
    a[m, :3] = np.clip(out_rgb, 0, 255)
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(out)


def build_decals():
    path = SRC / 'decals.png'
    rgba = key_magenta(path)
    cells = split_grid(rgba, 4, 2)
    made = []
    for i, name in enumerate(DECALS):
        r, c = divmod(i, 4)
        piece = cells.get((r, c))
        if piece is None:
            print(f'  ! 데칼 칸 비어 있음: {name} ({r},{c})')
            continue
        img = fit_sprite(piece, 12, 12, colors=64)
        save(img, f'decor/{name}.png')
        made.append(name)
    # 마른 풀 변형은 풀포기 데칼에서 색만 옮겨 만듭니다
    tuft = OUT / 'decor' / 'tuft.png'
    if tuft.exists():
        make_dry_tuft(tuft, OUT / 'decor' / 'dry_tuft.png')
        made.append('dry_tuft')
    return made


def build_ground(only_names: set[str] | None = None):
    made = []
    built = {}
    for name, opt in GROUND.items():
        if only_names and name not in only_names:
            continue
        path = SRC / opt['f']
        if not path.exists():
            print(f'  ! 텍스처 없음: {opt["f"]}')
            continue
        img = ground_sheet(path, base=opt.get('base', 256), crop_frac=opt.get('crop', 1.0),
                           ramp=opt.get('ramp', 0.18), hp=opt.get('hp', 0.0),
                           soften_amt=opt.get('soften', 0.0))
        if opt.get('hp_post'):
            img = highpass(img, opt['hp_post'])
        if opt.get('mul'):
            img = darken(img, mul=opt['mul'], warm=opt.get('warm', (0, 0, 0)))
        if opt.get('moss'):
            img = moss_joints(img, amount=opt['moss'])
        if opt.get('flat'):
            img = flatten_cells(img, strength=opt['flat'])
        if opt.get('tone_mean'):
            img = match_mean_rgb(img, opt['tone_mean'])
        built[name] = img
        made.append(name)
    # 바닥끼리 톤 맞춤 — 광장이 길보다 밝아 경계에서 색이 끊기는 문제
    for name, opt in GROUND.items():
        ref = opt.get('tone_to')
        if ref and name in built and ref in built:
            built[name] = match_mean(built[name], built[ref], opt.get('tone', 1.0))
    for name, img in built.items():
        save(img, f'ground/{name}.png')
    return made


if __name__ == '__main__':
    if not SRC.exists():
        raise SystemExit(f'원화 폴더가 없습니다: {SRC}')
    argv = sys.argv[1:]
    # `--only ground` 처럼 한 묶음만 다시 굽습니다(부분 수정 시 다른 에셋은 건드리지 않음).
    # `--only-ground path` 는 바닥 한 장만 다시 굽습니다.
    only = None
    if '--only' in argv:
        only = set(argv[argv.index('--only') + 1].split(','))
    only_ground = None
    if '--only-ground' in argv:
        only_ground = set(argv[argv.index('--only-ground') + 1].split(','))
        if only is None:
            only = {'ground'}
    if only is None or 'objs' in only:
        print('구조물:', ', '.join(f'{n}{s}' for n, s in build_objects()))
        print('소품  :', ', '.join(f'{n}{s}' for n, s in build_props()))
    if only is None or 'crops' in only:
        print('작물  :', ', '.join(build_crops()))
    if only is None or 'icons' in only:
        print('아이콘:', ', '.join(build_icons()))
    if only is None or 'decor' in only:
        print('데칼  :', ', '.join(build_decals()))
    if only is None or 'ground' in only:
        print('바닥  :', ', '.join(build_ground(only_ground)))
