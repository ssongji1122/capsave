const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function launch() {
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch (error) {
    const cache = path.join(require('node:os').homedir(), 'Library/Caches/ms-playwright');
    const shell = fs.readdirSync(cache).filter(name => /^chromium_headless_shell-\d+$/.test(name))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map(name => path.join(cache, name, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'))
      .find(file => fs.existsSync(file));
    if (!shell) throw error;
    return chromium.launch({ executablePath: shell });
  }
}

async function verify(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const screens = path.join(__dirname, 'screens');
  const files = fs.readdirSync(screens).filter(name => name.endsWith('.html')).sort();
  assert.equal(files.length, 18);
  const url = file => pathToFileURL(path.join(screens, file)).href;
  for (const file of files) {
    await page.goto(url(file), { waitUntil: 'domcontentloaded' });
    if (file === '01-vault-desktop.html') await page.waitForURL(url('01-vault-mobile.html'));
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    assert.deepEqual(sizes, [width, width], file);
  }
  console.log(width + '×' + height, '18/18 screen widths match');
  await page.goto(url('01-vault-mobile.html'), { waitUntil: 'domcontentloaded' });
  await page.locator('[data-panel="filter"]').click();
  await page.locator('#toggle-grid').click();
  await page.evaluate(() => document.fonts.ready);
  const cards = page.locator('.poster-stack .poster-card');
  assert.equal(await cards.count(), 8);
  for (const card of await cards.all()) {
    await card.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const bounds = await card.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return {
        number: el.querySelector('.poster-number').textContent,
        width: rect.width, top: rect.top, bottom: rect.bottom,
        header: document.querySelector('.top-bar').getBoundingClientRect().bottom,
        dock: document.querySelector('.app-dock').getBoundingClientRect().top
      };
    });
    console.log(width + '×' + height, bounds);
    assert.equal(bounds.width, width);
    assert.equal(bounds.top, bounds.header);
    assert.equal(bounds.header, 52);
    assert.equal(bounds.bottom, bounds.dock);
    if (bounds.number === '01') {
      await page.screenshot({ path: path.join(__dirname, '../v10-shots', 'fit-' + width + 'x' + height + '.png') });
    }
  }
  await page.close();
}

(async () => {
  const browser = await launch();
  try {
    await verify(browser, 390, 844);
    await verify(browser, 375, 667);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
