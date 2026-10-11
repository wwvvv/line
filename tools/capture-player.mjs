import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const output = path.resolve('evidence/player');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { observedAt: new Date().toISOString(), states: [], errors: [] };
const cssProperties = ['display', 'position', 'inset', 'width', 'height', 'minHeight', 'maxHeight', 'maxWidth', 'padding', 'margin', 'gap', 'alignItems', 'justifyContent', 'flexDirection', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'border', 'borderRadius', 'boxShadow', 'objectFit', 'transform', 'opacity', 'zIndex'];
async function capture(page, name) {
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: false, animations: 'disabled' });
  // Playwright CSS locators pierce open shadow roots; document.querySelectorAll does not.
  const nodes = await page.locator('*').evaluateAll((elements, properties) => elements.filter(element => {
    const r = element.getBoundingClientRect();
    return r.width && r.height && !['SCRIPT', 'STYLE', 'LINK', 'path', 'symbol', 'use', 'defs'].includes(element.tagName);
  }).map(element => {
    const r = element.getBoundingClientRect(), s = getComputedStyle(element);
    return { tag: element.tagName, cls: element.getAttribute('class'), label: element.getAttribute('aria-label'), text: element.children.length < 2 ? element.textContent?.trim().slice(0, 600) : '', html: ['BUTTON', 'IMG', 'INPUT', 'CANVAS'].includes(element.tagName) ? element.outerHTML.slice(0, 1800) : undefined, rect: [r.x, r.y, r.width, r.height], style: Object.fromEntries(properties.map(key => [key, s[key]])) };
  }), cssProperties);
  await fs.writeFile(path.join(output, `${name}.json`), JSON.stringify({ viewport: page.viewportSize(), nodes }, null, 2));
  const buttons = nodes.filter(node => node.tag === 'BUTTON' && /play-|save-|load-/.test(node.cls || ''));
  console.log(name + ' ' + JSON.stringify(buttons.map(node => ({ cls: node.cls, label: node.label, text: node.text, rect: node.rect }))));
  report.states.push({ name, nodes: nodes.length });
  return nodes;
}
try {
  for (const [device, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'zh-CN', colorScheme: 'dark', deviceScaleFactor: 1, ...(device === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto('https://line.cece.com/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.locator('.work-preview-stage').waitFor();
    await page.locator('.play-title-screen-button--start').waitFor({ timeout: 45000 });
    await page.waitForTimeout(1000);
    await capture(page, `${device}-title`);
    await page.locator('.play-title-screen-button--continue').click();
    await page.waitForTimeout(600);
    await capture(page, `${device}-load`);
    await page.goto('https://line.cece.com/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.locator('.play-title-screen-button--start').waitFor({ timeout: 45000 });
    await page.locator('.play-title-screen-button--start').click();
    await page.waitForTimeout(7000);
    await capture(page, `${device}-scene`);
    await context.close();
  }
} catch (error) {
  report.errors.push(String(error));
  process.exitCode = 1;
} finally {
  await fs.writeFile(path.join(output, 'summary.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
