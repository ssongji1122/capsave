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

    const imgPath = await createTinyPng('scrave_authenticated_save.png');
    await page.getByRole('button', { name: '캡처 추가', exact: true }).click();
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: '사진 고르기' }).click(),
    ]);
    await fileChooser.setFiles(imgPath);

    const dialog = page.getByRole('dialog', { name: 'AI 분석 결과' });
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // 로그인 상태에서는 분석이 끝나면 저장 버튼 없이 자동 저장되고 모달이 닫힙니다(commit 8672047).
    await expect(dialog).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByText('AI 저장 테스트 장소')).toBeVisible();
    // 카드 사진 대체 텍스트는 갤러리 형식(제목 · 이미지 종류 번호/전체)을 따릅니다(CaptureGallery.tsx).
    await expect(page.getByAltText('AI 저장 테스트 장소 · 올린 캡처 1/1')).toBeVisible();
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
