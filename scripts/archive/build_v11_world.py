#!/usr/bin/env python3
"""v11 월드 에셋 빌더 — 따뜻한 고밀도 도트 타일·건물·자연물·소품·작물·아이콘.

출력: public/assets/world/**(PNG) — 게임은 이 PNG 를 그대로 그립니다.
      downloads/cozy-village-pixel-v11/preview/*.png — 눈으로 확인하는 확대 컷

원칙
  · 모든 에셋을 게임에서 쓰는 실제 픽셀 크기로 한 칸씩 찍습니다(축소 없음).
  · 타일은 16×16, 경계를 넘는 도형은 wrap 으로 반대편에 이어 붙여 무봉제.
  · 실루엣 바깥 1px 외곽선은 v10 캐릭터와 같은 따뜻한 진갈색(#3a2418).
  · 팔레트는 IMG_2426 의 잔디·디딤돌·목재·지붕 색을 기준으로 잡았습니다.
"""
from __future__ import annotations

import math
import random
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]  # scripts/archive/ → 저장소 루트
sys.path.insert(0, str(Path(__file__).resolve().parent))  # 같은 archive/ 의 v11_artlib
from v11_artlib import (  # noqa: E402
    OUTLINE, GRASS, GRASS_DRY, PATH_GAP, STONE, PLAZA, WOOD, ROOF_RED, ROOF_BLUE,
    ROOF_PURPLE, CREAM, BRICK, WATER, SAND, SOIL, STONE_GREY,
    Spr, mix, hex2rgb, lerp_pal, vnoise, rnd_of, shade,
)

OUT = ROOT / 'public' / 'assets' / 'world'
PREVIEW = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v11' / 'preview'
T = 16


def save(spr, rel):
    spr.save(OUT / rel)


# ══════════════════════════════════════════════════════════
# 바닥 타일
# ══════════════════════════════════════════════════════════
def _grass_base(s, seed, tone=0.0):
    n1 = vnoise(T, T, 8, seed + 3)
    n2 = vnoise(T, T, 4, seed + 17)
    n3 = vnoise(T, T, 2, seed + 29)
    for y in range(T):
        for x in range(T):
            v = 0.45 + tone + (n1[y][x] - 0.5) * 0.22 + (n2[y][x] - 0.5) * 0.12 + (n3[y][x] - 0.5) * 0.08
            v = max(0.0, min(1.0, v))
            i = int(v * 6)
            frac = v * 6 - i
            c = mix(GRASS[i], GRASS[min(6, i + 1)], 0.55) if frac > 0.55 else GRASS[i]
            s.put(x, y, c)


def _clump(s, x, y, rnd):
    """잔디 포기 — 어두운 밑동 위로 짧은 잎 2~4장."""
    n = rnd.choice((2, 3, 3, 4))
    base = rnd.choice((GRASS[1], GRASS[2]))
    for i in range(n):
        bx = x + i
        h = rnd.choice((2, 3, 3, 4))
        col = rnd.choice((GRASS[4], GRASS[5], GRASS[5]))
        for k in range(h):
            s.put(bx, y - k, col, True)
        s.put(bx, y, base, True)
        if rnd.random() < 0.3:
            s.put(bx, y - h, GRASS[6], True)
    s.put(x - 1, y, base, True)
    s.put(x + n, y, base, True)


def tile_grass(seed, flowers=0, dry=0):
    s = Spr(T, T)
    rnd = rnd_of(seed + 5)
    _grass_base(s, seed, rnd.uniform(-0.04, 0.04))
    for _ in range(5):
        _clump(s, rnd.randrange(T), rnd.randrange(T), rnd)
    for _ in range(3):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, GRASS[1], wrap=True)
    for _ in range(2):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, GRASS[5], wrap=True)

    if dry:
        for _ in range(dry):
            x, y = rnd.randrange(T), rnd.randrange(T)
            h = rnd.choice((2, 3))
            col = rnd.choice(GRASS_DRY)
            s.vline(x, y - h, y - 1, col, wrap=True)
            s.put(x + 1, y - 1, shade(col, -34), wrap=True)

    if flowers:
        cols = [('#f7f1dd', '#fffdf2'), ('#f3d263', '#fff0a8'), ('#dfa0bf', '#f7c9da'),
                ('#b9a5dd', '#e2d5f7')]
        for i in range(flowers):
            x, y = rnd.randrange(T), rnd.randrange(T)
            base, hi = cols[rnd.randrange(len(cols))]
            s.put(x, y, hi, wrap=True)
            s.put(x + 1, y, base, wrap=True)
            s.put(x, y + 1, base, wrap=True)
            s.put(x + 1, y + 1, shade(base, -22), wrap=True)
            s.put(x, y - 1, GRASS[2], wrap=True)
            s.put(x + 1, y - 1, GRASS[3], wrap=True)
    return s


def tile_flowers(seed):
    s = tile_grass(seed, flowers=0)
    rnd = rnd_of(seed + 91)
    # 흰 들꽃 무리 + 노란 꽃 하나 — IMG_2426 잔디의 작은 꽃
    for cx, cy in ((4, 6), (12, 11)):
        for dx, dy, c in ((-1, 0, '#f7f1dd'), (1, 0, '#f7f1dd'), (0, -1, '#fffdf2'),
                          (0, 0, '#f6d268')):
            s.put(cx + dx, cy + dy, c, wrap=True)
        s.put(cx, cy + 1, GRASS[1], wrap=True)
    return s


def tile_dry(seed):
    """마른 풀 — 잔디보다 누렇게 바랜 자리 (막대기처럼 보이지 않게 1px 포기만)."""
    s = tile_grass(seed)
    rnd = rnd_of(seed + 77)
    for _ in range(3):
        x, y = rnd.randrange(T), rnd.randrange(T)
        col = rnd.choice(('#7d7a35', '#8f8a3f', '#6b6a2e'))
        s.put(x, y, col, wrap=True)
        s.put(x, y - 1, col, wrap=True)
        s.put(x + 1, y, shade(col, -22), wrap=True)
    for _ in range(2):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, '#8f8a3f', wrap=True)
    return s


def stone_blob(s, cx, cy, r, seed, pal, wrap=True, rim=0.35, light=1.4, facets=True,
               outline=None):
    """둥근 판석 — 윗면 밝은 테, 아랫면 그늘, 가운데는 결이 있는 편평한 면.
    (그라데이션 대신 면을 나눠 찍어 '둥근 알'처럼 보이지 않게 합니다.)"""
    rnd = rnd_of(seed)
    steps = 14
    k = [1.0 + rnd.uniform(-0.2, 0.2) for _ in range(steps)]
    mask = {}
    y_lo, y_hi = int(cy - r - 2), int(cy + r + 3)
    x_lo, x_hi = int(cx - r - 2), int(cx + r + 3)
    for y in range(y_lo, y_hi):
        for x in range(x_lo, x_hi):
            dx = x - cx
            dy = y - cy
            ang = math.atan2(dy, dx)
            idx = int((ang + math.pi) / (2 * math.pi) * steps) % steps
            # 살짝 찌그러진 타원 (가로로 넓게)
            d = math.hypot(dx, dy * 1.12)
            if d <= r * k[idx]:
                mask[(x, y)] = True
    inside = lambda x, y: mask.get((x, y), False)
    base = rnd.uniform(0.32, 0.68)
    for (x, y) in mask:
        up = not inside(x, y - 1)
        dn = not inside(x, y + 1)
        lf = not inside(x - 1, y)
        rt = not inside(x + 1, y)
        if up:
            c = lerp_pal(pal, min(1.0, base + 0.5))
        elif dn:
            c = lerp_pal(pal, max(0.0, base - 0.45))
        elif lf:
            c = lerp_pal(pal, min(1.0, base + 0.26))
        elif rt:
            c = lerp_pal(pal, max(0.0, base - 0.22))
        else:
            c = lerp_pal(pal, base)
            if facets and rnd.random() < 0.1:
                c = lerp_pal(pal, max(0.0, min(1.0, base + rnd.uniform(-0.2, 0.22))))
        s.put(x, y, c, wrap)
    # 바깥 1px 테 — 돌과 돌 사이를 또렷하게
    if outline:
        edge = set()
        for (x, y) in mask:
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                if not inside(x + dx, y + dy):
                    edge.add((x + dx, y + dy))
        for (x, y) in edge:
            s.put(x, y, outline, wrap)
    return s


PATH_LAYOUTS = [
    [(-0.5, -0.5, 6.2), (7.5, 0.0, 5.8), (1.0, 7.0, 6.0), (9.0, 8.0, 6.4)],
    [(3.0, -1.0, 6.0), (11.0, 2.0, 5.6), (-1.0, 5.0, 5.4), (7.0, 9.0, 6.2), (13.5, 10.0, 4.6)],
    [(0.0, 2.0, 6.0), (8.0, -1.0, 5.8), (5.0, 6.0, 6.4), (13.0, 6.0, 5.6), (2.0, 12.0, 5.8)],
    [(5.0, 1.0, 6.4), (-1.0, 8.0, 5.6), (9.0, 5.0, 6.0), (13.0, 12.0, 4.8), (4.0, 12.0, 5.2)],
]


def tile_path(seed, layout=0, moss=True):
    s = Spr(T, T)
    rnd = rnd_of(seed + 5)
    n = vnoise(T, T, 5, seed)
    # 눌린 흙 — 돌 사이 좁은 틈
    for y in range(T):
        for x in range(T):
            s.put(x, y, lerp_pal(PATH_GAP, 0.1 + n[y][x] * 0.4))
    for _ in range(18):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, rnd.choice((PATH_GAP[0], '#8f6f48', '#5f4529')), wrap=True)
    # 큰 디딤돌 — 한 타일에 서너 개, 경계를 넘어 이어집니다
    for i, (cx, cy, r) in enumerate(PATH_LAYOUTS[layout % len(PATH_LAYOUTS)]):
        cx += rnd.uniform(-0.4, 0.4)
        cy += rnd.uniform(-0.4, 0.4)
        stone_blob(s, cx, cy, r - 0.45 + rnd.uniform(-0.35, 0.25), seed * 13 + i * 31 + layout * 7, STONE,
                   rim=0.0, light=1.5, outline='#46311d')
    # 작은 자갈 · 이끼
    for _ in range(4):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.disc(x, y, rnd.uniform(0.6, 1.3), lerp_pal(STONE, 0.55), wrap=True, sy=0.8)
    if moss:
        for _ in range(9):
            x, y = rnd.randrange(T), rnd.randrange(T)
            s.put(x, y, rnd.choice(('#5e8a3c', '#4c7631', '#6f9a45')), wrap=True)
            if rnd.random() < 0.45:
                s.put(x + 1, y, '#4c7631', wrap=True)
    return s


def tile_plaza(seed, variant=0):
    """광장 — 큰 판석을 촘촘히 깐 따뜻한 돌바닥."""
    s = Spr(T, T)
    rnd = rnd_of(seed + 3)
    n = vnoise(T, T, 4, seed)
    for y in range(T):
        for x in range(T):
            s.put(x, y, lerp_pal(PLAZA, 0.0 + n[y][x] * 0.16))
    spots = [
        [(-0.5, -0.5, 6.6), (8.0, 0.5, 6.2), (2.0, 8.0, 6.4), (10.0, 9.0, 6.8)],
        [(3.0, -1.0, 6.4), (11.5, 2.5, 6.0), (-1.0, 6.0, 5.8), (6.5, 8.5, 6.6), (13.5, 11.0, 5.0)],
    ][variant % 2]
    for i, (cx, cy, r) in enumerate(spots):
        cx += rnd.uniform(-0.4, 0.4)
        cy += rnd.uniform(-0.4, 0.4)
        stone_blob(s, cx, cy, r - 0.4 + rnd.uniform(-0.35, 0.25), seed * 31 + i * 17 + variant * 5, PLAZA,
                   rim=0.0, light=1.5, outline='#4c4740')
    for _ in range(6):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, lerp_pal(PLAZA, rnd.uniform(0.2, 0.9)), wrap=True)
    for _ in range(5):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, rnd.choice(('#6d8a45', '#587037', '#7d9850')), wrap=True)
    return s


def tile_water(seed, phase=0):
    """강물 — 긴 물결 두 줄이 타일을 넘어 이어집니다."""
    s = Spr(T, T)
    n = vnoise(T, T, 6, seed)
    n2 = vnoise(T, T, 3, seed + 5)
    for y in range(T):
        for x in range(T):
            v = 0.2 + n[y][x] * 0.22 + n2[y][x] * 0.12 - (y / T) * 0.06
            s.put(x, y, lerp_pal(WATER, max(0.0, min(1.0, v))))
    rnd = rnd_of(seed + 11)
    # 긴 물결 — 위 1px 볕, 아래 1px 그늘
    for (y0, x0, ln) in ((3, 0, 16), (10, 0, 16)):
        y = (y0 + phase * 2) % T
        for k in range(ln):
            x = (x0 + k) % T
            s.put(x, y, WATER[6] if k % 4 else WATER[5], wrap=True)
            s.put(x, y + 1, WATER[4], wrap=True)
            if k % 5 == 2:
                s.put(x, y + 2, WATER[2], wrap=True)
    # 잔 물결
    for (y0, x0, ln) in ((14, 8, 5), (6, 12, 4)):
        y = (y0 + phase * 3) % T
        for k in range(ln):
            s.put((x0 + k) % T, y, WATER[5], wrap=True)
    for _ in range(4):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, rnd.choice((WATER[5], WATER[6])), wrap=True)
    return s


def tile_sand(seed):
    s = Spr(T, T)
    n = vnoise(T, T, 5, seed)
    for y in range(T):
        for x in range(T):
            s.put(x, y, lerp_pal(SAND, n[y][x]))
    rnd = rnd_of(seed + 2)
    for _ in range(24):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, rnd.choice((SAND[0], SAND[3], '#f4e0b8')), wrap=True)
    for _ in range(3):
        x, y = rnd.randrange(T), rnd.randrange(T)
        s.put(x, y, STONE_GREY[3], wrap=True)
    return s


def tile_bridge(seed):
    s = Spr(T, T)
    # 세로로 놓인 널빤지 (다리는 동서로 지나므로 판자는 남북)
    for x in range(T):
        board = x // 4
        t = 0.52 + (board % 2) * 0.14
        for y in range(T):
            v = t - (0.08 if x % 4 == 3 else 0) + (0.06 if x % 4 == 0 else 0)
            s.put(x, y, lerp_pal(WOOD, v))
    rnd = rnd_of(seed + 7)
    # 나뭇결
    for _ in range(22):
        x, y = rnd.randrange(T), rnd.randrange(T)
        ln = rnd.choice((2, 3, 4))
        s.vline(x, y, y + ln, lerp_pal(WOOD, rnd.choice((0.15, 0.3, 0.8))), wrap=True)
    # 판자 이음매
    for x in (3, 7, 11, 15):
        s.vline(x, 0, T - 1, lerp_pal(WOOD, 0.12), wrap=True)
    # 가로 장선 두 줄 + 못
    for y in (1, 9):
        s.hline(0, T - 1, y, lerp_pal(WOOD, 0.78), wrap=True)
        s.hline(0, T - 1, y + 1, lerp_pal(WOOD, 0.3), wrap=True)
        for x in (1, 5, 9, 13):
            s.put(x, y, '#5d4a33', wrap=True)
    return s


def tile_cliff(seed):
    s = Spr(T, T)
    n = vnoise(T, T, 5, seed)
    for y in range(T):
        for x in range(T):
            v = n[y][x]
            s.put(x, y, lerp_pal(['#2e2b26', '#3b3730', '#4a453c', '#5a5449'], v))
    rnd = rnd_of(seed + 4)
    # 바위 갈라진 결
    for _ in range(6):
        x, y = rnd.randrange(T), rnd.randrange(T)
        ln = rnd.choice((3, 4, 5))
        slope = rnd.choice((-1, 0, 1))
        for i in range(ln):
            s.put(x + i, y + slope * (i // 2), '#242018', wrap=True)
            s.put(x + i, y + slope * (i // 2) + 1, '#5f584c', wrap=True)
    # 윗면 이끼
    for x in range(T):
        if rnd.random() < 0.55:
            s.put(x, 0, '#3f5c2c', wrap=True)
            s.put(x, 1, '#4c6b33', wrap=True)
    return s


def tile_floor(seed):
    s = Spr(T, T)
    # 마루 — 가로 판자 네 줄
    for y in range(T):
        row = y // 4
        for x in range(T):
            v = 0.5 + (row % 2) * 0.12 - (y % 4 == 3) * 0.22 + (y % 4 == 0) * 0.12
            s.put(x, y, lerp_pal(WOOD, v))
    rnd = rnd_of(seed + 9)
    for _ in range(18):
        x, y = rnd.randrange(T), rnd.randrange(T)
        ln = rnd.choice((2, 3, 5))
        s.hline(x, x + ln, y, lerp_pal(WOOD, rnd.choice((0.2, 0.75))), wrap=True)
    for y in (3, 7, 11, 15):
        s.hline(0, T - 1, y, lerp_pal(WOOD, 0.08), wrap=True)
    # 판자 이음
    for row in range(4):
        x = (row * 5 + 3) % T
        s.vline(x, row * 4, row * 4 + 2, lerp_pal(WOOD, 0.2), wrap=True)
    return s


def tile_wall(seed):
    s = Spr(T, T)
    n = vnoise(T, T, 6, seed)
    for y in range(T):
        for x in range(T):
            s.put(x, y, lerp_pal(CREAM, 0.55 + n[y][x] * 0.35))
    # 아래 걸레받이
    for y in range(10, T):
        for x in range(T):
            v = 0.32 - (y - 10) * 0.02 + (0.1 if y == 10 else 0)
            s.put(x, y, lerp_pal(WOOD, v))
    s.hline(0, T - 1, 9, lerp_pal(WOOD, 0.62), wrap=True)
    s.hline(0, T - 1, 10, lerp_pal(WOOD, 0.28), wrap=True)
    for x in (3, 11):
        s.vline(x, 11, T - 1, lerp_pal(WOOD, 0.22), wrap=True)
    # 벽지 꽃무늬
    rnd = rnd_of(seed + 12)
    for _ in range(5):
        x, y = rnd.randrange(T), rnd.randrange(8)
        c = rnd.choice(('#e3c9a4', '#dcc39c', '#e8d3b0'))
        s.put(x, y, c, wrap=True)
        s.put(x + 1, y, c, wrap=True)
        s.put(x + 1, y + 1, shade(c, -18), wrap=True)
    return s


def tile_farm(seed, water=False):
    """갈린 밭 / 물 준 밭 — 고랑 세 줄, 흙덩이, 짚 부스러기."""
    s = Spr(T, T)
    rnd = rnd_of(seed + (31 if water else 0))
    n = vnoise(T, T, 5, seed)
    n2 = vnoise(T, T, 2, seed + 9)
    base = 0.22 if water else 0.46
    for y in range(T):
        for x in range(T):
            v = base + (n[y][x] - 0.5) * 0.3 + (n2[y][x] - 0.5) * 0.12
            s.put(x, y, lerp_pal(SOIL, max(0.0, min(1.0, v))))
    # 고랑 — 5px 간격의 얕은 골
    for y0 in (1, 6, 11):
        for x in range(T):
            y = y0 + (1 if n2[y0][x] > 0.55 else 0)
            s.put(x, y, lerp_pal(SOIL, 0.02), wrap=True)
            s.put(x, y + 1, lerp_pal(SOIL, 0.22), wrap=True)
            s.put(x, y - 1, lerp_pal(SOIL, 0.86 if not water else 0.5), wrap=True)
    # 흙덩이
    for _ in range(16):
        x, y = rnd.randrange(T), rnd.randrange(T)
        c = lerp_pal(SOIL, rnd.uniform(0.2, 1.0))
        s.put(x, y, c, wrap=True)
        if rnd.random() < 0.5:
            s.put(x + 1, y, shade(c, -18), wrap=True)
            s.put(x, y - 1, shade(c, 22), wrap=True)
    if water:
        # 젖은 흙 — 고랑 밑에만 물기가 번들거립니다
        for y0 in (1, 6, 11):
            for x in range(T):
                if n2[y0][x] > 0.42:
                    s.put(x, y0 + 2, '#4a6b7a', wrap=True)
    else:
        for _ in range(5):
            x, y = rnd.randrange(T), rnd.randrange(T)
            s.put(x, y, rnd.choice(('#b08a5c', '#9c7a4e')), wrap=True)
    return s


def build_tiles():
    out = {}
    for i, sd in enumerate((101, 202, 303, 412, 517)):
        out[f'tiles/grass{i}.png'] = tile_grass(sd)
    out['tiles/flowers.png'] = tile_flowers(404)
    out['tiles/dry.png'] = tile_dry(505)
    for i in range(4):
        out[f'tiles/path{i}.png'] = tile_path(606 + i * 101, layout=i)
    out['tiles/plaza0.png'] = tile_plaza(808, variant=0)
    out['tiles/plaza1.png'] = tile_plaza(818, variant=1)
    out['tiles/water0.png'] = tile_water(909, 0)
    out['tiles/water1.png'] = tile_water(909, 1)
    out['tiles/sand.png'] = tile_sand(1212)
    out['tiles/bridge.png'] = tile_bridge(1313)
    out['tiles/cliff.png'] = tile_cliff(1414)
    out['tiles/floor.png'] = tile_floor(1515)
    out['tiles/wall.png'] = tile_wall(1616)
    out['tiles/tilled.png'] = tile_farm(1717)
    out['tiles/watered.png'] = tile_farm(1717, water=True)
    for rel, spr in out.items():
        save(spr, rel)


# ══════════════════════════════════════════════════════════
# 미리보기
# ══════════════════════════════════════════════════════════
def preview_tiles(scale=5, name='tiles'):
    PREVIEW.mkdir(parents=True, exist_ok=True)
    L = lambda rel: Image.open(OUT / rel)
    grass = [L(f'tiles/grass{i}.png') for i in range(5)]
    flowers = L('tiles/flowers.png')
    dry = L('tiles/dry.png')
    path = [L(f'tiles/path{i}.png') for i in range(4)]
    plaza = [L(f'tiles/plaza{i}.png') for i in range(2)]
    water = [L('tiles/water0.png'), L('tiles/water1.png')]
    sand = L('tiles/sand.png')
    bridge = L('tiles/bridge.png')
    cliff = L('tiles/cliff.png')
    tilled = L('tiles/tilled.png')
    watered = L('tiles/watered.png')

    W, H = 34, 15
    im = Image.new('RGB', (W * T, H * T), (0, 0, 0))
    rnd = random.Random(4)
    for y in range(H):
        for x in range(W):
            if 11 <= y < 14 and 2 <= x < 18:
                src = path[(x * 3 + y * 5) % 4]
            elif 11 <= y < 14 and 18 <= x < 26:
                src = plaza[(x * 5 + y * 3) % 2]
            elif 11 <= y < 14 and 26 <= x < 33:
                src = bridge
            elif 11 <= y < 14:
                src = path[0]
            elif 2 <= y < 11 and 20 <= x < 27:
                src = plaza[(x // 2 + y) % 2]
            elif 2 <= y < 11 and 27 <= x < 31:
                src = water[(x + y // 3) % 2]
            elif 2 <= y < 11 and x >= 31:
                src = sand
            elif y < 2:
                src = cliff
            elif 4 <= y < 8 and 2 <= x < 9:
                src = tilled if (y - 4) < 2 else watered
            elif rnd.random() < 0.03:
                src = flowers
            elif rnd.random() < 0.03:
                src = dry
            else:
                src = grass[rnd.randrange(5)]
            im.paste(src, (x * T, y * T))
    big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    big.save(PREVIEW / f'{name}.png')
    print('preview', PREVIEW / f'{name}.png')



# ══════════════════════════════════════════════════════════
# 오브젝트 · 건물 · 작물 · 아이콘
# ══════════════════════════════════════════════════════════
def build_objects():
    import v11_objects as O
    out = {}

    def obj(size, fn, rel):
        s = Spr(*size)
        fn(s)
        out[rel] = s

    obj((46, 64), O.draw_tree, 'objs/tree.png')
    obj((46, 64), lambda s: O.draw_tree(s, blossom=True), 'objs/blossom.png')
    obj((16, 14), O.draw_rock, 'objs/rock.png')
    obj((16, 14), O.draw_weed, 'objs/weed.png')
    obj((16, 12), O.draw_branch, 'objs/branch.png')
    obj((16, 14), O.draw_stump, 'objs/stump.png')
    obj((20, 20), O.draw_bin, 'objs/bin.png')
    obj((16, 32), O.draw_bed, 'objs/bed.png')
    obj((16, 16), O.draw_lamp, 'objs/lamp.png')
    obj((32, 14), O.draw_bench, 'objs/bench.png')
    obj((14, 14), O.draw_pot, 'objs/pot.png')
    obj((16, 16), O.draw_sign, 'objs/sign.png')
    obj((6, 14), O.draw_post, 'objs/post.png')
    obj((16, 30), O.draw_scarecrow, 'objs/scarecrow.png')
    obj((16, 15), O.draw_hay, 'objs/hay.png')
    obj((48, 48), O.draw_fountain, 'objs/fountain.png')
    obj((32, 32), O.draw_stall, 'objs/stall.png')

    obj((96, 112), lambda s: O.draw_house(s, ROOF_RED), 'objs/house_red.png')
    obj((96, 112), lambda s: O.draw_house(s, ROOF_BLUE), 'objs/house_blue.png')
    obj((96, 112), lambda s: O.draw_house(s, ROOF_PURPLE, shop=True, door_top=76), 'objs/shop.png')
    obj((80, 96), lambda s: O.draw_npc_house(s), 'objs/npc_house.png')

    for cid in ('turnip', 'potato', 'strawberry', 'corn'):
        for st in range(4):
            s = Spr(16, 16)
            O.draw_crop(s, cid, st)
            out[f'crops/{cid}_{st}.png'] = s

    for name, s in O.build_icons().items():
        out[f'icons/{name}.png'] = s

    for rel, spr in out.items():
        save(spr, rel)
    return len(out)


def preview_objects(scale=3, name=None):
    import time
    PREVIEW.mkdir(parents=True, exist_ok=True)
    items = [
        ('objs/house_red.png', 0, 0), ('objs/house_blue.png', 100, 0), ('objs/shop.png', 200, 0),
        ('objs/npc_house.png', 300, 16),
        ('objs/tree.png', 0, 120), ('objs/blossom.png', 50, 120),
        ('objs/fountain.png', 100, 120), ('objs/stall.png', 152, 120),
        ('objs/scarecrow.png', 190, 130), ('objs/hay.png', 210, 130),
        ('objs/bin.png', 230, 128), ('objs/lamp.png', 255, 128),
        ('objs/bench.png', 275, 130), ('objs/sign.png', 310, 128),
        ('objs/pot.png', 330, 132), ('objs/bed.png', 350, 116),
        ('objs/rock.png', 370, 132), ('objs/weed.png', 390, 132),
        ('objs/branch.png', 410, 132), ('objs/stump.png', 428, 132),
        ('objs/post.png', 446, 132),
    ]
    W, H = 470, 200
    im = Image.new('RGBA', (W, H), (250, 244, 232, 255))
    grass = Image.open(OUT / 'tiles/grass1.png')
    for y in range(0, H, T):
        for x in range(0, W, T):
            im.alpha_composite(grass, (x, y))
    for rel, x, y in items:
        img = Image.open(OUT / rel).convert('RGBA')
        im.alpha_composite(img, (x, y))
    for i, cid in enumerate(('turnip', 'potato', 'strawberry', 'corn')):
        for st in range(4):
            img = Image.open(OUT / f'crops/{cid}_{st}.png').convert('RGBA')
            im.alpha_composite(img, (10 + i * 70 + st * 16, 178))
    icons = ['hoe', 'water', 'axe', 'pickaxe', 'scythe', 'seeds', 'hand', 'wood',
             'stone', 'fiber', 'bread', 'coffee', 'turnip', 'potato', 'strawberry', 'corn']
    for i, ic in enumerate(icons):
        img = Image.open(OUT / f'icons/{ic}.png').convert('RGBA')
        im.alpha_composite(img, (300 + (i % 8) * 18, 164 + (i // 8) * 18))
    name = name or ('objs%d' % int(time.time()))
    im.convert('RGB').resize((W * scale, H * scale), Image.NEAREST).save(PREVIEW / (name + '.png'))
    print('preview', PREVIEW / (name + '.png'))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    if not args or 'tiles' in args:
        build_tiles()
        preview_tiles()
    if not args or 'objs' in args:
        n = build_objects()
        print('objects', n)
        preview_objects()
