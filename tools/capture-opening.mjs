import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';

// Observe only the public title and first scene HLS requests. No headers, cookies, keys or account data are retained.
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const records = [];
let phase = 'title';
page.on('response', response => {
  const source = response.url(), type = response.headers()['content-type'] || '';
  if (new URL(source).hostname !== 'storyline.cece.com' || !/\.m3u8(?:$|\?)/.test(source) || records.length >= 30) return;
  records.push({ source, type, phase, status: response.status() });
});
try {
  await page.goto('https://line.cece.com/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.play-title-screen-button--start').waitFor({ timeout: 45000 });
  await page.waitForTimeout(2500);
  phase = 'opening';
  await page.locator('.play-title-screen-button--start').click();
  await page.locator('.play-video').waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500);
  console.log(JSON.stringify(records));
  if (!records.some(record => record.source.endsWith('/720p/index.m3u8'))) throw new Error('No playable public playlist observed');
  // The source preloads upcoming clips before Start; phase alone must not be treated as scene attribution.
} finally {
  await fs.writeFile('evidence/player/hls-responses.json', JSON.stringify(records, null, 2));
  await browser.close();
}
