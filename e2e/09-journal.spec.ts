import { test, expect } from '@playwright/test';
import { createCaptureRows, mockAuthenticatedBackend } from './helpers/authenticated-flow';

test('로그인한 보관함에서 메모를 저장하고 검색·복구합니다', async ({ page }) => {
  await mockAuthenticatedBackend(page, createCaptureRows());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('무드')).toBeVisible();
  await button('추가').click();
  await page.getByLabel('글이나 메모').fill('독서등 전구 교체 #조명');
  await button('저장하기').click();
  await expect(page.getByText('내 기록에 저장했어요.')).toBeVisible();
  await button('삭제').click();
  await button('이 기기 휴지통으로 이동').click();
  await button('이 기기 휴지통 · 1').click();
  await button('복구').click();
  await button('검색').click();
  await page.getByRole('searchbox').fill('조명 전구');
  await button('독서등 전구 교체 #조명').click();
  await button('뒤로').click();
  await expect(page.getByRole('searchbox')).toHaveValue('조명 전구');
});
