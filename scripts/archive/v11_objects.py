"""v11 월드 오브젝트 — 나무·건물·소품·작물·아이콘.

`build_v11_world.py` 가 불러 쓰는 모듈입니다. 크기는 public/js/actors.js 의 앵커(objAnchor)가
쓰는 값과 정확히 같아야 합니다(집 96×112 · 주민 집 80×96 · 나무 46×64 …).
"""
from __future__ import annotations

import math

from PIL import Image

from v11_artlib import (
    OUTLINE, WOOD, ROOF_RED, ROOF_BLUE, ROOF_PURPLE, CREAM, BRICK, WATER, SAND, SOIL,
    STONE_GREY, STONE, PLAZA, Spr, mix, hex2rgb, lerp_pal, rnd_of, shade, vnoise,
)

LEAF = ['#22401c', '#2c5223', '#38672c', '#457a35', '#538f3d', '#6ba349', '#86b95c', '#a2cd72']
BLOSSOM = ['#7a3f55', '#9a5468', '#b56b7f', '#cf8798', '#e3a4b2', '#f2c3cc', '#fbdde3', '#fff0f4']
BARK = ['#3f2a17', '#553418', '#6b4526', '#825a33', '#9d7145', '#b98c5b']
SOIL_D = SOIL
STONEC = ['#4e4a42', '#615c53', '#757066', '#8b857a', '#a29b8e', '#b8b1a3']
IRON = ['#23212a', '#33303c', '#474352', '#5e596b', '#7a7488']
GLOW = '#ffd98a'
CLAY = ['#8a4a33', '#a85c40', '#c47050', '#d98a66', '#e8a583']


# ── 공통 도형 ────────────────────────────────────────────
def mask_discs(discs, w, h):
    m = {}
    for (cx, cy, r) in discs:
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    m[(x, y)] = True
    return m


def paint_mask(s, mask, pal, seed, base=0.5, spread=0.34, vertical=0.9, texture=0.18,
               outline=OUTLINE, wrap=False):
    """마스크 안을 위에서 볕을 받는 느낌으로 칠하고, 잎/결 텍스처와 외곽선을 넣습니다."""
    if not mask:
        return
    rnd = rnd_of(seed)
    xs = [p[0] for p in mask]
    ys = [p[1] for p in mask]
    y0, y1 = min(ys), max(ys)
    cx = (min(xs) + max(xs)) / 2
    for (x, y) in mask:
        t = (y - y0) / max(1, (y1 - y0))
        l = base + (0.5 - t) * vertical * spread
        dx = (x - cx) / max(1, (max(xs) - min(xs)) / 2)
        l -= dx * 0.06
        if texture and rnd.random() < 0.45:
            l += rnd.uniform(-texture, texture)
        s.put(x, y, lerp_pal(pal, max(0.0, min(1.0, l))), wrap)
    # 외곽선
    add = []
    for (x, y) in mask:
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            if (x + dx, y + dy) not in mask:
                add.append((x + dx, y + dy))
    for (x, y) in set(add):
        s.put(x, y, outline, wrap)


def paint_canopy(s, mask, pal, seed, base=0.55):
    """나뭇잎 덩어리 — 위는 밝게, 아래는 어둡게 + 잎 클럼프."""
    rnd = rnd_of(seed)
    ys = [p[1] for p in mask]
    y0, y1 = min(ys), max(ys)
    for (x, y) in mask:
        t = (y - y0) / max(1, (y1 - y0))
        l = base + (0.62 - t) * 0.5 + (rnd.random() - 0.5) * 0.16
        s.put(x, y, lerp_pal(pal, max(0.0, min(1.0, l))))
    # 잎 클럼프 — 작은 원형 그늘/하이라이트
    pts = list(mask.keys())
    for _ in range(int(len(pts) / 26)):
        x, y = pts[rnd.randrange(len(pts))]
        r = rnd.uniform(1.0, 2.2)
        dark = rnd.random() < 0.55
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if dx * dx + dy * dy > r * r or (x + dx, y + dy) not in mask:
                    continue
                c = s.get(x + dx, y + dy)
                if not isinstance(c, tuple):
                    continue
                i = pal.index(next((p for p in pal if hex2rgb(p) == c), None)) if any(
                    hex2rgb(p) == c for p in pal) else None
                s.put(x + dx, y + dy, shade(c, -20 if dark else 22))
    # 외곽선
    add = set()
    for (x, y) in mask:
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            if (x + dx, y + dy) not in mask:
                add.add((x + dx, y + dy))
    ecu = pal[0] if not isinstance(pal[0], str) else hex2rgb(pal[0])
    for (x, y) in add:
        s.put(x, y, (max(0, ecu[0] - 18), max(0, ecu[1] - 18), max(0, ecu[2] - 16)))


# ── 나무 ────────────────────────────────────────────────
def draw_tree(s, blossom=False):
    w, h = s.w, s.h
    pal = BLOSSOM if blossom else LEAF
    rnd = rnd_of(7 if blossom else 3)
    s.shadow(23, 61, 16, 3.6, 62)
    # 줄기 — 밑동이 넓게 벌어지고 위로 좁아짐
    for y in range(36, 63):
        t = (y - 36) / 26
        half = 3.2 + t * 2.6
        for x in range(int(23 - half), int(23 + half) + 1):
            d = (x - 23) / max(1, half)
            l = 0.66 - abs(d) * 0.3 - (0.12 if d > 0.4 else 0)
            s.put(x, y, lerp_pal(BARK, max(0.0, min(1.0, l))))
    # 껍질 결 — 세로로 갈라진 선
    for _ in range(11):
        x = 23 + rnd.randint(-4, 4)
        y = rnd.randint(37, 60)
        for i in range(rnd.choice((2, 3))):
            s.put(x, y + i, lerp_pal(BARK, 0.18))
            s.put(x + 1, y + i, lerp_pal(BARK, 0.86))
    # 뿌리
    for dx, dy in ((-4, 0), (-5, 1), (-6, 2), (4, 0), (5, 1), (6, 2)):
        s.put(23 + dx, 61 + dy, lerp_pal(BARK, 0.32))
        s.put(23 + dx, 62 + dy, lerp_pal(BARK, 0.2))
    # 가지 — 잎 속으로 들어가는 갈래
    for dx, y0, ln in ((-4, 40, 6), (4, 42, 6), (-2, 37, 5), (3, 36, 4)):
        for i in range(ln):
            s.put(23 + dx + (-1 if dx < 0 else 1) * (i // 2), y0 - i, lerp_pal(BARK, 0.45))
    # 캐노피 — 아래는 그늘 덩어리, 위는 볕
    discs = [(23, 23, 12.8), (13, 27, 9.2), (33, 27, 9.2), (17, 13, 8.6), (29, 14, 8.2),
             (23, 34, 9.8), (9, 20, 6.6), (37, 20, 6.6), (23, 9, 6.4), (16, 33, 6.0), (30, 33, 6.0)]
    mask = mask_discs(discs, w, h)
    mask = {k: v for k, v in mask.items() if k[1] < 54}
    paint_canopy(s, mask, pal, 11 if blossom else 13, base=0.42 if blossom else 0.5)
    # 잎 덩어리 경계 — 안쪽에 어두운 홈 몇 줄
    for _ in range(7 if not blossom else 5):
        cx = rnd.randint(10, 36)
        cy = rnd.randint(16, 40)
        r = rnd.uniform(3, 5)
        for y in range(int(cy - r), int(cy + r)):
            for x in range(int(cx - r), int(cx + r)):
                if (x, y) in mask and (x - cx) ** 2 + (y - cy) ** 2 > (r - 1.2) ** 2:
                    c = s.get(x, y)
                    if isinstance(c, tuple):
                        s.put(x, y, shade(c, -26))
    # 하이라이트 — 왼쪽 위 잎끝
    for _ in range(18):
        p_ = list(mask.keys())[rnd.randrange(len(mask))]
        if p_[1] < 30 and p_[0] < 26:
            s.put(p_[0], p_[1], lerp_pal(pal, 0.98))
    if blossom:
        for _ in range(30):
            p_ = list(mask.keys())[rnd.randrange(len(mask))]
            s.put(p_[0], p_[1], '#fff6f8' if rnd.random() < 0.75 else '#f9d7de')
        for _ in range(10):
            s.put(rnd.randint(10, 36), rnd.randint(56, 62), '#f6c9d2')
            s.put(rnd.randint(10, 36), rnd.randint(57, 62), '#fde7ec')
    return s


# ── 작은 자연물 ──────────────────────────────────────────
def draw_rock(s):
    rnd = rnd_of(21)
    mask = {}
    pts = [(8, 9, 6.4), (4, 11, 3.2), (12, 11, 3.4)]
    for (cx, cy, r) in pts:
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                if ((x - cx) / r) ** 2 + ((y - cy) / (r * 0.8)) ** 2 <= 1:
                    mask[(x, y)] = True
    paint_mask(s, mask, STONEC, 5, base=0.5, vertical=1.4, texture=0.1)
    # 이끼
    for x in range(4, 12):
        if rnd.random() < 0.5:
            s.put(x, min(4, s.h - 1), '#5c8a3a')
    return s


def draw_weed(s):
    rnd = rnd_of(31)
    s.shadow(8, 12, 5, 1.4, 50)
    for i in range(7):
        x = 8 + rnd.randint(-4, 4)
        hh = rnd.choice((5, 6, 7, 8))
        col = rnd.choice((LEAF[4], LEAF[5], LEAF[6], '#7fae4e'))
        for k in range(hh):
            xx = x + (1 if k > hh - 3 and x < 8 else 0)
            s.put(xx, 12 - k, col if k < hh - 1 else '#a2cd72')
        s.put(x, 12, LEAF[1])
    return s


def draw_branch(s):
    rnd = rnd_of(41)
    for i in range(9):
        s.put(3 + i, 8 - i // 3, lerp_pal(BARK, 0.5))
        s.put(3 + i, 9 - i // 3, lerp_pal(BARK, 0.28))
    for i in range(5):
        s.put(6 + i, 5 - i, lerp_pal(BARK, 0.45))
    for _ in range(4):
        x, y = rnd.randint(4, 12), rnd.randint(4, 8)
        s.put(x, y, '#5f8f3c')
    return s


def draw_stump(s):
    rnd = rnd_of(51)
    s.shadow(8, 12.5, 6, 2, 55)
    # 옆면
    for y in range(6, 13):
        for x in range(3, 13):
            s.put(x, y, lerp_pal(BARK, 0.3 + (12 - y) * 0.03))
    # 단면
    for y in range(3, 7):
        for x in range(3, 13):
            s.put(x, y, lerp_pal(['#b98c5b', '#cf9f68', '#e0b47c'], 0.9 - abs(y - 5) * 0.2))
    for r in (1.5, 3.0):
        for x in range(3, 13):
            for y in range(3, 7):
                if abs(math.hypot(x - 8, (y - 5) * 1.4) - r) < 0.5:
                    s.put(x, y, '#a3764a')
    return s


def draw_bin(s):
    """출하 상자 — 나무 상자에 쇠 테두리."""
    for y in range(5, 20):
        for x in range(0, 20):
            v = 0.5 + (0.12 if (y - 5) % 4 == 0 else 0) - (0.1 if (y - 5) % 4 == 3 else 0)
            s.put(x, y, lerp_pal(WOOD, v))
    # 세로 판
    for x in (4, 9, 14):
        for y in range(5, 20):
            s.put(x, y, lerp_pal(WOOD, 0.24))
    # 뚜껑
    for y in range(1, 6):
        for x in range(0, 20):
            s.put(x, y, lerp_pal(WOOD, 0.72 if y < 4 else 0.4))
    for x in range(0, 20):
        s.put(x, 2, lerp_pal(WOOD, 0.92))
        s.put(x, 5, lerp_pal(WOOD, 0.22))
    # 쇠 테
    for y in (6, 18):
        for x in range(0, 20):
            s.put(x, y, lerp_pal(IRON, 0.6))
    for x in (0, 19):
        for y in range(6, 19, 2):
            s.put(x, y, lerp_pal(IRON, 0.35))
    # 손잡이 · 못
    for x in (6, 13):
        s.put(x, 3, lerp_pal(IRON, 0.4))
    for x in (3, 16):
        s.put(x, 6, lerp_pal(IRON, 0.85))
    s.outline(OUTLINE)
    return s


def draw_bed(s):
    for y in range(0, 32):
        for x in range(0, 16):
            s.put(x, y, lerp_pal(WOOD, 0.42 + (0.1 if x < 2 or x > 13 else 0)))
    # 매트리스
    for y in range(2, 30):
        for x in range(2, 14):
            s.put(x, y, '#efe4cf')
    # 베개
    for y in range(3, 10):
        for x in range(3, 13):
            s.put(x, y, '#fbf5e6')
    for x in range(3, 13):
        s.put(x, 9, '#ddcdb2')
    # 이불
    for y in range(11, 29):
        for x in range(2, 14):
            v = 0.5 + (0.06 if (y % 4 == 0) else 0) - (0.08 if y % 4 == 3 else 0)
            s.put(x, y, lerp_pal(['#a8524e', '#c46a62', '#d98278', '#e8a096'], v))
    for x in range(2, 14):
        s.put(x, 11, '#e8a096')
        s.put(x, 29, '#8f4540')
    for y in range(12, 29, 3):
        for x in range(3, 13, 4):
            s.put(x, y, '#c46a62')
    s.outline(OUTLINE)
    return s


def draw_lamp(s):
    """주철 가로등 — 따뜻한 불빛이 새어 나오는 등."""
    s.shadow(8, 15, 5.4, 1.5, 58)
    # 밑동
    for x in range(4, 12):
        s.put(x, 14, lerp_pal(IRON, 0.42))
        s.put(x, 13, lerp_pal(IRON, 0.55))
    for x in range(5, 11):
        s.put(x, 12, lerp_pal(IRON, 0.38))
    # 기둥
    for y in range(7, 13):
        s.put(7, y, lerp_pal(IRON, 0.62))
        s.put(8, y, lerp_pal(IRON, 0.34))
    # 등 몸체
    for y in range(1, 8):
        for x in range(4, 12):
            s.put(x, y, lerp_pal(IRON, 0.5 if x < 8 else 0.3))
    # 유리 — 따뜻한 빛
    for y in range(2, 7):
        for x in range(5, 11):
            s.put(x, y, '#ffd786' if y < 5 else '#f0b95e')
    for y in range(2, 6):
        s.put(5, y, '#fff3c4')
        s.put(6, y, '#ffe7a0')
    # 창살
    for y in range(2, 7):
        s.put(8, y, lerp_pal(IRON, 0.45))
    for x in range(5, 11):
        s.put(x, 4, lerp_pal(IRON, 0.4))
    # 꼭대기 · 고리
    for x in range(3, 13):
        s.put(x, 1, lerp_pal(IRON, 0.62))
        s.put(x, 0, lerp_pal(IRON, 0.45))
    s.put(8, -0, lerp_pal(IRON, 0.7))
    s.outline(OUTLINE)
    return s


def draw_bench(s):
    # 다리
    for x in (3, 4, 26, 27):
        for y in range(8, 14):
            s.put(x, y, lerp_pal(WOOD, 0.3))
    # 앉는 판
    for y in range(5, 9):
        for x in range(1, 31):
            v = 0.66 if y == 5 else (0.56 if y < 8 else 0.34)
            s.put(x, y, lerp_pal(WOOD, v))
    for x in range(1, 31, 6):
        s.put(x, 7, lerp_pal(WOOD, 0.22))
    # 등받이
    for y in range(0, 5):
        for x in range(2, 30):
            v = 0.74 if y == 0 else (0.62 if y < 3 else 0.46)
            s.put(x, y, lerp_pal(WOOD, v))
    for x in (5, 15, 25):
        s.put(x, 0, lerp_pal(WOOD, 0.3))
        s.put(x, 3, lerp_pal(WOOD, 0.25))
    s.outline(OUTLINE)
    return s


def draw_pot(s):
    s.shadow(7, 12.5, 5, 1.6, 50)
    for y in range(6, 13):
        for x in range(2, 12):
            v = 0.62 if y < 8 else (0.5 - (y - 8) * 0.05)
            s.put(x, y, lerp_pal(CLAY, v))
    for x in range(1, 13):
        s.put(x, 5, lerp_pal(CLAY, 0.95))
        s.put(x, 6, lerp_pal(CLAY, 0.7))
    # 식물
    for x, y, c in ((6, 2, '#4f8a36'), (5, 3, '#5f9c3f'), (8, 1, '#3f7229'),
                    (7, 3, '#6ba349'), (9, 3, '#4f8a36'), (4, 4, '#3f7229')):
        s.put(x, y, c)
        s.put(x, y + 1, '#35601f')
    s.put(7, 0, '#f0c85a')
    s.outline(OUTLINE)
    return s


def draw_sign(s):
    s.shadow(8, 15, 4, 1.4, 50)
    for y in range(8, 15):
        s.put(7, y, lerp_pal(WOOD, 0.42))
        s.put(8, y, lerp_pal(WOOD, 0.26))
    for y in range(1, 10):
        for x in range(1, 15):
            v = 0.72 if y < 3 else (0.58 if y < 8 else 0.4)
            s.put(x, y, lerp_pal(WOOD, v))
    for x in range(1, 15):
        s.put(x, 1, lerp_pal(WOOD, 0.95))
        s.put(x, 9, lerp_pal(WOOD, 0.22))
    # 글자 대신 새긴 표시
    for x in range(4, 11):
        s.put(x, 4, lerp_pal(WOOD, 0.2))
    for x in range(4, 9):
        s.put(x, 6, lerp_pal(WOOD, 0.2))
    s.outline(OUTLINE)
    return s


def draw_post(s):
    for y in range(2, 14):
        s.put(2, y, lerp_pal(WOOD, 0.55))
        s.put(3, y, lerp_pal(WOOD, 0.32))
    for x in range(1, 6):
        s.put(x, 1, lerp_pal(WOOD, 0.85))
        s.put(x, 2, lerp_pal(WOOD, 0.5))
    s.outline(OUTLINE)
    return s


def draw_scarecrow(s):
    s.shadow(8, 28.5, 5, 1.5, 50)
    # 기둥
    for y in range(10, 29):
        s.put(7, y, lerp_pal(WOOD, 0.42))
        s.put(8, y, lerp_pal(WOOD, 0.26))
    # 팔
    for x in range(2, 14):
        s.put(x, 13, lerp_pal(WOOD, 0.5))
        s.put(x, 14, lerp_pal(WOOD, 0.3))
    # 옷
    for y in range(15, 24):
        for x in range(4, 12):
            v = 0.6 - (y - 15) * 0.03
            s.put(x, y, lerp_pal(['#7a6a3f', '#93824c', '#ad9a5c', '#c9b472'], v))
    for x in range(4, 12, 3):
        s.put(x, 15, '#6d5f37')
    # 밀짚 (팔 끝)
    for x, y in ((2, 12), (3, 12), (13, 12), (12, 12), (1, 13), (14, 13)):
        s.put(x, y, '#d8b45c')
    # 머리
    for y in range(7, 14):
        for x in range(5, 11):
            s.put(x, y, lerp_pal(['#c2a271', '#d8b98a', '#eed2a4'], 0.55 + (13 - y) * 0.07))
    s.put(6, 10, '#3a2a22')
    s.put(9, 10, '#3a2a22')
    s.put(7, 12, '#8a5f37')
    s.put(8, 12, '#8a5f37')
    # 밀짚 모자
    for x in range(3, 13):
        s.put(x, 6, lerp_pal(['#c9a03a', '#e0bb56', '#f2d67a'], 0.7))
        s.put(x, 5, lerp_pal(['#c9a03a', '#e0bb56'], 0.35) if x in (3, 12) else lerp_pal(['#c9a03a', '#e0bb56', '#f2d67a'], 0.5))
    for x in range(5, 11):
        s.put(x, 4, '#d8b45c')
        s.put(x, 3, '#c9a03a')
    s.outline(OUTLINE)
    return s


def draw_hay(s):
    for y in range(3, 15):
        for x in range(1, 15):
            v = 0.5 + (0.2 if (x + y) % 5 == 0 else 0) - (0.12 if y > 11 else 0)
            s.put(x, y, lerp_pal(['#9c7a3a', '#b8934e', '#d0aa62', '#e5c47e'], v))
    for x in (5, 10):
        for y in range(3, 15):
            s.put(x, y, lerp_pal(WOOD, 0.36))
    for _ in range(9):
        pass
    rnd = rnd_of(61)
    for _ in range(14):
        x, y = rnd.randint(1, 14), rnd.randint(3, 14)
        s.put(x, y, '#a5823f' if rnd.random() < 0.5 else '#e5c47e')
    s.outline(OUTLINE)
    return s


def draw_fountain(s):
    """48×48 분수 — 돌 수반(타원) 위 물, 가운데 기둥에서 네 갈래 물줄기."""
    cx, cy = 24, 31
    s.shadow(cx, 43, 20, 3.4, 62)
    # 수반 바깥 — 앞면이 살짝 보이는 타원
    for y in range(cy - 11, cy + 12):
        for x in range(2, 46):
            d = ((x - cx) / 20.5) ** 2 + ((y - cy) / 10.5) ** 2
            if d <= 1:
                l = 0.68 - (y - cy) / 24 * 0.3 - (0.08 if x > cx + 8 else 0)
                s.put(x, y, lerp_pal(STONEC, max(0.0, min(1.0, l))))
    # 수반 윗면 하이라이트
    for y in range(cy - 11, cy + 6):
        for x in range(2, 46):
            d = ((x - cx) / 20.5) ** 2 + ((y - cy) / 10.5) ** 2
            if 0.9 <= d <= 1:
                s.put(x, y, lerp_pal(STONEC, 0.92))
    # 돌 블록 이음 — 앞면에만
    for x in range(6, 43, 7):
        for y in range(cy + 2, cy + 11):
            d = ((x - cx) / 20.5) ** 2 + ((y - cy) / 10.5) ** 2
            if d <= 1:
                s.put(x, y, lerp_pal(STONEC, 0.34))
    for y in (cy + 5, cy + 9):
        for x in range(4, 44):
            d = ((x - cx) / 20.5) ** 2 + ((y - cy) / 10.5) ** 2
            if d <= 0.99:
                s.put(x, y, lerp_pal(STONEC, 0.38))
    # 물
    for y in range(cy - 10, cy + 6):
        for x in range(4, 44):
            d = ((x - cx) / 17.4) ** 2 + ((y - (cy - 2)) / 7.6) ** 2
            if d <= 1:
                l = 0.34 - (y - cy) / 14 * 0.16
                s.put(x, y, lerp_pal(WATER, max(0.0, l)))
    # 물결 — 동심원 두 줄 + 하이라이트
    for r in (5.4, 9.2, 13.0):
        for i in range(46):
            ang = i / 46 * math.tau
            x = int(round(cx + math.cos(ang) * r * 1.55))
            y = int(round(cy - 2 + math.sin(ang) * r * 0.62))
            if (x, y) in () or True:
                if s.get(x, y) is not None:
                    s.put(x, y, WATER[4] if i % 2 else WATER[5])
    for (yy, x0, ln) in ((cy - 6, 13, 8), (cy - 3, 28, 7), (cy, 15, 6)):
        for k in range(ln):
            s.put(x0 + k, yy, WATER[6])
    # 가운데 기둥
    for y in range(17, cy + 2):
        for x in range(21, 28):
            s.put(x, y, lerp_pal(STONEC, 0.74 - (y - 17) * 0.012))
        s.put(21, y, lerp_pal(STONEC, 0.9))
        s.put(27, y, lerp_pal(STONEC, 0.36))
    # 윗 그릇
    for x in range(17, 32):
        s.put(x, 17, lerp_pal(STONEC, 0.92))
        s.put(x, 16, lerp_pal(STONEC, 0.66))
    for x in range(19, 30):
        s.put(x, 15, lerp_pal(WATER, 0.8))
        s.put(x, 14, lerp_pal(WATER, 0.62))
    # 물줄기 — 그릇에서 수면으로
    for sx in (-1, 1):
        for i in range(1, 8):
            x = 24 + sx * int(round(i * 1.7))
            y = 16 + int(round(i * 1.15))
            s.put(x, y, WATER[6] if i < 4 else WATER[5])
            if i > 3:
                s.put(x, y + 1, WATER[4])
    # 꼭대기 물기둥 · 물보라
    for i in range(4):
        s.put(24, 13 - i, '#eaf7f4')
        s.put(23, 13 - i, '#bfe2e6')
    for x, y in ((10, 27), (38, 28), (24, 22), (17, 30), (31, 30)):
        s.put(x, y, '#e4f2f4')
    s.outline(OUTLINE)
    return s


def draw_stall(s):
    """시장 가판대 — 줄무늬 차양 + 과일 상자."""
    s.shadow(16, 30, 14, 2.6, 45)
    # 뒤판 · 진열
    for y in range(12, 22):
        for x in range(3, 29):
            s.put(x, y, lerp_pal(WOOD, 0.34))
    # 기둥
    for x in (2, 3, 28, 29):
        for y in range(6, 28):
            s.put(x, y, lerp_pal(WOOD, 0.5 if x < 16 else 0.34))
    # 차양
    for x in range(0, 32):
        stripe = (x // 4) % 2
        for y in range(1, 9):
            v = 0.85 if y < 3 else 0.72
            c = lerp_pal(ROOF_RED if stripe else CREAM, v)
            s.put(x, y, c)
    # 처마 물결
    for x in range(0, 32):
        deep = 9 if (x // 4) % 2 == 0 else 8
        for y in range(9, 9 + (1 if (x % 4) in (1, 2) else 0)):
            s.put(x, y, lerp_pal(ROOF_RED if (x // 4) % 2 else CREAM, 0.35))
    # 카운터
    for y in range(21, 29):
        for x in range(2, 30):
            v = 0.7 if y < 23 else 0.45
            s.put(x, y, lerp_pal(WOOD, v))
    # 상자와 열매
    for bx, cols in ((5, ('#d94b46', '#e88a3f')), (13, ('#e8c24a', '#c9a03a')), (21, ('#5f9c3f', '#d94b46'))):
        for y in range(15, 21):
            for x in range(bx, bx + 6):
                s.put(x, y, lerp_pal(WOOD, 0.55))
        for i, c in enumerate(cols):
            for k in range(2):
                s.put(bx + 1 + i * 3, 14 - (k % 2), c)
    s.outline(OUTLINE)
    return s


# ── 건물 ────────────────────────────────────────────────
def draw_house(s, roof_pal, shop=False, door_w=24, door_cx=41, door_top=70, floor=112):
    """집 한 채 — 기와지붕 · 목재 벽 · 창문 · 문 · 굴뚝 · 화단 · 기단."""
    w, h = s.w, s.h
    rnd = rnd_of(sum(ord(c) for c in roof_pal[2]) + (7 if shop else 3))
    roof_h = 46 if h >= 100 else int(h * 0.5)
    wall_top = roof_h - 2

    # ── 지붕 (사다리꼴 · 기와 한 장씩) ──
    def roof_span(y):
        t = (y - 1) / max(1, roof_h - 1)
        half = w * 0.30 + t * w * 0.19
        return int(round(w / 2 - half)), int(round(w / 2 + half))

    # 기와 한 장 = 6×5 조각. 장마다 밝기를 살짝 달리하고 위는 볕, 아래는 그늘.
    for y in range(1, roof_h):
        x0, x1 = roof_span(y)
        row = (y - 1) // 5
        ry = (y - 1) % 5
        for x in range(x0, x1):
            off = (row % 2) * 3
            col = (x + off) // 6
            cx = (x + off) % 6
            lr = (x - w / 2) / max(1.0, (x1 - x0) / 2)
            v = 0.52 - (y / roof_h) * 0.1 + (0.05 if lr < 0 else -0.07) * abs(lr) * 1.4
            v += ((row * 7 + col * 13) % 5 - 2) * 0.018
            if ry == 0:
                v += 0.24
            elif ry == 4:
                v -= 0.26
            if cx == 0:
                v -= 0.1
            elif cx == 1:
                v += 0.06
            s.put(x, y, lerp_pal(roof_pal, max(0.0, min(1.0, v))))
    # 이음매 — 세로 1px
    for y in range(2, roof_h - 1):
        x0, x1 = roof_span(y)
        row = (y - 1) // 5
        off = (row % 2) * 3
        for x in range(x0, x1):
            if (x + off) % 6 == 0 and (y - 1) % 5 != 0:
                s.put(x, y, lerp_pal(roof_pal, 0.1))
    # 지붕 마루
    x0, x1 = roof_span(1)
    for x in range(x0 - 1, x1 + 1):
        s.put(x, 0, lerp_pal(roof_pal, 0.95))
        s.put(x, 1, lerp_pal(roof_pal, 0.66))
    # 처마 끝 — 두꺼운 나무 판 + 위아래 그늘
    x0, x1 = roof_span(roof_h - 3)
    for x in range(x0 - 3, x1 + 3):
        s.put(x, roof_h - 1, lerp_pal(WOOD, 0.46))
        s.put(x, roof_h, lerp_pal(WOOD, 0.26))
        s.put(x, roof_h + 1, lerp_pal(WOOD, 0.14))
    for x in range(x0 - 3, x1 + 3):
        s.put(x, roof_h - 2, lerp_pal(roof_pal, 0.34))
    # 지붕 옆선 — 마감 판
    for y in range(2, roof_h):
        xa, xb = roof_span(y)
        s.put(xa, y, lerp_pal(roof_pal, 0.9))
        s.put(xb - 1, y, lerp_pal(roof_pal, 0.12))
    # 처마가 벽에 드리우는 그늘
    for y in range(roof_h + 2, roof_h + 5):
        for x in range(int(w * 0.045), int(w * 0.955)):
            s.put(x, y, mix(hex2rgb(CREAM[1]), (52, 34, 22), 0.3))

    # ── 굴뚝 ──
    chx = int(w * 0.63)
    chw = 15
    ch_top = 10
    ch_bot = 34
    for y in range(ch_top, ch_bot):
        for x in range(chx, chx + chw):
            v = 0.66 if x < chx + 8 else 0.42
            s.put(x, y, lerp_pal(BRICK, v))
    for x in range(chx - 1, chx + chw + 1):
        s.put(x, ch_top, lerp_pal(BRICK, 0.92))
        s.put(x, ch_top + 1, lerp_pal(BRICK, 0.62))
        s.put(x, ch_top + 2, lerp_pal(BRICK, 0.3))
    for y in range(ch_top + 4, ch_bot, 4):
        for x in range(chx, chx + chw):
            s.put(x, y, lerp_pal(BRICK, 0.34))
    for x in range(chx - 1, chx + chw + 1):
        s.put(x, ch_bot - 1, lerp_pal(BRICK, 0.18))

    # ── 벽 ──
    wall_bottom = floor - 7
    for y in range(wall_top, wall_bottom):
        for x in range(int(w * 0.045), int(w * 0.955)):
            v = 0.72 - (y - wall_top) / max(1, wall_bottom - wall_top) * 0.16
            s.put(x, y, lerp_pal(CREAM, v))
    # 벽 판자 이음
    for x in range(int(w * 0.045) + 6, int(w * 0.955) - 2, 11):
        for y in range(wall_top + 4, wall_bottom):
            s.put(x, y, lerp_pal(CREAM, 0.62))
    # 모서리 기둥
    for x in (int(w * 0.045), int(w * 0.045) + 1, int(w * 0.955) - 1, int(w * 0.955)):
        for y in range(wall_top + 3, wall_bottom):
            s.put(x, y, lerp_pal(WOOD, 0.44 if x < w / 2 else 0.34))
    # 벽 윗널 · 밑널 (지붕 아래 가로대)
    for x in range(int(w * 0.045), int(w * 0.955)):
        s.put(x, wall_top + 3, lerp_pal(WOOD, 0.52))
        s.put(x, wall_top + 2, lerp_pal(WOOD, 0.32))

    # ── 창문 ──
    wy0, wy1 = wall_top + 8, wall_top + 30
    for wx0 in (() if shop else (int(w * 0.09), int(w * 0.67))):
        ww = 22
        for y in range(wy0, wy1):
            for x in range(wx0, wx0 + ww):
                s.put(x, y, lerp_pal(WOOD, 0.28))
        # 유리 — 위는 하늘빛, 아래는 방 안의 따뜻한 불빛
        for y in range(wy0 + 2, wy1 - 2):
            t = (y - wy0) / (wy1 - wy0)
            for x in range(wx0 + 2, wx0 + ww - 2):
                s.put(x, y, lerp_pal(['#cfe4e6', '#a8c8d2', '#c9cbb0', '#f0d79a'], t * 0.9))
        # 커튼 — 창 안쪽 양옆 한 줄
        for y in range(wy0 + 2, wy0 + 14):
            s.put(wx0 + 2, y, '#efe2c4')
            s.put(wx0 + 3, y, '#f8efd8')
            s.put(wx0 + ww - 3, y, '#efe2c4')
            s.put(wx0 + ww - 4, y, '#d8c8a4')
        for x in range(wx0 + 2, wx0 + ww - 2):
            s.put(x, wy0 + 11, lerp_pal(WOOD, 0.5))
        for y in range(wy0 + 2, wy1 - 2):
            s.put(wx0 + 10, y, lerp_pal(WOOD, 0.5))
        for i in range(3):
            s.put(wx0 + 6 + i, wy0 + 4 + i, '#fbf6e6')
            s.put(wx0 + 7 + i, wy0 + 4 + i, '#ffffff')
        for x in range(wx0 - 1, wx0 + ww + 1):
            s.put(x, wy1, lerp_pal(WOOD, 0.66))
            s.put(x, wy1 + 1, lerp_pal(WOOD, 0.36))
        # 창가 화분
        if not shop:
            for x in range(wx0 + 2, wx0 + ww - 2):
                s.put(x, wy1 + 2, lerp_pal(CLAY, 0.52))
                s.put(x, wy1 + 3, lerp_pal(CLAY, 0.34))
            for i in range(4):
                px_ = wx0 + 4 + i * 4
                s.put(px_, wy1 + 1, ['#d0565f', '#e8c24a', '#e08ab0', '#d0565f'][i])
                s.put(px_ + 1, wy1 + 1, '#f0d98a')
                s.put(px_, wy1, '#4f8a36')

    # ── 문 ──
    dx0 = door_cx - door_w // 2
    for y in range(door_top - 4, floor):
        for x in range(dx0 - 3, dx0 + door_w + 3):
            s.put(x, y, lerp_pal(WOOD, 0.26))
    for y in range(door_top, floor - 2):
        for x in range(dx0, dx0 + door_w):
            v = 0.62 - (y - door_top) / max(1, floor - door_top) * 0.14
            s.put(x, y, lerp_pal(WOOD, v))
    for x in range(dx0 + 6, dx0 + door_w - 4, 6):
        for y in range(door_top + 2, floor - 3):
            s.put(x, y, lerp_pal(WOOD, 0.34))
    # 문 판 (위아래 두 칸)
    for (py0, py1) in ((door_top + 3, door_top + 17), (door_top + 21, floor - 6)):
        for y in range(py0 + 1, py1 - 1):
            for x in range(dx0 + 4, dx0 + door_w - 4):
                s.put(x, y, lerp_pal(WOOD, 0.74))
        for x in range(dx0 + 4, dx0 + door_w - 4):
            s.put(x, py0, lerp_pal(WOOD, 0.96))
            s.put(x, py1 - 1, lerp_pal(WOOD, 0.34))
        for y in range(py0, py1):
            s.put(dx0 + 4, y, lerp_pal(WOOD, 0.9))
            s.put(dx0 + door_w - 5, y, lerp_pal(WOOD, 0.38))
    # 손잡이
    s.put(dx0 + door_w - 8, door_top + 24, '#e8c24a')
    s.put(dx0 + door_w - 8, door_top + 25, '#b8902e')
    s.put(dx0 + door_w - 9, door_top + 24, '#f7e08a')

    # ── 기단 ──
    for y in range(wall_bottom, floor):
        for x in range(int(w * 0.035), int(w * 0.965)):
            v = 0.6 - (y - wall_bottom) * 0.05
            s.put(x, y, lerp_pal(STONEC, v))
    for x in range(int(w * 0.035), int(w * 0.965), 9):
        for y in range(wall_bottom, floor):
            s.put(x, y, lerp_pal(STONEC, 0.3))
    # 문 앞 계단
    for x in range(dx0 - 4, dx0 + door_w + 4):
        s.put(x, floor - 1, lerp_pal(STONEC, 0.72))
        s.put(x, floor - 2, lerp_pal(STONEC, 0.52))
        s.put(x, floor - 3, lerp_pal(STONEC, 0.36))
    if shop:
        draw_shop_front(s, roof_h, w, h)
    s.outline(OUTLINE)
    return s


def roof_span_hit(roof_h, x, w):
    """지붕 윗면이 x 위치에서 가지는 y (굴뚝 밑동을 지붕에 붙이기 위해)."""
    t = (x - w / 2) / (w * 0.5)
    return int(roof_h - 2)


def draw_shop_front(s, roof_h, w, h):
    """잡화점 앞면 — 줄무늬 차양 · 나무 간판 · 진열 상자."""
    x_l, x_r = int(w * 0.06), int(w * 0.94)
    ay = roof_h + 4
    # 차양 천
    for x in range(x_l, x_r):
        stripe = ((x - x_l) // 7) % 2
        for y in range(ay, ay + 8):
            v = 0.94 if y < ay + 4 else 0.78
            s.put(x, y, lerp_pal(ROOF_RED if stripe else CREAM, v))
    # 차양 물결 끝
    for x in range(x_l, x_r):
        if ((x - x_l) // 7) % 2 == 0:
            s.put(x, ay + 8, lerp_pal(ROOF_RED, 0.55))
            s.put(x, ay + 9, lerp_pal(ROOF_RED, 0.4))
    # 차양 그림자
    for x in range(x_l, x_r):
        s.put(x, ay + 10, mix(hex2rgb(CREAM[1]), (52, 34, 22), 0.22))
    # 간판
    sx0, sx1 = int(w * 0.27), int(w * 0.73)
    sy0, sy1 = ay + 10, ay + 25
    for y in range(sy0, sy1):
        for x in range(sx0, sx1):
            s.put(x, y, lerp_pal(WOOD, 0.2))
    for y in range(sy0 + 2, sy1 - 2):
        for x in range(sx0 + 3, sx1 - 3):
            s.put(x, y, lerp_pal(CREAM, 0.94))
    for x in range(sx0 + 3, sx1 - 3):
        s.put(x, sy0 + 2, lerp_pal(CREAM, 1.0))
    # 나무못
    for x in (sx0 + 2, sx1 - 3):
        s.put(x, sy0 + 2, lerp_pal(WOOD, 0.5))
        s.put(x, sy1 - 3, lerp_pal(WOOD, 0.5))
    # 간판 그림 — 병·빵·사과·잎
    cx = (sx0 + sx1) // 2
    for i, c in enumerate(('#b8503c', '#c9a06a', '#c9574a', '#5f9c3f')):
        x = cx - 12 + i * 8
        for y in range(sy0 + 6, sy0 + 13):
            s.put(x, y, c)
            s.put(x + 1, y, shade(c, 26))
        s.put(x, sy0 + 5, shade(c, -26))
        s.put(x + 1, sy0 + 5, c)
    # 진열창 — 문 양옆의 큰 유리창
    for wx0 in (int(w * 0.08), int(w * 0.72)):
        ww = 20
        wy0, wy1 = ay + 13, ay + 33
        for y in range(wy0, wy1):
            for x in range(wx0, wx0 + ww):
                s.put(x, y, lerp_pal(WOOD, 0.3))
        for y in range(wy0 + 2, wy1 - 2):
            for x in range(wx0 + 2, wx0 + ww - 2):
                v = 0.85 - (y - wy0) / (wy1 - wy0) * 0.35
                s.put(x, y, lerp_pal(['#4f7086', '#6d92a6', '#96b9c8', '#c4dee2'], v))
        for i in range(4):
            s.put(wx0 + 4 + i, wy0 + 3 + i, '#e2f0f0')
        for x in range(wx0 - 1, wx0 + ww + 1):
            s.put(x, wy1, lerp_pal(WOOD, 0.66))
            s.put(x, wy1 + 1, lerp_pal(WOOD, 0.36))
        # 유리 안 진열
        for i, c in enumerate(('#d0565f', '#e8c24a', '#5f9c3f')):
            s.put(wx0 + 4 + i * 5, wy1 - 4, c)
            s.put(wx0 + 5 + i * 5, wy1 - 4, shade(c, 20))
    # 진열 상자 (문 양옆)
    for bx in (int(w * 0.09), int(w * 0.75)):
        for y in range(h - 26, h - 11):
            for x in range(bx, bx + 15):
                v = 0.56 if y < h - 18 else 0.4
                s.put(x, y, lerp_pal(WOOD, v))
        for x in range(bx, bx + 15):
            s.put(x, h - 26, lerp_pal(WOOD, 0.8))
            s.put(x, h - 18, lerp_pal(WOOD, 0.22))
        for i in range(3):
            s.put(bx + 2 + i * 5, h - 28, ['#d94b46', '#e8c24a', '#5f9c3f'][i])
            s.put(bx + 3 + i * 5, h - 28, '#f2e8c8')


def draw_npc_house(s):
    draw_house(s, ROOF_PURPLE, shop=False, door_w=20, door_cx=40, door_top=58, floor=96)


# ── 작물 ────────────────────────────────────────────────
CROP_COL = {
    'turnip': ('#4f8a36', '#f0e4cc', '#fdf6e6'),
    'potato': ('#3f7a2e', '#b98a52', '#d8ad76'),
    'strawberry': ('#3f8a36', '#cf4440', '#f0786e'),
    'corn': ('#4f9a3d', '#e8c24a', '#f9e08a'),
}


def _leaf(s, x, y, col, tip, up=True):
    d = -1 if up else 1
    s.put(x, y, col)
    s.put(x, y + d, col)
    s.put(x + 1, y + d * 2, tip)


def draw_crop(s, crop, stage):
    """작물 4단계 — 16×16 한 칸. 흙은 밭 타일이 깔아 주므로 식물만 찍습니다."""
    leaf, body, lite = CROP_COL[crop]
    dark = shade(leaf, -32)
    mid = shade(leaf, -12)
    leaf_l = shade(leaf, 36)
    if stage == 0:
        # 새싹 — 흙을 밀고 올라온 두 잎
        s.put(8, 11, dark)
        s.put(8, 10, leaf)
        s.put(7, 10, mid)
        s.put(9, 10, mid)
        s.put(7, 9, leaf_l)
        s.put(9, 9, leaf_l)
        return s
    if stage == 1:
        s.put(8, 9, dark)
        s.put(8, 10, dark)
        s.put(8, 11, dark)
        s.put(6, 9, mid)
        s.put(7, 8, leaf)
        s.put(9, 8, leaf)
        s.put(10, 9, mid)
        s.put(7, 7, leaf_l)
        s.put(9, 7, leaf_l)
        return s
    if stage == 2:
        s.put(8, 6, dark)
        s.put(8, 7, dark)
        s.put(8, 8, dark)
        s.put(8, 9, dark)
        s.put(8, 10, dark)
        s.put(5, 8, mid)
        s.put(6, 7, leaf)
        s.put(7, 6, leaf)
        s.put(7, 5, leaf_l)
        s.put(9, 5, leaf)
        s.put(10, 6, leaf)
        s.put(10, 7, mid)
        s.put(4, 9, dark)
        s.put(11, 9, dark)
        s.put(6, 9, leaf)
        s.put(10, 9, leaf)
        return s
    # ── 성숙 ──
    if crop == 'turnip':
        # 잎 위로, 무는 흙 위로 둥글게
        for y in range(8, 13):
            w = 4 if y >= 9 else 3
            for x in range(8 - w, 8 + w):
                s.put(x, y, body if (x + y) % 6 else lite)
        for x in range(5, 11):
            s.put(x, 8, '#cbb8d8')                      # 보랏빛 윗부분
        for x in range(6, 10):
            s.put(x, 7, '#b6a0c6')
        for x, y, c in ((4, 6, mid), (5, 5, leaf), (6, 4, leaf), (7, 3, leaf_l),
                        (9, 4, leaf), (10, 5, leaf), (11, 6, mid)):
            s.put(x, y, c)
        s.put(8, 2, leaf_l)
        s.put(8, 11, '#ddceb4')
    elif crop == 'potato':
        # 잎 아래 흙 속 감자 두 알
        for x, y in ((5, 10), (9, 11)):
            for dx in range(3):
                for dy in range(2):
                    s.put(x + dx, y + dy, body if (dx + dy) % 3 else lite)
        for x, y, c in ((6, 4, leaf), (7, 3, leaf_l), (9, 3, leaf_l), (10, 4, leaf),
                        (5, 6, mid), (11, 6, mid), (8, 5, leaf), (7, 6, dark), (9, 7, dark)):
            s.put(x, y, c)
        s.put(8, 8, dark)
        s.put(8, 6, dark)
    elif crop == 'strawberry':
        # 빨간 열매 세 알 + 꽃
        for x, y in ((5, 9), (9, 10), (7, 12)):
            for dx in range(3):
                for dy in range(2):
                    s.put(x + dx, y + dy, body if (dx + dy) % 2 else lite)
            s.put(x + 1, y + 1, '#ffe9a8')
            s.put(x + 1, y - 1, leaf)
        for x, y, c in ((6, 4, leaf), (7, 3, leaf_l), (9, 4, leaf_l), (10, 5, mid),
                        (5, 6, mid), (8, 5, leaf), (11, 8, dark)):
            s.put(x, y, c)
        s.put(8, 8, '#f7f1dd')
    else:
        # 옥수수 — 잎에 싸인 노란 이삭 두 개
        for x, y, c in ((4, 5, mid), (5, 4, leaf), (6, 3, leaf_l), (11, 4, mid), (10, 5, leaf)):
            s.put(x, y, c)
        for x, y in ((6, 6), (9, 6)):
            for dy in range(6):
                s.put(x, y + dy, lite if dy % 3 == 0 else body)
                s.put(x + 1, y + dy, body)
        for x, y, c in ((5, 8, leaf), (5, 9, leaf), (11, 8, leaf), (11, 9, leaf)):
            s.put(x, y, c)
        s.put(8, 5, '#c9a03a')
    return s


# ── 아이콘 ──────────────────────────────────────────────
def _icon_handle(s, x0, y0, n=7, c=None):
    c = c or lerp_pal(BARK, 0.55)
    for i in range(n):
        s.put(x0 + i, y0 + i, c)
        s.put(x0 + i + 1, y0 + i, shade(c, -30))


def build_icons():
    out = {}
    # 괭이
    s = Spr(16, 16)
    _icon_handle(s, 3, 3, 8)
    for x in range(2, 7):
        s.put(x, 11, '#b9b3a6')
        s.put(x, 12, '#8a8478')
    s.put(2, 10, '#d8d3c6')
    out['hoe'] = s
    # 물뿌리개
    s = Spr(16, 16)
    for y in range(6, 13):
        for x in range(3, 11):
            s.put(x, y, lerp_pal(['#3f6f8f', '#5f93b0', '#88b8cc'], 0.7 - (y - 6) * 0.04))
    for x in range(10, 14):
        s.put(x, 4, '#5f93b0')
        s.put(x, 5, '#88b8cc')
    for x in range(4, 10):
        s.put(x, 5, '#3f6f8f')
    s.put(13, 3, '#a8d0e0')
    s.put(13, 2, '#cfe8f0')
    out['water'] = s
    # 도끼
    s = Spr(16, 16)
    _icon_handle(s, 4, 4, 8)
    for y in range(2, 7):
        for x in range(9, 14):
            if (x - 9) + abs(y - 4) < 5:
                s.put(x, y, '#c4bfb2' if y < 5 else '#9a9488')
    out['axe'] = s
    # 곡괭이
    s = Spr(16, 16)
    _icon_handle(s, 5, 4, 8)
    for x in range(2, 14):
        s.put(x, 3, '#c4bfb2')
        s.put(x, 4, '#9a9488')
    s.put(2, 5, '#8a8478')
    s.put(13, 5, '#8a8478')
    out['pickaxe'] = s
    # 낫
    s = Spr(16, 16)
    _icon_handle(s, 4, 5, 7)
    for i, (x, y) in enumerate(((7, 6), (8, 5), (9, 4), (10, 4), (11, 3), (12, 3))):
        s.put(x, y, '#c4bfb2')
        s.put(x, y + 1, '#9a9488')
    out['scythe'] = s
    # 씨앗 봉지
    s = Spr(16, 16)
    for y in range(4, 14):
        for x in range(4, 12):
            s.put(x, y, lerp_pal(['#b98a52', '#d8ad76', '#eed0a0'], 0.6))
    for x in range(4, 12):
        s.put(x, 4, '#a3764a')
        s.put(x, 5, '#c9a06a')
    for x, y, c in ((6, 8, '#4f8a36'), (8, 7, '#4f8a36'), (9, 9, '#3f7229'), (6, 11, '#3f7229')):
        s.put(x, y, c)
    s.put(7, 6, '#7fae4e')
    out['seeds'] = s
    # 손
    s = Spr(16, 16)
    for y in range(5, 13):
        for x in range(5, 11):
            s.put(x, y, '#f2cba4')
    for x in range(4, 7):
        s.put(x, 7, '#f2cba4')
    for x in range(5, 8):
        s.put(x, 3, '#f2cba4')
        s.put(x, 4, '#f2cba4')
    for x in range(8, 11):
        s.put(x, 2, '#f2cba4')
        s.put(x, 3, '#f2cba4')
    for x in range(5, 11):
        s.put(x, 12, '#dcab88')
    out['hand'] = s
    # 나뭇가지
    s = Spr(16, 16)
    for i in range(11):
        s.put(3 + i, 10 - i // 3, lerp_pal(BARK, 0.6))
        s.put(3 + i, 11 - i // 3, lerp_pal(BARK, 0.35))
    for i in range(4):
        s.put(8 + i, 5 - i, lerp_pal(BARK, 0.5))
    for x, y in ((6, 6), (11, 4)):
        s.put(x, y, '#5f8f3c')
    out['wood'] = s
    # 돌
    s = Spr(16, 16)
    for y in range(6, 13):
        for x in range(3, 13):
            if abs(x - 8) + abs(y - 9) * 1.3 < 6:
                s.put(x, y, lerp_pal(STONEC, 0.6 - (y - 6) * 0.05))
    for x in range(5, 9):
        s.put(x, 6, '#c4bcae')
    out['stone'] = s
    # 풀섬유
    s = Spr(16, 16)
    for i, x in enumerate((5, 7, 9, 11)):
        for y in range(3, 13):
            s.put(x, y, '#5f9c3f' if i % 2 else '#4f8a36')
    for x in range(4, 13):
        s.put(x, 12, '#8a5f37')
        s.put(x, 13, '#6a4526')
    out['fiber'] = s
    # 빵
    s = Spr(16, 16)
    for y in range(6, 13):
        for x in range(2, 14):
            s.put(x, y, lerp_pal(['#a06a34', '#c28a4c', '#dba869', '#f0c68c'], 0.75 - (y - 6) * 0.08))
    for x in range(4, 12, 3):
        s.put(x, 7, '#f7e0b8')
        s.put(x + 1, 8, '#e8c48c')
    out['bread'] = s
    # 커피
    s = Spr(16, 16)
    for y in range(4, 13):
        for x in range(4, 12):
            s.put(x, y, lerp_pal(['#e8dcc8', '#f7efe0'], 0.8))
    for x in range(4, 12):
        s.put(x, 4, '#c9574a')
        s.put(x, 5, '#a8483a')
    for x in range(5, 11):
        s.put(x, 6, '#7a5230')
    s.put(11, 7, '#e8dcc8')
    s.put(12, 8, '#e8dcc8')
    s.put(11, 9, '#e8dcc8')
    out['coffee'] = s
    # 작물 아이콘
    for cid, (leaf, body, lite) in CROP_COL.items():
        s = Spr(16, 16)
        if cid == 'turnip':
            for y in range(7, 14):
                w = 3 if y > 7 else 2
                for x in range(8 - w, 8 + w):
                    s.put(x, y, body if (x + y) % 5 else lite)
            for x, y in ((5, 4), (6, 5), (10, 3), (9, 5), (4, 6), (11, 6)):
                s.put(x, y, leaf)
        elif cid == 'potato':
            for y in range(6, 13):
                for x in range(4, 12):
                    if abs(x - 8) * 0.8 + abs(y - 9) * 0.6 < 3.4:
                        s.put(x, y, body if (x + y) % 4 else lite)
            for x, y in ((5, 4), (8, 3), (10, 4)):
                s.put(x, y, leaf)
        elif cid == 'strawberry':
            for y in range(7, 14):
                for x in range(4, 12):
                    if abs(x - 8) + (y - 7) * 0.7 < 3.6:
                        s.put(x, y, body if (x + y) % 3 else lite)
            for x in range(5, 11):
                s.put(x, 6, leaf)
            for x, y in ((6, 9), (9, 10), (8, 12)):
                s.put(x, y, '#ffe9a8')
        else:
            for y in range(3, 14):
                for x in range(5, 11):
                    s.put(x, y, lite if x == 7 else (body if x in (6, 8, 9) else shade(body, -26)))
            for x, y in ((4, 3), (4, 5), (11, 4), (11, 6)):
                s.put(x, y, leaf)
        out[cid] = s
    for k, sp in out.items():
        sp.outline(OUTLINE)
    return out
