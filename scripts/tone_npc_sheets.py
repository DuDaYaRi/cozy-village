#!/usr/bin/env python3
"""주민(달이·모모·보리) 시트의 톤만 살짝 눌러 배경과 어우러지게 합니다.

유준·지은(주인공) 시트는 건드리지 않습니다 — 작업 지침상 1픽셀도 수정 금지.
"""
from pathlib import Path

import numpy as np
from PIL import Image

CHARS = Path(__file__).resolve().parent.parent / 'public' / 'assets' / 'chars'
FILES = ['dal.png', 'momo.png', 'bori.png']
SAT, CONTRAST, CREAM = 0.90, 0.97, 0.035
WARM = np.array([238.0, 216.0, 180.0])
LUMA = np.array([0.299, 0.587, 0.114])


def grade(rgb):
    luma = (rgb * LUMA).sum(axis=1, keepdims=True)
    out = luma + (rgb - luma) * SAT
    out = 128.0 + (out - 128.0) * CONTRAST
    return np.clip(out * (1 - CREAM) + WARM * CREAM, 0, 255)


for name in FILES:
    p = CHARS / name
    im = Image.open(p).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    m = a[:, :, 3] > 0
    a[m, :3] = grade(a[m, :3])
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(p, optimize=True)
    print('toned', name)
