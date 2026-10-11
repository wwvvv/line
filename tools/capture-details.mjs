import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir=path.resolve('evidence/source');
const browser=await chromium.launch({headless:true});
const report=[];
async function collect(page,name) {
  await page.screenshot({path:path.join(dir,`${name}.png`),fullPage:true,animations:'disabled'});
  const data=await page.evaluate(()=>{
    const props=['display','position','width','height','maxWidth','minHeight','margin','padding','gap','flexDirection','flexGrow','flexShrink','alignItems','justifyContent','gridTemplateColumns','fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','color','backgroundColor','border','borderRadius','boxShadow','transform','perspective','opacity','zIndex'];
    const nodes=[...document.querySelectorAll('body *')].filter(e=>!['script','style','link','path','defs','symbol','clippath','use','svg'].includes(e.tagName.toLowerCase())&&e.getBoundingClientRect().width&&e.getBoundingClientRect().height).map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,cls:e.getAttribute('class'),label:e.getAttribute('aria-label'),text:e.children.length<2?(e.textContent||'').trim().slice(0,180):'',rect:[r.x,r.y+scrollY,r.width,r.height],style:Object.fromEntries(props.map(p=>[p,s[p]]))};});
    const rules=[];
    function walk(list,groups=[]) { for(const r of list) { if(r.type===1&&/home-|portal-|composer|theme-switch|drive-|auth-|login-|prompt-|ui-select/.test(r.selectorText))rules.push({groups,css:r.cssText});else if(r.cssRules)walk(r.cssRules,[...groups,r.conditionText||r.name||'group']); } }
    for(const sheet of document.styleSheets) {try{walk(sheet.cssRules)}catch{}}
    return {url:location.href,viewport:{width:innerWidth,height:innerHeight},scrollY,text:document.body.innerText,nodes,rules,icons:[...document.querySelectorAll('svg')].map(e=>e.outerHTML),symbols:[...document.querySelectorAll('symbol')].map(e=>e.outerHTML),videos:[...document.querySelectorAll('video')].map(e=>({src:e.currentSrc,poster:e.poster,duration:e.duration})),links:[...document.querySelectorAll('a')].map(e=>({text:e.textContent?.trim(),href:e.getAttribute('href')})),controls:[...document.querySelectorAll('button,input,textarea,select')].map(e=>({tag:e.tagName,label:e.getAttribute('aria-label'),title:e.getAttribute('title'),text:e.textContent?.trim().slice(0,100),placeholder:e.getAttribute('placeholder'),accept:e.getAttribute('accept')}))};
  });
  await fs.writeFile(path.join(dir,`${name}.compact.json`),JSON.stringify(data,null,2));
  await fs.writeFile(path.join(dir,`${name}.layout.jsonl`),data.nodes.map(n=>JSON.stringify(n)).join('\n'));
  await fs.writeFile(path.join(dir,`${name}.controls.json`),JSON.stringify({controls:data.controls,links:data.links,videos:data.videos},null,2));
  if(name==='desktop-reference') {
    await fs.writeFile(path.join(dir,'observed-component-rules.jsonl'),data.rules.map(r=>JSON.stringify(r)).join('\n'));
    await fs.writeFile(path.join(dir,'observed-icons.json'),JSON.stringify({icons:data.icons,symbols:data.symbols},null,2));
  }
  report.push({name,url:data.url,text:data.text.slice(-1500)});
  console.log(`CAPTURE ${name}: ${data.nodes.length} nodes, ${data.rules.length} CSS rules`);
  return data;
}
async function home(page){await page.goto('https://line.cece.com/',{waitUntil:'domcontentloaded',timeout:45000});await page.getByRole('heading',{name:'让想象 即刻实现'}).waitFor();await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(800);}
async function state(page,name,action){try{await home(page);await action();await page.waitForTimeout(500);return await collect(page,name)}catch(error){report.push({name,error:String(error)});console.log(`UNRESOLVED ${name}: ${String(error).slice(0,250)}`);}}
try {
  for(const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]) {
    const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',colorScheme:'dark',deviceScaleFactor:1,...(device==='mobile'?{isMobile:true,hasTouch:true}:{})});
    const page=await context.newPage();
    await home(page);
    const initial=await collect(page,`${device}-reference`);
    if(device==='desktop') {
      for(const v of initial.videos.filter((v,i,a)=>v.src&&a.findIndex(x=>x.src===v.src)===i).slice(0,3)) {
        const url=new URL(v.src); if(!['storyline.cece.com','cdn.taptale.ai'].includes(url.hostname))continue;
        try { const response=await context.request.get(v.src,{timeout:45000});const body=await response.body();if(response.ok()&&body.length<40*1024*1024){const file=`${createHash('sha256').update(body).digest('hex').slice(0,20)}.mp4`;await fs.mkdir(path.join(dir,'videos'),{recursive:true});await fs.writeFile(path.join(dir,'videos',file),body);report.push({video:v.src,file:`videos/${file}`,bytes:body.length});console.log(`VIDEO ${file}: ${body.length} bytes`);} }catch(error){report.push({video:v.src,error:String(error)})}
      }
      await state(page,'desktop-prompt-filled',()=>page.getByRole('button',{name:'# 假面舞会的华尔兹',exact:true}).click());
      await state(page,'desktop-mode-menu',()=>page.getByRole('button',{name:'视觉小说',exact:true}).click());
      await state(page,'desktop-prompt-modal',()=>page.getByRole('button',{name:'全屏编辑',exact:true}).click());
      await state(page,'desktop-login-reference',()=>page.getByRole('button',{name:'登录',exact:true}).click());
      await state(page,'desktop-language-reference',()=>page.getByRole('button',{name:'语言',exact:true}).click());
      await state(page,'desktop-projects-reference',()=>page.getByRole('link',{name:'项目',exact:true}).click());
      await state(page,'desktop-assets-reference',()=>page.getByRole('link',{name:'素材库',exact:true}).click());
      await state(page,'desktop-text-filter',()=>page.getByRole('button',{name:'互动文游',exact:true}).click());
      await state(page,'desktop-player-entry',()=>page.getByRole('link',{name:'机械姬 开始游玩',exact:true}).first().click());
    } else {
      const menu=initial.controls.find(c=>c.tag==='BUTTON'&&/菜单|导航|侧边/.test(c.label||''));
      if(menu)await state(page,'mobile-navigation',()=>page.getByRole('button',{name:menu.label,exact:true}).click());
      await state(page,'mobile-projects-reference',()=>page.goto('https://line.cece.com/projects',{waitUntil:'domcontentloaded'}));
      await state(page,'mobile-assets-reference',()=>page.goto('https://line.cece.com/assets',{waitUntil:'domcontentloaded'}));
    }
    await context.close();
  }
}finally{await fs.writeFile(path.join(dir,'detail-summary.json'),JSON.stringify(report,null,2));await browser.close();}
