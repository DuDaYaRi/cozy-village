#!/usr/bin/env python3
"""v10 캐릭터 시트 빌더 — AI로 생성한 3행×4열 스프라이트 시트(마젠타 배경)를
게임용 RGBA 시트로 변환합니다.

입력: downloads/cozy-village-pixel-v10/*.png (3 rows down/up/left × 4 walk frames)
출력: public/assets/chars/<key>.png  — 셀 48×56, 캐릭터는 바닥(y=55)·가운데(x=24) 정렬
      downloads/cozy-village-pixel-v10/review/<key>-x4.png — 눈으로 확인하는 확대 컷

원칙
  · 마젠타 배경은 알파 언매팅(배경색 제거 + 색 복원)으로 지워 프린지를 남기지 않습니다.
  · 알파 프리멀티플라이 후 BOX 축소 → 알파 0/255 스냅 → 팔레트 양자화 → 대비 보정.
  · 같은 방향 4프레임은 같은 배율, 발바닥은 같은 줄, 머리 중심은 같은 열에 맞춥니다.
  · 마지막에 실루엣 1px 외곽선을 둘러 인게임에서 또렷하게 보이도록 합니다.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-pixel-v10'
OUT = ROOT / 'public' / 'assets' / 'chars'
REVIEW = SRC / 'review'

CELL_W, CELL_H = 64, 80
BASE_Y = CELL_H - 1          # 발바닥이 놓이는 줄
CENTER_X = CELL_W // 2
OUTLINE = (58, 36, 24)       # 공통 실루엣 외곽선(따뜻한 진갈색)

# key: (파일, 목표 높이(px))
CHARS = {
    'yujun': ('test-yujun-sheet2.png', 52),
    'jieun': ('test-jieun-sheet2.png', 50),
    'dal':   ('test-dal-sheet.png', 47),
    'momo':  ('test-momo-sheet.png', 47),
    'bori':  ('test-bori-sheet.png', 49),
}


def load_rgba(path: Path) -> np.ndarray:
    """마젠타 배경을 알파로 풀어내고 색을 복원한 RGBA 배열"""
    im = Image.open(path).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    # 배경색 — 네 모서리 중 가장 마젠타다운 값
    corners = np.array([a[2, 2], a[2, -3], a[-3, 2], a[-3, -3]])
    bg = corners[np.argmax(corners[:, 0] + corners[:, 2] - corners[:, 1])]
    d = a - bg                                        # 배경 → 픽셀 벡터
    # 마젠타 키 알파 — R·B 중 작은 값이 G보다 얼마나 큰지로 배경 혼합 비율을 추정
    magenta = np.minimum(a[:, :, 0], a[:, :, 2]) - a[:, :, 1]
    alpha = 1.0 - np.clip(magenta / 70.0, 0.0, 1.0)
    # 언매팅: C = a·F + (1-a)·bg  →  F = bg + d/a
    safe = np.maximum(alpha, 1e-3)[:, :, None]
    fg = np.clip(bg + d / safe, 0, 255)
    # 전역 디스필 — 마젠타 기운이 남은 픽셀(특히 밝은 신발·그림자)의 R·B를 G 쪽으로 당깁니다
    r, g, b = fg[:, :, 0], fg[:, :, 1], fg[:, :, 2]
    tint = np.clip((np.minimum(r, b) - g - 14) / 55.0, 0.0, 1.0)
    limit = g + 10
    fg[:, :, 0] = r + (np.minimum(r, limit) - r) * tint
    fg[:, :, 2] = b + (np.minimum(b, limit) - b) * tint
    # 실루엣 안쪽의 반투명 구멍 메우기 — 이웃 3칸 이상이 불투명하면 불투명으로
    solid = alpha > 0.6
    for _ in range(2):
        cnt = np.zeros_like(alpha)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            cnt += np.roll(np.roll(solid, dy, axis=0), dx, axis=1)
        fill = (~solid) & (cnt >= 3)
        alpha = np.where(fill, 1.0, alpha)
        solid = alpha > 0.6
    out = np.concatenate([fg, (alpha * 255)[:, :, None]], axis=2).astype(np.uint8)
    # 완전 투명 픽셀의 색은 버립니다
    out[out[:, :, 3] < 6, :3] = 0
    return out


def segments(flags: np.ndarray, min_len: int = 8):
    out, start = [], None
    for i, v in enumerate(flags):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if i - start >= min_len:
                out.append((start, i))
            start = None
    if start is not None and len(flags) - start >= min_len:
        out.append((start, len(flags)))
    return out


def grid_frames(rgba: np.ndarray):
    op = rgba[:, :, 3] > 40
    rows = segments(op.sum(axis=1) > 4, 20)
    if len(rows) != 3:
        raise SystemExit(f'행 3개를 찾지 못했습니다: {len(rows)}')
    frames = []
    for (y0, y1) in rows:
        band = op[y0:y1]
        cols = segments(band.sum(axis=0) > 2, 12)
        if len(cols) != 4:
            raise SystemExit(f'열 4개를 찾지 못했습니다: {len(cols)}')
        row = []
        for (x0, x1) in cols:
            sub = op[y0:y1, x0:x1]
            ys, xs = np.nonzero(sub)
            row.append((x0 + xs.min(), y0 + ys.min(), x0 + xs.max() + 1, y0 + ys.max() + 1))
        frames.append(row)
    return frames


def head_center(rgba: np.ndarray, box, head_frac=0.3):
    x0, y0, x1, y1 = box
    sub = rgba[y0:y1, x0:x1, 3] > 40
    h = sub.shape[0]
    head = sub[: max(1, int(h * head_frac))]
    xs = np.nonzero(head)[1]
    if len(xs) == 0:
        return (box[0] + box[2]) / 2
    return box[0] + (xs.min() + xs.max() + 1) / 2


def resize_rgba(crop: np.ndarray, scale: float) -> np.ndarray:
    h, w = crop.shape[:2]
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    f = crop.astype(np.float32) / 255.0
    al = f[:, :, 3:4]
    pm = np.concatenate([f[:, :, :3] * al, al], axis=2)
    im = Image.fromarray((pm * 255).astype(np.uint8), 'RGBA').resize((nw, nh), Image.BOX)
    pm = np.asarray(im).astype(np.float32) / 255.0
    a2 = pm[:, :, 3:4]
    rgb = np.where(a2 > 0.02, pm[:, :, :3] / np.maximum(a2, 1e-3), 0)
    out = np.clip(np.concatenate([rgb, a2], axis=2) * 255, 0, 255).astype(np.uint8)
    al2 = np.where(out[:, :, 3] < 115, 0, 255).astype(np.uint8)
    # 팔레트 양자화 + 살짝 대비/채도 보정
    rgbim = Image.fromarray(out[:, :, :3]).quantize(
        colors=32, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    arr = np.asarray(rgbim).astype(np.float32)
    arr = np.clip((arr - 128) * 1.15 + 128, 0, 255)
    res = np.dstack([arr.astype(np.uint8), al2])
    res[al2 == 0, :3] = 0
    # 테두리에 남은 분홍기 — 외곽선 색으로 바꿉니다
    a0 = al2 > 0
    edge = np.zeros_like(a0)
    h, w = a0.shape
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        sh = np.zeros_like(a0)
        ys0, ys1 = max(0, dy), h + min(0, dy)
        xs0, xs1 = max(0, dx), w + min(0, dx)
        sh[ys0:ys1, xs0:xs1] = ~a0[max(0, -dy):h - max(0, dy), max(0, -dx):w - max(0, dx)]
        edge |= sh
    r, g, b = res[:, :, 0].astype(np.int16), res[:, :, 1].astype(np.int16), res[:, :, 2].astype(np.int16)
    pink = a0 & edge & (np.minimum(r, b) - g > 22)
    res[pink, 0], res[pink, 1], res[pink, 2] = OUTLINE
    return res


def add_outline(spr: np.ndarray) -> np.ndarray:
    """실루엣 바깥 1px에 진한 외곽선 — 마지막 행(발바닥)은 건드리지 않습니다"""
    a = spr[:, :, 3] > 0
    h, w = a.shape
    shell = np.zeros_like(a)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        sh = np.zeros_like(a)
        ys0, ys1 = max(0, dy), h + min(0, dy)
        xs0, xs1 = max(0, dx), w + min(0, dx)
        sh[ys0:ys1, xs0:xs1] = a[max(0, -dy):h - max(0, dy), max(0, -dx):w - max(0, dx)]
        shell |= sh
    shell &= ~a
    out = spr.copy()
    out[shell, 0] = OUTLINE[0]
    out[shell, 1] = OUTLINE[1]
    out[shell, 2] = OUTLINE[2]
    out[shell, 3] = 255
    return out


def build(key: str, fname: str, target_h: int, out_dir: Path = OUT, review_dir: Path = REVIEW):
    rgba = load_rgba(SRC / fname)
    frames = grid_frames(rgba)
    sheet = np.zeros((CELL_H * 3, CELL_W * 4, 4), np.uint8)
    report = []
    for r, row in enumerate(frames):
        x0, y0, x1, y1 = row[0]
        scale = target_h / (y1 - y0)
        cx_ref = float(np.mean([head_center(rgba, b) for b in row]))
        for c, box in enumerate(row):
            bx0, by0, bx1, by1 = box
            spr = resize_rgba(rgba[by0:by1, bx0:bx1], scale)
            spr = add_outline(spr)
            sh, sw = spr.shape[:2]
            head_x = (head_center(rgba, box) - bx0) * scale
            px = int(round(CENTER_X - head_x))
            py = BASE_Y - sh + 1
            px = max(0, min(CELL_W - sw, px))
            py = max(0, min(CELL_H - sh, py))
            cell = sheet[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W]
            cell[:, :, :] = 0
            cell[py:py + sh, px:px + sw] = spr
            ys, xs = np.nonzero(cell[:, :, 3])
            report.append((r, c, sw, sh, int(ys.max()), int(xs.min()), int(xs.max())))
    out_dir.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet, 'RGBA').save(out_dir / f'{key}.png', optimize=True)
    big = Image.fromarray(sheet, 'RGBA')
    big = big.resize((big.width * 4, big.height * 4), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (240, 232, 214, 255))
    bg.alpha_composite(big)
    review_dir.mkdir(parents=True, exist_ok=True)
    bg.convert('RGB').save(review_dir / f'{key}-x4.png')
    print(key, 'ok →', out_dir / f'{key}.png')
    for s in report:
        print('   row%d col%d w%d h%d foot_y%d x%d..%d' % s)


if __name__ == '__main__':
    only = [a for a in sys.argv[1:] if not a.startswith('-')] or list(CHARS)
    for key in only:
        fname, target_h = CHARS[key]
        build(key, fname, target_h)
