import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

// Public, signed-out UI observations only. Never export cookies, storage, request headers or credentials.
const directory = path.resolve('evidence/public-flows');
await fs.mkdir(directory, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { capturedAt: new Date().toISOString(), states: [], failures: [] };
const styles = ['display', 'position', 'padding', 'margin', 'gap', 'width', 'height', 'color', 'backgroundColor', 'border', 'borderRadius', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'boxShadow', 'transform'];
async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(directory, `${name}.png`), fullPage: true, animations: 'disabled' });
  const data = await page.evaluate(properties => ({
    url: location.origin + location.pathname + location.search,
    text: document.body.innerText,
    nodes: [...document.querySelectorAll('body *')].filter(element => {
      const box = element.getBoundingClientRect();
      return !['SCRIPT', 'STYLE', 'LINK', 'path', 'symbol', 'use', 'defs'].includes(element.tagName) && box.width && box.height;
    }).map(element => {
      const box = element.getBoundingClientRect(), css = getComputedStyle(element);
      return { tag: element.tagName, cls: element.getAttribute('class'), label: element.getAttribute('aria-label'), text: element.children.length < 2 ? element.textContent?.trim().slice(0, 400) : '', rect: [box.x, box.y + scrollY, box.width, box.height], style: Object.fromEntries(properties.map(key => [key, css[key]])) };
    }),
    fields: [...document.querySelectorAll('textarea,select')].map(element => ({ tag: element.tagName, cls: element.className, value: element.value, options: element.tagName === 'SELECT' ? [...element.options].map(option => ({ value: option.value, label: option.textContent })) : undefined })),
    controls: [...document.querySelectorAll('button,a,input')].map(element => ({ tag: element.tagName, label: element.getAttribute('aria-label'), text: element.textContent?.trim().slice(0, 140), href: element.getAttribute('href'), placeholder: element.getAttribute('placeholder') })),
    frames: [...document.querySelectorAll('iframe')].map(element => ({ src: element.src, title: element.title })),
  }), styles);
  await fs.writeFile(path.join(directory, `${name}.json`), JSON.stringify(data, null, 2));
  report.states.push({ name, url: data.url, fields: data.fields, frames: data.frames });
  console.log(`CAPTURE ${name}: ${data.nodes.length} visible nodes`);
  return data;
}
async function home(page) {
  await page.goto('https://line.cece.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.home-community-grid').waitFor({ timeout: 30000 });
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}video{visibility:hidden!important}' });
  await page.getByRole('button', { name: '查看第 1 个', exact: true }).click();
  await page.mouse.move(0, 0);
}
async function attempt(name, fn) {
  try { await fn(); } catch (error) { report.failures.push({ name, message: String(error).slice(0, 600) }); console.log(`UNRESOLVED ${name}: ${String(error).slice(0, 180)}`); }
}
try {
  for (const [device, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'zh-CN', colorScheme: 'dark', deviceScaleFactor: 1, ...(device === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await home(page);
    if (device === 'desktop') {
      report.inspirationBatches = [];
      for (let batch = 0; batch < 3; batch++) {
        const buttons = page.locator('.home-composer-chip');
        await buttons.first().waitFor({ state: 'visible' });
        await page.waitForTimeout(450);
        const labels = await buttons.allTextContents();
        const prompts = [];
        for (let index = 0; index < labels.length; index++) {
          await buttons.nth(index).click();
          prompts.push({ label: labels[index].trim().replace(/^#\s*/, ''), prompt: await page.locator('.composer-textarea').inputValue() });
        }
        report.inspirationBatches.push(prompts);
        await capture(page, `desktop-inspiration-${batch + 1}`);
        await page.getByRole('button', { name: '换一批', exact: true }).click();
      }
      await home(page);
      report.categories = [];
      for (const category of ['互动剧本', '互动文游', '全部']) {
        await page.getByRole('button', { name: category, exact: true }).click();
        await page.waitForTimeout(700);
        const data = await capture(page, `desktop-category-${report.categories.length}`);
        report.categories.push({ category, text: data.text.slice(-1200) });
      }
      await attempt('desktop-sort', async () => {
        await page.goto('https://line.cece.com/projects', { waitUntil: 'domcontentloaded' });
        await page.getByText('还没有项目', { exact: true }).waitFor();
        await page.getByText('最近更新', { exact: true }).click();
        const data = await capture(page, 'desktop-project-sort');
        console.log('SORT ' + JSON.stringify(data.fields));
      });
      await attempt('desktop-mode-selection', async () => {
        await home(page);
        await page.getByRole('button', { name: '视觉小说', exact: true }).click();
        await page.getByText('测测-答题', { exact: true }).click();
        await capture(page, 'desktop-mode-answer');
      });
    }
    await attempt(`${device}-navigation`, async () => {
      await home(page);
      if (device === 'mobile') await page.getByRole('button', { name: '打开导航菜单', exact: true }).click();
      await capture(page, `${device}-navigation`);
    });
    await attempt(`${device}-player`, async () => {
      await home(page);
      const link = page.locator('.home-community-grid a').filter({ hasText: '机械姬' }).first();
      await link.click();
      await page.waitForTimeout(8000);
      const data = await capture(page, `${device}-player`);
      console.log('PLAYER ' + device + ' ' + data.text.slice(-1000));
      for (const frame of page.frames().slice(1)) {
        const text = await frame.locator('body').innerText({ timeout: 3000 }).catch(() => 'FRAME_UNAVAILABLE');
        report.states.push({ name: `${device}-player-frame`, text: text.slice(0, 8000), url: frame.url() });
        console.log('FRAME ' + text.slice(0, 1400));
      }
    });
    await context.close();
  }
} finally {
  await fs.writeFile(path.join(directory, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
if (report.failures.length) process.exitCode = 1;
