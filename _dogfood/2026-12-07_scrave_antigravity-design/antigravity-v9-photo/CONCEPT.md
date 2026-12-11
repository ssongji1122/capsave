# Scrave 9차 디자인 컨셉: 레퍼런스 실측 포스터 아카이브

작성일: 2026-12-07  
대상: Scrave (보관함 워드마크 `my craves` · AI 캡처 오거나이저)  
기준: `11_v9-brief.md` · `01_design-brief.md` · `02_screen-inventory.md` · `ref-v8/`

---

## 1. 컨셉과 은유: 실측 세로 포스터 아카이브

Scrave의 출발점은 사진첩에 묻혀 다시 찾지 못하는 「미뤄 둔 캡처」입니다. 9차 시안은 캡처 한 장을 작은 요약 타일이 아니라 **전시 포스터 한 장(`1 : 2.58`)**으로 대우합니다.

- **첫 화면의 집중**: 검색, 분류, 일정 띠, 확인 필요 큐를 52px 상단 글자 링크로 접어, 앱을 열자마자 캡처 사진과 남긴 이유만 고요하게 보입니다.
- **즉시 실행은 상세에서**: 포스터 카드에는 딱 4가지(워드마크, 사진, 제목+번호, 두 문단 본문+바닥줄)만 두고, 전화·일정 추가·지도·후기 검증·원본 확대·메모 편집은 상세 화면에서 같은 카드 색 바탕 위로 이어집니다.
- **사진이 없는 캡처의 일관성**: 항공권·비교 글처럼 사진이 없는 캡처는 앱 화면 틀을 그리지 않고 카드 바탕보다 한 단계 진한 같은 계열 색면에 핵심 글자(`ICN → FUK`, `AI · 06`)를 가는 세리프 300으로 크게 올립니다.

---

## 2. 레퍼런스 실측값 표 (`1199×799` 기준 · 모바일 `390×1004` · 배율 `2.4375`)

### 2-1. 카드 비율과 세로 배치

| 요소 | 레퍼런스(카드 단위) | 모바일 실측값 (`390px`) | 데스크톱 5열 (`248px`) | CSS 토큰 (`palette.css`) |
|---|---|---|---|---|
| 카드 비율 | `160 : 412` (`1 : 2.58`) | `390 × 1004px` | `248 × 639px` (5장 가로) | `--card-ratio: 160 / 412` |
| 카드 바깥 바탕 | 어두운 무대 | `#141414` | `#141414` | `--stage-bg` |
| 카드 사이 간격 | 카드 폭의 12% | 세로 `22px` | 가로 `30px` (12.1%) | `--card-stack-gap` / `--desk-card-gap` |
| 좌우 여백 | `9` | `22px` | `14px` | `--pad-x: 22px` |
| 위 여백 → 워드마크 | `10` | `24px` | `16px` | `--card-pad-top: 24px` |
| 워드마크 (`my craves`) | 높이 `18` | `44px` (세리프 `300`) | `28px` (세리프 `300`) | `--type-wordmark: 44px` |
| 워드마크 → 사진 | `8` | `20px` | `12px` | `--card-gap-wordmark: 20px` |
| 사진 칸 | `141 × 194` (폭 88%, 비율 `0.727`) | `346 × 476px` | `220 × 302px` | `--photo-ratio: 141 / 194` |
| 사진 → 제목줄 | `6` | `15px` | `10px` | `--card-gap-title: 15px` |
| 제목줄 `(제목)  번호` | 높이 `6~7` | `24px` (세리프 `300`, 1줄 말줄임) | `16px` (세리프 `300`, 1줄 말줄임) | `--type-title: 24px` |
| 제목줄 → 본문 | `51` | `124px` | `64px` | `--card-gap-body: 124px` |
| 본문 묶음 폭 | `121` (`76%`) | `295px` | `78%` | `--card-body-w: 295px` |
| 본문 | 8줄, 두 문단 | `12px` · 줄 간격 `1.5` · 문단 사이 `1.5em` | `12px` · 줄 간격 `1.45` | `--type-body: 12px` |
| 본문 → 바닥줄 | 약 `59` | 남는 공간으로 밀어 냄 (`margin-top: auto`) | 남는 공간으로 밀어 냄 | `margin-top: auto` |
| 바닥줄 | 높이 `4` | `12px` 대문자 · 자간 `0.06em` | `12px` 대문자 · 자간 `0.06em` | `--type-footer: 12px` |
| 바닥 여백 | `14` | `34px` | `22px` | `--card-pad-bottom: 34px` |

### 2-2. 글자 4단계와 굵기 규칙

| 단계 | 쓰임 | 글꼴 | 굵기 | 크기 |
|---|---|---|---|---|
| 1 | 워드마크 (`my craves`), 사진 없는 플레이트 큰 글자 | `Cormorant Garamond` (라틴) + `Noto Serif KR` (한글) | `300` | `44px` |
| 2 | 카드 제목줄, 번호, 전 화면 섹션 제목 | `Cormorant Garamond` + `Noto Serif KR` | `300` | `24px` |
| 3 | 카드 두 문단 본문, 상세 본문, 입력·버튼 | `Pretendard` | `300~400` | `12px` |
| 4 | 카드 바닥줄, 머리말·하단 링크, 메타 | `Pretendard` (대문자, 자간 `0.06em`) | `400` | `12px` |

- 굵기 `500` 이상(`600`, `700` 포함)은 전역 리셋(`h1..h6, strong, b, th { font-weight: inherit; }`)으로 차단했습니다.

### 2-3. 실측 5색 팔레트와 본문 대비 (`palette.css`)

| 카드 | 바탕 | 워드마크·제목 글자색 (`44px`/`24px`) | 본문·바닥줄 글자색 (`12px`) | 본문 대비 |
|---|---|---|---|---|
| 하늘 (`field-sky`) | `#D2E4E8` | `#53666A` | `#53666A` | `4.6 : 1` |
| 코발트 (`field-cobalt`) | `#0273C3` | `#9DE5FF` | `#FFFFFF` | `4.95 : 1` |
| 차콜 (`field-charcoal`) | `#2F3237` | `#C3D0D9` | `#8E9DA5` | `4.6 : 1` |
| 버터 (`field-butter`) | `#EED38F` | `#7E6427` | `#6E5822` | `4.66 : 1` |
| 숲 (`field-forest`) | `#2A4E37` | `#97C9AE` | `#97C9AE` | `5.03 : 1` |

- 카드와 전 화면 안에는 같은 계열 색만 사용합니다(코발트 카드의 흰 본문 `#FFFFFF` 예외). 검정, 흰 상자, 빨강 등 이질적인 색을 카드 안에 넣지 않습니다.
- `12px` 본문·버튼·입력은 모든 화면에서 항상 `--f-body`를 사용해 `4.6 : 1` 이상 대비를 유지하고, `--f-title`은 `44px`·`24px` 큰 글자에만 씁니다.

---

## 3. 8차 시안(`ref-v8`) 대비 9차 시안(`antigravity-v9`) 변경 표

| 항목 | 8차 시안 (`ref-v8`) | 9차 시안 (`antigravity-v9`) |
|---|---|---|
| **사진 표현** | 흰 바탕의 휴대폰 앱 캡처 틀(`sample-captures.css`: 인스타 상단바, 좋아요 줄, 탑승권 상자)을 카드 안에 그림 | 앱 틀 전면 제거. 사진 캡처는 `url(../photos/<이름>.jpg), <토큰 그라디언트>` 2겹으로 사진만 가득 채움. 사진 없는 캡처(항공권, AI 툴 글)는 진한 같은 계열 색면 위 `44px` 세리프 300 큰 글자(`ICN → FUK`, `AI · 06`) |
| **카드 구성 요소** | 카드 1장에 분류 도형, 날짜, 앱 틀, 좋아요, 제목, 번호, 요약, 구분선, 상세 링크 등 8개 이상 요소 배치 | 카드당 **정확히 4가지**(워드마크 `my craves`, 사진 1장, `(제목)  번호` 1줄 말줄임, 두 문단 본문 + 바닥줄)만 유지. 도형·좋아요·구분선·버튼 전부 제거 |
| **글자 굵기·위계** | 굵은 검정(`#191B1E`, `500~600`) 한글 산세리프 위주, `12~32px` 혼재 | 라틴 `Cormorant Garamond 300` + 한글 `Noto Serif KR 300`, 본문 `Pretendard 300~400`. 위계 `44 / 24 / 12 / 12` 4단계 고정, `500` 이상 굵기 0건 |
| **보관함 배치** | 모바일 기본 2열 그리드(높이 비고정), 데스크톱 흰 바탕 3열 + 우측 고정 패널 | 모바일 기본 `390×1004` 세로 포스터 목록(`22px` 간격) + 2열 모아보기 전환(`1:2.58`, 4요소 유지). 데스크톱 `#141414` 바탕 위 5열 가로 포스터(간격 `12%`) + 클릭 시 슬라이드 상세 |
| **카드 위 도구 영역** | 머리말 + 검색줄 + 일정 띠 + 분류 탭 + 보기/정리 도구 줄이 카드 위에 5단으로 쌓임 | 검색, 분류, 모아보기, 일정·확인, 추가를 `52px`(`<= 56px`) 상단 글자 링크 머리말로 접음. 누르면 모든 도구와 기능이 펼쳐짐 |
| **나머지 8개 화면 바탕·색** | 흰 바탕(`#FFFFFF`) + 검정 글자(`#191B1E`) + 빨강 경고(`#B4321E`) 혼용 | 모든 화면 바탕을 카드 5색 중 하나로 통일하고(`상세` 캡처별, `추가` 버터→차콜→하늘→숲, `지도` 하늘, `가이드` 버터→숲→하늘, `빈 화면` 5색, `검색` 차콜, `모아보기` 숲, `설정` 하늘), 같은 계열 글자색·`22px` 여백·4단계 글자 통일 |
| **8차 잔여 결함 수정** | 캡처 추가 3단계 썸네일 묶음에서 「사진 01·02」 글자가 테두리에 밀착 | `.thumb-label`에 `padding: 8px 10px` 적용해 사방 8px 이상 여백 확보 |

---

## 4. 기존 기능 → 9차 화면 대응표 (`02_screen-inventory.md` 전수 유지)

| 기존 기능 | 9차 시안 위치 |
|---|---|
| 보관함 목록, 달별·전체 개수, 모아보기(2열) 전환 | `screens/01-vault-mobile.html` (기본 세로 포스터 + 상단 `모아보기` 전환), `screens/01-vault-desktop.html` (5열 포스터) |
| 검색, 분류 4종(물건·갈 곳·궁금한 정보·여행), 다시 꺼내 보기 렌즈, 정렬(최근·일정·연관) | `01-vault-mobile.html` / `01-vault-desktop.html` 상단 `52px` 머리말의 `검색`·`분류` 접이식 서랍 + `screens/07-search-results.html` |
| 곧 필요한 일정 띠(`D-02`), 확인 필요 큐(장소/텍스트 변경·삭제), 스크린샷 자동 가져오기(일시정지·실패 재시도·Gemini 고지) | `01-vault-mobile.html` 상단 `일정·확인` 접이식 서랍 |
| 원본 전체 확대(무잘림), 내 캡처↔게시물 원본 전환, 바로 할 수 있는 일(전화·일정·복사·완료), 지도·리뷰, 협찬·AI음성 제외 후기·영상, 남긴 이유·다시 볼 때·메모·묶음 고정, 본문 전문·관련 검색, 출처 후보, 스티커 꾸미기, 공유·메모 저장·삭제 | `screens/02-capture-detail.html` (3종 캡처 전환으로 전 기능 확인 가능) |
| 사진 고르기(최대 10장), 링크로 저장, JSON 가져오기, 자동 가져오기, AI 분석 중(취소), 여러 장 합침/분리 결과(썸네일), 저장 완료 | `screens/03-add-and-analyze.html` (4단계 탭 전환) |
| 저장 장소 핀(5곳), 지도에서 검색, 지도 전환(기본/네이버/구글), 장소 팝업, 가는 길 경유 추천(`+07분`) | `screens/04-map-and-place.html` |
| 동선 가이드 초안(순서 변경·빼기·시간/확인 입력·후기 붙이기·위치 미확인 안내·저장·링크 공유), 공개 공유 가이드(요약 3칸·번호 핀 지도·확인 자료·추천과 사실 분리), 내 가이드 목록(`02/20`) | `screens/05-guide-draft-and-share.html` (3탭 전환) |
| 빈 보관함 첫 실행(분류별 5종 문구), 비로그인 체험 안내(`10/10회`) | `screens/06-empty-state.html` |
| 검색 결과(일치 항목 근거 + 발췌 + 0건 안내) | `screens/07-search-results.html` |
| 장소·텍스트 모아보기, 가이드 만들기(2~10장 선택·일정 길이 선택) | `screens/08-places-collection.html` |
| 기본 내비게이션 앱, 무료 한도 현황(`08/100장`, `02/20개`, `03/10회`), 로그인(Google·카카오)·로컬 이전·로그아웃, JSON 가져오기, 스티커북(100종·PNG 내려받기), 오류·404 복구 안내 | `screens/09-settings-and-account.html` |

## 10차 변경 표

| 항목 | 파일:줄 | 변경 내용 |
|---|---|---|
| 홈 정렬과 렌즈 | [screens/01-vault-mobile.html:560](screens/01-vault-mobile.html#L560) · [screens/01-vault-mobile.html:917](screens/01-vault-mobile.html#L917) | 검색줄의 정렬 버튼으로 최근순·일정순·연관순, 렌즈와 한 장 보기를 선택합니다. |
| 가까운 일정 | [screens/prototype.js:2](screens/prototype.js#L2) · [screens/01-vault-mobile.html:925](screens/01-vault-mobile.html#L925) | 예시 캡처의 기준일인 2026년 12월 7일과 일정 날짜의 차이를 계산합니다. 가장 가까운 항공권 띠에서 해당 상세를 엽니다. |
| 상세 검색 | [screens/01-vault-mobile.html:541](screens/01-vault-mobile.html#L541) | 홈 검색줄에서 상세 검색으로 이동합니다. |
| 동선 가이드 | [screens/01-vault-mobile.html:554](screens/01-vault-mobile.html#L554) · [screens/04-map-and-place.html:100](screens/04-map-and-place.html#L100) | 홈 분류 줄과 지도 머리에서 같은 장소 선택 화면으로 이동합니다. |
| 확인 목록 | [screens/01-vault-mobile.html:547](screens/01-vault-mobile.html#L547) · [screens/01-vault-mobile.html:934](screens/01-vault-mobile.html#L934) | 일정 바로 아래에 미확인 건수를 표시합니다. 두 항목을 모두 확인하면 줄이 사라집니다. |
| 전화·일정·주소·링크와 보조 복사 | [screens/02-capture-detail.html:759](screens/02-capture-detail.html#L759) · [screens/02-capture-detail.html:746](screens/02-capture-detail.html#L746) | 전화번호는 전화 링크, 날짜는 달력 파일, 주소는 지도 앱 선택, 원본 링크는 새 창으로 연결합니다. 값 복사는 행 오른쪽에 둡니다. |
| 예약번호와 아래 여백 | [screens/02-capture-detail.html:834](screens/02-capture-detail.html#L834) · [screens/02-capture-detail.html:520](screens/02-capture-detail.html#L520) | 제목과 사진 사이에서 예약번호를 확인합니다. 상세 본문에 하단 메뉴와 기기 안전 영역만큼 여백을 둡니다. |
| 공유와 클립보드 | [screens/prototype.js:22](screens/prototype.js#L22) · [screens/02-capture-detail.html:924](screens/02-capture-detail.html#L924) · [screens/05-guide-draft-and-share.html:371](screens/05-guide-draft-and-share.html#L371) · [screens/16-shared-guide.html:39](screens/16-shared-guide.html#L39) | 캡처 요약 또는 공유 가이드 주소를 클립보드에 기록하고 결과에 따라 안내합니다. |
| 붙여넣기와 분류 | [screens/11-link-save.html:110](screens/11-link-save.html#L110) · [screens/11-link-save.html:86](screens/11-link-save.html#L86) | 클립보드의 주소를 읽습니다. 권한이 없으면 입력값을 보존하고 입력칸으로 초점을 옮깁니다. 결과 화면에서 동작하지 않던 분류 변경 버튼을 뺐습니다. |
| 분석 진행과 모델 표기 | [screens/03-add-and-analyze.html:442](screens/03-add-and-analyze.html#L442) · [screens/uploads.js:104](screens/uploads.js#L104) · [palette.css:481](palette.css#L481) · [screens/06-empty-state.html:322](screens/06-empty-state.html#L322) | 고정 72%와 타이머 기반 백분율을 없앴습니다. 사진을 읽는 동안 움직이는 막대와 읽는 중 상태를 표시하고 모델 표기를 AI로 통일했습니다. |
| 보관 장수와 저장 | [screens/prototype.js:4](screens/prototype.js#L4) · [screens/uploads.js:9](screens/uploads.js#L9) · [screens/03-add-and-analyze.html:562](screens/03-add-and-analyze.html#L562) · [screens/13-import-captures.html:104](screens/13-import-captures.html#L104) · [screens/09-settings-and-account.html:338](screens/09-settings-and-account.html#L338) · [screens/10-landing-and-login.html:52](screens/10-landing-and-login.html#L52) · [screens/14-guest-to-account.html:42](screens/14-guest-to-account.html#L42) | 시작 장수 8에 기기 저장 목록을 더합니다. 결과 저장과 예시 가져오기는 각각 두 개와 네 개를 추가합니다. 홈·설정·랜딩·로그인·계정 이동·가져오기가 같은 수를 읽습니다. |
| 공유 가이드 요약 | [screens/16-shared-guide.html:51](screens/16-shared-guide.html#L51) | 장소 수와 마지막 확인 날짜를 작은 글씨로 표시하고 근거가 없는 자료 건수를 뺐습니다. |
| 약도와 임시 표기 | [screens/04-map-and-place.html:99](screens/04-map-and-place.html#L99) · [screens/05-guide-draft-and-share.html:394](screens/05-guide-draft-and-share.html#L394) · [screens/16-shared-guide.html:53](screens/16-shared-guide.html#L53) · [screens/11-link-save.html:42](screens/11-link-save.html#L42) · [screens/13-import-captures.html:42](screens/13-import-captures.html#L42) · [screens/17-not-found-and-error.html:41](screens/17-not-found-and-error.html#L41) | 직접 그린 지도와 지명을 한글로 표시합니다. 가이드의 영문 부제와 임시 계정명을 빼고 안내 판을 한국어로 바꿨습니다. |
| 분석 실패 복구 | [screens/uploads.js:109](screens/uploads.js#L109) · [screens/01-vault-mobile.html:746](screens/01-vault-mobile.html#L746) · [screens/02-capture-detail.html:809](screens/02-capture-detail.html#L809) | 타일과 상세에서 같은 사진을 다시 분석할 수 있습니다. 인증이 필요한 응답에는 로그인 링크를 표시합니다. |
| 누름과 마우스 반응 | [palette.css:458](palette.css#L458) · [palette.css:473](palette.css#L473) · [screens/desktop.css:49](screens/desktop.css#L49) · [index.html:81](index.html#L81) | 누름은 160ms 동안 0.97배로 줄어듭니다. 마우스 올림 효과는 정밀 포인터 환경에서만 적용합니다. |
| 캡처 추가 창 | [screens/dock.css:61](screens/dock.css#L61) · [screens/dock.js:86](screens/dock.js#L86) · [screens/dock.js:125](screens/dock.js#L125) | 옅은 배경 막 위에서 창이 8px 올라옵니다. 열기는 180ms, 닫기는 140ms입니다. 첫 입력에 초점을 두고 Tab을 순환하며 Esc로 닫으면 호출한 요소로 돌아갑니다. |
| 알림과 사진 확대 | [palette.css:485](palette.css#L485) · [screens/02-capture-detail.html:899](screens/02-capture-detail.html#L899) | 알림이 8px 이동하며 160ms 동안 나타나고 120ms 동안 사라집니다. 확대 사진은 Esc로 닫고 원래 사진 버튼으로 초점을 돌립니다. |
| 동작 줄이기 | [palette.css:443](palette.css#L443) · [screens/03-add-and-analyze.html:254](screens/03-add-and-analyze.html#L254) · [screens/shell.css:320](screens/shell.css#L320) | 동작 줄이기 설정은 스캔·흔들림·읽는 중 막대를 비롯한 반복 애니메이션을 멈춥니다. |
| 대비와 초점 표시 | [palette.css:475](palette.css#L475) · [screens/03-add-and-analyze.html:226](screens/03-add-and-analyze.html#L226) · [screens/07-search-results.html:117](screens/07-search-results.html#L117) · [screens/07-search-results.html:60](screens/07-search-results.html#L60) | 항공권 판 글자를 어둡게 하고 두 입력 안내의 불투명도를 1로 설정했습니다. 검색 입력에 2px 키보드 초점선을 표시합니다. |
| 글자 크기와 굵기 | [palette.css:53](palette.css#L53) · [palette.css:60](palette.css#L60) · [screens/04-map-and-place.html:49](screens/04-map-and-place.html#L49) | 본문은 14px 이상, 작은 글자는 굵기 400을 사용합니다. 지도 지명과 핀 번호는 12px 이상입니다. |
| 44px 누름 영역 | [palette.css:467](palette.css#L467) · [screens/dock.css:99](screens/dock.css#L99) · [screens/01-vault-desktop.html:387](screens/01-vault-desktop.html#L387) · [index.html:261](index.html#L261) | 하단 추가 버튼, 데스크톱 상단 메뉴, 인덱스의 화면 링크에서도 가로·세로 44px 이상을 확보했습니다. |
| 탭과 칩 | [screens/prototype.js:30](screens/prototype.js#L30) · [screens/08-places-collection.html:328](screens/08-places-collection.html#L328) · [screens/07-search-results.html:297](screens/07-search-results.html#L297) | 탭 선택과 토글 상태를 보조 기술에 전달합니다. 탭 줄에서는 방향키로 이동하고 처음·끝 키도 사용할 수 있습니다. |
| 화면 제목과 숨은 뷰 | [screens/shell.js:16](screens/shell.js#L16) · [screens/03-add-and-analyze.html:579](screens/03-add-and-analyze.html#L579) · [screens/05-guide-draft-and-share.html:654](screens/05-guide-draft-and-share.html#L654) · [screens/01-vault-mobile.html:538](screens/01-vault-mobile.html#L538) · [screens/01-vault-desktop.html:397](screens/01-vault-desktop.html#L397) | 현재 상태에 제목 하나를 표시하고 접힌 단계·패널에는 hidden 속성을 적용합니다. |
| 지도 본문·검색 이름·화면 아이콘 | [screens/04-map-and-place.html:106](screens/04-map-and-place.html#L106) · [screens/15-texts-collection.html:37](screens/15-texts-collection.html#L37) · [screens/01-vault-mobile.html:4](screens/01-vault-mobile.html#L4) · [index.html:4](index.html#L4) | 지도에 본문 영역을 두고 텍스트 검색에 접근성 이름을 붙였습니다. 18개 화면과 인덱스에서 같은 아이콘 파일을 사용합니다. |
| 모바일 전환과 시안 이동 | [screens/01-vault-desktop.html:5](screens/01-vault-desktop.html#L5) · [index.html:275](index.html#L275) | 760px 미만에서 데스크톱 보관함을 모바일 보관함으로 전환합니다. 빈 보관함 미리보기는 인덱스에서 엽니다. |
| 색상·카드 문법 | [palette.css:459](palette.css#L459) · [screens/04-map-and-place.html:44](screens/04-map-and-place.html#L44) · [palette.css:95](palette.css#L95) · [palette.css:503](palette.css#L503) | 지도와 화면에서 직접 지정했던 색을 팔레트로 모았습니다. 다섯 색면과 직각 카드, 가는 구분선, 괄호 제목을 적용했습니다. |
| 7 · 제목과 번호 | [palette.css:371](palette.css#L371) · [index.html:285](index.html#L285) · [index.html:402](index.html#L402) · [screens/02-capture-detail.html:627](screens/02-capture-detail.html#L627) | 포스터 제목 양쪽에 괄호를 붙이던 공통 스타일을 제거했습니다. 색상 카드와 보관함 미리보기 제목에서도 괄호를 빼고, 카드 번호는 오른쪽에 둡니다. |
| 7 · 한 화면에 포스터 한 장 | [screens/01-vault-mobile.html:518](screens/01-vault-mobile.html#L518) · [screens/01-vault-mobile.html:530](screens/01-vault-mobile.html#L530) · [screens/01-vault-mobile.html:755](screens/01-vault-mobile.html#L755) | 한 장 보기에서 머리말 52px와 하단 메뉴를 제외한 높이에 카드 한 장이 멈춥니다. 워드마크를 복원하고 좌우 여백 22px, 사진 최대 높이 330px, 세로 여백 18·15·11·92·25px를 적용했습니다. |
| 7 · 짧은 화면의 본문 | [screens/01-vault-mobile.html:545](screens/01-vault-mobile.html#L545) · [screens/01-vault-mobile.html:831](screens/01-vault-mobile.html#L831) | 본문 높이를 재서 공간이 부족한 카드에만 `-webkit-line-clamp: 3`을 적용합니다. |
