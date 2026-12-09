#!/usr/bin/env python3
"""v10 결과물 컷 — 캐릭터 시트 확대, IMG_2426 비교, 라인업 확대"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]  # scripts/archive/ → 저장소 루트
OUT = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v10'
SHOTS = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v5'
CHARS = ROOT / 'public' / 'assets' / 'chars'
REF = ROOT.parent.parent / 'attachments' / '2026-12-08' / 'IMG_2426-d09aaa398fd14ae28c084129b6295fda.jpg'

LABELS = {'yujun': 'YUJUN', 'jieun': 'JIEUN', 'dal': 'DALI', 'momo': 'MOMO', 'bori': 'BORI'}
S = 5
PAD = 10
HEAD = 30


def font(size):
    for p in ['/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


def sheet_cut(key):
    im = Image.open(CHARS / f'{key}.png').convert('RGBA')
    w, h = im.size
    canvas = Image.new('RGB', (w * S + PAD * 2, h * S + PAD * 2 + HEAD), (238, 231, 214))
    big = im.resize((w * S, h * S), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (238, 231, 214, 255))
    bg.alpha_composite(big)
    canvas.paste(bg.convert('RGB'), (PAD, PAD + HEAD))
    d = ImageDraw.Draw(canvas)
    d.text((PAD + 4, 6), f'{LABELS[key]}  -  {w}x{h} sprite sheet  (down / up / left, 4 walk frames)', fill=(40, 30, 20), font=font(20))
    out = OUT / f'sheet-{key}.png'
    canvas.save(out)
    print(out)


def compare():
    """IMG_2426 과 같은 크기로 맞춰 나란히"""
    ref = Image.open(REF).convert('RGB')
    # 레퍼런스에서 두 캐릭터가 있는 아래쪽 영역만
    rc = ref.crop((60, int(ref.height * 0.40), ref.width - 40, int(ref.height * 0.62)))
    shot = Image.open(SHOTS / '07-lineup.png').convert('RGB')
    sc = shot.crop((620, 250, 1010, 560))    # 유준·지은
    target_h = 430
    rc = rc.resize((int(rc.width * target_h / rc.height), target_h), Image.LANCZOS)
    sc = sc.resize((int(sc.width * target_h / sc.height), target_h), Image.NEAREST)
    W = rc.width + sc.width + PAD * 3
    canvas = Image.new('RGB', (W, target_h + PAD * 2 + HEAD), (238, 231, 214))
    canvas.paste(rc, (PAD, PAD + HEAD))
    canvas.paste(sc, (PAD * 2 + rc.width, PAD + HEAD))
    d = ImageDraw.Draw(canvas)
    d.text((PAD + 4, 6), 'IMG_2426  (reference pixel style)', fill=(40, 30, 20), font=font(20))
    d.text((PAD * 2 + rc.width + 4, 6), 'v10 in-game  -  YUJUN & JIEUN', fill=(40, 30, 20), font=font(20))
    out = OUT / 'compare-IMG_2426.png'
    canvas.save(out)
    print(out)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for k in LABELS:
        sheet_cut(k)
    compare()
