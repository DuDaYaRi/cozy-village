"""포근한 마을 v17 에셋 — 물고기 8종 · 낚싯대 · 절임 4종 · 절임통 · 의뢰 게시판 · 마을 회관(낡음/복원)

기존 v13 코지 톤 팔레트(따뜻한 갈색 외곽선, 크림·세이지·테라코타)에 맞춰 픽셀 단위로 그립니다.
주인공·주민 캐릭터 시트는 건드리지 않습니다.

    python3 scripts/build_v17_assets.py
"""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
WORLD = ROOT / "public" / "assets" / "world"
OUTLINE = (59, 40, 27, 255)      # 기존 아이콘 외곽선과 같은 짙은 밤색
OUTLINE_SOFT = (59, 40, 27, 150)


def rgba(h: str, a: int = 255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(c1, c2, t):
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(3)) + (255,)


def outline(img: Image.Image, color=OUTLINE) -> Image.Image:
    """불투명 픽셀 바깥 1px 에 외곽선을 두릅니다(대각선은 옅게)."""
    w, h = img.size
    src = img.load()
    out = Image.new("RGBA", (w, h))
    o = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            hard = any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] > 0
                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            soft = any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] > 0
                       for dx, dy in ((1, 1), (-1, -1), (1, -1), (-1, 1)))
            if hard:
                o[x, y] = color
            elif soft:
                o[x, y] = (color[0], color[1], color[2], 90)
    out.alpha_composite(img)
    return out


# ── 물고기 ──────────────────────────────────────────────
FISH = {
    # id: (몸통, 등, 배, 지느러미, 길이, 두께, 무늬)
    "fish1": ("#a9b38f", "#7d8a66", "#e3e4cf", "#8f9a72", 9, 3.0, None),        # 송사리
    "fish2": ("#c09a5c", "#8e6a3a", "#ead5a6", "#a37a44", 11, 4.2, None),       # 붕어
    "fish3": ("#c9d3d8", "#7f98a8", "#f1f3ef", "#9fb1bc", 12, 3.4, None),       # 은어
    "fish4": ("#7a6f5f", "#544b40", "#b9ad95", "#625849", 12, 4.0, "whisker"),  # 메기
    "fish5": ("#b9c7b3", "#6f8a73", "#eef0e4", "#8ea38f", 12, 3.8, "stripe"),   # 무지개송어
    "fish6": ("#6d7247", "#4b5032", "#b3ad7d", "#5a5f3a", 14, 2.2, "eel"),      # 뱀장어
    "fish7": ("#e8b23a", "#c97a26", "#fbe6a0", "#d98f2e", 12, 4.4, "koi"),      # 황금잉어
    "fish8": ("#4d6a9a", "#2f4570", "#b9cbe6", "#3b5585", 12, 3.8, "star"),     # 별빛연어
}


def draw_fish(fid: str) -> Image.Image:
    body, back, belly, fin, length, thick, pat = FISH[fid]
    body, back, belly, fin = rgba(body), rgba(back), rgba(belly), rgba(fin)
    img = Image.new("RGBA", (16, 16))
    p = img.load()
    cx = 7.5
    cy = 8.5 if pat != "eel" else 8.0
    half = length / 2
    x0, x1 = cx - half, cx + half
    for y in range(16):
        for x in range(16):
            fx, fy = x + 0.5, y + 0.5
            if fx < x0 or fx > x1:
                continue
            t = (fx - x0) / (x1 - x0)          # 0 머리 … 1 꼬리 쪽
            if pat == "eel":
                prof = thick * (0.85 if t < 0.85 else (1 - t) / 0.15 * 0.85 + 0.15)
                wob = math.sin(t * 5.5) * 1.1
            else:
                prof = thick * math.sin(math.pi * min(1, t * 1.05 + 0.04)) ** 0.75
                wob = 0
            dy = fy - (cy + wob)
            if abs(dy) <= prof:
                k = (dy + prof) / (2 * prof)     # 0 등 … 1 배
                c = mix(back, body, min(1, k * 1.8)) if k < 0.55 else mix(body, belly, (k - 0.55) / 0.45)
                p[x, y] = c
    # 꼬리 (오른쪽)
    if pat != "eel":
        tx = int(x1)
        for i in range(4):
            for dy in range(-1 - i, 2 + i):
                xx, yy = tx + i, int(cy + dy)
                if 0 <= xx < 16 and 0 <= yy < 16 and abs(dy) >= i - 1:
                    p[xx, yy] = fin if abs(dy) < i + 1 else mix(fin, back, 0.4)
        # 등지느러미
        for i in range(3):
            xx, yy = int(cx) + i - 1, int(cy - thick) - (1 if i == 1 else 0)
            if 0 <= yy < 16:
                p[xx, yy] = fin
    # 무늬
    if pat == "stripe":
        for x in range(int(x0) + 2, int(x1) - 1):
            p[x, int(cy)] = rgba("#e58f9a")
            if x % 2:
                p[x, int(cy) + 1] = rgba("#d97d8a", 255)
    if pat == "koi":
        for (x, y) in ((6, 7), (7, 7), (9, 8), (10, 8), (8, 10)):
            p[x, y] = rgba("#f7f1e3")
    if pat == "star":
        for (x, y) in ((6, 7), (9, 6), (11, 9), (8, 9)):
            p[x, y] = rgba("#fff6cf")
    # 눈
    ex = int(x0) + (2 if pat != "eel" else 1)
    ey = int(cy) - (1 if pat != "eel" else 0)
    p[ex, ey] = rgba("#fdfbf3")
    p[ex, ey + 1 if pat == "eel" else ey] = rgba("#fdfbf3")
    p[ex, ey] = rgba("#2b2018")
    if pat == "whisker":
        for i in range(3):
            if int(x0) - 1 - i >= 0:
                p[int(x0) - 1 - i, int(cy) + 1 + (i // 2)] = rgba("#3b2a1c", 200)
    # 입가 하이라이트 · 비늘 반짝
    hx = int(cx) - 1
    p[hx, int(cy - thick * 0.45)] = mix(body, rgba("#ffffff"), 0.55)
    return outline(img)


def draw_rod() -> Image.Image:
    """낚싯대 — 손잡이가 왼쪽 아래, 끝이 오른쪽 위(45°). 도구 아이콘 규칙과 같습니다."""
    img = Image.new("RGBA", (16, 16))
    p = img.load()
    for i in range(13):
        x, y = 1 + i, 14 - i
        c = rgba("#c79a5a") if i % 4 else rgba("#9a6f3c")   # 대나무 마디
        p[x, y] = c
        if i < 4:
            p[x, y - 1] = rgba("#7a5230")                     # 손잡이 감개
    # 릴
    for (x, y) in ((3, 10), (4, 10), (3, 11), (4, 11)):
        p[x, y] = rgba("#8a8f96")
    p[3, 10] = rgba("#c4c9cf")
    # 줄과 찌
    for y in range(3, 10):
        p[14, y] = rgba("#efe6d2", 200)
    p[14, 10] = rgba("#d9534a")
    p[14, 11] = rgba("#f4efe4")
    return outline(img)


PICKLE = {
    "pickle-turnip": ("#efe7d3", "#a7c27a"),
    "pickle-potato": ("#d9b47a", "#9b7444"),
    "pickle-strawberry": ("#d4504a", "#f08a7c"),
    "pickle-corn": ("#e9c24c", "#f6dd8a"),
}


def draw_pickle(pid: str) -> Image.Image:
    fill, hi = (rgba(c) for c in PICKLE[pid])
    img = Image.new("RGBA", (16, 16))
    p = img.load()
    glass = rgba("#d8e7e4", 170)
    for y in range(5, 15):
        for x in range(3, 13):
            edge = x in (3, 12) or y == 14
            if (x, y) in ((3, 14), (12, 14)):
                continue
            p[x, y] = mix(glass, rgba("#ffffff"), 0.1) if edge else (fill if y >= 7 else glass)
            if 7 <= y <= 13 and 4 <= x <= 11 and (x * 3 + y * 5) % 7 == 0:
                p[x, y] = hi
    for x in range(4, 12):
        p[x, 6] = mix(fill, rgba("#ffffff"), 0.25)
    # 천 뚜껑 + 끈
    for y in range(2, 5):
        for x in range(2 + (1 if y == 2 else 0), 14 - (1 if y == 2 else 0)):
            p[x, y] = rgba("#e6d3b0") if (x + y) % 3 else rgba("#c9a979")
    for x in range(3, 13):
        p[x, 5] = rgba("#b0463c")
    p[5, 8] = rgba("#ffffff", 200)
    p[5, 9] = rgba("#ffffff", 140)
    return outline(img)


def draw_jar() -> Image.Image:
    """절임통 — 질그릇 항아리(16×22)."""
    img = Image.new("RGBA", (16, 22))
    p = img.load()
    base, dark, light = rgba("#8a5a36"), rgba("#5f3d24"), rgba("#b07a4c")
    for y in range(4, 21):
        t = (y - 4) / 16
        r = 5.6 + 1.6 * math.sin(math.pi * min(1, t * 1.1))
        for x in range(16):
            dx = x + 0.5 - 8
            if abs(dx) <= r:
                k = (dx + r) / (2 * r)
                c = mix(light, base, min(1, k * 1.6)) if k < 0.6 else mix(base, dark, (k - 0.6) / 0.4)
                p[x, y] = c
    for x in range(4, 12):
        p[x, 8] = rgba("#d9c39a")          # 띠
        p[x, 9] = rgba("#b99b6c")
    for y in range(1, 4):                  # 뚜껑
        for x in range(4 - (y == 3), 12 + (y == 3)):
            p[x, y] = rgba("#6f4a2c") if y == 3 else rgba("#9a6b42")
    p[7, 0] = rgba("#9a6b42")
    p[8, 0] = rgba("#9a6b42")
    return outline(img)


def draw_board() -> Image.Image:
    """의뢰 게시판 — 32×28, 기둥 둘 + 판 + 종이 세 장."""
    img = Image.new("RGBA", (32, 28))
    p = img.load()
    post, post_d = rgba("#7a5230"), rgba("#5d3d24")
    for y in range(8, 28):
        for x in (4, 5, 26, 27):
            p[x, y] = post if x in (4, 26) else post_d
    for y in range(3, 19):
        for x in range(2, 30):
            t = (y - 3) / 15
            c = mix(rgba("#b9854a"), rgba("#8a5f37"), t)
            if (y - 3) % 5 == 4:
                c = mix(c, rgba("#5d3d24"), 0.45)        # 판자 이음
            p[x, y] = c
    for x in range(1, 31):                               # 지붕
        p[x, 1] = rgba("#8a352d")
        p[x, 2] = rgba("#b0463c")
    papers = [(5, 5, "#f4ead2"), (13, 6, "#efe0c0"), (21, 5, "#f7efdc")]
    for (px0, py0, col) in papers:
        for y in range(py0, py0 + 9):
            for x in range(px0, px0 + 7):
                p[x, y] = rgba(col)
        for y in range(py0 + 2, py0 + 8, 2):
            for x in range(px0 + 1, px0 + 6):
                p[x, y] = rgba("#b9a786")
        p[px0 + 3, py0] = rgba("#d9534a")                # 압정
    return outline(img)


def recolor_roof(img: Image.Image, target=(78, 120, 110)) -> Image.Image:
    """빨간 지붕 픽셀만 골라 회관 색(세이지 청록)으로 옮깁니다."""
    out = img.copy()
    p = out.load()
    w, h = out.size
    tr, tg, tb = target
    for y in range(h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if a == 0:
                continue
            if r > 110 and r > g * 1.45 and r > b * 1.5 and y < h * 0.62:
                lum = (0.3 * r + 0.59 * g + 0.11 * b) / 120
                p[x, y] = (min(255, int(tr * lum)), min(255, int(tg * lum)), min(255, int(tb * lum)), a)
    return out


def is_roof(px) -> bool:
    r, g, b, a = px
    return a > 0 and g > r * 1.15 and b > r * 1.05      # 회관 청록 지붕


def is_window(px) -> bool:
    r, g, b, a = px
    return a > 0 and r > 200 and g > 160 and b < 130    # 불 켜진 노란 창


def ruin(img: Image.Image) -> Image.Image:
    """복원 전 회관 — 창에 판자를 대고, 지붕 기와를 군데군데 벗기고, 색을 뺍니다."""
    src = img.load()
    w, h = img.size
    out = img.copy()
    p = out.load()
    rnd = random.Random(17)
    # 1) 창문 판자 — 노란 창 픽셀을 가로 판자 두 줄씩으로 덮습니다
    for y in range(h):
        for x in range(w):
            if is_window(src[x, y]):
                band = y % 4
                p[x, y] = (128, 92, 58, 255) if band in (0, 1) else (52, 40, 32, 255)
    # 2) 지붕 기와 구멍 — 지붕 픽셀 위에서만
    roof = [(x, y) for y in range(h) for x in range(w) if is_roof(src[x, y])]
    for _ in range(7):
        cx, cy = rnd.choice(roof)
        for y in range(cy, cy + 3):
            for x in range(cx, cx + 5):
                if 0 <= x < w and 0 <= y < h and is_roof(src[x, y]):
                    p[x, y] = (58, 44, 34, 255) if (x + y) % 3 else (84, 64, 46, 255)
    # 3) 바랜 색
    for y in range(h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if not a:
                continue
            gray = 0.3 * r + 0.59 * g + 0.11 * b
            k = 0.5
            p[x, y] = (int(r * (1 - k) + gray * k * 0.95), int(g * (1 - k) + gray * k * 0.92), int(b * (1 - k) + gray * k * 0.86), a)
    return out


def plaque(img: Image.Image) -> Image.Image:
    """문 위에 회관 현판을 답니다 (집과 헷갈리지 않게)."""
    out = img.copy()
    p = out.load()
    x0, x1, y0, y1 = 36, 59, 61, 67
    for y in range(y0, y1):
        for x in range(x0, x1):
            edge = y in (y0, y1 - 1) or x in (x0, x1 - 1)
            p[x, y] = OUTLINE if edge else ((176, 128, 74, 255) if y < y0 + 3 else (150, 104, 60, 255))
    for x in range(x0 + 3, x1 - 3, 2):      # 글자 자리 점선
        p[x, y0 + 3] = (247, 233, 200, 255)
    for x in (x0 + 2, x1 - 3):               # 걸이
        p[x, y0 - 1] = OUTLINE
        p[x, y0 - 2] = OUTLINE
    return out


def main():
    (WORLD / "icons").mkdir(parents=True, exist_ok=True)
    for fid in FISH:
        draw_fish(fid).save(WORLD / "icons" / f"{fid}.png")
    draw_rod().save(WORLD / "icons" / "rod.png")
    for pid in PICKLE:
        draw_pickle(pid).save(WORLD / "icons" / f"{pid}.png")
    draw_jar().save(WORLD / "objs" / "jar.png")
    draw_board().save(WORLD / "objs" / "board.png")
    base = Image.open(WORLD / "objs" / "house_red.png").convert("RGBA")
    hall = recolor_roof(base)
    ruin(plaque(hall)).save(WORLD / "objs" / "hall_ruin.png")
    plaque(hall).save(WORLD / "objs" / "hall.png")
    print("v17 assets written")


if __name__ == "__main__":
    main()
