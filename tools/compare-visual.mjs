import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const dir = path.resolve('evidence/comparison');
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const pairs = [
  ['header', '.portal-topbar', '.portal-topbar'],
  ['banner', '.home-banner', '.banner-section'],
  ['composer', '.home-composer', '.home-composer'],
  ['prompt', '.composer', '.composer'],
  ['headline', '.home-composer-heading', '.composer-heading'],
  ['quick-create', '.home-recent-projects-quick-create', '.quick-create'],
  ['community', '.home-community', '.community'],
  ['gallery', '.home-community-grid', '.community-grid'],
];
const results = [];
try {
  for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', colorScheme: 'dark', ...(device === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
    const reference = await context.newPage();
    const local = await context.newPage();
    await reference.goto('https://line.cece.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await reference.locator('.home-community-grid').waitFor({ timeout: 30000 });
    await reference.evaluate(() => document.fonts.ready);
    await reference.locator('.home-community-grid').scrollIntoViewIfNeeded();
    await reference.evaluate(() => scrollTo(0, 0));
    await reference.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}video{visibility:hidden!important}' });
    await reference.getByRole('button', { name: '查看第 1 个', exact: true }).click();
    await reference.mouse.move(0, 0);
    await reference.waitForTimeout(300);
    await reference.screenshot({ path: path.join(dir, `${device}-source.png`), fullPage: true, animations: 'disabled' });
    await local.goto(`${process.env.BASE_URL || 'http://web:5173'}/?still=1`, { waitUntil: 'networkidle' });
    await local.locator('.community-grid').scrollIntoViewIfNeeded();
    await local.evaluate(() => scrollTo(0, 0));
    await local.mouse.move(0, 0);
    await local.screenshot({ path: path.join(dir, `${device}-local.png`), fullPage: true, animations: 'disabled' });
    const measurements = [];
    for (const [name, sourceSelector, localSelector] of pairs) {
      async function geometry(page, selector) { return page.locator(selector).first().evaluate(element => { const r = element.getBoundingClientRect(); const s = getComputedStyle(element); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, color: s.color, background: s.backgroundColor, font: s.fontFamily }; }); }
      const source = await geometry(reference, sourceSelector);
      const rebuilt = await geometry(local, localSelector);
      const delta = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, Math.round((rebuilt[key] - source[key]) * 100) / 100]));
      measurements.push({ name, source, local: rebuilt, delta });
    }
    const entry = { device, viewport, measurements, normalized: ['Source videos hidden and first carousel item selected; local still=1.', 'Same Chromium image, viewport and device scale. No comparison-time font overrides or image-region masking.'], limitations: ['Fixed brand and slogan lettering use transparent reference images; other text uses the declared font fallback stack. No original font files are bundled.','Only the captured public homepage is measured here; this is not full-product pixel acceptance.'] };
    results.push(entry);
    console.log(JSON.stringify({ device, deltas: measurements.map(item => ({ name: item.name, ...item.delta })) }));
    await context.close();
  }
} finally {
  await fs.writeFile(path.join(dir, 'geometry.json'), JSON.stringify({ capturedAt: new Date().toISOString(), results }, null, 2));
  await browser.close();
}
