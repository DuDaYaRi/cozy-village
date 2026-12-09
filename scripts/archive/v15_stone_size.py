#!/usr/bin/env python3
"""돌 시트의 돌 크기를 재는 개발용 도구.

밝은 픽셀(돌) 덩어리를 라벨링해, 256 시트 기준 돌 하나의 등가 지름(px) 분포를 냅니다.
16px 폭 좁은 길에 돌이 몇 개 들어가는지 판단하는 데 씁니다.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # archive/ 에서 scripts/ 의 cozy_art 를 씁니다
from cozy_art import LUMA  # noqa: E402


def measure(path: Path, thresh: float | None = None) -> dict:
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    lum = (a * LUMA).sum(axis=2)
    if thresh is None:
        thresh = float(np.quantile(lum, 0.55))
    mask = lum >= thresh
    # 4-이웃 연결 요소
    try:
        import cv2
        n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), 8)
        areas = stats[1:, cv2.CC_STAT_AREA]
    except Exception:
        from scipy import ndimage
        lab, n = ndimage.label(mask)
        areas = np.bincount(lab.ravel())[1:]
    areas = areas[areas >= 4]
    if len(areas) == 0:
        return dict(count=0)
    diam = 2 * np.sqrt(areas / np.pi)
    return dict(
        threshold=round(thresh, 1),
        count=int(len(areas)),
        median_px=round(float(np.median(diam)), 2),
        p25=round(float(np.quantile(diam, 0.25)), 2),
        p75=round(float(np.quantile(diam, 0.75)), 2),
        per_16px=round(16.0 / float(np.median(diam)), 2),
    )


if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(Path(p).name, measure(Path(p)))
