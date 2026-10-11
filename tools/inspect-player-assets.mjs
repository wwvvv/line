import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';

const evidence = path.resolve('evidence/player');
const target = path.resolve('public/reference/player');
await fs.mkdir(target, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN', colorScheme: 'dark' });
const page = await context.newPage();
const facts = { capturedAt: new Date().toISOString(), source: 'https://line.cece.com/', states: {}, media: {}, errors: [] };
const url = 'https://line.cece.com/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV';
const props = ['position','left','top','width','height','aspectRatio','padding','gap','rowGap','columnGap','gridTemplateColumns','gridTemplateRows','justifyContent','alignItems','transform','fontSize','fontWeight','lineHeight','backgroundColor','backgroundImage','backgroundSize','borderRadius','boxShadow','backdropFilter'];
async function inspect(state) {
  const nodes = await page.locator('[class*="work-preview"],[class^="play-"]').evaluateAll((elements, properties) => elements.filter(element => { const r = element.getBoundingClientRect(); return r.width && r.height; }).map(element => {
    const s = getComputedStyle(element), r = element.getBoundingClientRect();
    return { tag: element.tagName, cls: element.className, inline: element.getAttribute('style'), text: element.children.length < 2 ? element.textContent?.trim().slice(0, 160) : '', rect: [r.x,r.y,r.width,r.height], style: Object.fromEntries(properties.map(key => [key,s[key]])) };
  }), props);
  const media = await page.locator('.work-preview-panel img,.work-preview-panel video,.work-preview-panel audio').evaluateAll(elements => elements.map(element => ({ tag: element.tagName, cls: element.className, src: element.currentSrc || element.src, duration: Number.isFinite(element.duration) ? element.duration : null })));
  facts.states[state] = { nodes, media };
  console.log(state, JSON.stringify(media.filter(item => item.tag !== 'IMG')));
  return { nodes, media };
}
async function download(key, source) {
  if (!source || new URL(source).hostname !== 'storyline.cece.com') throw new Error(`Unapproved media source for ${key}`);
  const response = await context.request.get(source, { timeout: 60000, maxRedirects: 0 });
  const type = response.headers()['content-type'] || '';
  if (!response.ok() || !/^(image\/(webp|png|jpeg)|video\/mp4|audio\/(mpeg|mp4|wav|x-wav))/.test(type)) throw new Error(`Invalid media response for ${key}: ${response.status()} ${type}`);
  const bytes = await response.body();
  if (bytes.length > 40 * 1024 * 1024) throw new Error(`Media budget exceeded for ${key}`);
  const extension = type.includes('webp') ? 'webp' : type.includes('png') ? 'png' : type.includes('jpeg') ? 'jpg' : type.startsWith('video') ? 'mp4' : 'mp3';
  const file = `${key}.${extension}`;
  await fs.writeFile(path.join(target, file), bytes);
  facts.media[key] = { file, source, type, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  console.log(`SAVED ${file} ${bytes.length}`);
}
function src(state, className) { return facts.states[state].media.find(item => item.cls === className)?.src; }
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.play-title-screen-button--start').waitFor({ timeout: 45000 });
  await inspect('title');
  await page.getByRole('button', { name: 'artbar.moreMenu', exact: true }).click();
  facts.moreMenu = await page.getByRole('menu').innerText();
  await page.screenshot({ path: path.join(evidence, 'desktop-more.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.locator('.play-title-screen-button--continue').click();
  await page.waitForTimeout(1500);
  await inspect('load');
  await page.locator('.play-save-load-back').click();
  await page.locator('.play-title-screen-button--start').click();
  await page.locator('.play-video').waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
  await inspect('opening');
  await download('avatar', src('title', 'work-preview-topbar-avatar'));
  await download('title', src('title', 'play-title-screen-bg'));
  const mappings = { start: 'play-title-screen-button--start', load: 'play-title-screen-button--continue' };
  const titleRecord = JSON.parse(await fs.readFile(path.join(evidence, 'desktop-title.json'), 'utf8'));
  for (const [key, marker] of Object.entries(mappings)) {
    const html = titleRecord.nodes.find(node => node.tag === 'BUTTON' && node.cls?.includes(marker)).html;
    const sources = [...html.matchAll(/src="([^"]+)"/g)].map(match => match[1]);
    await download(key, sources[0]); await download(`${key}-hover`, sources[1]);
  }
  const capturedLoad = JSON.parse(await fs.readFile(path.join(evidence, 'desktop-load.json'), 'utf8'));
  const background = capturedLoad.nodes.find(node => node.cls?.includes('play-save-load-screen')).style.backgroundImage.match(/url\("?(.*?)"?\)$/)?.[1];
  await download('load-background', background);
  await download('slot', src('load','play-save-load-slot-img'));
  const oldLoad = JSON.parse(await fs.readFile(path.join(evidence, 'desktop-load.json'), 'utf8'));
  for (const [key, marker] of [['pager','play-save-load-pager-btn'],['button','play-save-load-cancel']]) {
    const html = oldLoad.nodes.find(node => node.tag === 'BUTTON' && node.cls?.includes(marker)).html;
    const sources = [...html.matchAll(/src="([^"]+)"/g)].map(match => match[1]);
    await download(key, sources[0]); if (key === 'button') await download('button-hover', sources[1]);
  }
  // The observed video blob is a MediaSource stream, not a downloadable MP4.
  // Use capture-opening.mjs and prepare-player-hls.mjs for the observed HLS playlists.
  await download('advance', 'https://storyline.cece.com/prod/assets/01/0170463b63e07229370977fa6140b50aed65f4972b6b2aef71ead08006472026.png.webp');} catch (error) { facts.errors.push(String(error)); process.exitCode = 1; console.error(String(error)); }
finally {
  await fs.writeFile(path.join(evidence, 'player-facts.json'), JSON.stringify(facts, null, 2));
  const previous = await fs.readFile(path.join(target, 'manifest.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return { media: {} }; throw error; });
  await fs.writeFile(path.join(target, 'manifest.json'), JSON.stringify({ source: facts.source, capturedAt: facts.capturedAt, purpose: 'Private local visual reconstruction. Rights not transferred. No fonts included.', media: { ...previous.media, ...facts.media } }, null, 2));
  await context.close(); await browser.close();
}
