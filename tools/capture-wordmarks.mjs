import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Preserve fixed decorative lettering as transparent reference images, not redistributable font files.
const output = 'public/reference';
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const records = [];
try {
  for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', colorScheme: 'dark' });
    const page = await context.newPage();
    await page.goto('https://line.cece.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.getByRole('heading', { name: '让想象 即刻实现', exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const scrollbar = await page.evaluate(() => ({ width: getComputedStyle(document.documentElement, '::-webkit-scrollbar').width, color: getComputedStyle(document.documentElement, '::-webkit-scrollbar-thumb').backgroundColor, scrollbarWidth: getComputedStyle(document.documentElement).scrollbarWidth }));
    records.push({ device, scrollbar });
    await page.addStyleTag({ content: 'html,body,.portal-shell,.portal-topbar{background:transparent!important}*,*::before,*::after{animation:none!important;transition:none!important}' });
    for (const theme of ['dark', 'light']) {
      if (theme === 'light') await page.getByRole('switch', { name: '深色模式' }).click();
      const heading = page.getByRole('heading', { name: '让想象 即刻实现', exact: true });
      const headingBox = await heading.boundingBox();
      await heading.screenshot({ path: `${output}/slogan-${device}-${theme}.png`, omitBackground: true });
      records.push({ asset: `slogan-${device}-${theme}.png`, box: headingBox, source: 'https://line.cece.com/', type: 'Fixed decorative text rendered by the source; no font file copied.' });
      if (device === 'desktop') {
        const brand = page.getByRole('link', { name: 'Storyline', exact: true });
        const box = await brand.boundingBox();
        await brand.screenshot({ path: `${output}/brand-${theme}.png`, omitBackground: true });
        records.push({ asset: `brand-${theme}.png`, box, source: 'https://line.cece.com/', type: 'Fixed brand reference image; private local reproduction only.' });
      }
    }
    await context.close();
  }
} finally {
  await fs.writeFile(`${output}/wordmark-metrics.json`, JSON.stringify(records, null, 2) + '\n');
  await browser.close();
}
console.log(JSON.stringify(records, null, 2));
