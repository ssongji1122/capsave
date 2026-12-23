import { test, expect } from '@playwright/test';
import { createCaptureRows, mockAuthenticatedBackend } from './helpers/authenticated-flow';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/image?*', (route) =>
    route.fulfill({
      path: 'apps/web/public/illustrations/places.webp',
      contentType: 'image/webp',
    }),
  );
});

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

test('무드 사진은 다섯 번째와 마지막까지 균일하고 상세에서 원본 비율을 유지한다', async ({ page }) => {
  const [base] = createCaptureRows();
  const rows = Array.from({ length: 7 }, (_, i) => ({
    ...base,
    id: i + 1,
    title: base.title + ' ' + (i + 1),
    image_url: 'e2e-user-1/capture-' + i + '.png',
  }));
  await mockAuthenticatedBackend(page, rows);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: '무드', exact: true }).click();
  const tiles = page.locator('.wall .panel img');
  await expect(tiles).toHaveCount(rows.length);
  await expect
    .poll(() =>
      tiles.evaluateAll((images) => images.every((img) => (img as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const sizes = await tiles.evaluateAll((images) =>
      images.map((img) => [img.clientWidth, img.clientHeight]),
    );
    for (const [w, h] of sizes) {
      expect(Math.abs(w - sizes[0][0])).toBeLessThanOrEqual(1);
      expect(Math.abs(h - w * 1.25)).toBeLessThanOrEqual(2);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const src = await tiles.first().getAttribute('src');
  await tiles.first().click();
  const full = page.locator('.bookDetail > img');
  await expect(full).toHaveAttribute('src', src!);
  await expect(full).toHaveCSS('object-fit', 'contain');
  await expect(full).toHaveCSS('max-height', 'none');
  const meta = page.locator('.bookDetail .detailLine').first();
  expect((await meta.boundingBox())!.height).toBeLessThan(80);
});

test('이미 보관한 글을 다시 저장해도 별도 저장 버튼이 기존 기록 열기를 가리지 않는다', async ({ page }) => {
  const rows = createCaptureRows();
  await mockAuthenticatedBackend(page, rows);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: '무드', exact: true }).waitFor();
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await page.getByLabel('글이나 메모').fill(rows[0].summary);
  await page.getByRole('button', { name: '저장하기' }).click();
  const open = page.getByRole('button', { name: '기존 기록 열기' });
  const separate = page.getByRole('button', { name: '따로 저장' });
  await expect(open).toBeInViewport({ ratio: 1 });
  await expect(separate).toBeInViewport({ ratio: 1 });
  const box = (await open.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await separate.boundingBox())!.y);
  await open.click();
  await expect(page.locator('.bookDetail h2')).toHaveText(rows[0].title);
});

test('밝은 보관함과 새 기록의 흰 배경을 유지하고 제목 없이도 바로 쓴다', async ({ page }) => {
  await mockAuthenticatedBackend(page, createCaptureRows());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  const book = page.locator('.scraveBook');
  await expect(book).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByLabel('제목', { exact: true })).not.toBeVisible();
  await expect(page.getByLabel('글이나 메모')).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeInViewport({ ratio: 1 });
  await page.getByText('제목과 주제 더하기').click();
  await expect(page.getByLabel('제목', { exact: true })).toBeVisible();
});

test('갈 곳에서 확인된 장소를 살펴보고 거리순으로 찾은 뒤 목록만 공유한다', async ({ page, context }) => {
  const rows = createCaptureRows();
  const near = rows[0].places[0];
  rows[1].places[0] = { ...rows[1].places[0], lat: 37.566, lng: 126.992 };
  await mockAuthenticatedBackend(
    page,
    rows.map((row) => ({ ...row, image_url: '' })),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await context.setGeolocation({ latitude: near.lat!, longitude: near.lng! });
  await context.grantPermissions(['geolocation']);
  await page.route('**/api/guides', (route) =>
    route.fulfill({ status: 201, json: { guide: { slug: 'my-list-test' } } }),
  );
  await page.goto('/dashboard');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('주제');
  await click('갈 곳 2개');
  await expect(page.getByText('확인됨', { exact: true })).toHaveCount(2);
  await page.getByText('공유할 내용 보기').click();
  await expect(page.getByText(near.name, { exact: false }).first()).toBeVisible();
  await click('근처 저장 장소 보기');
  const list = page.getByRole('list', { name: '근처 저장 장소' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await click('10km');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  const request = page.waitForRequest('**/api/guides');
  await click('확인된 장소 2곳 공유');
  const payload = (await request).postDataJSON();
  expect(payload.visibility).toBe('unlisted');
  expect(payload.guide.places).toHaveLength(2);
  expect(JSON.stringify(payload)).not.toContain('image_url');
  await expect(page.getByRole('link', { name: /my-list-test/ })).toBeVisible();
});
