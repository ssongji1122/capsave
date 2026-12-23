import { test, expect } from '@playwright/test';

/**
 * Flow 1: 랜딩 페이지 (게스트 진입점)
 */
test.describe('랜딩 페이지', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('헤더 — 로고와 로그인 버튼', async ({ page }) => {
    await expect(page.getByText('Scrave').first()).toBeVisible();
    await expect(page.getByRole('link', { name: '로그인' })).toBeVisible();
  });

  test('히어로 — 메인 카피', async ({ page }) => {
    await expect(page.getByRole('heading', { name: '여기저기 저장한 것들, 한곳에.' })).toBeVisible();
    await expect(page.getByText('사진에서 글과 장소를 찾아 정리해요.')).toBeVisible();
  });

  test('업로드존 — 드래그앤드롭 영역', async ({ page }) => {
    await expect(page.getByText('스크린샷 추가')).toBeVisible();
    await expect(page.getByText('붙여넣기 지원')).toBeVisible();
    await expect(page.locator('input[type="file"]')).toBeAttached();
  });

  test('게스트 체험 잔여 횟수 표시', async ({ page }) => {
    await expect(page.getByText('이 브라우저에 3개 더 보관')).toBeVisible();
    await expect(page.getByText('0 / 3')).toBeVisible();
  });

  test('로그인 버튼 → /login 이동', async ({ page }) => {
    await page.getByRole('link', { name: '로그인' }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
