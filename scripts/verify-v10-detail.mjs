// Run after building @scrave/web. Opens the capture detail for a place, a text and a reservation capture
// at 390x844 and 1440x900 in a fresh signed-out browser context and prints overflow and action-link counts.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = new URL('../', import.meta.url);
const output = new URL('_design/v10/phase2-shots/', root);
const sizes = [[390, 844], [1440, 900]];
const guestKey = 'scrave_guest_captures';
const image = async file => 'data:image/png;base64,' + (await readFile(new URL(`_dogfood/scrave-audit-1030/${file}.png`, root))).toString('base64');
const base = { confidence: 0.9, links: [], source: 'other', category: 'text', places: [], tags: [], extractedText: '' };
const records = [
  { ...base, id: -1, kind: 'place', title: '성수 로스터리 오르빗', category: 'place',
    summary: '오전 햇살이 깊게 드는 6인 바 좌석과 콘센트가 있는 성수동 로스터리예요. 에티오피아 게이샤 핸드드립을 함께 다뤄요.',
    extractedText: '문의 02-555-0148\n매일 09:00-20:00 / 화요일 휴무', tags: ['성수카페', '핸드드립'],
    places: [{ name: '성수 로스터리 오르빗', address: '서울 성동구 연무장길 41-8', date: '2026-12-20' }],
    imageBase64: await image('production-map-390'), createdAt: '2026-12-10T03:00:00.000Z' },
  { ...base, id: -2, kind: 'text', title: '다시 읽을 텍스트',
    summary: '이전에 보관한 화면을 열어 전체 구성을 살펴봐요. 다시 확인할 부분은 원본에 남겨 두었어요.',
    extractedText: '캡처에서 읽은 본문 전문이에요.\n두 번째 줄도 함께 읽어요.', tags: ['읽을거리'],
    imageBase64: await image('production-texts-390'), createdAt: '2026-12-09T03:00:00.000Z' },
  { ...base, id: -3, kind: 'reservation', title: '인천 후쿠오카 항공권',
    summary: '여행 준비를 위해 항공 일정을 보관했어요. 출발 전 예약 정보를 다시 확인해요.',
    extractedText: '예약 확인서\n편명: KR804\n예약번호: FK942M\n항공사 안내 전화 1588-0100\n출발 2026-12-25',
    tags: ['후쿠오카', '항공권'], places: [{ name: '인천국제공항 제1여객터미널', address: '인천 중구 공항로 272' }],
    imageBase64: await image('production-original-390'), createdAt: '2026-12-08T03:00:00.000Z' },
];

let server;
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [fileURLToPath(new URL('node_modules/next/dist/bin/next', root)),
    'start', '--hostname', '127.0.0.1', '--port', String(port)], { cwd: fileURLToPath(new URL('apps/web/', root)), stdio: 'inherit' });
  const deadline = Date.now() + 30000;
  while (!(await fetch(origin + '/dashboard').catch(() => null))?.ok) {
    assert.equal(server.exitCode, null, 'Next.js stopped before /dashboard was ready');
    assert.ok(Date.now() < deadline, 'Timed out loading /dashboard');
    await delay(250);
  }
  await mkdir(output, { recursive: true });

  for (const [width, height] of sizes) {
    const mobile = width < 760;
    for (const record of records) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
        locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 });
      await context.addInitScript(({ key, data }) => { sessionStorage.setItem(key, data); }, { key: guestKey, data: JSON.stringify(records) });
      await context.route('**/api/analyze**', route => route.abort());
      await context.route('**/api/capture-sources**', route => route.abort());
      const page = await context.newPage();
      await page.goto(origin + '/dashboard');
      await page.getByRole('link', { name: '로그인해서 내 캡처 불러오기' }).waitFor({ state: 'attached' });
      const opener = page.getByRole('button', { name: record.title + ' 상세 보기' });
      await opener.first().waitFor({ state: 'attached' });
      await opener.first().evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await opener.first().click();
      const detail = page.locator('.cd');
      await detail.waitFor();
      await page.evaluate(async () => { await document.fonts.ready; });
      await detail.locator('.cd-photo img, .cd-plate').first().waitFor();
      await detail.locator('.cd-photo img').evaluate(img => img.decode()).catch(() => {});
      const m = await page.evaluate(() => {
        const cd = document.querySelector('.cd');
        const scroll = cd.querySelector('.cd-scroll');
        const title = cd.querySelector('.cd-title').getBoundingClientRect();
        const photo = cd.querySelector('.cd-photo, .cd-plate').getBoundingClientRect();
        const reservation = cd.querySelector('ul[aria-label="예약번호"]')?.getBoundingClientRect();
        return {
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth, scroll.scrollWidth - scroll.clientWidth),
          tel: cd.querySelectorAll('a[href^="tel:"]').length,
          ics: cd.querySelectorAll('a[download$=".ics"]').length,
          mapPickers: cd.querySelectorAll('button.cd-main[aria-expanded]').length,
          reservationBetween: reservation ? title.bottom <= reservation.top && reservation.bottom <= photo.top : null,
          panelWidth: Math.round(cd.getBoundingClientRect().width),
          bottomPad: parseFloat(getComputedStyle(scroll).paddingBottom),
          h1: document.querySelectorAll('h1').length,
        };
      });
      const label = `${width}x${height}-${record.kind}`;
      console.log(`${label} horizontalOverflow=${m.overflow}px tel=${m.tel} (${m.tel > 0}) ics=${m.ics} (${m.ics > 0}) mapPickers=${m.mapPickers} `
        + `reservationBetweenTitleAndPhoto=${m.reservationBetween} panelWidth=${m.panelWidth} bottomPadding=${m.bottomPad}px h1=${m.h1}`);
      assert.equal(m.overflow, 0);
      assert.equal(m.h1, 1);
      if (record.kind === 'place') assert.ok(m.tel > 0 && m.ics > 0);
      if (record.kind === 'reservation') { assert.ok(m.tel > 0); assert.equal(m.reservationBetween, true); }
      // 상세가 열릴 때 180ms 슬라이드가 끝난 뒤 찍습니다.
      await page.waitForTimeout(400);
      await page.screenshot({ path: fileURLToPath(new URL(`detail-${label}.png`, output)) });
      if (record.kind === 'place') {
        await detail.locator('.cd-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
        await page.screenshot({ path: fileURLToPath(new URL(`detail-${label}-bottom.png`, output)) });
        await detail.locator('.cd-scroll').evaluate(el => { el.scrollTop = 0; });
      }
      // Full-size original: Esc closes it and focus returns to the photo; a second Esc closes the detail and returns to the card.
      if (record.kind === 'place') {
        await page.locator('.cd-photo').click();
        await page.getByRole('dialog', { name: /원본 이미지/ }).waitFor();
        await page.screenshot({ path: fileURLToPath(new URL(`detail-${label}-lightbox.png`, output)) });
        await page.keyboard.press('Escape');
        assert.equal(await page.getByRole('dialog', { name: /원본 이미지/ }).count(), 0);
        assert.ok(await page.locator('.cd-photo').evaluate(el => document.activeElement === el), 'Photo must regain focus');
      }
      await page.keyboard.press('Escape');
      await detail.waitFor({ state: 'detached' });
      assert.ok(await opener.first().evaluate(el => document.activeElement === el), 'Opener must regain focus');
      await context.close();
    }
  }
  console.log('detail checks passed');
} finally {
  server?.kill();
  await browser?.close();
}
