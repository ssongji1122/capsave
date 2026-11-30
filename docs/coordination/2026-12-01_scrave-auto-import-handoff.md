# Scrave 자동 가져오기 작업판 (2026-12-01)

## 목표

대표가 직접 일주일 쓸 수 있는 모바일 판: 스크린샷 자동 가져오기 + 카드 다음 행동. 그 뒤 2주 시험으로 계속 개발 여부를 정합니다. 설계: `docs/designs/scrave-intent-auto-import-trial.md`.

## 끝낸 것

- office-hours 설계 문서 승인(독립 검토 3회, 막는 지적 0건).
- PR #44 (`feat/screenshot-auto-import`): 자동 가져오기(`expo-media-library`, 14일·하루 30장·3회 실패·저장 한도 정지)와 네이버·구글 검색 행동. jest 104 · shared vitest 264 · tsc 3곳 통과(커밋 ff889c6).
- 분석용 임시 압축 파일 삭제(`apps/mobile/services/analyzers/server-analyzer.ts`, 미커밋).
- 대표 결정: 자동 가져온 이미지는 서버에 저장하지 않고 분석 결과만 저장. 사진 ID 표시 `scrave-local-asset://`로 폰 원본을 보여 줍니다. Codex 작업 지시는 worktree의 `.codex-brief.md`(git 제외).
- 디자인 기준: Scrave 슬레이트 유지, 전역 예외 등록(dotfiles PR #252).
- 레퍼런스 보드: `Workspace/scrave/_dogfood/2026-12-01_scrave_auto-import-refs/2026-12-01_scrave_auto-import-board_v1.html`(A1~A3 상태 안내, B1~B3 다음 행동, 추천 A1·B1), 근거 `refs.md`.

## 남은 일

1. Codex 「이미지 저장 안 함」 결과 감사(jest·vitest·web vitest·tsc 재실행) 후 커밋·푸시.
2. 대표가 보드에서 A·B안 선택 → 적용.
3. iPhone 설치: 케이블 연결·신뢰 → Xcode에 Apple ID 로그인(대표) → 개발자 모드 → `apps/mobile/ios`에서 `pod install` → Release 빌드 설치.
4. 실기기 확인 뒤 PR #44 머지 판단.
5. DECISIONS.md에 「자동 가져온 이미지 미저장」 결정 기록.

## 주의

- 저장소는 공개입니다. `.env`는 git에 없습니다(`apps/mobile/ios/.xcode.env`는 Node 경로 설정).
- 무료 저장 한도 100개에 자동 가져오기가 빨리 닿을 수 있습니다.
- 캐치(Catchy)가 같은 컨셉(네이버·구글 더 알아보기, 남은 수 표시)으로 이미 있습니다.
