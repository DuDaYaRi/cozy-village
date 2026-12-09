#!/usr/bin/env python3
"""Cut white backgrounds out of generated art and slice sprite sheets."""
import os
from collections import deque
from PIL import Image, ImageFilter

SRC = "assets-src"
OUT = "public/assets"
os.makedirs(OUT, exist_ok=True)


def cutout(img, tol=26, feather=1.2, crop=True):
    """Flood-fill near-white background from the borders, keep interior whites."""
    img = img.convert("RGBA")
    w, h = img.size
    px = img.load()
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            q.append((x, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        r, g, b, a = px[x, y]
        if a == 0 or (r > 255 - tol and g > 255 - tol and b > 255 - tol):
            seen[i] = 1
            px[x, y] = (r, g, b, 0)
            if x > 0:
                q.append((x - 1, y))
            if x < w - 1:
                q.append((x + 1, y))
            if y > 0:
                q.append((x, y - 1))
            if y < h - 1:
                q.append((x, y + 1))
    # soften the silhouette a touch so the painted edges don't look jpeg-hard
    alpha = img.getchannel("A").filter(ImageFilter.GaussianBlur(feather))
    img.putalpha(alpha)
    if crop:
        bbox = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            img = img.crop(bbox)
    return img


def keep_main(img, keep_ratio=0.04):
    """Drop stray bits of a neighbouring cell from a sliced cell."""
    a = img.getchannel("A")
    w, h = img.size
    pix = a.load()
    seen = bytearray(w * h)
    comps = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i] or pix[x, y] < 24:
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
                        if not seen[j] and pix[nx, ny] >= 24:
                            seen[j] = 1
                            stack.append((nx, ny))
            comps.append(pts)
    if len(comps) < 2:
        return img
    biggest = max(comps, key=len)
    bx0 = min(p[0] for p in biggest); bx1 = max(p[0] for p in biggest)
    by0 = min(p[1] for p in biggest); by1 = max(p[1] for p in biggest)
    pad = 12
    keep = set()
    for c in comps:
        cx0 = min(p[0] for p in c); cx1 = max(p[0] for p in c)
        cy0 = min(p[1] for p in c); cy1 = max(p[1] for p in c)
        touches = (cx0 <= bx1 + pad and cx1 >= bx0 - pad and
                   cy0 <= by1 + pad and cy1 >= by0 - pad)
        if c is biggest or (touches and len(c) >= 40):
            keep.update(c)
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for (x, y) in keep:
        mp[x, y] = 255
    mask = mask.filter(ImageFilter.GaussianBlur(0.8))
    r, g, b, al = img.split()
    al = Image.composite(al, Image.new("L", (w, h), 0), mask.point(lambda v: 255 if v > 90 else 0))
    img.putalpha(Image.composite(al, Image.new("L", (w, h), 0), mask))
    bbox = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    return img.crop(bbox) if bbox else img


def save(img, name, maxw):
    if img.width > maxw:
        r = maxw / img.width
        img = img.resize((maxw, max(1, round(img.height * r))), Image.LANCZOS)
    img.save(os.path.join(OUT, name + ".png"), optimize=True)
    print(f"{name:24s} {img.width}x{img.height}")


def sheet(file, cols, rows, names, maxw=0):
    """Slice a sheet by grouping each painted object into the cell it belongs to."""
    im = cutout(Image.open(os.path.join(SRC, file)).convert("RGBA"), crop=False)
    w, h = im.size
    a = im.getchannel("A").load()
    cw, ch = w / cols, h / rows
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

    cells = [[Image.new("RGBA", (int(cw) + 1, int(ch) + 1), (0, 0, 0, 0)) for _ in range(cols)] for _ in range(rows)]
    for pts in comps:
        sx = sum(p[0] for p in pts) / len(pts)
        sy = sum(p[1] for p in pts) / len(pts)
        c = min(range(cols), key=lambda k: abs((k + 0.5) * cw - sx))
        r = min(range(rows), key=lambda k: abs((k + 0.5) * ch - sy))
        # only keep pieces that actually belong to that object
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
            print("!! empty cell", name)
            continue
        out = cell.crop(bbox)
        save(out, name, maxw)


def single(file, name, maxw, tol=26):
    im = Image.open(os.path.join(SRC, file))
    save(cutout(im, tol), name, maxw)


def tile(file, name, size=320, sat=1.0, bright=1.0, contrast=1.0, blur=0.0):
    from PIL import ImageEnhance
    im = Image.open(os.path.join(SRC, file)).convert("RGB")
    side = min(im.size)
    im = im.crop(((im.width - side) // 2, (im.height - side) // 2,
                  (im.width + side) // 2, (im.height + side) // 2))
    im = im.resize((size, size), Image.LANCZOS)
    if sat != 1.0:
        im = ImageEnhance.Color(im).enhance(sat)
    if bright != 1.0:
        im = ImageEnhance.Brightness(im).enhance(bright)
    if contrast != 1.0:
        im = ImageEnhance.Contrast(im).enhance(contrast)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    im.save(os.path.join(OUT, name + ".png"), optimize=True)
    print(f"{name:24s} {size}x{size}")


# ---- buildings ----
for n in ["house-blue-1", "house-blue-2", "house-orange-1", "house-orange-2"]:
    single(n + ".png", n, 560)
# ---- nature & props ----
single("cherry-tree.png", "cherry-tree", 420)
single("green-tree.png", "green-tree", 360)
single("bridge-v.png", "bridge", 360)
single("stall.png", "stall", 380)
# ---- characters ----
sheet("chars.png", 3, 2, ["boy-front", "boy-back", "boy-side", "girl-front", "girl-back", "girl-side"], 150)
sheet("villagers.png", 3, 1, ["dari", "momo", "bori"], 170)
# ---- furniture (4x3) ----
sheet("furniture.png", 4, 3, [
    "f-bed", "f-sofa", "f-table", "f-shelf",
    "f-plant", "f-rug", "f-lamp", "f-guitar",
    "f-teatable", "f-clock", "f-chair", "f-dresser",
], 200)
# ---- collectibles ----
sheet("collectibles.png", 5, 1, ["i-flower", "i-berry", "i-shell", "i-mushroom", "i-butterfly"], 96)
# ---- garden ----
sheet("garden.png", 2, 1, ["g-fence", "g-bush"], 220)
# ---- v3: crops / new collectibles / farm props / zone props ----
sheet("v3/crops.png", 3, 2, [
    "c-strawberry", "c-turnip", "c-potato",
    "c-sunflower", "c-pumpkin", "c-corn",
], 110)
sheet("v3/collect2.png", 3, 2, [
    "i-firefly", "i-seaglass", "i-herb",
    "i-acorn", "i-maple", "i-star",
], 90)
sheet("v3/farmprops.png", 2, 2, ["sprout", "young-plant", None, None], 90)
sheet("v3/props.png", 2, 2, [
    "bed-cosy", "prop-mushrooms", "prop-rock", "prop-reed",
], 240)

# ---- tiles ----
tile("tile-grass.png", "tile-grass", 384, sat=0.62, bright=1.06, contrast=0.86, blur=1.1)
tile("tile-path.png", "tile-path", 384, sat=0.8, bright=1.04, contrast=0.9, blur=0.7)
tile("tile-water.png", "tile-water", 384, sat=0.9, bright=1.02)
tile("tile-wood.png", "tile-wood", 320, sat=0.6, bright=1.07, contrast=0.9, blur=0.6)
tile("tile-wall.png", "tile-wall", 320)
# ---- portraits: painted background kept, cropped to squares ----
im = Image.open(os.path.join(SRC, "portraits.png")).convert("RGB")
cw = im.width / 3
for i, name in enumerate(["dari", "momo", "bori"]):
    cell = im.crop((round(i * cw), 0, round((i + 1) * cw), im.height))
    # trim the blank paper margin
    side = min(cell.size)
    cell = cell.crop(((cell.width - side) // 2, 0, (cell.width + side) // 2, side))
    cell = cell.resize((220, 220), Image.LANCZOS)
    cell.save(os.path.join(OUT, "p-" + name + ".png"), optimize=True)
    print("p-" + name, cell.size)
