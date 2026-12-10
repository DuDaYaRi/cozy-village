#!/usr/bin/env python3
"""v19(제안서 v18 5절) 초상화 · 새 주민 걷기 시트 규격 검사기.

그림을 만들거나 고치지 않습니다. 사람이 넣은 파일이 규격에 맞는지 보고, 맞으면 목록(v19-assets.json)에
올릴 이름을 알려 줍니다(--write 를 주면 목록에 직접 씁니다).

검사 항목
  · 초상화  public/assets/portraits/{dal,momo,bori,kong}.png
      256×64 RGBA · 64×64 칸 4개(기본·웃음·곤란·놀람) · 칸마다 그림이 있음 · 색 32개 이하(투명 제외)
      · 배경 투명(네 모서리 픽셀 알파 0) · 머리 위 여백 4px 이상(칸 맨 위 4줄 투명)
  · 걷기 시트 public/assets/npcs/kong.png
      256×240 RGBA · 64×80 칸, 3방향(아래·위·왼쪽)×4프레임 · 칸마다 그림이 있음 · 배경 투명

사용: python3 scripts/build_v18_portraits.py           # 검사만 (규격이 틀린 파일이 있으면 종료 코드 1)
      python3 scripts/build_v18_portraits.py --write   # 통과한 파일 이름을 public/assets/v19-assets.json 에 반영
      python3 scripts/build_v18_portraits.py --strict  # 아직 없는 파일도 실패로 셈
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "public" / "assets"
MANIFEST = ASSETS / "v19-assets.json"

PORTRAITS = ["dal", "momo", "bori", "kong"]
FACES = ["기본", "웃음", "곤란", "놀람"]
P_SIZE = 64
MAX_COLORS = 32
TOP_MARGIN = 4

NEW_NPCS = ["kong"]
CHAR_W, CHAR_H, CHAR_FRAMES, CHAR_DIRS = 64, 80, 4, ["아래", "위", "왼쪽"]


def colors(img: Image.Image, box=None) -> int:
    px = (img.crop(box) if box else img).getdata()
    return len({p for p in px if p[3] > 0})


def cell_empty(img: Image.Image, box) -> bool:
    return img.crop(box).getchannel("A").getbbox() is None


def corners_clear(img: Image.Image, box) -> bool:
    x0, y0, x1, y1 = box
    return all(img.getpixel((x, y))[3] == 0 for x, y in [(x0, y0), (x1 - 1, y0), (x0, y1 - 1), (x1 - 1, y1 - 1)])


def open_rgba(path: Path, errs: list[str]) -> Image.Image | None:
    try:
        img = Image.open(path)
    except Exception as e:  # noqa: BLE001
        errs.append(f"열 수 없음: {e}")
        return None
    if img.mode != "RGBA":
        errs.append(f"RGBA 가 아님({img.mode}) — 투명 배경 RGBA PNG 로 저장해 주세요")
        img = img.convert("RGBA")
    return img


def check_portrait(path: Path) -> list[str]:
    errs: list[str] = []
    img = open_rgba(path, errs)
    if img is None:
        return errs
    want = (P_SIZE * len(FACES), P_SIZE)
    if img.size != want:
        return errs + [f"크기 {img.size[0]}×{img.size[1]} — {want[0]}×{want[1]} 이어야 합니다"]
    n = colors(img)
    if n > MAX_COLORS:
        errs.append(f"색 {n}개 — {MAX_COLORS}개 이하여야 합니다(투명 제외)")
    for i, face in enumerate(FACES):
        box = (i * P_SIZE, 0, (i + 1) * P_SIZE, P_SIZE)
        if cell_empty(img, box):
            errs.append(f"{i + 1}번째 칸({face})이 비어 있음")
            continue
        if not corners_clear(img, box):
            errs.append(f"{i + 1}번째 칸({face}) 배경이 투명하지 않음(모서리 픽셀)")
        top = img.crop((box[0], 0, box[2], TOP_MARGIN)).getchannel("A").getbbox()
        if top is not None:
            errs.append(f"{i + 1}번째 칸({face}) 머리 위 여백이 {TOP_MARGIN}px 보다 적음")
    return errs


def check_sheet(path: Path) -> list[str]:
    errs: list[str] = []
    img = open_rgba(path, errs)
    if img is None:
        return errs
    want = (CHAR_W * CHAR_FRAMES, CHAR_H * len(CHAR_DIRS))
    if img.size != want:
        return errs + [f"크기 {img.size[0]}×{img.size[1]} — {want[0]}×{want[1]} 이어야 합니다"]
    for r, d in enumerate(CHAR_DIRS):
        for f in range(CHAR_FRAMES):
            box = (f * CHAR_W, r * CHAR_H, (f + 1) * CHAR_W, (r + 1) * CHAR_H)
            if cell_empty(img, box):
                errs.append(f"{d} {f + 1}번째 프레임이 비어 있음")
            elif not corners_clear(img, box):
                errs.append(f"{d} {f + 1}번째 프레임 배경이 투명하지 않음(모서리 픽셀)")
    return errs


def main(argv: list[str]) -> int:
    write = "--write" in argv
    strict = "--strict" in argv
    ok_portraits: list[str] = []
    ok_chars: list[str] = []
    bad = missing = 0

    def report(kind: str, rel: str, path: Path, errs_fn, ok_list: list[str], name: str) -> None:
        nonlocal bad, missing
        if not path.exists():
            missing += 1
            print(f"  · {kind} {rel} — 아직 없음(초상화/코드 판으로 대신 나옵니다)")
            return
        errs = errs_fn(path)
        if errs:
            bad += 1
            print(f"  ✗ {kind} {rel}")
            for e in errs:
                print(f"      - {e}")
        else:
            ok_list.append(name)
            print(f"  ✓ {kind} {rel}")

    print("v19 초상화 · 새 주민 시트 규격 검사")
    for pid in PORTRAITS:
        report("초상화", f"portraits/{pid}.png", ASSETS / "portraits" / f"{pid}.png", check_portrait, ok_portraits, pid)
    for nid in NEW_NPCS:
        report("걷기 시트", f"npcs/{nid}.png", ASSETS / "npcs" / f"{nid}.png", check_sheet, ok_chars, nid)

    if write:
        data = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
        data["portraits"] = ok_portraits
        data["chars"] = ok_chars
        data.setdefault("objs", [])
        MANIFEST.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"목록 갱신: {MANIFEST.relative_to(ROOT)} — portraits={ok_portraits} chars={ok_chars}")
    else:
        print(f"통과 {len(ok_portraits) + len(ok_chars)} · 규격 틀림 {bad} · 없음 {missing}"
              + ("  (통과한 파일을 게임에 쓰려면 --write)" if ok_portraits or ok_chars else ""))
    return 1 if bad or (strict and missing) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
