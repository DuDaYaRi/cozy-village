#!/usr/bin/env python3
"""포근한 마을 v16 — 사용자에게 보여줄 비교 시트를 만듭니다.

  · {name}-walk-vs-action.png : 보행 기본 컷 vs 도구 사용 3컷(준비·타격·마무리) 생김새 비교
  · {name}-swing-4dir.png     : 인게임 4방향 스윙 연속 컷 (tests/v16-capture.mjs 결과 사용)

사용:
  python3 scripts/build_v16_action_sheets.py      # 액션 시트 먼저
  sh tests/run-local.sh tests/v16-capture.mjs     # 인게임 컷(_tmp) 뽑기
  python3 scripts/v16_deliverables.py
"""
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT.parent.parent / 'downloads' / 'cozy-village-tool-motion'
CHARS = ROOT / 'public' / 'assets' / 'chars'
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
CELL_W, CELL_H = 64, 80

NAMES = {'yujun': ('유준', 'boy'), 'jieun': ('지은', 'girl')}
DIRS = [('down', '앞 (S)'), ('up', '뒤 (W)'), ('left', '좌 (A)'), ('right', '우 (D)')]


def font(size):
    return ImageFont.truetype(FONT, size)


def drop_shadow(size, color=(90, 100, 80, 70)):
    return Image.new('RGBA', size, color)


def walk_vs_action(key):
    label, _ = NAMES[key]
    walk = Image.open(CHARS / f'{key}.png').convert('RGBA')
    act = Image.open(CHARS / f'{key}-action.png').convert('RGBA')
    frames = [
        ('보행 기본', walk.crop((0, 0, CELL_W, CELL_H))),
        ('준비 (1)', act.crop((0, 0, CELL_W, CELL_H))),
        ('타격 (2)', act.crop((CELL_W, 0, 2 * CELL_W, CELL_H))),
        ('마무리 (3)', act.crop((2 * CELL_W, 0, 3 * CELL_W, CELL_H))),
    ]
    scale = 7
    cell = CELL_W * scale + 24
    height = CELL_H * scale + 24
    top = 56
    bottom = 44
    W = cell * 4 + 32
    H = top + height + bottom
    img = Image.new('RGB', (W, H), (244, 242, 233))
    d = ImageDraw.Draw(img)
    # 은은한 체크무늬
    for y in range(top - 8, top + height, 24):
        for x in range(0, W, 24):
            if ((x // 24) + (y // 24)) % 2 == 0:
                d.rectangle([x, y, x + 23, y + 23], fill=(238, 236, 226))
    d.text((16, 14), f'{label} — 보행 시트와 도구 사용 3컷 (앞모습)', font=font(22), fill=(45, 48, 40))
    for i, (cap, sprite) in enumerate(frames):
        x0 = 16 + i * cell
        if i:
            d.line([(x0 + 2, top), (x0 + 2, top + height - 20)], fill=(214, 211, 198), width=2)
        big = sprite.resize((CELL_W * scale, CELL_H * scale), Image.NEAREST)
        bg = Image.new('RGBA', big.size, (0, 0, 0, 0))
        bg.alpha_composite(big)
        shadow = drop_shadow(big.size)
        shadow.paste((90, 100, 80, 55), (0, 0), bg.split()[3])
        img.paste(Image.new('RGB', big.size, (244, 242, 233)), (x0 + 12, top), bg.split()[3])
        img.paste(shadow.convert('RGB'), (x0 + 14, top + 4), shadow.split()[3])
        img.paste(big, (x0 + 12, top), big)
        tw = d.textlength(cap, font=font(18))
        d.text((x0 + (cell - tw) / 2, top + height - 26), cap, font=font(18), fill=(70, 74, 62))
    path = OUT / f'{key}-walk-vs-action.png'
    img.save(path)
    print('saved', path)


def swing_4dir(key):
    label, who = NAMES[key]
    tmp = OUT / '_tmp'
    scale = 1
    cw, ch = Image.open(tmp / f'{who}-down-0.png').size
    gap = 8
    left = 112
    top = 76
    cols, rows = 3, 4
    W = left + cols * (cw + gap) + gap
    H = top + rows * (ch + gap) + 26
    img = Image.new('RGB', (W, H), (26, 26, 26))
    d = ImageDraw.Draw(img)
    d.text((18, 14), f'{label} — 도구 사용 4방향 스윙 (인게임 · 괭이)', font=font(24), fill=(238, 238, 232))
    d.text((18, 44), '준비 → 타격 → 마무리 · 우측은 좌측의 정확한 좌우 반전', font=font(16), fill=(176, 178, 170))
    for r, (dname, dlabel) in enumerate(DIRS):
        y = top + r * (ch + gap)
        for c, cap in enumerate(['준비', '타격', '마무리']):
            x = left + c * (cw + gap)
            shot = Image.open(tmp / f'{who}-{dname}-{c}.png').convert('RGB')
            img.paste(shot, (x, y))
            d.rectangle([x, y, x + cw - 1, y + ch - 1], outline=(52, 52, 52))
            tw = d.textlength(cap, font=font(14))
            d.text((x + (cw - tw) / 2, y + ch - 18), cap, font=font(14), fill=(230, 230, 222, 180))
        d.text((18, y + ch / 2 - 12), dlabel, font=font(20), fill=(226, 226, 218))
        if r:
            d.line([(12, y - gap / 2), (W - 12, y - gap / 2)], fill=(48, 48, 48))
    path = OUT / f'{key}-swing-4dir.png'
    img.save(path)
    print('saved', path)


if __name__ == '__main__':
    for key in NAMES:
        walk_vs_action(key)
        swing_4dir(key)
