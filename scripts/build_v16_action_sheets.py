#!/usr/bin/env python3
"""포근한 마을 v16 — 도구 사용 액션 시트(yujun-action / jieun-action)를 실제 동작으로 굽습니다.

v12 판은 보행 프레임을 1px 올리고 내린 것이라 팔·어깨가 움직이지 않았습니다.
v16 은 `images` 로 뽑은 **3행(정면·후면·좌측) × 3프레임(준비→타격→마무리) 동작 시트**를
게임 규격(셀 64×80, 발바닥 y=79, 머리 중심 x=32)으로 옮깁니다.

원칙
  · **생김새 유지**: 보행 시트(public/assets/chars/{yujun,jieun}.png)는 건드리지 않고,
    액션 시트의 머리·얼굴은 보행 시트의 **실제 픽셀을 그대로 떼어 붙입니다**(머리 이식).
  · 몸 색은 보행 시트 팔레트로 다시 매핑해 같은 옷·피부톤으로 보이게 합니다.
  · 키는 '발바닥~머리카락 위'로 재서 보행 프레임과 같게 맞춥니다(팔을 올려도 커지지 않음).
  · 3행 × 3프레임, 우측은 게임에서 좌측을 정확히 반전해 씁니다.

사용: python3 scripts/build_v16_action_sheets.py
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import build_v10_char_sheets as B  # noqa: E402  (마젠타 언매팅·리사이즈 파이프라인 재사용)

SRC = os.path.abspath(os.path.join(ROOT, '..', '..', 'downloads', 'cozy-village-tool-motion', 'src'))
OUT = os.path.join(ROOT, 'public', 'assets', 'chars')
PREVIEW = '/workspace/tmp/v16/preview'

CELL_W, CELL_H = 64, 80
BASE_Y = CELL_H - 1
CENTER_X = CELL_W // 2
DIRS = ['down', 'up', 'left']

# 캐릭터별 설정
#   walk: 보행 시트, src: 생성 시트, height: 발바닥~머리카락 위 목표 px
#   head: 행마다 (x0, y0, x1, y1) — 턱(머리카락 아랫줄)에서 끊은 머리 상자
#   nudge: 프레임별 머리 미세 보정 (열 인덱스 → (dx, dy))
CHARS = {
    'yujun': {
        'src': 'gen-yujun.png', 'walk': 'yujun.png', 'height': 52,
        'head': {'down': (19, 27, 46, 49), 'up': (19, 27, 46, 48), 'left': (20, 27, 45, 49)},
        # 프레임별 머리 미세 보정 (dx, dy) — 생성 그림이 조금 어긋날 때만 씁니다.
        'anchor': {'down': [(0, 0), (0, 0), (0, 0)],
                   'up': [(0, 0), (0, 0), (0, 0)],
                   'left': [(0, 0), (0, 0), (0, 0)]},
    },
    'jieun': {
        'src': 'gen-jieun.png', 'walk': 'jieun.png', 'height': 50,
        'head': {'down': (20, 29, 45, 52), 'up': (20, 29, 45, 51), 'left': (20, 29, 43, 53)},
        'anchor': {'down': [(0, 0), (0, 0), (0, 0)],
                   'up': [(0, 0), (0, 0), (0, 0)],
                   'left': [(0, 0), (0, 0), (0, 0)]},
    },
}


def load_sheet(path):
    """생성 시트(마젠타 배경) → RGBA. v10 언매팅을 그대로 씁니다."""
    B.SRC = os.path.dirname(path)
    return B.load_rgba(path)


def split_grid(rgba, rows=3, cols=3):
    op = rgba[:, :, 3] > 40
    rsegs = B.segments(op.sum(axis=1) > 4, 20)
    if len(rsegs) != rows:
        raise SystemExit(f'행 {rows}개를 찾지 못했습니다: {len(rsegs)}')
    boxes = []
    for (y0, y1) in rsegs:
        band = op[y0:y1]
        csegs = B.segments(band.sum(axis=0) > 2, 12)
        if len(csegs) != cols:
            raise SystemExit(f'행 y{y0}~{y1}에서 열 {cols}개를 찾지 못했습니다: {len(csegs)}')
        row = []
        for (x0, x1) in csegs:
            sub = op[y0:y1, x0:x1]
            ys, xs = np.nonzero(sub)
            row.append((x0 + xs.min(), y0 + ys.min(), x0 + xs.max() + 1, y0 + ys.max() + 1))
        boxes.append(row)
    return boxes


def palette_of(path):
    a = np.array(Image.open(path).convert('RGBA'))
    op = a[:, :, 3] > 8
    return np.unique(a[op][:, :3], axis=0).astype(np.int32)


def snap_palette(rgba, palette):
    out = rgba.copy()
    m = out[:, :, 3] > 0
    px = out[m][:, :3].astype(np.int32)
    d = ((px[:, None, :] - palette[None, :, :]) ** 2).sum(axis=2)
    out[m, :3] = palette[np.argmin(d, axis=1)].astype(np.uint8)
    return out


def hair_mask(rgba):
    """머리카락(진한 갈색) 마스크 — 살색 피부·검은 옷·아이보리 옷(채도 낮음)은 빠집니다."""
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) * 255 // np.maximum(mx, 1)
    return (rgba[:, :, 3] > 40) & (r - b >= 25) & (sat >= 92) & (r > 18) & (r < 215) & (g < r)


def components(mask, minpx=200):
    H, W = mask.shape
    lab = np.zeros(mask.shape, np.int32)
    out = []
    n = 0
    for y in range(H):
        for x in range(W):
            if not mask[y, x] or lab[y, x]:
                continue
            n += 1
            q = deque([(y, x)])
            lab[y, x] = n
            pts = []
            while q:
                cy, cx = q.popleft()
                pts.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n
                        q.append((ny, nx))
            if len(pts) >= minpx:
                ys = [p[0] for p in pts]
                xs = [p[1] for p in pts]
                out.append({'n': len(pts), 'y0': min(ys), 'y1': max(ys), 'x0': min(xs), 'x1': max(xs)})
    out.sort(key=lambda c: -c['n'])
    return out


def head_box(crop, pick=0):
    """생성 프레임(고해상)에서 머리카락 덩어리의 상자를 찾습니다."""
    comps = [c for c in components(hair_mask(crop)) if c['y0'] < crop.shape[0] * 0.5]
    if not comps:
        raise SystemExit('머리를 찾지 못했습니다')
    comps.sort(key=lambda c: (c['y0'], -c['n']))
    return comps[pick]


def build(name):
    cfg = CHARS[name]
    walk_path = os.path.join(OUT, cfg['walk'])
    gen = load_sheet(os.path.join(SRC, cfg['src']))
    boxes = split_grid(gen)
    pal = palette_of(walk_path)
    walk = np.array(Image.open(walk_path).convert('RGBA'))

    heads = {}
    for i, d in enumerate(DIRS):
        x0, y0, x1, y1 = cfg['head'][d]
        head = walk[i * CELL_H:(i + 1) * CELL_H, x0:x1][y0:y1].copy()
        hm = hair_mask(head)
        rows = np.nonzero(hm.sum(axis=1) >= 4)[0]
        cols = np.nonzero(hm.sum(axis=0) >= 2)[0]
        heads[d] = {
            'rgba': head,
            'x0': 0, 'x1': head.shape[1],
            'w': int(cols[-1] - cols[0] + 1) if len(cols) else head.shape[1],
            'top': int(rows[0]) if len(rows) else 0,
            'jaw': int(rows[-1]) if len(rows) else head.shape[0] - 1,
            'cx': (int(cols[0]) + int(cols[-1])) // 2 if len(cols) else head.shape[1] // 2,
        }

    sheet = np.zeros((CELL_H * 3, CELL_W * 3, 4), np.uint8)
    report = []
    for r, row in enumerate(boxes):
        d = DIRS[r]
        for c, (x0, y0, x1, y1) in enumerate(row):
            crop = gen[y0:y1, x0:x1]
            hb = head_box(crop)
            body_h = max(1, crop.shape[0] - hb['y0'])          # 머리카락 위 ~ 발바닥
            scale = cfg['height'] / body_h
            spr = B.resize_rgba(crop, scale)
            spr = snap_palette(spr, pal)
            spr, pos = transplant_head(spr, heads[d], hb, scale, cfg['anchor'][d][c])
            spr = B.add_outline(spr)
            sheet[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W] = place(spr, r, c)
            report.append((r, c, round(scale, 3), body_h, pos))
    out_path = os.path.join(OUT, name + '-action.png')
    Image.fromarray(sheet, 'RGBA').save(out_path, optimize=True)
    print('saved', out_path)
    for line in report:
        print('   row%d col%d scale%.3f body%d head_at%s' % line)

    os.makedirs(PREVIEW, exist_ok=True)
    big = Image.fromarray(sheet, 'RGBA')
    big = big.resize((big.width * 4, big.height * 4), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (120, 150, 120, 255))
    bg.alpha_composite(big)
    bg.convert('RGB').save(os.path.join(PREVIEW, name + '-action-x4.png'))
    return sheet


def transplant_head(spr, head, hb, scale, nudge):
    """생성 프레임의 머리를 보행 시트 머리 픽셀로 갈아 끼웁니다.

    생성 머리의 '머리카락 위'에 원본 머리의 '머리카락 위'를 1:1로 맞춰 얹고,
    머리 위를 가로지르는 팔(아래 몸통과 이어진 살색 덩어리)은 머리보다 앞이므로
    다시 덮어 그립니다.
    """
    h = head['rgba']
    hh, hw = h.shape[:2]
    ox = int(round((hb['x0'] + hb['x1']) / 2 * scale)) - head['cx'] + nudge[0]
    oy = int(round(hb['y0'] * scale)) - head['top'] + nudge[1]

    out = spr.copy()
    H, W = out.shape[:2]
    dark = hair_mask(out)

    # 1) 갈아 끼울 자리 주변의 생성 머리카락을 지웁니다(팔·손은 살색이라 남습니다).
    #    새 머리가 덮는 자리만 남기고, 머리 상자보다 조금 넓게(좌우 6px·위 2px·아래 4px) 훑습니다.
    PADX, PADB = 6, 4
    for y in range(max(0, oy - 2), min(H, oy + hh + PADB)):
        for x in range(max(0, ox - PADX), min(W, ox + hw + PADX)):
            if not dark[y, x]:
                continue
            if 0 <= y - oy < hh and 0 <= x - ox < hw and h[y - oy, x - ox, 3] > 0:
                continue
            out[y, x] = 0

    # 2) 원본 머리를 그대로 얹습니다(리샘플링 없음 = 픽셀 100% 동일).
    for y in range(hh):
        ty = oy + y
        if not (0 <= ty < H):
            continue
        for x in range(hw):
            tx = ox + x
            if 0 <= tx < W and h[y, x, 3] > 0:
                out[ty, tx] = h[y, x]

    # 3) 머리를 가로지르는 팔을 다시 앞에 그립니다.
    r_ = spr[:, :, 0].astype(np.int16)
    b_ = spr[:, :, 2].astype(np.int16)
    skin = (spr[:, :, 3] > 0) & (r_ > 185) & (r_ - b_ > 55)
    arm = arm_over_head(skin, oy, oy + hh)
    for y in range(max(0, oy), min(H, oy + hh)):
        for x in range(max(0, ox), min(W, ox + hw)):
            if arm[y, x]:
                out[y, x] = spr[y, x]
    return out, (ox, oy)


def arm_over_head(skin, y0, y1):
    """머리 상자 안에 있으면서 몸통(상자 아래)까지 이어진 살색 덩어리 = 팔."""
    H, W = skin.shape
    lab = np.zeros(skin.shape, np.int32)
    arm = np.zeros(skin.shape, bool)
    n = 0
    for y in range(H):
        for x in range(W):
            if not skin[y, x] or lab[y, x]:
                continue
            n += 1
            q = deque([(y, x)])
            lab[y, x] = n
            pts = []
            while q:
                cy, cx = q.popleft()
                pts.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H and 0 <= nx < W and skin[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n
                        q.append((ny, nx))
            if len(pts) < 12:
                continue
            if max(p[0] for p in pts) > y1 - 2:      # 머리 아래까지 이어짐
                for p in pts:
                    arm[p] = True
    return arm


def place(spr, r, c):
    sh, sw = spr.shape[:2]
    cell = np.zeros((CELL_H, CELL_W, 4), np.uint8)
    ys, xs = np.nonzero(spr[:, :, 3])
    px = CENTER_X - (xs.min() + xs.max() + 1) // 2
    py = BASE_Y - sh + 1
    px = max(0, min(CELL_W - sw, px))
    py = max(0, min(CELL_H - sh, py))
    cell[py:py + sh, px:px + sw] = spr
    return cell


if __name__ == '__main__':
    for n in (sys.argv[1:] or list(CHARS)):
        build(n)
