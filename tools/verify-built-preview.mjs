import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';

const output = path.resolve('evidence/preview');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const base = process.env.PREVIEW_URL || 'http://preview:4173';
const origin = new URL(base).origin;
const id = 'prd_01M1WTBSGYKTTYXS1JB9WAJBMV';
const report = { checkedAt: new Date().toISOString(), base, states: [], errors: [], externalRequests: [] };
async function freezeFrame(video, seconds) {
  await video.evaluate(async (element, time) => {
    element.pause();
    if (Math.abs(element.currentTime - time) < .01 && element.readyState >= 2) return;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { element.removeEventListener('seeked', done); reject(new Error('Timed out seeking comparison frame')); }, 15000);
      function done() { clearTimeout(timeout); resolve(); }
      element.addEventListener('seeked', done, { once: true });
      element.currentTime = time;
    });
  }, seconds);
}
try {
  for (const [device, width, height] of [['desktop',1440,900], ['mobile',390,844]]) {
    const context = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:1,locale:'zh-CN',colorScheme:'dark',...(device === 'mobile' ? {isMobile:true,hasTouch:true} : {}) });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(`${device}: ${error.message}`));
    page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) report.externalRequests.push(request.url()); });
    const response = await page.goto(`${base}/?still=1`, {waitUntil:'networkidle'});
    assert.ok(response?.ok(), `Built preview HTTP ${response?.status()}: ${(await page.locator('body').innerText()).slice(0,180)}`);
    await page.locator('.gallery-card').first().waitFor();
    assert.equal(await page.locator('.gallery-card').count(),3);
    assert.equal(await page.title(),'LINE · 本地界面预览');
    await page.getByRole('link',{name:'机械姬 开始游玩',exact:true}).first().click();
    await page.getByRole('button',{name:'读档',exact:true}).click();
    if (device === 'desktop') report.localLoadFont = await page.locator('.player-load-title').evaluate(element => { const css=getComputedStyle(element);return { family:css.fontFamily,weight:css.fontWeight,synthesis:css.fontSynthesis }; });
    await page.getByRole('button',{name:'下一页存档'}).click();
    assert.equal(await page.getByText('第 2 / 8 页',{exact:true}).count(),1);
    await page.getByRole('button',{name:'返回开始界面'}).click();
    await page.getByRole('button',{name:'开始游戏',exact:true}).click();
    await page.waitForFunction(() => { const v=document.querySelector('.player-video');return v?.readyState>=2 && v.currentTime>0; },undefined,{timeout:20000});
    await freezeFrame(page.locator('.player-video'),6);
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(output,`${device}-opening-six-seconds.png`),animations:'disabled'});
    await page.locator('.player-stage').screenshot({path:path.join(output,`${device}-opening-stage.png`),animations:'disabled'});
    const duration=await page.locator('.player-video').evaluate(video=>video.duration);
    assert.ok(duration>6.9 && duration<7.6);
    assert.equal(await page.locator('.player-media-error').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    report.states.push({device,viewport:{width,height},duration,checked:['built home','load pagination','return','local HLS playback','seek six seconds','no horizontal overflow']});
    if(device==='desktop') {
      const source=await context.newPage();
      await source.goto(`https://line.cece.com/?work=${id}`,{waitUntil:'domcontentloaded',timeout:45000});
      await source.locator('.play-title-screen-button--start').waitFor({timeout:45000});
      await source.locator('.play-title-screen-button--continue').click();
      report.sourceLoadFont = await source.locator('.play-save-load-title').evaluate(element => { const css=getComputedStyle(element);return { family:css.fontFamily,weight:css.fontWeight,synthesis:css.fontSynthesis }; });
      await source.locator('.play-save-load-back').click();
      await source.locator('.play-title-screen-button--start').click();
      await source.locator('.play-video').waitFor({timeout:25000});
      await source.locator('.play-video').evaluate(element => new Promise((resolve, reject) => {
        if (element.readyState >= 2) { resolve(); return; }
        const timeout = setTimeout(() => reject(new Error('Source opening media not ready')),20000);
        element.addEventListener('loadeddata', () => { clearTimeout(timeout); resolve(); }, {once:true});
      }));
      await freezeFrame(source.locator('.play-video'),6);
      await source.mouse.move(0,0);
      await source.locator('.work-preview-stage').screenshot({path:path.join(output,'desktop-source-opening-stage.png'),animations:'disabled'});
      const a=PNG.sync.read(await fs.readFile(path.join(output,'desktop-source-opening-stage.png'))),b=PNG.sync.read(await fs.readFile(path.join(output,'desktop-opening-stage.png')));
      const paired=new PNG({width:a.width+b.width,height:Math.max(a.height,b.height)});
      PNG.bitblt(a,paired,0,0,a.width,a.height,0,0);PNG.bitblt(b,paired,0,0,b.width,b.height,a.width,0);
      await fs.writeFile(path.join(output,'opening-six-seconds-paired.png'),PNG.sync.write(paired));
      report.frameComparison={seconds:6,left:'source',right:'local built preview',purpose:'Confirm opening clip identity, not pixel acceptance for moving video.'};
      await source.close();
    }
    await context.close();
  }
  assert.deepEqual(report.externalRequests,[]);
  assert.deepEqual(report.errors,[]);
  report.result='passed';
} catch(error) { report.result='failed';report.errors.push(String(error));process.exitCode=1; }
finally { await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report)); }
