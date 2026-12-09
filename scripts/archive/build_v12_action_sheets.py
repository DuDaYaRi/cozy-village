#!/usr/bin/env python3
"""포근한 마을 v12 — 도구 사용 액션 시트(yujun-action / jieun-action)를 굽습니다.

원칙: **v10 캐릭터의 얼굴·체형·옷·보행은 절대 건드리지 않습니다.**
  · 몸은 v10 시트의 실제 프레임을 그대로 씁니다(픽셀을 다시 그리지 않음).
  · '준비 → 휘두름 → 마무리'는 ① 보행 프레임의 팔·다리 자세를 빌리고
    ② 어깨 위(y<=55)를 1px 올리거나 내려 '들어 올림/내리침' 무게를 줍니다.
    → 셔츠가 단색인 구간에서만 1px 늘리고 줄이므로 이질감이 생기지 않습니다.
  · 3행(정면·후면·좌측) × 3프레임, 셀 64×80. 우측은 게임에서 좌측을 정확히 반전해 씁니다.

사용: python3 scripts/build_v12_action_sheets.py
"""
from PIL import Image
import numpy as np
import os

CELL_W, CELL_H = 64, 80
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # scripts/archive/ → 저장소 루트
SRC = os.path.join(ROOT, 'public', 'assets', 'chars')
DIRS = ['down', 'up', 'left']

# 프레임 구성: (v10 시트의 프레임 번호, 어깨 위 1px 이동)
#   ready  = 팔을 뒤로 빼며 어깨를 1px 올림(숨 들이쉬는 준비)
#   strike = 팔·다리를 앞으로 내디디며 어깨를 1px 내림(내려치는 무게)
#   finish = 중간 프레임으로 되돌아옴
POSE = {
    'ready':  {'frame': 3, 'bob': -1},
    'strike': {'frame': 1, 'bob': 1},
    'finish': {'frame': 2, 'bob': 0},
}
ORDER = ['ready', 'strike', 'finish']
SPLIT = 55   # 이 줄 위(머리·어깨)만 1px 이동합니다. 아래(팔·몸통·다리)는 그대로.


def bob(cell, dy):
    """어깨 위를 dy(px) 만큼 올리거나 내립니다. 늘어난 자리는 셔츠 줄을 복제해 메웁니다."""
    if not dy:
        return cell.copy()
    out = cell.copy()
    if dy < 0:                     # 머리·어깨를 위로
        out[0:SPLIT] = cell[1:SPLIT + 1]
        out[SPLIT] = cell[SPLIT]
    else:                          # 머리·어깨를 아래로
        out[1:SPLIT + 1] = cell[0:SPLIT]
        out[0] = np.zeros((CELL_W, 4), dtype=np.uint8)
    return out


def build(name):
    src_path = os.path.join(SRC, name + '.png')
    sheet = np.array(Image.open(src_path).convert('RGBA'))
    out = np.zeros((CELL_H * len(DIRS), CELL_W * len(ORDER), 4), dtype=np.uint8)
    for r, d in enumerate(DIRS):
        row = sheet[r * CELL_H:(r + 1) * CELL_H]
        for f, key in enumerate(ORDER):
            p = POSE[key]
            cell = row[:, p['frame'] * CELL_W:(p['frame'] + 1) * CELL_W]
            out[r * CELL_H:(r + 1) * CELL_H, f * CELL_W:(f + 1) * CELL_W] = bob(cell, p['bob'])
    dst = os.path.join(SRC, name + '-action.png')
    Image.fromarray(out).save(dst)
    print('saved', dst, out.shape[1], 'x', out.shape[0])

    prev = os.path.join('/workspace/tmp/v12', name + '-action-x4.png')
    Image.fromarray(out).resize((out.shape[1] * 4, out.shape[0] * 4), Image.NEAREST).save(prev)
    print('preview', prev)


if __name__ == '__main__':
    for n in ('yujun', 'jieun'):
        build(n)
