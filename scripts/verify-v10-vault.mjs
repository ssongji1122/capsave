// Run after building @scrave/web. Each viewport gets a fresh, signed-out browser context.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = new URL('../', import.meta.url);
const output = new URL('_design/v10/phase1-shots/', root);
const sizes = [[390, 844], [375, 667], [1440, 900]];
const guestKey = 'scrave_guest_captures';
const sampleFiles = [
  ['보관함에서 꺼낸 원본', 'production-original-390'],
  ['지도로 모아 본 장소', 'production-map-390'],
  ['다시 읽을 텍스트', 'production-texts-390'],
  ['저장한 장소 모음', 'production-places-390'],
  ['캡처 편집 화면', 'toss-editor-390'],
  ['인천 → 후쿠오카 항공권', null],
];
const records = await Promise.all(sampleFiles.map(async ([title, file], index) => ({
  id: -(index + 1), title, category: index === 1 || index === 3 ? 'place' : 'text',
  summary: file ? '이전에 보관한 화면을 열어 전체 구성을 살펴봐요. 다시 확인할 부분은 원본에 남겨 두었어요.'
    : '여행 준비를 위해 항공 일정을 보관했어요. 출발 전 예약 정보를 다시 확인해요.',
  imageBase64: file ? 'data:image/png;base64,' + (await readFile(new URL(
    `_dogfood/scrave-audit-1030/${file}.png`, root))).toString('base64') : '',
  confidence: 0.9, places: [], tags: [], links: [], source: 'other',
  createdAt: new Date(Date.UTC(2026, 11, 11 - index, 3)).toISOString(),
})));

let server;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  // Start only this checkout's built application on a free loopback port.
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [fileURLToPath(new URL('node_modules/next/dist/bin/next', root)),
    'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: fileURLToPath(new URL('apps/web/', root)), stdio: 'inherit',
  });
  const deadline = Date.now() + 30000;
  while (!(await fetch(base + '/dashboard').catch(() => null))?.ok) {
    assert.equal(server.exitCode, null, 'Next.js stopped before /dashboard was ready');
    assert.ok(Date.now() < deadline, 'Timed out loading /dashboard');
    await delay(250);
  }

  for (const [width, height] of sizes) {
    const mobile = width < 760;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
      locale: 'ko-KR', timezoneId: 'Asia/Seoul', deviceScaleFactor: 1 });
    await context.addInitScript(({ key, data }) => {
      localStorage.setItem(key, data);
      sessionStorage.setItem(key, data);
    }, { key: guestKey, data: JSON.stringify(records) });
    await context.route('**/api/analyze**', route => route.abort());
    const page = await context.newPage();
    await page.goto(base + '/dashboard');
    await page.getByRole('link', { name: '로그인해서 내 캡처 불러오기' }).waitFor({ state: 'attached' });
    const cards = page.locator('.vault-poster');
    await cards.nth(records.length - 1).waitFor({ state: 'attached' });
    assert.equal(await cards.count(), records.length);
    assert.equal(await page.locator('h1').count(), 1);
    await page.evaluate(async () => { await document.fonts.ready; });
    const overflow = await page.evaluate(() => Math.max(0,
      document.documentElement.scrollWidth - innerWidth,
      document.querySelector('.vault-viewport').scrollWidth - document.querySelector('.vault-viewport').clientWidth));
    console.log(`${width}×${height} guest=${await cards.count()} horizontalOverflow=${overflow}px`);
    assert.equal(overflow, 0);
    if (mobile) {
      for (const card of await cards.all()) {
        await card.evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.waitForFunction(() => {
          const vp = document.querySelector('.vault-viewport');
          return Math.abs(vp.scrollTop % vp.clientHeight) < 1;
        });
        const bounds = await card.evaluate(element => ({
          id: element.dataset.captureId, top: element.getBoundingClientRect().top,
          bottom: element.getBoundingClientRect().bottom, dock: document.querySelector('.vault-dock').getBoundingClientRect().top,
          header: document.querySelector('.vault-header').getBoundingClientRect().bottom,
        }));
        console.log(`  id=${bounds.id} top=${bounds.top} bottom=${bounds.bottom} dockTop=${bounds.dock}`);
        assert.equal(bounds.top, bounds.header);
        assert.equal(bounds.bottom, bounds.dock);
      }
      await cards.first().evaluate(element => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
    } else {
      const cols = await page.locator('.vault-wall').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(cols, 5);
    }
    await cards.first().locator('img').evaluate(image => image.decode());
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: fileURLToPath(new URL(`dashboard-${width}x${height}.png`, output)) });

    const trigger = page.getByRole('button', { name: '검색 · 분류 · 정렬' });
    await trigger.click();
    await page.getByRole('dialog', { name: '보관함 도구' }).waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate(el => document.activeElement === el), 'Drawer must restore focus');
    if (mobile) {
      await page.getByRole('button', { name: '갤러리로 보기' }).click();
      assert.equal(await page.locator('.vault-wall').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2);
    }
    await cards.first().getByRole('button').click();
    await page.getByRole('button', { name: '보관함으로 돌아가기' }).click();
    await context.close();
  }
} finally {
  server?.kill();
  await browser?.close();
}
