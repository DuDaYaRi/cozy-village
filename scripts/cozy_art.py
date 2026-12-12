#!/usr/bin/env python3
"""코지 톤 에셋 공통 라이브러리.

`images` 로 만든 마젠타 배경 원화를 게임에서 쓰는 실제 픽셀 크기의 PNG 로 굽습니다.

원칙
  · 마젠타 배경은 알파 언매팅으로 지워 프린지를 남기지 않습니다.
  · 알파 프리멀티플라이 후 BOX 축소 → 알파 0/255 스냅 → 팔레트 양자화.
  · 모든 월드 그림에 같은 톤 커브(채도 −10%, 따뜻한 크림 4% 혼합, 대비 완만)를 걸어
    캐릭터·배경이 한 게임으로 보이게 합니다.
  · 바닥 텍스처는 128×128 로 줄인 뒤 거울 타일링(2×2)으로 256×256 무봉제 시트를 만듭니다.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image


# ── 톤 커브 ──────────────────────────────────────────────
# IMG_2426 레퍼런스에서 뽑은 따뜻한 팔레트 쪽으로 살짝 당깁니다.
WARM = np.array([238.0, 216.0, 180.0], dtype=np.float32)
SAT = 0.90          # 채도 유지 비율
CREAM_MIX = 0.045   # 크림 혼합 비율
CONTRAST = 0.96     # 대비 완만함
LUMA = np.array([0.299, 0.587, 0.114], dtype=np.float32)


def grade(rgb: np.ndarray, sat: float = SAT, contrast: float = CONTRAST,
          cream: float = CREAM_MIX) -> np.ndarray:
    """RGB float(0~255) 배열에 코지 톤 커브를 겁니다."""
    out = rgb.astype(np.float32)
    luma = (out * LUMA).sum(axis=2, keepdims=True)
    out = luma + (out - luma) * sat
    out = 128.0 + (out - 128.0) * contrast
    out = out * (1.0 - cream) + WARM * cream
    return np.clip(out, 0, 255)


# ── 마젠타 키잉 ──────────────────────────────────────────
def key_magenta(path: Path, thresh: float = 30.0, span: float = 70.0, crop=None) -> np.ndarray:
    """마젠타 배경을 알파로 풀어낸 RGBA float 배열을 돌려줍니다.

    crop=(x0, y0, x1, y1) 을 주면 원화에서 그 상자만 잘라 냅니다(원화에 함께 그려진 배경 제거용).
    """
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop(tuple(int(v) for v in crop))
    a = np.asarray(im).astype(np.float32)
    corners = np.stack([a[1, 1], a[1, -2], a[-2, 1], a[-2, -2]])
    bg = np.median(corners, axis=0)

    mag = np.minimum(a[:, :, 0], a[:, :, 2]) - a[:, :, 1]
    alpha = 1.0 - np.clip((mag - thresh) / span, 0.0, 1.0)

    # 실루엣 안쪽의 반투명 구멍 메우기
    solid = alpha > 0.62
    for _ in range(2):
        cnt = np.zeros_like(alpha)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            cnt += np.roll(np.roll(solid, dy, axis=0), dx, axis=1)
        fill = (~solid) & (cnt >= 3)
        alpha = np.where(fill, 1.0, alpha)
        solid = alpha > 0.62

    # 언매팅: C = a·F + (1−a)·bg → F = bg + (C−bg)/a
    safe = np.maximum(alpha, 1e-3)[:, :, None]
    fg = np.clip(bg + (a - bg) / safe, 0, 255)

    # 디스필 — 남은 마젠타 기운을 G 쪽으로 당깁니다
    r, g, b = fg[:, :, 0], fg[:, :, 1], fg[:, :, 2]
    tint = np.clip((np.minimum(r, b) - g - 12) / 60.0, 0.0, 1.0)
    limit = g + 8
    fg[:, :, 0] = r + (np.minimum(r, limit) - r) * tint
    fg[:, :, 2] = b + (np.minimum(b, limit) - b) * tint

    out = np.concatenate([fg, (alpha * 255)[:, :, None]], axis=2)
    out[out[:, :, 3] < 6, :3] = 0
    return out


def bbox(rgba: np.ndarray, thr: int = 24):
    ys, xs = np.where(rgba[:, :, 3] > thr)
    if len(ys) == 0:
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def crop_alpha(rgba: np.ndarray, pad: int = 2) -> np.ndarray:
    box = bbox(rgba)
    if box is None:
        return rgba
    x0, y0, x1, y1 = box
    h, w = rgba.shape[:2]
    x0 = max(0, x0 - pad); y0 = max(0, y0 - pad)
    x1 = min(w, x1 + pad); y1 = min(h, y1 + pad)
    return rgba[y0:y1, x0:x1]


def premul_resize(rgba: np.ndarray, w: int, h: int) -> np.ndarray:
    """프리멀티플라이 알파로 BOX 축소해 어두운 테두리가 생기지 않게 합니다."""
    a = rgba[:, :, 3:4] / 255.0
    pm = np.concatenate([rgba[:, :, :3] * a, rgba[:, :, 3:4]], axis=2)
    im = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBA')
    im = im.resize((max(1, w), max(1, h)), Image.BOX)
    out = np.asarray(im).astype(np.float32)
    ao = out[:, :, 3:4] / 255.0
    rgb = out[:, :, :3] / np.maximum(ao, 1e-3)
    res = np.concatenate([np.clip(rgb, 0, 255), out[:, :, 3:4]], axis=2)
    res[res[:, :, 3] < 8, :3] = 0
    return res


def snap_alpha(rgba: np.ndarray, cut: float = 0.42) -> np.ndarray:
    a = rgba[:, :, 3]
    rgba = rgba.copy()
    rgba[:, :, 3] = np.where(a >= cut * 255, 255.0, 0.0)
    return rgba


def quantize(rgba: np.ndarray, colors: int = 96) -> np.ndarray:
    """불투명 픽셀만 팔레트 양자화합니다(디더링 없음)."""
    mask = rgba[:, :, 3] > 0
    if mask.sum() == 0:
        return rgba
    px = rgba[mask][:, :3]
    if len(px) < 8:
        return rgba
    pm = Image.fromarray(px.astype(np.uint8).reshape(1, -1, 3), 'RGB')
    q = pm.quantize(colors=min(colors, max(2, len(px))), method=Image.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: colors * 3]).reshape(-1, 3)
    idx = np.asarray(q).reshape(-1)
    rgba = rgba.copy()
    rgba[mask, :3] = pal[idx]
    return rgba


def fit_sprite(rgba: np.ndarray, w: int, h: int, anchor: str = 'bottom', scale: float = 1.0,
               colors: int = 96, do_grade: bool = True,
               sat: float = SAT, contrast: float = CONTRAST, cream: float = CREAM_MIX) -> Image.Image:
    """마젠타를 지운 원화를 목표 픽셀 크기 캔버스에 맞춰 굽습니다."""
    src = crop_alpha(rgba, pad=1)
    sh, sw = src.shape[:2]
    tw, th = w * scale, h * scale
    k = min(tw / sw, th / sh)
    nw, nh = max(1, round(sw * k)), max(1, round(sh * k))
    small = premul_resize(src, nw, nh)
    small = snap_alpha(small)
    if do_grade:
        m = small[:, :, 3] > 0
        small[m, :3] = grade(small[m, :3][None, :, :], sat, contrast, cream)[0]
    small = quantize(small, colors)

    canvas = np.zeros((int(round(th)), int(round(tw)), 4), dtype=np.float32)
    ox = (canvas.shape[1] - nw) // 2
    oy = canvas.shape[0] - nh if anchor == 'bottom' else (canvas.shape[0] - nh) // 2
    canvas[oy:oy + nh, ox:ox + nw] = small
    return Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), 'RGBA')


# ── 바닥 텍스처 ──────────────────────────────────────────
def offset_blend(im: Image.Image, ramp: float = 0.18) -> Image.Image:
    """반칸 오프셋 + 가운데가 1인 부드러운 창으로 섞어 진짜 주기 타일을 만듭니다.

    경계에서는 내용이 원본의 '이웃 픽셀'로 이어지므로 이음선이 생기지 않습니다.
    """
    a = np.asarray(im).astype(np.float32)
    n = a.shape[0]
    t = (np.arange(n) + 0.5) / n
    w = np.clip(np.minimum(t, 1.0 - t) / ramp, 0.0, 1.0)
    w = w * w * (3.0 - 2.0 * w)
    W = (w[:, None] * w[None, :])[:, :, None]
    sh = np.roll(a, (n // 2, n // 2), axis=(0, 1))
    out = a * W + sh * (1.0 - W)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def highpass(img: Image.Image, radius: float = 20.0) -> Image.Image:
    """큰 덩어리(저주파)를 빼고 미세 결만 남깁니다 — 넓은 얼룩·타일 반복감 제거."""
    from PIL import ImageFilter
    a = np.asarray(img).astype(np.float32)
    b = np.asarray(img.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32)
    mean = b.reshape(-1, 3).mean(axis=0)
    out = a - b + mean
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def soften(img: Image.Image, amount: float = 0.35, radius: float = 2.0) -> Image.Image:
    """블러 복사본과 섞어 대비를 낮춥니다(과한 줄무니·점박이 완화)."""
    from PIL import ImageFilter
    blur = img.filter(ImageFilter.GaussianBlur(radius))
    a = np.asarray(img).astype(np.float32)
    b = np.asarray(blur.resize(img.size)).astype(np.float32)
    return Image.fromarray(np.clip(a * (1 - amount) + b * amount, 0, 255).astype(np.uint8), 'RGB')


def ground_sheet(path: Path, base: int = 256, crop_frac: float = 1.0,
                 colors: int = 128, ramp: float = 0.18,
                 hp: float = 0.0, soften_amt: float = 0.0) -> Image.Image:
    """원화 텍스처를 base×base 무봉제 주기 시트로 만듭니다.

    대비 완화·고주파 보정은 반드시 offset_blend **전에** 겁니다.
    (블러는 경계를 넘어 계산하지 않으므로, 섞은 뒤에 걸면 이음선이 다시 생깁니다.)
    """
    im = Image.open(path).convert('RGB')
    s = min(im.size)
    im = im.crop(((im.width - s) // 2, (im.height - s) // 2,
                  (im.width + s) // 2, (im.height + s) // 2))
    if crop_frac < 1.0:
        s2 = int(s * crop_frac)
        im = im.crop(((im.width - s2) // 2, (im.height - s2) // 2,
                      (im.width + s2) // 2, (im.height + s2) // 2))
    im = im.resize((base, base), Image.BOX)
    arr = grade(np.asarray(im).astype(np.float32))
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')
    if soften_amt:
        im = soften(im, soften_amt, radius=2.4)
    if hp:
        im = highpass(im, hp)
    im = im.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    im = offset_blend(im, ramp)
    return im.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')


def flatten_cells(img: Image.Image, cell: int = 16, strength: float = 0.8) -> Image.Image:
    """16×16 칸별 평균 밝기를 전체 평균 쪽으로 당깁니다.

    주기 시트를 (x%n, y%n) 조각으로 이어 그릴 때 칸마다 밝기가 다르면
    잔디가 16px 사각 퀼트처럼 보입니다. 칸 안의 결은 그대로 두고 평균만 맞춥니다.
    """
    a = np.asarray(img).astype(np.float32)
    h, w, _ = a.shape
    luma = (a * LUMA).sum(axis=2)
    gm = float(luma.mean())
    cy, cx = h // cell, w // cell
    cells = luma[: cy * cell, : cx * cell].reshape(cy, cell, cx, cell).mean(axis=(1, 3))
    delta = (gm - cells) * strength
    d = np.repeat(np.repeat(delta, cell, axis=0), cell, axis=1)
    pad = np.zeros((h, w), dtype=np.float32)
    pad[: d.shape[0], : d.shape[1]] = d
    out = a + pad[:, :, None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def match_mean(img: Image.Image, ref: Image.Image, strength: float = 1.0) -> Image.Image:
    """두 시트의 평균색을 맞춥니다(광장과 길이 만나는 자리에 색 단차가 생기지 않게)."""
    a = np.asarray(img).astype(np.float32)
    b = np.asarray(ref).astype(np.float32)
    diff = (b.reshape(-1, 3).mean(axis=0) - a.reshape(-1, 3).mean(axis=0)) * strength
    return Image.fromarray(np.clip(a + diff, 0, 255).astype(np.uint8), 'RGB')


def match_mean_rgb(img: Image.Image, rgb, strength: float = 1.0) -> Image.Image:
    """시트 평균색을 고정 RGB 로 맞춥니다.

    이전 판 시트의 평균색을 상수로 들고 있으면, 그 시트를 기준으로 톤을 맞춘
    이웃 타일(광장)이 다시 구워도 픽셀 그대로 유지됩니다.
    """
    a = np.asarray(img).astype(np.float32)
    target = np.array(rgb, dtype=np.float32)
    diff = (target - a.reshape(-1, 3).mean(axis=0)) * strength
    return Image.fromarray(np.clip(a + diff, 0, 255).astype(np.uint8), 'RGB')


def moss_joints(img: Image.Image, amount: float = 0.26, q: float = 0.35,
                moss=(104, 118, 62)) -> Image.Image:
    """돌판 사이 어두운 틈새를 이끼·잔디빛 쪽으로 살짝 당깁니다.

    돌길·광장이 잔디 위에 놓인 길처럼 보이게 하는 결 — 틈새에 풀이 비치는 느낌.
    """
    a = np.asarray(img).astype(np.float32)
    lum = (a * LUMA).sum(axis=2)
    lo = float(np.quantile(lum, 0.02))
    hi = float(np.quantile(lum, q))
    w = np.clip((hi - lum) / max(1e-6, hi - lo), 0.0, 1.0) ** 1.6 * amount
    out = a * (1.0 - w[:, :, None]) + np.array(moss, dtype=np.float32) * w[:, :, None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')


def darken(img: Image.Image, mul=(0.86, 0.88, 0.92), warm=(4, 2, 0)) -> Image.Image:
    a = np.asarray(img).astype(np.float32)
    a[:, :, 0] = a[:, :, 0] * mul[0] + warm[0]
    a[:, :, 1] = a[:, :, 1] * mul[1] + warm[1]
    a[:, :, 2] = a[:, :, 2] * mul[2] + warm[2]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')


def split_grid(rgba: np.ndarray, cols: int, rows: int, min_area: int = 300, close: int = 9):
    """스프라이트 시트를 알파 덩어리 단위로 잘라 (row, col) → RGBA 조각으로 돌려줍니다.

    같은 칸에 조각이 여럿이면(꽃다발·흙더미 등) 칸 전체를 합쳐 하나로 만듭니다.
    """
    import cv2

    mask = (rgba[:, :, 3] > 40).astype(np.uint8)
    k = np.ones((close, close), np.uint8)
    grown = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, k)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(grown, 8)
    h, w = mask.shape
    cell_h, cell_w = h / rows, w / cols

    cells: dict[tuple[int, int], list[int]] = {}
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if area < min_area:
            continue
        cx, cy = x + bw / 2, y + bh / 2
        c = min(cols - 1, max(0, int(cx / cell_w)))
        r = min(rows - 1, max(0, int(cy / cell_h)))
        box = cells.setdefault((r, c), [w, h, 0, 0])
        box[0] = min(box[0], x); box[1] = min(box[1], y)
        box[2] = max(box[2], x + bw); box[3] = max(box[3], y + bh)

    out = {}
    for key, (x0, y0, x1, y1) in cells.items():
        out[key] = rgba[y0:y1, x0:x1]
    return out
