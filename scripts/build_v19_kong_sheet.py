#!/usr/bin/env python3
"""v19 콩이 걷기 시트 — v10/v11 과 같은 파이프라인(마젠타 → 알파 → 64×80 셀 → 1px 외곽선).

입력: downloads/cozy-village-v19-portraits/raw-kong-sheet.png (3행 정면·후면·좌측 × 4프레임)
출력: public/assets/npcs/kong.png (256×240) · downloads/cozy-village-v19-portraits/review/kong-x4.png
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_v10_char_sheets as B  # noqa: E402

B.SRC = ROOT.parent.parent / 'downloads' / 'cozy-village-v19-portraits'
B.REVIEW = B.SRC / 'review'

OUT = ROOT / 'public' / 'assets' / 'npcs'

if __name__ == '__main__':
    B.build('kong', 'raw-kong-sheet.png', 45, out_dir=OUT, review_dir=B.REVIEW)
