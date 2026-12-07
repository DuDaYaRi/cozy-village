#!/usr/bin/env python3
"""포근한 마을 앱 아이콘(홈 화면/PWA)을 만듭니다.
사용: python3 scripts/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "assets" / "house-blue-1.png"
OUT = ROOT / "public"
SIZE = 1024


def build() -> Image.Image:
    img = Image.new("RGBA", (SIZE, SIZE), (253, 245, 232, 255))
    d = ImageDraw.Draw(img)

    # 위에서 아래로 따뜻한 크림 → 연둣빛 하늘
    for y in range(SIZE):
        t = y / SIZE
        r = int(253 - 18 * t)
        g = int(245 - 8 * t)
        b = int(232 - 20 * t)
        d.line([(0, y), (SIZE, y)], fill=(r, g, b, 255))

    # 해
    d.ellipse([SIZE * 0.62, SIZE * 0.10, SIZE * 0.88, SIZE * 0.36], fill=(246, 217, 200, 255))

    # 잔디
    d.ellipse([-SIZE * 0.25, SIZE * 0.62, SIZE * 1.25, SIZE * 1.45], fill=(207, 227, 184, 255))
    d.ellipse([-SIZE * 0.10, SIZE * 0.72, SIZE * 1.10, SIZE * 1.40], fill=(196, 219, 172, 255))

    # 집 그림자
    d.ellipse([SIZE * 0.18, SIZE * 0.845, SIZE * 0.82, SIZE * 0.92], fill=(170, 160, 120, 70))

    # 집
    house = Image.open(SRC).convert("RGBA")
    target_w = int(SIZE * 0.72)
    ratio = target_w / house.width
    house = house.resize((target_w, int(house.height * ratio)), Image.LANCZOS)
    x = (SIZE - house.width) // 2
    y = int(SIZE * 0.845) - house.height
    img.alpha_composite(house, (x, y))

    # 둥근 모서리(앱 서랍용) — iOS는 자체 마스크를 씌웁니다.
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=int(SIZE * 0.22), fill=255)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    icon = build()
    for size in (180, 192, 512):
        icon.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png", optimize=True)
    icon.resize((1024, 1024), Image.LANCZOS).save(OUT / "icon-1024.png", optimize=True)
    print("아이콘 생성 완료:", ", ".join(f"icon-{s}.png" for s in (180, 192, 512, 1024)))


if __name__ == "__main__":
    main()
