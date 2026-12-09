#!/usr/bin/env python3
"""포근한 마을 v16 — 도구 사용 액션 시트(yujun-action / jieun-action)를 실제 동작으로 굽습니다.

v12 판은 보행 프레임을 1px 올리고 내린 것이라 팔·어깨가 움직이지 않았습니다.
v16 은 `images` 로 뽑은 **3행(정면·후면·좌측) × 3프레임(준비→타격→마무리) 동작 시트**를
게임 규격(셀 64×80, 발바닥 y=79, 몸통 중심 x=32)으로 옮깁니다.

원칙
  · **생김새 유지**: 보행 시트(public/assets/chars/{yujun,jieun}.png)는 건드리지 않고,
    액션 시트의 머리·얼굴은 보행 시트의 **실제 픽셀을 그대로 떼어 붙입니다**(머리 이식).
  · **머리는 하나만**: 생성 그림의 머리(머리카락·얼굴·눈·입)는 목선 위에서 **완전히 지운 뒤**
    원본 머리를 목 위치에 1:1로 얹습니다. 생성 얼굴이 비쳐 이중 얼굴이 되지 않습니다.
  · 목선은 프레임마다 손으로 맞춘 기준점(생성 크롭 좌표의 (chin_y, cx))을 씁니다.
    목선 위에서 지우지 않는 것은 **들어올린 팔(살색 + 그 소매)** 뿐입니다.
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
#   head: 행마다 (x0, y0, x1, y1) — 턱(머리카락 아랫줄)까지 끊은 머리 상자
#   anchor: 프레임별 (chin_y, cx) — 생성 크롭 좌표의 목선과 얼굴 중심.
#           chin_y 위쪽은 머리로 보고 지웁니다(들어올린 팔 제외). cx 는 얼굴 중심 x.
#   hair: 이 캐릭터의 머리카락 색 판별식 이름 (yujun=검붉은 흑발, jieun=밝은 갈색)
CHARS = {
    'yujun': {
        'src': 'gen-yujun.png', 'walk': 'yujun.png', 'height': 52, 'hair': 'dark',
        'head': {'down': (19, 27, 46, 49), 'up': (19, 27, 46, 48), 'left': (20, 27, 45, 49)},
        'anchor': {'down': [(130, 96), (135, 90), (135, 90)],
                   'up':   [(113, 98), (105, 112), (100, 90)],
                   'left': [(126, 42), (124, 86), (124, 57)]},
    },
    'jieun': {
        'src': 'gen-jieun.png', 'walk': 'jieun.png', 'height': 50, 'hair': 'brown',
        'head': {'down': (20, 29, 45, 52), 'up': (20, 29, 45, 51), 'left': (20, 29, 43, 53)},
        'anchor': {'down': [(131, 95), (130, 83), (129, 76)],
                   'up':   [(120, 95), (110, 120), (105, 95)],
                   'left': [(115, 28), (119, 93), (118, 45)]},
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


def skin_mask(rgba):
    """피부(살색) — 옷(아이보리·검정)과 확실히 갈리는 밝은 주황만 잡습니다."""
    r = rgba[:, :, 0].astype(np.float32)
    g = rgba[:, :, 1].astype(np.float32)
    b = rgba[:, :, 2].astype(np.float32)
    return ((rgba[:, :, 3] > 40) & (r >= 240) & ((r - g) >= 26) &
            ((g - b) >= 25) & ((r - b) >= 65))


def hair_mask(rgba, kind):
    """머리카락 색 — 옷(검정 티·아이보리 작업복)과 갈리는 색만 잡습니다."""
    r = rgba[:, :, 0].astype(np.float32)
    g = rgba[:, :, 1].astype(np.float32)
    b = rgba[:, :, 2].astype(np.float32)
    v = rgba[:, :, :3].max(axis=2).astype(np.float32)
    if kind == 'dark':      # 유준: 거의 검정인 흑발 — 붉은 기가 남고 초록이 낮음
        return (rgba[:, :, 3] > 40) & ((r - b) >= 15) & (v < 215) & (r >= g - 2)
    # 지은: 밝은 밤색 — 채도가 높고 값이 낮음(아이보리 작업복 그림자와 구분)
    mn = rgba[:, :, :3].min(axis=2).astype(np.float32)
    sat = (v - mn) / np.maximum(v, 1)
    return (rgba[:, :, 3] > 40) & (sat >= 0.55) & (v < 200) & (r > 40)


def components(mask, minpx=120):
    """4연결 덩어리 목록 (큰 것부터)."""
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
                ys = np.array([p[0] for p in pts])
                xs = np.array([p[1] for p in pts])
                out.append({'n': len(pts), 'y0': int(ys.min()), 'y1': int(ys.max()),
                            'x0': int(xs.min()), 'x1': int(xs.max()),
                            'mask': lab == n})
    out.sort(key=lambda c: -c['n'])
    return out


def head_face_x(head_rgba):
    """보행 시트 머리 상자 안에서 얼굴(살색) 가로 중심 — 없으면 상자 중심."""
    sm = skin_mask(head_rgba)
    ys, xs = np.nonzero(sm)
    if len(xs) < 30:
        return head_rgba.shape[1] / 2.0
    return (xs.min() + xs.max() + 1) / 2.0


def keep_arms(crop, chin, cx, kind):
    """목선 위에서 남길 부분 — 들어올린 팔(살색 덩어리 + 그 소매).

    생성 얼굴은 목선 위에서 **전부 지웁니다**(이중 얼굴 방지). 팔은 얼굴 상자에 들어오지
    않는 살색 덩어리에서 출발해, 머리카락이 아닌 픽셀(소매·손)로만 번지게 합니다.
    """
    skin = skin_mask(crop)
    comps = components(skin, 120)

    def dist(c):
        dx = max(c['x0'] - cx, 0, cx - c['x1'])
        dy = max(c['y0'] - (chin - 1), 0, (chin - 1) - c['y1'])
        return dx * dx + dy * dy

    face = min(comps, key=dist) if comps else None
    arm = np.zeros(skin.shape, bool)
    for c in comps:
        if c is face:
            continue
        # 얼굴 한가운데에 붙은 작은 살색 = 머리카락 가닥(하이라이트) → 팔이 아님
        cx_c = (c['x0'] + c['x1']) / 2
        if c['n'] < 400 and face is not None and face['x0'] - 2 <= cx_c <= face['x1'] + 2:
            continue
        arm |= c['mask']

    block = np.zeros(skin.shape, bool)      # 생성 얼굴 자리 — 번짐 금지 구역
    if face is not None:
        block[max(0, face['y0'] - 2):face['y1'] + 3,
              max(0, face['x0'] - 2):face['x1'] + 3] = True

    hair = hair_mask(crop, kind)
    op = crop[:, :, 3] > 40
    ok = (~hair) & op & (arm | ~block)
    keep = arm.copy()
    H, W = op.shape
    q = deque(map(tuple, np.argwhere(arm)))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and ny < chin and ok[ny, nx] and not keep[ny, nx]:
                keep[ny, nx] = True
                q.append((ny, nx))
    return keep


def erase_generated_head(crop, chin, cx, kind):
    keep = keep_arms(crop, chin, cx, kind)
    out = crop.copy()
    rows = np.arange(crop.shape[0])[:, None] < chin
    out[rows & ~keep] = 0
    return out, keep


def despeckle(rgba):
    """어두운 덩어리 위에 남은 밝은 잔여 픽셀(언매팅 잔상)을 주변 색으로 덮습니다.

    머리를 붙이기 **전** 몸통에만 적용합니다(얼굴 픽셀은 절대 건드리지 않음).
    """
    out = rgba.copy()
    rgb = rgba[:, :, :3].astype(np.int16)
    val = rgb.max(axis=2)
    op = rgba[:, :, 3] > 0
    H, W = val.shape
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if not op[y, x] or val[y, x] < 205:
                continue
            nb = [(y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy or dx)]
            dark = [p for p in nb if op[p] and val[p] < 150]
            if len(dark) < 5:
                continue
            acc = np.zeros(3, float)
            for p in dark:
                acc += rgb[p]
            out[y, x, :3] = (acc / len(dark)).astype(np.uint8)
    return out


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
        heads[d] = {'rgba': head, 'h': head.shape[0], 'w': head.shape[1],
                    'fx': head_face_x(head)}

    sheet = np.zeros((CELL_H * 3, CELL_W * 3, 4), np.uint8)
    report = []
    for r, row in enumerate(boxes):
        d = DIRS[r]
        head = heads[d]
        for c, (x0, y0, x1, y1) in enumerate(row):
            crop = gen[y0:y1, x0:x1]
            chin, cx = cfg['anchor'][d][c]
            body, keep = erase_generated_head(crop, chin, cx, cfg['hair'])

            feet = np.nonzero((crop[:, :, 3] > 40).sum(axis=1) > 0)[0].max()
            scale = (cfg['height'] - head['h']) / max(1.0, feet - chin)
            spr = B.resize_rgba(body, scale)
            spr = despeckle(snap_palette(spr, pal))

            # 원본 머리를 목선에 맞춰 1:1로 얹습니다 (턱 아래 끝 = 목선, 얼굴 중심 x = cx)
            hh, hw = head['h'], head['w']
            oy = int(round(chin * scale)) - (hh - 1)
            ox = int(round(cx * scale)) - int(round(head['fx']))
            # 머리 윗부분이 몸통 그림 위로 나가면 전체를 아래로 내려 담습니다
            top = min(0, oy)
            left = min(0, ox)
            out = np.zeros((max(spr.shape[0], oy + hh) - top,
                            max(spr.shape[1], ox + hw) - left, 4), np.uint8)
            out[-top:-top + spr.shape[0], -left:-left + spr.shape[1]] = spr
            h = head['rgba']
            for y in range(hh):
                ty = oy - top + y
                for x in range(hw):
                    tx = ox - left + x
                    if 0 <= ty < out.shape[0] and 0 <= tx < out.shape[1] and h[y, x, 3] > 0:
                        out[ty, tx] = h[y, x]

            # 목선 위로 올라온 팔은 머리보다 앞이므로 다시 덮습니다
            for yy, xx in np.argwhere(keep):
                ty, tx = int(yy * scale) - top, int(xx * scale) - left
                if 0 <= ty < out.shape[0] and 0 <= tx < out.shape[1]:
                    sy = ty + top
                    if 0 <= sy < spr.shape[0] and tx + left < spr.shape[1] and spr[sy, tx + left, 3] > 0:
                        out[ty, tx] = spr[sy, tx + left]

            out = B.add_outline(out)
            sheet[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W] = place(out)
            report.append((r, c, round(scale, 3), chin, cx, oy - top, ox))
    out_path = os.path.join(OUT, name + '-action.png')
    Image.fromarray(sheet, 'RGBA').save(out_path, optimize=True)
    print('saved', out_path)
    for line in report:
        print('   row%d col%d scale%.3f chin%d cx%d head_at(%d,%d)' % line)

    os.makedirs(PREVIEW, exist_ok=True)
    big = Image.fromarray(sheet, 'RGBA')
    big = big.resize((big.width * 4, big.height * 4), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (120, 150, 120, 255))
    bg.alpha_composite(big)
    bg.convert('RGB').save(os.path.join(PREVIEW, name + '-action-x4.png'))
    return sheet


def place(spr):
    """발바닥(불투명 최하단)을 BASE_Y 에, 몸통 가로 중심을 CENTER_X 에 맞춰 셀에 넣습니다."""
    sh, sw = spr.shape[:2]
    cell = np.zeros((CELL_H, CELL_W, 4), np.uint8)
    ys, xs = np.nonzero(spr[:, :, 3])
    px = CENTER_X - (xs.min() + xs.max() + 1) // 2
    py = BASE_Y - int(ys.max())
    px = max(0, min(CELL_W - sw, px))
    py = max(0, min(CELL_H - sh, py))
    cell[py:py + sh, px:px + sw] = spr
    return cell


if __name__ == '__main__':
    for n in (sys.argv[1:] or list(CHARS)):
        build(n)
