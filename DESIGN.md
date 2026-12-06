# Scrave 디자인 기준

> 2026-10-29 사용자 확정이며, 2026-12-05에 받침 · 선 색과 포인트색, 스티커 범위, 문구 톤을 고쳤습니다(`docs/designs/2026-12-05_archive-magazine.md`). 아래 현행 기준이 이전 다크·크림·코럴 제안을 대체합니다.

## 이름과 분위기

제품 이름은 Scrave이며 `my craves`는 보관함 챕터 이름입니다. 흰 바탕, 채도를 낮춘 슬레이트 블루, 사진 중심의 정렬된 카드와 가늘고 선명한 손그림을 사용합니다. 캡처 원본을 장식 이미지로 대체하지 않습니다.

## 색과 글꼴

| 역할 | 값 |
|---|---|
| 바탕·패널 | #FFFFFF |
| 사진 받침·입력 받침 | #FAF7F2 |
| 기본선·강조선 | #E8E2D8 / #D6CDBF |
| 본문·보조·메타 | #24354A / #53667D / #607187 |
| 브랜드·주요 버튼 | #526985 |
| 누름·호버 | #405671 |
| 장소·정보·분석 | #26715B / #1D63A6 / #68538C |
| 포인트·옅은 면·면 테두리·면 위 글자 | #F8B068 / #FDF0E0 / #F3D9B8 / #8A5A1C |

SUIT Regular·Medium·SemiBold를 웹과 네이티브 앱에 함께 포함하고 OFL 라이선스를 동봉합니다. 한글과 영문 화면 문구에 같은 글꼴을 사용합니다. 날짜·주소·추출 코드에는 기존 JetBrains Mono 또는 SpaceMono를 유지합니다. 제목은 28px, 본문은 15px, 카드 제목은 웹 15px·모바일 14px, 메타는 11~13px를 기준으로 하며 사용자 글자 확대를 막지 않습니다.

## 배치와 상호작용

- 보관함 카드는 모바일 2열, 웹 1100px부터 3열·1500px부터 4열로 배치합니다. 최대 본문 폭은 1280px이며 카드 시작점과 두 줄 제목 영역을 맞춥니다.
- 사진은 `contain`으로 전체를 보존하고 카드 상세를 펼치면 전체 열을 사용합니다. 원본 확대·분류·출처·지도·가이드·저장 동작을 유지합니다.
- 분류별 작은 도형은 공통 `ARCHIVE_APPEARANCE`를 재사용합니다. 상태나 분류를 색만으로 전달하지 않습니다.
- 손그림은 보관함 헤더·캡처 추가·빈 화면·출처 안내에 사용하고 조작 버튼의 기본 아이콘은 유지합니다. 화이트 배경용 원본 시트와 개별 자산을 함께 보존합니다.
- 다이어리 스티커는 투명 배경 PNG 100개와 전체 ZIP으로 제공하며 별도 스티커북에서 확인합니다.
- 키보드 초점 표시, 44px 이상의 주요 터치 영역, 동작 줄이기, 200% 글자 확대와 모바일 가로 넘침을 확인합니다.

## 이전 기준 기록

아래는 이전 제안을 보존한 기록이며 현재 색·글꼴·배치 구현 기준으로 사용하지 않습니다.

# Design System — Scrave

## Product Context
- **What this is:** 스크린샷을 AI로 분석하여 장소/텍스트를 자동 분류하고 저장하는 개인 아카이브 앱
- **Who it's for:** 한국 사용자. SNS(Instagram, Threads, Naver 등)에서 맛집, 카페, 여행지, 텍스트 정보를 저장하는 사람들
- **Space/industry:** 북마크/큐레이션 + 여행 장소 저장 + AI 콘텐츠 분석
- **Project type:** Web app (Next.js) + Mobile app (Expo React Native)

## Aesthetic Direction
- **Direction:** Curated Archive
- **Decoration level:** Intentional — 미세한 글로우, 반투명 배지, 의미 있는 색상 구분
- **Mood:** 어둠 속에서 따뜻한 빛이 비치는 개인 아카이브. 미니멀하지만 따뜻하고, 도구이면서 동시에 컬렉션. "내 취향의 아카이브를 열어보는" 느낌
- **Reference sites:** Wanderlog (장소별 색상 코딩), Raindrop.io (시각적 북마크 그리드), How We Feel (다크 테마 무드)

## Typography
- **Display/Hero:** Pretendard ExtraBold 800 — 한글 최적화 고딕. 넓은 weight range로 계층 표현
- **Body:** Pretendard Regular 400 / Medium 500 — 가독성 최적화, 본문/요약/설명
- **UI/Labels:** Space Grotesk Medium 500 — 영문 카테고리, 소스 라벨, 메타데이터. 기하학적이면서 따뜻한 인상
- **Data/Tables:** JetBrains Mono Regular 400 — AI가 추출한 링크, 주소, 날짜. "기계가 읽은 정보"를 시각적으로 구분
- **Code:** JetBrains Mono
- **Loading:**
  - Pretendard: `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css`
  - JetBrains Mono + Space Grotesk: Google Fonts
- **Scale:**
  - xs: 11px — 메타데이터, 보조 정보
  - sm: 13px — 태그, 라벨, 부가 텍스트
  - base: 15px — 본문
  - lg: 17px — 카드 제목
  - xl: 20px — 섹션 제목
  - 2xl: 28px — 페이지 제목
  - 3xl: 48px — 히어로

## Color
- **Approach:** Balanced — Primary + 카테고리별 accent + semantic
- **Primary:** `#F4845F` (Warm Coral) — CTA, 저장 확인, 핵심 인터랙션. 따뜻한 빛 느낌
- **Primary Light:** `#F69E80` — hover 상태
- **Primary Surface:** `rgba(244, 132, 95, 0.10)` — 배경 틴트
- **Primary Border:** `rgba(244, 132, 95, 0.25)` — 테두리
- **Place Accent:** `#34D399` (Mint) — 장소 카테고리, 지도 핀, 장소 카드
- **Place Surface:** `rgba(52, 211, 153, 0.08)`
- **Place Border:** `rgba(52, 211, 153, 0.20)`
- **Text Accent:** `#7DD3FC` (Sky) — 텍스트 카테고리, 링크, URL
- **Text Surface:** `rgba(125, 211, 252, 0.08)`
- **Text Border:** `rgba(125, 211, 252, 0.20)`
- **AI Accent:** `#A78BFA` (Purple) — AI 분석 결과 표시, 인텔리전스 마커
- **AI Surface:** `rgba(167, 139, 250, 0.08)`
- **Backgrounds:**
  - Background: `#050508` — 미세한 남색 색조. OLED 전력 절약 + 깊이감
  - Surface: `#0D0D12` — 카드, 시트 배경
  - Surface Elevated: `#14141B` — 모달, 플로팅 요소
  - Border: `#1E1E28` — 구분선, 카드 테두리
  - Border Light: `#2A2A35` — hover 테두리
- **Text Colors:**
  - Primary: `#E8D5B7` — 따뜻한 화이트. 아카이브 무드
  - Secondary: `#9B9B9B` — 보조 텍스트
  - Tertiary: `#5A5A65` — 비활성, placeholder
- **Semantic:**
  - Success: `#34D399`
  - Warning: `#FBBF24`
  - Error: `#F87171`
  - Info: `#7DD3FC`
- **Dark mode:** Primary theme. Light mode는 추후 지원 예정

## Spacing
- **Base unit:** 4px
- **Density:** Comfortable
- **Scale:** 2xs(2px) xs(4px) sm(8px) md(16px) lg(24px) xl(32px) 2xl(48px) 3xl(64px)
- **Card padding:** 16px
- **Card gap:** 16px
- **Section gap:** 24px

## Layout
- **Approach:** Grid-disciplined
- **Grid:** 1열(mobile ~375px) / 2열(tablet ~768px) / 3열(desktop ~1024px+)
- **Max content width:** 1280px
- **Sidebar:** 240px 고정 (데스크탑), 하단 탭바 (모바일)
- **Border radius:**
  - sm: 8px — 태그, 배지, 작은 요소
  - md: 12px — 버튼, 인풋, 내부 카드
  - lg: 16px — 모달, 패널
  - xl: 24px — 캡처 카드, 메인 컨테이너
  - full: 9999px — 원형 배지, 필터 칩

## Motion
- **Approach:** Intentional — 의미 있는 전환만. 장식적 애니메이션 없음
- **Easing:** enter(ease-out) exit(ease-in) move(ease-in-out)
- **Duration:** micro(100ms) short(200ms) medium(350ms) long(500ms)
- **Patterns:**
  - 카드 hover: scale(1.01) + border-color 변경, 200ms
  - 모달 등장: fade + slide-up, 350ms ease-out
  - AI 분석 중: pulse 애니메이션 (opacity 0.5~1.0)
  - 페이지 전환: fade, 200ms
  - 바텀시트: slide-up, 350ms ease-out

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-03-27 | Initial design system created | /design-consultation based on competitive research (Wanderlog, Raindrop.io) + Claude subagent "Digital Darkroom" proposal |
| 2026-03-27 | Primary: Warm Coral (#F4845F) over Amber (#FFB800) | 앰버는 "경고"와 연상. Warm Coral은 place/text/ai accent 모두와 충돌 없이 독립적. 따뜻한 아카이브 무드 |
| 2026-03-27 | AI Accent (#A78BFA) 신규 추가 | AI가 분석한 정보를 시각적으로 구분. 서브에이전트 제안 채택 |
| 2026-03-27 | Text primary: 따뜻한 화이트(#E8D5B7) | 순백(#FFFFFF) 대비 눈 피로 감소 + 아카이브 무드 강화 |
| 2026-03-27 | Background: #050508 (미세 남색) | 순수 검정(#000000) 대비 깊이감. OLED 이점 유지 |
| 2026-03-27 | Typography: Pretendard + JetBrains Mono + Space Grotesk | 한글 최적화 + AI 데이터 시각 구분 + 영문 라벨 차별화 |

## 2026-10-28 — 밝은 에디토리얼 앱 미리보기

사용자가 밝은 에디토리얼과 이미지 중심 구성을 실제 앱에 적용하도록 승인했습니다. 이번 웹 미리보기에는 이 절을 기존 다크 테마보다 우선합니다. 모바일 네이티브 테마는 별도 검증 전까지 기존 기준을 유지합니다.

- 바탕 #F3EFE6, 사진 받침 #EAE4D7, 본문 #161513, 보조 #6B675E, 구분선 #DDD7CC를 사용합니다.
- 기존 글꼴을 유지하며 홈 제목 28px(모바일 너비 24px), 카드 제목 18px, 상단 라벨 11px를 사용합니다.
- 사진 모서리 14px, 카드 테두리와 그림자는 없애고 원본 전체가 보이도록 contain을 사용합니다. 사진 높이는 데스크톱 340px, 모바일 360px, 펼친 원본 560px입니다.
- 읽는 강조색은 코럴 #A83F20, 장소 #26715B, 정보 #1D63A6, 분석 #68538C를 사용합니다.
- 업로드·검색·분류·출처 기능과 실제 저장 데이터를 유지합니다. 다른 세션의 calm-shapes 문서는 검토 자료로 보존합니다.

## 2026-10-28 — Claude A안 적용 기준

앞선 웹 미리보기를 대체하며 웹과 모바일 모두 밝은 테마로 통일합니다. 제목은 `my craves` 21px·700이며 부제는 `scrap, save your crave`입니다. 사진 중심 2열, 14px 모서리, 카드 테두리 없음, 분류별 12px 도형을 사용합니다. 사진은 원본 전체를 보존합니다. 분류 색·도형은 공통 ARCHIVE_APPEARANCE를 사용합니다. 원색은 작은 도형에만 쓰며 본문·버튼은 대비를 확보한 기존 읽기 색상을 유지합니다.
