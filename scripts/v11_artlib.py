"""v11 픽셀 아트 도구 — 따뜻한 고밀도 도트를 '실제 픽셀 크기'로 직접 찍습니다.

AI 이미지를 축소하면 디테일이 뭉개지므로, v11 월드 에셋은 목표 크기(타일 16px,
집 96×112 …)에 맞춰 한 칸씩 찍고 PIL 로 PNG 를 굽습니다. 팔레트는
`attachments/2026-12-08/IMG_2426….jpg` 의 잔디·디딤돌·목재·지붕 색에서 뽑았고,
실루엣 외곽선은 v10 캐릭터와 같은 따뜻한 진갈색(#3a2418)을 씁니다.
"""
from __future__ import annotations

import math
import random

from PIL import Image

# ── 팔레트 ───────────────────────────────────────────────
OUTLINE = (58, 36, 24)

GRASS = ['#2a4a1e', '#355d28', '#416c2e', '#4e7d36', '#5d9040', '#74a54b', '#8cba59']
GRASS_DRY = ['#6d6a2f', '#847d38', '#a09443']

PATH_GAP = ['#5c4229', '#6c5033', '#7c5f3f']
STONE = ['#6b563c', '#836b4a', '#9a7f58', '#b2966e', '#c6ab84']
PLAZA = ['#726a5b', '#867d6b', '#9b917e', '#b0a58f', '#c3b8a2']

WOOD = ['#4c3019', '#6a4526', '#8a5f37', '#a87848', '#c49a63', '#dcb87f']
ROOF_RED = ['#7a3527', '#8f4232', '#a3503c', '#b8634a', '#cc7d60']
ROOF_BLUE = ['#22504e', '#2e6764', '#3d7f79', '#55a094', '#73bcae']
ROOF_PURPLE = ['#5e4831', '#73593c', '#8a6c48', '#9f8057', '#b29469']
CREAM = ['#a8895f', '#c8ab80', '#e8d5ae', '#f4e5c4']
BRICK = ['#6d4a3c', '#8a5f4c', '#a87560', '#c08e74']

WATER = ['#1e4a60', '#24586f', '#2f6f92', '#3f89a8', '#57a4bc', '#8fc9d4', '#c4e6e2']
SAND = ['#a8864f', '#bd9b63', '#cfb07c', '#dfc79a']
SOIL = ['#3e2718', '#523521', '#6a472c', '#825a38', '#9a6d45']
STONE_GREY = ['#575249', '#6e6a62', '#8a857b', '#a49e93', '#bab3a6']


def mix(a, b, t):
    """두 색을 t(0~1)만큼 섞습니다."""
    ca = a if isinstance(a, tuple) else hex2rgb(a)
    cb = b if isinstance(b, tuple) else hex2rgb(b)
    return tuple(int(round(ca[i] + (cb[i] - ca[i]) * t)) for i in range(3))


def hex2rgb(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def shade(c, amt):
    return tuple(max(0, min(255, v + amt)) for v in (c if isinstance(c, tuple) else hex2rgb(c)))


def lerp_pal(pal, t):
    """팔레트에서 t(0~1) 위치의 색."""
    t = max(0.0, min(1.0, t))
    x = t * (len(pal) - 1)
    i = int(x)
    if i >= len(pal) - 1:
        return hex2rgb(pal[-1])
    return mix(pal[i], pal[i + 1], x - i)


class Spr:
    """픽셀 한 칸씩 찍는 작은 캔버스. wrap=True 면 타일처럼 경계를 넘어 이어집니다."""

    def __init__(self, w, h, fill=None):
        self.w = w
        self.h = h
        self.a = [[fill for _ in range(w)] for _ in range(h)]

    # ── 기본 ──
    def put(self, x, y, c, wrap=False):
        if c is None:
            return
        if wrap:
            self.a[y % self.h][x % self.w] = c
            return
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y][x] = c

    def get(self, x, y, wrap=False):
        if wrap:
            return self.a[y % self.h][x % self.w]
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.a[y][x]
        return None

    def rect(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.put(i, j, c)

    def hline(self, x0, x1, y, c, wrap=False):
        for x in range(x0, x1 + 1):
            self.put(x, y, c, wrap)

    def vline(self, x, y0, y1, c, wrap=False):
        for y in range(y0, y1 + 1):
            self.put(x, y, c, wrap)

    def blit(self, other, ox=0, oy=0):
        for y in range(other.h):
            for x in range(other.w):
                c = other.a[y][x]
                if c is not None:
                    self.put(ox + x, oy + y, c)

    # ── 도형 ──
    def disc(self, cx, cy, r, c, wrap=False, sy=1.0):
        for y in range(int(math.floor(cy - r * sy - 1)), int(math.ceil(cy + r * sy + 1))):
            for x in range(int(math.floor(cx - r - 1)), int(math.ceil(cx + r + 1))):
                dx = (x - cx)
                dy = (y - cy) / sy
                if dx * dx + dy * dy <= r * r:
                    self.put(x, y, c, wrap)

    def ring(self, cx, cy, r0, r1, c, wrap=False, sy=1.0):
        for y in range(int(math.floor(cy - r1 * sy - 1)), int(math.ceil(cy + r1 * sy + 1))):
            for x in range(int(math.floor(cx - r1 - 1)), int(math.ceil(cx + r1 + 1))):
                dx = (x - cx)
                dy = (y - cy) / sy
                d = dx * dx + dy * dy
                if r0 * r0 <= d <= r1 * r1:
                    self.put(x, y, c, wrap)

    # ── 마무리 ──
    def outline(self, color=OUTLINE, wrap=False, skip_bottom=0):
        """실루엣 바깥 1px(대각선 포함)에 외곽선."""
        src = [[self.a[y][x] is not None for x in range(self.w)] for y in range(self.h)]
        add = []
        for y in range(self.h):
            if skip_bottom and y >= self.h - skip_bottom:
                continue
            for x in range(self.w):
                if src[y][x]:
                    continue
                touch = False
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        ny, nx = y + dy, x + dx
                        if not wrap:
                            if not (0 <= ny < self.h and 0 <= nx < self.w):
                                continue
                        if src[ny % self.h][nx % self.w]:
                            touch = True
                            break
                    if touch:
                        break
                if touch:
                    add.append((x, y))
        for x, y in add:
            self.a[y][x] = color
        return self

    def shadow(self, cx, cy, rx, ry, alpha=52):
        """바닥 타원 그림자 (반투명)."""
        for y in range(int(cy - ry), int(cy + ry) + 1):
            for x in range(int(cx - rx), int(cx + rx) + 1):
                dx = (x - cx) / max(0.001, rx)
                dy = (y - cy) / max(0.001, ry)
                if dx * dx + dy * dy <= 1 and 0 <= y < self.h and 0 <= x < self.w:
                    self.a[y][x] = ('shadow', alpha)

    def img(self):
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        px = im.load()
        for y in range(self.h):
            for x in range(self.w):
                c = self.a[y][x]
                if c is None:
                    continue
                if isinstance(c, tuple) and c and c[0] == 'shadow':
                    px[x, y] = self._over(px[x, y], (0, 0, 0, c[1]))
                elif isinstance(c, tuple) and len(c) == 4:
                    px[x, y] = c
                else:
                    px[x, y] = (c[0], c[1], c[2], 255) if isinstance(c, tuple) else hex2rgb(c) + (255,)
        return im

    @staticmethod
    def _over(dst, src):
        sa = src[3] / 255.0
        if dst[3] == 0:
            return src
        da = dst[3] / 255.0
        oa = sa + da * (1 - sa)
        if oa == 0:
            return (0, 0, 0, 0)
        out = []
        for i in range(3):
            out.append(int(round((src[i] * sa + dst[i] * da * (1 - sa)) / oa)))
        out.append(int(round(oa * 255)))
        return tuple(out)

    def save(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.img().save(path, optimize=True)


# ── 노이즈 ───────────────────────────────────────────────
def vnoise(w, h, cell, seed):
    """타일 경계에서도 이어지는 부드러운 값 노이즈(0~1)."""
    rnd = random.Random(seed)
    gw = max(1, int(round(w / cell)))
    gh = max(1, int(round(h / cell)))
    grid = [[rnd.random() for _ in range(gw)] for _ in range(gh)]

    def smooth(t):
        return t * t * (3 - 2 * t)

    out = [[0.0] * w for _ in range(h)]
    for y in range(h):
        fy = y / h * gh
        y0 = int(fy) % gh
        y1 = (y0 + 1) % gh
        ty = smooth(fy - int(fy))
        for x in range(w):
            fx = x / w * gw
            x0 = int(fx) % gw
            x1 = (x0 + 1) % gw
            tx = smooth(fx - int(fx))
            v = (grid[y0][x0] * (1 - tx) + grid[y0][x1] * tx) * (1 - ty)
            v += (grid[y1][x0] * (1 - tx) + grid[y1][x1] * tx) * ty
            out[y][x] = v
    return out


def noise_combine(a, b, wa=0.6):
    return [[a[y][x] * wa + b[y][x] * (1 - wa) for x in range(len(a[0]))] for y in range(len(a))]


def rnd_of(seed):
    return random.Random(seed)
