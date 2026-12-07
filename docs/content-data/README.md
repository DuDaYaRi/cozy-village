# content-data — 2단계 데이터 초안

《포근한 마을》 2단계 콘텐츠를 바로 구현할 수 있게 정리한 JSON 초안입니다.
설명 문서는 상위 폴더의 [`../healing-references.md`](../healing-references.md)입니다.

## 파일

| 파일 | 내용 | 주요 사용처 |
| --- | --- | --- |
| `time-config.json` | 하루 06:00~02:00, 0.8초/게임분(16분), 시간대 6구간, 마감·리셋 순서, 2인 동기화 | Durable Object 시계, 클라이언트 조명 |
| `residents.json` | 주민 6명의 성격·생일·선물 취향·시간대 일과·1~5단계 대사·하트 장면 | 대화, 선물, 호감도, 주민 이동 |
| `items.json` | 채집 18·물고기 12·작물 8·요리 10·가구 32, 상점 진열 규칙, 도감 그룹 | 인벤토리, 상점, 도감 |
| `calendar.json` | 28일×4계절, 요일, 계절별 날씨 확률, 축제 9개+장날+생일, 주간 리듬 | 날짜, 날씨, 축제 |
| `daily-tasks.json` | 일일 18종·주간 6종·공동 6종, 보상·이월·연속 규칙 | 광장 게시판 |

## id 규칙

| 접두사 | 뜻 | 예 |
| --- | --- | --- |
| `i-` | 채집·재료 | `i-flower`, `i-petal` |
| `fish-` | 물고기 | `fish-carp` |
| `c-` | 작물 | `c-turnip` |
| `d-` | 요리 | `d-herbtea` |
| `f-` | 가구 | `f-bed` |
| `ev-` | 축제 | `ev-harvest-market` |
| `task-` | 일일 과제 | `task-collect-flowers` |

## 구현 순서

1. `time-config.json` → `src/game.js`의 `publicConfig()`에 넣고, `VillageHub`(DO)에 `day`, `minute`, `lastTick` 추가.
2. `items.json`의 `collect`·`furniture`를 기존 `COLLECT`·`FURNITURE`에 병합. 기존 12종 가격·크기는 그대로 유지.
3. `residents.json`의 `giftTaste`를 기존 `likes`/`dislikes` 대신 사용. `heart.giftPoints`로 `worker.js`의 `gift` 분기 수정.
4. `calendar.json`의 `events`·`weather`를 아침 리셋 함수 하나로 읽기.
5. `daily-tasks.json`은 D1에 `daily_tasks(village, date, task_id, progress, done)` 테이블을 추가한 뒤 게시판 UI.

## 검증

- 5개 파일 모두 `json.load` 통과.
- 주민 선물 취향·하트 보상, 달력 계절 콘텐츠·축제 보상, 과제 보상·대상의 id가 `items.json`에 모두 존재(참조 오류 0).
- 생일 목록과 `residents.json`의 생일 일치.
- 좌표는 제안값이므로 실제 배치 전에 `blockedVillage()` 충돌 검사를 거칠 것.

## 저작권

모든 이름·대사·설정은 《포근한 마을》을 위해 새로 쓴 것입니다. 참고 게임(동물의 숲, 스타듀 밸리)의 대사·아이템명·설정·이미지를 옮기지 않았습니다.
