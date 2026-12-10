#!/usr/bin/env python3
"""v19 주민 초상화 4명 × 4표정 = 16칸 시트 빌더.

AI 생성 원본(4표정 한 줄 · 마젠타 배경) → 게임 규격 256×64 RGBA.
  · 칸 하나가 64×64, 왼쪽부터 기본·웃음·곤란·놀람
  · 칸은 그 표정의 실루엣 구간 안에서만 잘라 옆 칸 뿔·귀가 새지 않게 한다
  · 네 칸 모두 같은 창 크기 · 같은 배율 → 얼굴 크기가 흔들리지 않는다
  · 색은 그 주민의 걷기 시트 팔레트(20색)로 통일 → 승인된 달이 시안과 같은 크림·외곽선·광원
  · 최근접(NN) 축소 — 원본 블록 하나가 출력 1px 이 되어 또렷한 도트가 남는다
  · 1px 진한 외곽선 · 머리 위 4px 여백 · 배경 투명 · 파일당 32색 이하

입력  downloads/cozy-village-v19-portraits/raw-{dal,momo,bori,kong}.png
출력  public/assets/portraits/{id}.png
      downloads/cozy-village-v19-portraits/review/{id}-x8.png (8배 확대 검수컷)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-v19-portraits'
OUT = ROOT / 'public' / 'assets' / 'portraits'
REVIEW = SRC / 'review'

P = 64
OUTLINE = np.array([64, 45, 34], np.uint8)     # 승인된 달이 시안과 같은 진갈색 외곽선
COLORS = 20                                    # 걷기 시트 팔레트 색 수
EXTRA = [(160, 210, 240), (110, 170, 220)]     # 시트에 없는 파랑(땀방울)

# key: (원본 파일, 걸기 시트(팔레트 기준), 창 배율) — 배율은 머리가 칸을 채우는 정도
# 'raw' = 생성 원본의 색을 그대로 20색으로 줄인 팔레트(원본 색감 유지)
CHARS = {
    # 달이는 유준 님이 컨펌한 시안(dal-sample.png)을 그대로 쓴다 — make_dal_sample.py 참고
    'dal': ('raw-dal.png', 'approved', 1.16),
    'momo': ('raw-momo.png', 'public/assets/chars/momo.png', 1.16),
    'bori': ('raw-bori.png', 'public/assets/chars/bori.png', 1.14),
    'kong': ('raw-kong.png', 'public/assets/npcs/kong.png', 1.14),
}


def key_magenta(path: Path) -> np.ndarray:
    """마젠타 배경을 알파로 풀고 색을 복원한 RGBA(uint8) 배열"""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    corners = np.array([a[2, 2], a[2, -3], a[-3, 2], a[-3, -3]])
    bg = corners[np.argmax(corners[:, 0] + corners[:, 2] - corners[:, 1])]
    d = a - bg
    magenta = np.minimum(a[:, :, 0], a[:, :, 2]) - a[:, :, 1]
    alpha = 1.0 - np.clip(magenta / 70.0, 0.0, 1.0)
    safe = np.maximum(alpha, 1e-3)[:, :, None]
    fg = np.clip(bg + d / safe, 0, 255)
    r, g, b = fg[:, :, 0], fg[:, :, 1], fg[:, :, 2]
    tint = np.clip((np.minimum(r, b) - g - 14) / 55.0, 0.0, 1.0)
    limit = g + 10
    fg[:, :, 0] = r + (np.minimum(r, limit) - r) * tint
    fg[:, :, 2] = b + (np.minimum(b, limit) - b) * tint
    solid = alpha > 0.6
    for _ in range(2):                       # 실루엣 안쪽 반투명 구멍 메우기
        cnt = np.zeros_like(alpha)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            cnt += np.roll(np.roll(solid, dy, 0), dx, 1)
        alpha = np.where((~solid) & (cnt >= 3), 1.0, alpha)
        solid = alpha > 0.6
    out = np.dstack([fg, alpha * 255]).astype(np.uint8)
    out[out[:, :, 3] < 8, :3] = 0
    return out


def segments(flags: np.ndarray, min_len: int = 20) -> list[tuple[int, int]]:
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


def palette_of(sprite_path: Path) -> np.ndarray:
    """그 주민 그림의 실제 색을 20색으로 줄인 팔레트(시트에 없는 파랑 몇 개 추가)"""
    spr = Image.open(sprite_path).convert('RGBA')
    px = np.asarray(spr).reshape(-1, 4)
    op = px[px[:, 3] > 128][:, :3]
    pi = Image.fromarray(op.reshape(-1, 1, 3)).quantize(colors=COLORS, method=Image.MEDIANCUT).convert('RGB')
    pal = np.array(sorted(set(map(tuple, np.asarray(pi).reshape(-1, 3)))), np.int32)
    return np.vstack([pal, np.array(EXTRA, np.int32)])


def raw_palette(raw: np.ndarray, n: int = COLORS) -> np.ndarray:
    """생성 원본의 실제 색을 n색으로 줄인 팔레트 — 원본의 색감을 그대로 살린다"""
    op = raw[raw[:, :, 3] > 140][:, :3]
    pi = Image.fromarray(op.reshape(-1, 1, 3)).quantize(colors=n, method=Image.MEDIANCUT).convert('RGB')
    return np.array(sorted(set(map(tuple, np.asarray(pi).reshape(-1, 3)))), np.int32)


def build(pid: str, raw_name: str, sprite_rel: str, zoom: float, verbose: bool = True) -> None:
    arr = key_magenta(SRC / raw_name)
    op = arr[:, :, 3] > 100
    cols = segments(op.sum(axis=0) > 12, 60)
    if len(cols) != 4:
        raise SystemExit(f'{pid}: 표정 4칸을 찾지 못했습니다 ({len(cols)}개)')
    # 칸별 실루엣 구간(±6px 여유) — 이웃 칸 그림이 창에 들어오지 않는다
    spans = [(max(0, c[0] - 6), min(arr.shape[1], c[1] + 6)) for c in cols]
    boxes = []
    for x0, x1 in spans:
        sub = op[:, x0:x1]
        ys = np.nonzero(sub.any(axis=1))[0]
        xs = np.nonzero(sub.any(axis=0))[0]
        boxes.append((x0 + int(xs.min()), int(ys.min()), x0 + int(xs.max()) + 1, int(ys.max()) + 1))
    side = int(round(max(b[2] - b[0] for b in boxes) * zoom))   # 네 칸 공통 창
    if side > min(arr.shape[0], arr.shape[1]) - 4:
        side = min(arr.shape[0], arr.shape[1]) - 4
    pal = raw_palette(arr) if sprite_rel == 'raw' else palette_of(ROOT / sprite_rel)

    sheet = Image.new('RGBA', (P * 4, P), (0, 0, 0, 0))
    outline_mask = np.zeros((P, P * 4), bool)
    for i, (x0, y0, x1, y1) in enumerate(boxes):
        sp0, sp1 = spans[i]
        cx = (x0 + x1) / 2
        left = int(round(cx - side / 2))
        top = max(0, y0 - 2)
        crop = np.zeros((side, side, 4), np.uint8)
        sx0, sy0 = max(0, left, sp0), top
        sx1, sy1 = min(arr.shape[1], left + side, sp1), min(arr.shape[0], top + side)
        crop[sy0 - top:sy1 - top, sx0 - left:sx1 - left] = arr[sy0:sy1, sx0:sx1]

        # 최근접 축소 → 알파 스냅 → 팔레트 매핑
        small = np.asarray(Image.fromarray(crop, 'RGBA').resize((P, P), Image.NEAREST)).astype(np.int32)
        mask = small[:, :, 3] > 110
        flat = small[:, :, :3].reshape(-1, 3)
        dist = ((flat[:, None, :] - pal[None, :, :]) ** 2).sum(2)
        mapped = pal[dist.argmin(1)].reshape(P, P, 3)
        # 배경 쪽 밝은 테두리(림라이트·프린지)를 이웃 색으로 바꿔 후광 제거
        lum = mapped.astype(float) @ np.array([0.299, 0.587, 0.114])
        nb = np.zeros_like(mask)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nb |= ~np.roll(np.roll(mask, dy, 0), dx, 1)
        halo = mask & nb & (lum > 150)
        for y, x in zip(*np.nonzero(halo)):
            cand = [mapped[y + dy, x + dx]
                    for dy in (-1, 0, 1) for dx in (-1, 0, 1)
                    if 0 <= y + dy < P and 0 <= x + dx < P and mask[y + dy, x + dx] and not halo[y + dy, x + dx]]
            if len(cand) >= 3:
                mapped[y, x] = np.median(np.array(cand), axis=0).astype(np.int32)
        # 후광 보정으로 생긴 팔레트 밖 색을 다시 붙인다
        flat = mapped.reshape(-1, 3)
        dist = ((flat[:, None, :] - pal[None, :, :]) ** 2).sum(2)
        mapped = pal[dist.argmin(1)].reshape(P, P, 3).astype(np.uint8)
        # 1px 외곽선
        shell = np.zeros_like(mask)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            shell |= mask & ~np.roll(np.roll(mask, dy, 0), dx, 1)
        shell &= ~mask
        cell = np.dstack([mapped, np.where(mask, 255, 0)]).astype(np.uint8)
        cell[shell] = np.array([*OUTLINE, 255], np.uint8)
        outline_mask[:, i * P:(i + 1) * P] = shell
        # 머리 위 4px 여백 — 부족하면 아래로 내리고 아래(가슴)를 잘라 낸다
        rows = np.nonzero(cell[:, :, 3].any(axis=1))[0]
        if len(rows):
            pad = 4 - int(rows.min())
            if pad > 0:
                cell = np.concatenate([np.zeros((pad, P, 4), np.uint8), cell[:-pad]], axis=0)
                outline_mask[:, i * P:(i + 1) * P] = np.concatenate(
                    [np.zeros((pad, P), bool), outline_mask[:-pad, i * P:(i + 1) * P]], axis=0)
        sheet.paste(Image.fromarray(cell, 'RGBA'), (i * P, 0))

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / f'{pid}.png', optimize=True)
    big = sheet.resize((P * 4 * 8, P * 8), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (240, 232, 214, 255))
    bg.alpha_composite(big)
    REVIEW.mkdir(parents=True, exist_ok=True)
    bg.convert('RGB').save(REVIEW / f'{pid}-x8.png')
    if verbose:
        a = np.asarray(sheet).reshape(-1, 4)
        n = len({tuple(p[:3]) for p in a if p[3] > 0})
        print(f'{pid} ok — {n}색 · {OUT / (pid + ".png")}')


if __name__ == '__main__':
    only = [a for a in sys.argv[1:] if not a.startswith('-')] or list(CHARS)
    for key in only:
        raw, pal, zoom = CHARS[key]
        if pal == 'approved':
            # 컨펌된 시안 파일을 그대로 배치(달이)
            OUT.mkdir(parents=True, exist_ok=True)
            src = ROOT.parent.parent / 'downloads' / 'cozy-village-v18-portraits' / 'dal-sample.png'
            Image.open(src).convert('RGBA').save(OUT / f'{key}.png', optimize=True)
            big = Image.open(OUT / f'{key}.png').resize((P * 4 * 8, P * 8), Image.NEAREST)
            bg = Image.new('RGBA', big.size, (240, 232, 214, 255))
            bg.alpha_composite(big)
            REVIEW.mkdir(parents=True, exist_ok=True)
            bg.convert('RGB').save(REVIEW / f'{key}-x8.png')
            print(f'{key} ok — 컨펌 시안 배치 · {OUT / (key + ".png")}')
        else:
            build(key, raw, pal, zoom)
