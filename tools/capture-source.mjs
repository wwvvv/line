import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = 'https://line.cece.com/';
const output = path.resolve('evidence/source');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const assetManifest = new Map();
const pendingAssets = [];
const observations = [];
const errors = [];
async function inspect(page, name) {
  await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: true, animations: 'disabled' });
  const evidence = await page.evaluate(() => {
    const properties = ['display','position','width','height','maxWidth','minHeight','margin','padding','gap','rowGap','columnGap','gridTemplateColumns','alignItems','justifyContent','fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','color','backgroundColor','backgroundImage','border','borderRadius','boxShadow','opacity','transform','objectFit','zIndex'];
    const nodes = [...document.querySelectorAll('body *')].filter(el => !['SCRIPT','STYLE','LINK','PATH','DEFS','SYMBOL','CLIPPATH'].includes(el.tagName) && el.getBoundingClientRect().width && el.getBoundingClientRect().height);
    return {
      url: location.href, title: document.title, viewport: { width: innerWidth, height: innerHeight }, scroll: { x: scrollX, y: scrollY },
      text: document.body.innerText,
      nodes: nodes.map(el => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { tag: el.tagName, cls: el.getAttribute('class'), role: el.getAttribute('role'), label: el.getAttribute('aria-label'), text: (el.innerText || '').slice(0,500), rect: { x:r.x,y:r.y,width:r.width,height:r.height }, style: Object.fromEntries(properties.map(k=>[k,s[k]])), ...(el.tagName === 'IMG' ? { src: el.currentSrc, alt: el.alt } : {}), ...(el.tagName === 'A' ? { href: el.getAttribute('href') } : {}) }; }),
      images: [...document.images].map(el => ({ src: el.currentSrc, alt: el.alt, width: el.naturalWidth, height: el.naturalHeight })),
      icons: [...document.querySelectorAll('svg')].filter(el => el.getBoundingClientRect().width > 0).map(el => el.outerHTML),
      symbols: [...document.querySelectorAll('symbol')].map(el=>el.outerHTML)
    };
  });
  await fs.writeFile(path.join(output, `${name}.json`), JSON.stringify(evidence, null, 2));
  observations.push({ name, url: evidence.url, viewport: evidence.viewport, text: evidence.text.slice(0,2200) });
  console.log(`CAPTURE ${name}: ${evidence.url} (${evidence.nodes.length} visible nodes)`);
}
async function reset(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.getByRole('heading', { name: '让想象 即刻实现' }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
}
async function captureState(page, name, action) {
  try { await reset(page); await action(); await page.waitForTimeout(650); await inspect(page,name); }
  catch (error) { errors.push({ name, error: String(error) }); console.log(`UNRESOLVED ${name}: ${String(error).slice(0,300)}`); }
}
try {
  for (const [device, viewport] of [['desktop',{width:1440,height:900}], ['mobile',{width:390,height:844}]]) {
    const context = await browser.newContext({ viewport, locale:'zh-CN', colorScheme:'dark', deviceScaleFactor:1, ...(device === 'mobile' ? { isMobile:true, hasTouch:true } : {}) });
    const page = await context.newPage();
    page.on('response', response => {
      if (response.request().resourceType() !== 'image' || !response.ok()) return;
      const url=response.url();
      if (!url.startsWith('https:') || assetManifest.has(url)) return;
      assetManifest.set(url, { pending:true });
      pendingAssets.push((async()=> {
        try {
          const body=await response.body();
          if (body.length > 15 * 1024 * 1024) { assetManifest.set(url,{url,skipped:'larger than 15 MB'});return; }
          const type=(response.headers()['content-type'] || '').split(';')[0];
          const ext=({'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp','image/svg+xml':'.svg','image/avif':'.avif','image/gif':'.gif'})[type];
          if (!ext) { assetManifest.set(url,{url,skipped:`unsupported image type ${type}`});return; }
          const sha=createHash('sha256').update(body).digest('hex');
          const filename=`${sha.slice(0,20)}${ext}`;
          await fs.mkdir(path.join(output,'images'),{recursive:true});
          await fs.writeFile(path.join(output,'images',filename),body);
          assetManifest.set(url,{url,file:`images/${filename}`,sha256:sha,bytes:body.length,type});
        } catch(error) { assetManifest.set(url,{url,error:String(error)}); }
      })());
    });
    await reset(page);
    await inspect(page,`${device}-home-dark`);
    if (device==='desktop') {
      await page.getByRole('heading',{name:'热门',exact:true}).scrollIntoViewIfNeeded();
      await inspect(page,'desktop-home-lower');
    }
    await captureState(page,`${device}-login`,()=>page.getByRole('button',{name:'登录',exact:true}).click());
    await captureState(page,`${device}-mode`,()=>page.getByRole('button',{name:'视觉小说',exact:true}).click());
    await captureState(page,`${device}-fullscreen`,()=>page.getByRole('button',{name:'全屏编辑',exact:true}).click());
    if (device==='desktop') {
      await captureState(page,'desktop-language',()=>page.getByRole('button',{name:'语言',exact:true}).click());
      await captureState(page,'desktop-contact',()=>page.getByRole('button',{name:'联系我们',exact:true}).click());
      await captureState(page,'desktop-projects',()=>page.getByRole('link',{name:'项目',exact:true}).click());
      await captureState(page,'desktop-assets',()=>page.getByRole('link',{name:'素材库',exact:true}).click());
      await captureState(page,'desktop-home-light',()=>page.getByRole('switch',{name:'深色模式'}).click());
    }
    await context.close();
  }
} finally {
  await Promise.allSettled(pendingAssets);
  await fs.writeFile(path.join(output,'images-manifest.json'),JSON.stringify([...assetManifest.values()],null,2));
  await fs.writeFile(path.join(output,'capture-summary.json'),JSON.stringify({ capturedAt:new Date().toISOString(),observations,errors },null,2));
  await browser.close();
}
console.log(JSON.stringify({captures:observations.length,images:assetManifest.size,errors},null,2));
