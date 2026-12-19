import { test, expect } from '@playwright/test';
import {
  createCaptureRows,
  createTinyPng,
  E2E_AUTH_HEADER,
  installMapSdkMocks,
  mockAuthenticatedBackend,
} from './helpers/authenticated-flow';

test.use({
  extraHTTPHeaders: {
    [E2E_AUTH_HEADER]: '1',
  },
});

const ANALYZE_DELAY_MS = 800;

test.describe('인증 사용자 핵심 플로우', () => {
  test('대시보드에서 AI 분석 결과를 저장하고 목록에 반영한다', async ({ page }) => {
    await mockAuthenticatedBackend(page, createCaptureRows());
    // 분석 중 모달을 관찰할 수 있도록 분석 응답을 잠시 늦춥니다(응답 본문은 헬퍼의 모킹을 그대로 사용).
    await page.route('**/api/analyze', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, ANALYZE_DELAY_MS));
      await route.fallback();
    });
    await page.goto('/dashboard');
    await page.getByRole('button', {name:'기존 보기'}).click();

    const imgPath = await createTinyPng('scrave_authenticated_save.png');
    await page.getByRole('button', { name: '캡처 추가', exact: true }).click();
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '사진 고르기' }).click(),
    ]);
    await fileChooser.setFiles(imgPath);

    const dialog = page.getByRole('dialog', { name: 'AI 분석 결과' });
    await expect(dialog.getByText('캡처를 읽고 있어요')).toBeVisible({ timeout: 15000 });

    // 로그인 상태에서는 분석이 끝나면 저장 버튼 없이 자동 저장되고 모달이 닫힙니다(commit 8672047).
    await expect(dialog).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByRole('status').filter({ hasText: '갈 곳에 넣어 뒀어요' })).toBeVisible();
    await page.getByRole('button', { name: '보러 가기' }).click();
    await expect(page.getByRole('heading', { name: 'AI 저장 테스트 장소' })).toBeVisible();
    // 카드 사진 대체 텍스트는 갤러리 형식(제목 · 이미지 종류 번호/전체)을 따릅니다(CaptureGallery.tsx).
    await expect(page.getByRole('region', { name: '선택한 캡처' }).getByAltText('AI 저장 테스트 장소 · 올린 캡처 1/1')).toBeVisible();
  });

  test('393px에서 가까운 일정과 분류별 빈 화면을 열고 200% 글자 확대를 지원한다', async ({ page }) => {
    const [near, later] = createCaptureRows();
    await page.clock.setFixedTime(new Date(2026, 11, 6, 12));
    await mockAuthenticatedBackend(page, [
      { ...near, summary: '12월 9일 방문' },
      { ...later, extracted_text: '2026.12.12' },
    ]);
    await page.route('**/api/capture-enrich', route => route.fulfill({ json: { results: [] } }));
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/dashboard');
    await page.getByRole('button', {name:'기존 보기'}).click();
    const banner = page.getByRole('complementary', { name: '곧 필요한 캡처' });
    await expect(banner).toContainText('3일 뒤');
    await expect(banner).toContainText(near.title);
    const sections = page.getByRole('navigation', { name: '캡처 종류' });
    await sections.getByRole('button', { name: '여행·예약 0' }).click();
    const empty = page.getByRole('region', { name: '빈 보관함' });
    await expect(empty.getByRole('heading')).toHaveText('여행에서 꺼내 볼 일정을 모아 볼까요');
    await expect(empty.locator('img')).toHaveAttribute('src', '/illustrations/travel.webp');
    for (const scale of ['100%', '200%']) {
      await page.evaluate(value => { document.documentElement.style.fontSize = value; }, scale);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
      await banner.getByRole('button', { name: '보기' }).click();
      const selection = page.getByRole('region', { name: '선택한 캡처' });
      await expect(selection.locator('article')).toHaveAttribute('data-expanded', 'true');
      await expect(selection.getByRole('heading', { name: near.title })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
      await selection.getByRole('button', { name: '보관함으로 돌아가기' }).click();
      await expect(banner.getByRole('button', { name: '보기' })).toBeFocused();
    }
    await empty.getByRole('button', { name: '캡처 추가' }).click();
    await expect(page.getByRole('button', { name: '사진 고르기' })).toBeVisible();
  });

  test('월별 모아보기에서 표지를 한 번만 표시하고 모바일과 데스크톱 배치를 유지한다', async ({ page }) => {
    const [cover, june] = createCaptureRows();
    await mockAuthenticatedBackend(page, [
      cover, june,
      { ...june, id: 503, title: '두 번째 6월 카드', created_at: '2026-06-04T09:00:00Z' },
      { ...june, id: 504, title: '5월 카드', created_at: '2026-05-20T09:00:00Z' },
    ]);
    await page.route('**/api/image?**', route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100"/></svg>',
    }));
    await page.route('**/api/capture-enrich', route => route.fulfill({ json: { results: [] } }));
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/dashboard');
    await page.getByRole('button', {name:'기존 보기'}).click();

    const juneHeading = page.getByRole('heading', { level: 2, name: /6월.*2장/ });
    const mayHeading = page.getByRole('heading', { level: 2, name: /5월.*1장/ });
    await expect(juneHeading).toBeVisible();
    await expect(mayHeading).toBeVisible();
    await expect(page.getByRole('heading', { name: cover.title })).toHaveCount(1);
    const cards = page.locator('article[data-cover="false"]');
    await expect(cards).toHaveCount(3);
    const first = cards.nth(0);
    const second = cards.nth(1);
    const left = (await first.boundingBox())!;
    const right = (await second.boundingBox())!;
    expect(right.x).toBeGreaterThan(left.x);
    expect(right.y).toBeCloseTo(left.y, 1);
    const photo = first.locator('[data-capture-gallery] img');
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(200);
    const photoBox = (await photo.boundingBox())!;
    expect(photoBox.width / photoBox.height).toBeCloseTo(4 / 5, 1);
    await expect(photo).toHaveCSS('object-fit', 'cover');
    await photo.click();
    const original = page.getByRole('img', { name: june.title + ' 원본 전체' });
    await expect(original).toBeVisible();
    const originalBox = (await original.boundingBox())!;
    expect(originalBox.width / originalBox.height).toBeCloseTo(2, 1);
    await page.getByRole('button', {name:'원본 확대 닫기'}).click();

    const tools = page.getByRole('group', { name: '카드 보기 방식' });
    const headingBox = (await juneHeading.boundingBox())!;
    const toolsBox = (await tools.boundingBox())!;
    expect(toolsBox.x).toBeGreaterThan(headingBox.x);
    expect(toolsBox.y).toBeLessThan(headingBox.y + headingBox.height);
    for (const control of await tools.locator('button, select').all()) {
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    for (const scale of ['100%', '200%']) {
      await page.evaluate(value => { document.documentElement.style.fontSize = value; }, scale);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
      await first.getByRole('button', { name: '더 보기' }).click();
      expect((await first.boundingBox())!.width).toBeGreaterThan(left.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
      await first.getByRole('button', { name: '접기', exact: true }).click();
    }

    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    for (const [width, columns] of [[1100, 3], [1500, 4]]) {
      await page.setViewportSize({ width, height: 900 });
      // Measure resting row alignment after the previous card interaction.
      await page.mouse.move(0, 0);
      expect(await first.evaluate(el => getComputedStyle(el.parentElement!).gridTemplateColumns.split(' ').length)).toBe(columns);
      await expect.poll(() => cards.evaluateAll(([a, b]) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)).toBe(0);
    }
    await tools.getByRole('combobox').selectOption('upcoming');
    await expect(juneHeading).toHaveCount(0);
    await expect(mayHeading).toHaveCount(0);
    await tools.getByRole('combobox').selectOption('recent');
    await tools.getByRole('button', { name: '한 장씩' }).click();
    await expect(juneHeading).toHaveCount(0);
    await expect(page.getByLabel('같은 카테고리 카드 넘겨보기')).toBeVisible();
    await tools.getByRole('button', { name: '모아보기' }).click();
    await expect(juneHeading).toBeVisible();
  });

  test('장소마다 협찬·AI 음성·얼굴 위주를 거른 후기와 영상을 불러온다', async ({ page }) => {
    await mockAuthenticatedBackend(page, createCaptureRows());
    let requestedName: unknown = null;
    await page.route('**/api/place-reviews', async (route) => {
      requestedName = route.request().postDataJSON().name;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          naver: {
            status: 'ok',
            searchUrl: 'https://search.naver.com/search.naver?query=test',
            posts: [
              {
                title: '성수 테스트 카페 내돈내산 후기',
                url: 'https://blog.naver.com/e2e/1',
                blogger: 'e2e',
                date: '2026-08-01',
                excerpt: '둘이 가서 커피 두 잔 1만 원',
                score: 8,
                reasons: ['2026년 8월 작성', '내돈내산', '가격'],
              },
            ],
          },
          youtube: {
            status: 'no-key',
            searchUrl: 'https://www.youtube.com/results?search_query=test',
            videos: [],
            dropped: [],
          },
        }),
      });
    });

    await page.goto('/places');
    // 후기·영상은 카드의 「더 보기」 안에 있습니다(DECISIONS.md 2026-11-01).
    const card = page.locator('article').filter({ hasText: '성수 카페 저장' });
    await card.getByRole('button', { name: '더 보기' }).click();
    await card.getByRole('button', { name: /이 장소의 후기·영상/ }).first().click();

    await expect(page.getByRole('link', { name: '성수 테스트 카페 내돈내산 후기' })).toBeVisible();
    await expect(page.getByText('YouTube API 키가 아직 없어 골라 드리지 못했습니다.')).toBeVisible();
    expect(requestedName).toBe('성수 테스트 카페');
  });

  test('저장된 장소가 지도에 표시되고 지도 공급자 전환과 장소 팝업이 동작한다', async ({ page }) => {
    const geocodedCaptureIds: number[] = [];
    await installMapSdkMocks(page);
    await mockAuthenticatedBackend(page, createCaptureRows());
    await page.route('**/api/geocode/capture', async (route) => {
      const { captureId } = route.request().postDataJSON() as { captureId: number };
      geocodedCaptureIds.push(captureId);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          captureId,
          places: [{
            name: '을지로 테스트 식당',
            address: '서울 중구 을지로',
            lat: 37.5663,
            lng: 126.9918,
            geocodedAt: new Date().toISOString(),
          }],
        }),
      });
    });

    await page.goto('/map');

    await expect(page.getByText('2개 장소')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /성수 테스트 카페/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /을지로 테스트 식당/ })).toBeVisible();
    // Only the capture without coordinates is sent for geocoding.
    expect(geocodedCaptureIds).toEqual([502]);

    await page.getByRole('button', { name: /성수 테스트 카페/ }).click();
    await expect(page.getByRole('dialog', { name: '성수 테스트 카페 장소 정보' })).toBeVisible();
    await expect(page.getByRole('link', { name: /길찾기/ })).toBeVisible();
    await page.getByRole('button', { name: '팝업 닫기' }).click();
    await expect(page.getByRole('dialog', { name: '성수 테스트 카페 장소 정보' })).toHaveCount(0);

    await page.getByRole('button', { name: /구글/ }).click();
    await expect(page.getByText('2개 장소')).toBeVisible();
  });
});
