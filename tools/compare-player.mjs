import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const directory = path.resolve('evidence/player-comparison');
await fs.mkdir(directory, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { capturedAt: new Date().toISOString(), scope: 'Mechanical sample: static title and empty load screen only; not full-story acceptance.', normalization: 'Source videos hidden to expose its captured static poster. Local still=1. Compare unmasked stage crops in identical Chromium / DPR 1.', pairs: [], errors: [] };
async function screenshot(page, selector, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(selector => [...document.querySelectorAll(`${selector} img`)].every(image => image.complete && image.naturalWidth > 0), selector);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(directory, `${name}-full.png`), animations: 'disabled' });
  await page.locator(selector).screenshot({ path: path.join(directory, `${name}.png`), animations: 'disabled' });
}
function pixels(source, local) {
  const a = PNG.sync.read(source), b = PNG.sync.read(local);
  if (a.width !== b.width || a.height !== b.height) return { dimensionsMatch: false, source: [a.width,a.height], local: [b.width,b.height] };
  const diff = new PNG({ width: a.width, height: a.height });
  const paired = new PNG({ width: a.width * 2, height: a.height });
  PNG.bitblt(a, paired, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, paired, 0, 0, b.width, b.height, a.width, 0);
  const mismatch = pixelmatch(a.data,b.data,diff.data,a.width,a.height,{ threshold: .1, includeAA: false });
  let exact = 0;
  for (let i=0;i<a.data.length;i+=4) if (a.data[i]!==b.data[i] || a.data[i+1]!==b.data[i+1] || a.data[i+2]!==b.data[i+2] || a.data[i+3]!==b.data[i+3]) exact++;
  return { dimensionsMatch: true, dimensions: [a.width,a.height], perceptualDifferencePercent: mismatch / (a.width*a.height)*100, exactDifferencePercent: exact / (a.width*a.height)*100, paired: PNG.sync.write(paired), diff: PNG.sync.write(diff) };
}
async function rect(page, selector) {
  return page.locator(selector).first().evaluate(element => { const r = element.getBoundingClientRect(), s = getComputedStyle(element); return { x:r.x,y:r.y,width:r.width,height:r.height,font:s.fontSize,weight:s.fontWeight,color:s.color }; });
}
try {
  for (const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]) {
    const context = await browser.newContext({ viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',colorScheme:'dark',...(device==='mobile'?{isMobile:true,hasTouch:true}:{}) });
    const source = await context.newPage(), local = await context.newPage();
    await source.goto('https://line.cece.com/?work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV',{waitUntil:'domcontentloaded',timeout:45000});
    await source.locator('.play-title-screen-button--start').waitFor({timeout:45000});
    await source.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}video{visibility:hidden!important}'});
    await local.goto(`${process.env.BASE_URL || 'http://web:5173'}/?still=1&work=prd_01M1WTBSGYKTTYXS1JB9WAJBMV`,{waitUntil:'networkidle'});
    for (const state of ['title','load']) {
      if(state==='load') {
        await source.locator('.play-title-screen-button--continue').click();
        await local.getByRole('button',{name:'读档',exact:true}).click();
        await source.waitForTimeout(1500);
      }
      const name = `${device}-${state}`;
      await screenshot(source,'.work-preview-stage',`${name}-source`);
      await screenshot(local,'.player-stage',`${name}-local`);
      const result = pixels(await fs.readFile(path.join(directory,`${name}-source.png`)),await fs.readFile(path.join(directory,`${name}-local.png`)));
      if(result.diff) { await fs.writeFile(path.join(directory,`${name}-diff.png`),result.diff); delete result.diff; }
      if(result.paired) { await fs.writeFile(path.join(directory,`${name}-paired.png`),result.paired); delete result.paired; }
      const selectors = state === 'title' ? [['stage','.work-preview-stage','.player-stage'],['start','.play-title-screen-button--start','.player-start'],['load','.play-title-screen-button--continue','.player-load']] : [['stage','.work-preview-stage','.player-stage'],['slots','.play-save-load-slot-group','.player-slot-group'],['first-slot','.play-save-load-slot','.player-slot'],['pager','.play-save-load-pager','.player-pager'],['cancel','.play-save-load-cancel','.player-load-cancel']];
      const geometry=[];
      for(const [name,original,rebuilt] of selectors) { const a=await rect(source,original),b=await rect(local,rebuilt); geometry.push({name,source:a,local:b,delta:Object.fromEntries(['x','y','width','height'].map(key=>[key,Math.round((b[key]-a[key])*100)/100]))}); }
      const entry={name,...result,geometry}; report.pairs.push(entry); console.log(JSON.stringify(entry));
    }
    await context.close();
  }
} catch(error) { report.errors.push(String(error)); process.exitCode=1; }
finally { await fs.writeFile(path.join(directory,'report.json'),JSON.stringify(report,null,2)); await browser.close(); }
if(report.pairs.some(pair=>!pair.dimensionsMatch)) process.exitCode=1;
