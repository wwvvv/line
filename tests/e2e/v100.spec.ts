import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';

async function shot(page: import('@playwright/test').Page, device: string, name: string) {
  await fs.mkdir('evidence/local', {recursive:true});
  await page.screenshot({path:'evidence/local/'+device+'-v100-'+name+'.png',animations:'disabled'});
}

test('source-inspired start and menu screens render and lead to the correct local actions', async ({page},info)=>{
  const outward:string[]=[];
  const base=new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request',req=>{if(/^https?:/.test(req.url()) && new URL(req.url()).origin!==base)outward.push(req.url());});
  await page.goto(editorUrl);
  await page.getByRole('button',{name:'全局预览'}).click();
  const dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  const nav=dialog.getByRole('navigation',{name:'预览模块'});
  await nav.getByRole('button',{name:'起始页',exact:true}).click();
  const start=dialog.getByTestId('studio-preview-start');
  await expect(start.getByRole('button')).toHaveCount(2);
  await expect(start.locator('.studio-book-title')).toHaveCount(0);
  const startButton=start.getByRole('button',{name:'开始游戏',exact:true});
  await expect(startButton).toBeVisible();
  await expect(startButton).toHaveCSS('background-color','rgb(255, 255, 255)');
  await shot(page,info.project.name,'source-start-landscape');
  await startButton.click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();

  await nav.getByRole('button',{name:'菜单',exact:true}).click();
  const menu=dialog.getByTestId('studio-preview-menu');
  await expect(menu.getByText('菜单',{exact:true})).toBeVisible();
  const buttons=menu.getByRole('button');
  await expect(buttons).toHaveCount(4);
  await expect(buttons.nth(0)).toHaveText('读档');
  await expect(buttons.nth(1)).toHaveText('存档');
  await expect(buttons.nth(2)).toHaveText('重新开始');
  await expect(buttons.nth(3)).toHaveText('返回');
  await expect(buttons.first()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await shot(page,info.project.name,'source-menu-landscape');

  await menu.getByRole('button',{name:'读档',exact:true}).click();
  await expect(dialog.getByTestId('studio-save-load')).toBeVisible();
  await expect(dialog.getByRole('tab',{name:'读档'})).toHaveAttribute('aria-selected','true');
  await dialog.getByTestId('studio-save-load').getByRole('button',{name:'取消',exact:true}).click();
  await nav.getByRole('button',{name:'菜单',exact:true}).click();
  await menu.getByRole('button',{name:'存档',exact:true}).click();
  await expect(dialog.getByRole('tab',{name:'存档',exact:true})).toHaveAttribute('aria-selected','true');
  await dialog.getByTestId('studio-save-load').getByRole('button',{name:'取消',exact:true}).click();

  await nav.getByRole('button',{name:'菜单',exact:true}).click();
  await menu.getByRole('button',{name:'返回',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();
  await nav.getByRole('button',{name:'菜单',exact:true}).click();
  await menu.getByRole('button',{name:'重新开始',exact:true}).click();
  await expect(dialog.getByTestId('studio-local-player')).toBeVisible();

  await nav.getByRole('button',{name:'菜单',exact:true}).click();
  await dialog.getByRole('group',{name:'预览方向'}).getByRole('button',{name:'竖屏'}).click();
  await expect(dialog).toHaveClass(/studio-preview-portrait/);
  await expect(menu.getByRole('button')).toHaveCount(4);
  await shot(page,info.project.name,'source-menu-portrait');
  expect(outward).toEqual([]);
});

test('UI settings persist edited start/menu visuals to the same preview, through reload and draft export', async ({page},info)=>{
  await page.goto(editorUrl);
  const nav=page.getByRole('navigation',{name:'创作模块'});
  await nav.getByRole('button',{name:'界面设置'}).click();
  const ui=page.getByTestId('studio-ui-settings');
  await expect(ui.getByTestId('studio-book-start').getByRole('button')).toHaveCount(2);
  await expect(ui.getByRole('textbox',{name:'起始页标题'})).toHaveValue('');
  await ui.getByRole('textbox',{name:'起始页标题'}).fill('星海漂流');
  await ui.getByRole('textbox',{name:'按钮文案'}).fill('启航');
  await ui.getByRole('button',{name:'背景色 #5689eb'}).click();
  await ui.getByRole('spinbutton',{name:'按钮宽度'}).fill('35');
  await ui.getByRole('button',{name:'竖屏'}).click();
  await ui.getByRole('button',{name:'保存',exact:true}).click();
  await expect(ui.getByText('已保存本地演示参数')).toBeVisible();
  await shot(page,info.project.name,'ui-designer-title');

  await ui.getByRole('navigation',{name:'界面设计类型'}).getByRole('button',{name:'菜单'}).click();
  await expect(ui.getByTestId('studio-book-menu').getByRole('button')).toHaveCount(4);
  await ui.getByRole('combobox',{name:'选择菜单按钮'}).selectOption('load');
  await ui.getByRole('textbox',{name:'按钮文案'}).fill('读取历史');
  await ui.getByRole('button',{name:'背景色 #29bd82'}).click();
  await ui.getByRole('button',{name:'保存',exact:true}).click();

  await nav.getByRole('button',{name:'剧情树'}).click();
  await page.getByRole('button',{name:'全局预览'}).click();
  let dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await expect(dialog).toHaveClass(/studio-preview-portrait/);
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start')).toContainText('星海漂流');
  const button=dialog.getByTestId('studio-preview-start').getByRole('button',{name:'启航'});
  await expect(button).toHaveCSS('background-color','rgb(86, 137, 235)');
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'菜单'}).click();
  const menu=dialog.getByTestId('studio-preview-menu');
  await expect(menu.getByRole('button',{name:'读取历史'})).toHaveCSS('background-color','rgb(41, 189, 130)');
  await shot(page,info.project.name,'custom-menu-portrait');
  await dialog.getByRole('button',{name:'关闭全局预览'}).click();

  const [download]=await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button',{name:'导出本地草稿'}).click(),
  ]);
  const path=await download.path();
  const saved=JSON.parse((await fs.readFile(path!)).toString('utf8'));
  expect(saved.document.uiDesign.startTitle).toBe('星海漂流');
  expect(saved.document.uiDesign.buttons.load.label).toBe('读取历史');
  expect(saved.document.uiDesign.orientation).toBe('portrait');
  await page.reload();
  await page.getByRole('button',{name:'全局预览'}).click();
  dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start')).toContainText('星海漂流');
  await expect(dialog.getByTestId('studio-preview-start').getByRole('button',{name:'启航'})).toBeVisible();
});

test('screen customization supports undo, redo, and legacy document defaults safely', async ({page})=>{
  await page.goto(editorUrl);
  const nav=page.getByRole('navigation',{name:'创作模块'});
  await nav.getByRole('button',{name:'界面设置'}).click();
  await page.getByRole('textbox',{name:'按钮文案'}).fill('临时启航');
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await nav.getByRole('button',{name:'剧情树'}).click();
  await page.getByRole('button',{name:'撤销'}).click();
  await page.getByRole('button',{name:'全局预览'}).click();
  let dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start').getByRole('button',{name:'开始游戏'})).toBeVisible();
  await dialog.getByRole('button',{name:'关闭全局预览'}).click();
  await page.getByRole('button',{name:'重做'}).click();
  await page.getByRole('button',{name:'全局预览'}).click();
  dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start').getByRole('button',{name:'临时启航'})).toBeVisible();
  await dialog.getByRole('button',{name:'关闭全局预览'}).click();

  await page.addInitScript(()=>{
    const original={
      chapters:[],activeChapterId:null,variables:[],characters:[],scenes:[],
      writingNotes:{overall:'',world:'',style:''},
      uiDesign:{
        startTitle:'旧版标题',startBackground:'not-a-color',menuBackground:'#112233',
        startTitleFontSize:999,
        orientation:'broken',
        buttons:{start:{label:'<img src=x onerror=alert(1)>',fill:'javascript:alert(1)',width:999}},
      },
    };
    localStorage.setItem('line.studio.local.v040',JSON.stringify({version:1,document:original}));
  });
  await page.goto(editorUrl);
  await page.getByRole('button',{name:'全局预览'}).click();
  dialog=page.getByRole('dialog',{name:'本地剧情预览'});
  await dialog.getByRole('navigation',{name:'预览模块'}).getByRole('button',{name:'起始页'}).click();
  await expect(dialog.getByTestId('studio-preview-start')).toContainText('旧版标题');
  await expect(dialog.getByTestId('studio-preview-start').getByRole('button')).toHaveCSS('background-color','rgb(255, 195, 38)');
  await expect(dialog).toHaveClass(/studio-preview-landscape/);
  expect(await dialog.getByTestId('studio-preview-start').locator('img').count()).toBe(0);
});
