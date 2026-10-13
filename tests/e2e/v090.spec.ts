import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import type { Page } from '@playwright/test';

const editorUrl = '/?session=local-demo&tab=canvas';
const SAVE_KEY = 'line.studio.local.game-saves.v090';

async function localScreenshot(page: Page, project: string, label: string) {
  await fs.mkdir('evidence/local', { recursive:true });
  await page.screenshot({path:'evidence/local/'+project+'-v090-'+label+'.png',animations:'disabled'});
}
async function chapterWithTwoNodes(page: Page) {
  await page.goto(editorUrl);
  await page.getByRole('button',{name:'新章节'}).click();
  const inspector=page.getByTestId('studio-node-inspector');
  for(const title of ['雨夜序章','岔路口']) {
    await page.getByRole('button',{name:'新建节点'}).click();
    await page.getByRole('menuitem',{name:/添加基础节点/}).click();
    await inspector.getByTestId('studio-node-title').fill(title);
    await inspector.getByRole('button',{name:'关闭节点属性'}).click();
  }
  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('combobox',{name:'后续节点'}).selectOption({index:1});
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();
}
async function openPreview(page: Page) {
  await page.getByRole('button',{name:'全局预览'}).click();
  const dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await expect(dialog).toBeVisible();
  return dialog;
}

test('preview has five source-observed modules, two orientations and 30 paged slots', async ({page},info)=>{
  await page.goto(editorUrl);
  const dialog=await openPreview(page);
  const modules=dialog.getByRole('navigation',{name:'预览模块'});
  for(const label of ['片头','起始页','游戏界面','菜单','读/存档']) {
    await expect(modules.getByRole('button',{name:label,exact:true})).toBeVisible();
  }
  await modules.getByRole('button',{name:'片头'}).click();
  await expect(dialog.getByTestId('studio-preview-opening')).toBeVisible();
  await dialog.getByRole('button',{name:'进入起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start')).toBeVisible();
  await dialog.getByTestId('studio-preview-start').getByRole('button',{name:'开始游戏'}).click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();

  const direction=dialog.getByRole('group',{name:'预览方向'});
  await direction.getByRole('button',{name:'竖屏'}).click();
  await expect(direction.getByRole('button',{name:'竖屏'})).toHaveAttribute('aria-pressed','true');
  await expect(dialog).toHaveClass(/studio-preview-portrait/);
  await direction.getByRole('button',{name:'横屏'}).click();
  await expect(dialog).toHaveClass(/studio-preview-landscape/);

  await modules.getByRole('button',{name:'菜单',exact:true}).click();
  await expect(dialog.getByTestId('studio-preview-menu')).toBeVisible();
  await dialog.getByTestId('studio-preview-menu').getByRole('button',{name:'读档',exact:true}).click();
  const panel=dialog.getByTestId('studio-save-load');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('tab',{name:'读档'})).toHaveAttribute('aria-selected','true');
  await expect(panel.locator('.studio-save-slot-grid button')).toHaveCount(6);
  await expect(panel.getByRole('button',{name:'存档位 1 空'})).toBeDisabled();
  await localScreenshot(page,info.project.name,'empty-load');

  for(let i=2;i<=5;i++) {
    await panel.getByRole('button',{name:'下一页'}).click();
    await expect(panel.getByText('第 '+i+' / 5 页')).toBeVisible();
  }
  await expect(panel.getByRole('button',{name:'下一页'})).toBeDisabled();
  await expect(panel.getByRole('button',{name:'存档位 30 空'})).toBeDisabled();
  await panel.getByRole('tab',{name:'存档',exact:true}).click();
  await expect(panel.getByRole('button',{name:'存档位 25 空'})).toBeEnabled();
  await panel.getByRole('button',{name:'取消',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();
});

test('save and load preserve chapter, variables and progress across browser reloads', async ({page},info)=>{
  await chapterWithTwoNodes(page);
  await page.getByRole('button',{name:'变量设置'}).click();
  const vars=page.getByRole('dialog',{name:'变量设置'});
  await vars.getByRole('button',{name:'添加变量'}).click();
  await vars.getByRole('textbox',{name:'变量名称'}).fill('道具');
  await vars.getByRole('button',{name:'关闭变量设置'}).click();
  const inspector=page.getByTestId('studio-node-inspector');
  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('button',{name:'添加进入时执行'}).click();
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();

  let dialog=await openPreview(page);
  await expect(dialog.getByTestId('studio-local-player')).toContainText('雨夜序章');
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'读/存档'}).click();
  const panel=dialog.getByTestId('studio-save-load');
  await panel.getByRole('tab',{name:'存档',exact:true}).click();
  await panel.getByRole('button',{name:'存档位 1 空'}).click();
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  await expect(panel.getByRole('status')).toContainText('本地存档已写入当前浏览器');
  await expect(panel.getByRole('button',{name:'存档位 1 已保存'})).toContainText('第 1 章');
  await localScreenshot(page,info.project.name,'saved-slot');
  await panel.getByRole('button',{name:'取消',exact:true}).click();

  await dialog.getByRole('button',{name:'前往 岔路口'}).click();
  await expect(dialog.getByTestId('studio-local-player')).toContainText('岔路口');
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'读/存档'}).click();
  await panel.getByRole('button',{name:'存档位 1 已保存'}).click();
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toContainText('雨夜序章');
  await dialog.getByRole('button',{name:'关闭全局预览'}).click();

  const persisted=await page.evaluate((key)=>JSON.parse(localStorage.getItem(key) || '{}'),SAVE_KEY);
  expect(persisted.slots[0].values.var_1).toBe('true');
  expect(persisted.slots[0].steps).toBe(1);
  await page.reload();
  dialog=await openPreview(page);
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'读/存档'}).click();
  const restoredPanel=dialog.getByTestId('studio-save-load');
  await expect(restoredPanel.getByRole('button',{name:'存档位 1 已保存'})).toBeVisible();
  await restoredPanel.getByRole('button',{name:'存档位 1 已保存'}).click();
  await restoredPanel.getByRole('button',{name:'确认',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toContainText('雨夜序章');
  await dialog.locator('summary').click();
  await expect(dialog.locator('.studio-local-vars')).toContainText('true');
});

test('overwriting existing local save requires confirmation and stores new progress', async ({page})=>{
  await chapterWithTwoNodes(page);
  const dialog=await openPreview(page);
  const nav=dialog.getByRole('navigation',{name:'预览模块'});
  await nav.getByRole('button',{name:'读/存档'}).click();
  const panel=dialog.getByTestId('studio-save-load');
  await panel.getByRole('tab',{name:'存档',exact:true}).click();
  await panel.getByRole('button',{name:'存档位 1 空'}).click();
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  await panel.getByRole('button',{name:'取消',exact:true}).click();
  await dialog.getByRole('button',{name:'前往 岔路口'}).click();
  await nav.getByRole('button',{name:'读/存档'}).click();
  await panel.getByRole('tab',{name:'存档',exact:true}).click();
  await panel.getByRole('button',{name:'存档位 1 已保存'}).click();
  const before=await page.evaluate((key)=>localStorage.getItem(key),SAVE_KEY);
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  const alert=dialog.getByRole('alertdialog',{name:'覆盖现有存档？'});
  await expect(alert).toBeVisible();
  await alert.getByRole('button',{name:'取消覆盖'}).click();
  expect(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)).toBe(before);
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  await alert.getByRole('button',{name:'确认覆盖'}).click();
  await expect(panel.getByRole('status')).toContainText('本地存档已写入');
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key) || '{}'),SAVE_KEY);
  expect(saved.slots[0].steps).toBe(2);
});

test('invalid, cross-draft or unsafe saves cannot modify runtime or call original APIs', async ({page})=>{
  const outbound:string[]=[],errors:string[]=[];
  const origin=new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request',request=>{if(/^https?:/.test(request.url())&&new URL(request.url()).origin!==origin)outbound.push(request.url());});
  page.on('pageerror',error=>errors.push(error.message));
  await chapterWithTwoNodes(page);
  await page.evaluate(key=>{
    const slots=Array.from({length:30},()=>null);
    (slots as unknown[])[0]={
      chapterId:'removed-chapter',nodeId:'removed-node',steps:2,dialogueIndex:0,
      savedAt:new Date().toISOString(),values:{}
    };
    (slots as unknown[])[1]={
      chapterId:'removed-chapter',nodeId:'removed-node',steps:2,dialogueIndex:0,
      savedAt:new Date().toISOString(),values:JSON.parse('{"__proto__":"pollution"}')
    };
    localStorage.setItem(key,JSON.stringify({version:1,slots}));
  },SAVE_KEY);

  const dialog=await openPreview(page);
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'读/存档'}).click();
  const panel=dialog.getByTestId('studio-save-load');
  await expect(panel.getByRole('button',{name:'存档位 1 已保存'})).toBeEnabled();
  await expect(panel.getByRole('button',{name:'存档位 2 空'})).toBeDisabled();
  await panel.getByRole('button',{name:'存档位 1 已保存'}).click();
  await panel.getByRole('button',{name:'确认',exact:true}).click();
  await expect(panel.getByRole('status')).toContainText('已不存在');
  await expect(panel).toBeVisible();
  await panel.getByRole('button',{name:'取消',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toContainText('雨夜序章');
  expect(outbound).toEqual([]);
  expect(errors).toEqual([]);
});
