#!/usr/bin/env python3
"""v5 에셋 — 생성한 보행 시트와 농장 소품 시트를 잘라 public/assets 에 넣습니다.

보행 시트: 3행(정면·후면·측면) × 4열(보행 4프레임).
  · 흰 배경을 지우고, 칸마다 캐릭터만 남깁니다.
  · 같은 행의 네 프레임은 같은 배율로 맞춰 키를 통일하고(측면이 조금 작게 그려져 옴),
    발바닥 선을 공통 바닥에, 머리 중심을 공통 세로선에 맞춥니다.
  · 결과는 프레임 4개를 가로로 이은 띠 PNG (walk-<char>-<dir>.png).
농장 소품 시트: 4열 × 3행, 오브젝트 단위로 잘라 각각 PNG 로 저장합니다.
"""
import os
from collections import deque
from PIL import Image, ImageFilter

SRC = "assets-src/v5"
OUT = "public/assets"
os.makedirs(OUT, exist_ok=True)

FRAME_H = 300          # 출력 프레임에서 캐릭터 키(px)
FRAME_PAD_TOP = 6      # 머리 위 여백
FRAME_W = 240          # 프레임 한 칸 너비
FRAME_BOTTOM = 6       # 발밑 여백


def cutout(img, tol=26, crop=True):
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        r, g, b, a = px[x, y]
        if a == 0 or (r > 255 - tol and g > 255 - tol and b > 255 - tol):
            seen[i] = 1
            px[x, y] = (r, g, b, 0)
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    q.append((nx, ny))
    alpha = img.getchannel("A").filter(ImageFilter.GaussianBlur(1.0))
    img.putalpha(alpha)
    if crop:
        bbox = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            img = img.crop(bbox)
    return img


def largest_component(img, box):
    ox, oy, ow, oh = box
    a = img.getchannel("A").load()
    seen = set()
    comps = []
    for y in range(oy, oy + oh):
        for x in range(ox, ox + ow):
            if (x, y) in seen or a[x, y] < 24:
                continue
            stack = [(x, y)]
            seen.add((x, y))
            pts = []
            while stack:
                cx, cy = stack.pop()
                pts.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if ox <= nx < ox + ow and oy <= ny < oy + oh and (nx, ny) not in seen and a[nx, ny] >= 24:
                        seen.add((nx, ny))
                        stack.append((nx, ny))
            comps.append(pts)
    if not comps:
        return None
    comps.sort(key=len, reverse=True)
    main = comps[0]
    mb = (min(p[0] for p in main), min(p[1] for p in main),
          max(p[0] for p in main), max(p[1] for p in main))
    keep = set(main)
    for c in comps[1:]:
        cb = (min(p[0] for p in c), min(p[1] for p in c),
              max(p[0] for p in c), max(p[1] for p in c))
        # 몸에 붙어 있는 장식만 남기고, 옆 칸에서 넘어온 조각은 버립니다.
        if len(c) >= 300 and cb[0] < mb[2] + 30 and cb[2] > mb[0] - 30 and cb[1] < mb[3] + 30 and cb[3] > mb[1] - 30:
            keep.update(c)
    mask = Image.new("L", img.size, 0)
    mp = mask.load()
    for (x, y) in keep:
        mp[x, y] = 255
    out = img.copy()
    out.putalpha(Image.composite(img.getchannel("A"), Image.new("L", img.size, 0), mask))
    bbox = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    return out.crop(bbox) if bbox else None


def body_center_x(cell):
    """발밑(아래 24%)의 가로 중심 — 팔·머리카락이 흔들려도 몸통 축이 고정됩니다."""
    a = cell.getchannel("A")
    w, h = cell.size
    top, bot = int(h * 0.76), h
    bb = a.crop((0, top, w, bot)).point(lambda v: 255 if v > 8 else 0).getbbox()
    return (bb[0] + bb[2]) / 2 if bb else w / 2


def build_walk(character):
    src = os.path.join(SRC, f"{character}-walk-sheet.png")
    im = cutout(Image.open(src).convert("RGBA"), tol=26, crop=False)
    w, h = im.size
    cw, ch = w / 4, h / 3
    for r, d in enumerate(["front", "back", "side"]):
        cells = []
        for c in range(4):
            box = (int(c * cw) + 10, int(r * ch) + 10, int(cw) - 20, int(ch) - 20)
            cell = largest_component(im, box)
            if cell is None:
                raise SystemExit(f"빈 칸: {character} {d} {c}")
            cells.append(cell)
        heights = sorted(cell.height for cell in cells)
        target = heights[len(heights) // 2]
        scale = FRAME_H / target
        strip = Image.new("RGBA", (FRAME_W * 4, FRAME_H + FRAME_PAD_TOP + FRAME_BOTTOM), (0, 0, 0, 0))
        for c, cell in enumerate(cells):
            nw = max(1, round(cell.width * scale))
            nh = max(1, round(cell.height * scale))
            scaled = cell.resize((nw, nh), Image.LANCZOS)
            hx = body_center_x(cell) * scale
            x = round(c * FRAME_W + FRAME_W / 2 - hx)
            y = FRAME_PAD_TOP + (FRAME_H - nh)
            strip.alpha_composite(scaled, (x, y))
        strip.save(os.path.join(OUT, f"walk-{character}-{d}.png"), optimize=True)
        print(f"walk-{character}-{d:6s} {strip.width}x{strip.height} scale={scale:.3f}")


def build_farm_props():
    names = [
        "b-coop", "b-shed", "o-hay", "o-bench",
        "o-lamp", "o-planter", "chicken-stand", "chicken-peck",
        "chicken-walk", "p-egg", "p-golden-egg", "o-trough",
    ]
    im = cutout(Image.open(os.path.join(SRC, "farm-props-sheet.png")).convert("RGBA"), tol=26, crop=False)
    w, h = im.size
    cols, rows = 4, 3
    cw, ch = w / cols, h / rows
    a = im.getchannel("A").load()
    seen = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i] or a[x, y] < 24:
                continue
            stack = [(x, y)]
            seen[i] = 1
            pts = []
            while stack:
                cx, cy = stack.pop()
                pts.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        j = ny * w + nx
                        if not seen[j] and a[nx, ny] >= 24:
                            seen[j] = 1
                            stack.append((nx, ny))
            comps.append(pts)

    cells = [[Image.new("RGBA", (int(cw) + 2, int(ch) + 2), (0, 0, 0, 0)) for _ in range(cols)] for _ in range(rows)]
    for pts in comps:
        sx = sum(p[0] for p in pts) / len(pts)
        sy = sum(p[1] for p in pts) / len(pts)
        c = min(range(cols), key=lambda k: abs((k + 0.5) * cw - sx))
        r = min(range(rows), key=lambda k: abs((k + 0.5) * ch - sy))
        if abs((c + 0.5) * cw - sx) > cw * 0.62 or abs((r + 0.5) * ch - sy) > ch * 0.62:
            continue
        ox, oy = round(c * cw), round(r * ch)
        for (x, y) in pts:
            dx, dy = x - ox, y - oy
            if 0 <= dx < cells[r][c].width and 0 <= dy < cells[r][c].height:
                cells[r][c].putpixel((dx, dy), im.getpixel((x, y)))

    for idx, name in enumerate(names):
        if name is None:
            continue
        cell = cells[idx // cols][idx % cols]
        bbox = cell.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if not bbox:
            print("!! 빈 칸", name)
            continue
        out = cell.crop(bbox)
        maxw = 640 if name in ("b-coop", "b-shed") else 420
        if out.width > maxw:
            rr = maxw / out.width
            out = out.resize((maxw, max(1, round(out.height * rr))), Image.LANCZOS)
        out.save(os.path.join(OUT, name + ".png"), optimize=True)
        print(f"{name:16s} {out.width}x{out.height}")


for ch in ("boy", "girl"):
    build_walk(ch)
build_farm_props()
