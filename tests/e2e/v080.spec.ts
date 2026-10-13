import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = '/?session=local-demo&tab=canvas';
async function capture(page: import('@playwright/test').Page, project: string, name: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({path:'evidence/local/'+project+'-v080-'+name+'.png',animations:'disabled'});
}

test('new chapter-exit uses inline destination picker and creates the next chapter in one undo step', async ({page},info)=>{
  await page.goto(url);
  await page.getByRole('button',{name:'新章节'}).click();
  await page.getByRole('button',{name:'新建节点'}).click();
  await page.getByRole('menuitem',{name:/章节出口节点/}).click();
  const exit=page.getByTestId('studio-node-exit');
  await expect(exit).toBeVisible();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  await expect(page.getByTestId('studio-node-inspector')).toHaveCount(0);
  await expect(exit.getByRole('combobox',{name:'出口目标章节'})).not.toHaveValue('');
  await expect(page.locator('.studio-story-count')).toContainText('0 节点');
  await capture(page,info.project.name,'inline-exit');

  await page.getByRole('button',{name:'撤销'}).click();
  await expect(exit).toHaveCount(0);
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(1);
  await page.getByRole('button',{name:'重做'}).click();
  await expect(exit).toBeVisible();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await page.reload();
  await expect(exit.getByRole('combobox',{name:'出口目标章节'})).not.toHaveValue('');
});

test('ending settings modal previews styling and persists text and two button states', async ({page},info)=>{
  const outbound:string[]=[];
  const origin=new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request',request=>{
    if(/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin)outbound.push(request.url());
  });

  await page.goto(url);
  await page.getByRole('button',{name:'新章节'}).click();
  await page.getByRole('button',{name:'新建节点'}).click();
  await page.getByRole('menuitem',{name:/添加基础节点/}).click();
  const inspector=page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill('终章入口');
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();

  await page.getByRole('button',{name:'新建节点'}).click();
  await page.getByRole('menuitem',{name:/^结局/}).click();
  const dialog=page.getByRole('dialog',{name:'结局设置'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('ending-stage')).toBeVisible();
  await expect(dialog.getByTestId('ending-stage-button-restart')).toContainText('回到起始页');
  await expect(dialog.getByTestId('ending-stage-button-save')).toContainText('存档');
  // End-screen buttons should have pill-like height, not collapse into thin lines.
  expect((await dialog.getByTestId('ending-stage-button-restart').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(24);
  await capture(page,info.project.name,'ending-default');

  await dialog.getByRole('textbox',{name:'结局标题'}).fill('远方灯火');
  await dialog.getByRole('textbox',{name:'结局描述'}).fill('这是一段独立本地测试的结局。');
  await dialog.getByRole('spinbutton',{name:'结局字号'}).fill('20');
  await dialog.getByRole('button',{name:'结局文字色 #f5ce4d'}).click();
  await expect(dialog.getByTestId('ending-stage')).toContainText('这是一段独立本地测试的结局。');

  const restart=dialog.getByTestId('ending-button-properties-restart');
  await restart.getByRole('textbox',{name:'回到起始页文案'}).fill('返回首页');
  await restart.getByRole('button',{name:'回到起始页底色 #5689eb'}).click();
  await expect(dialog.getByTestId('ending-stage-button-restart')).toHaveCSS('background-color','rgb(86, 137, 235)');

  const save=dialog.getByTestId('ending-button-properties-save');
  await save.getByRole('textbox',{name:'存档文案'}).fill('保存记录');
  await save.getByRole('group',{name:'存档按钮状态'}).getByRole('button',{name:'悬停'}).click();
  await save.getByRole('button',{name:'存档底色 #29bd82'}).click();
  await expect(dialog.getByTestId('ending-stage-button-save')).toHaveCSS('background-color','rgb(41, 189, 130)');
  await save.getByRole('group',{name:'存档按钮状态'}).getByRole('button',{name:'默认'}).click();
  await expect(dialog.getByTestId('ending-stage-button-save')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await capture(page,info.project.name,'ending-styled');

  await dialog.getByRole('button',{name:'开启预览'}).click();
  await dialog.getByTestId('ending-stage-button-save').click();
  await expect(dialog.getByRole('status')).toContainText('本地未接入真实游戏存档');
  await dialog.getByRole('button',{name:'保存',exact:true}).click();
  await dialog.getByRole('button',{name:'关闭结局编辑器'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.studio-story-count')).toContainText('1 结局');

  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox',{name:'后续节点'}).selectOption({index:1});
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();
  await page.getByRole('button',{name:'全局预览'}).click();
  const preview=page.getByRole('dialog',{name:'本地剧情预览'});
  await preview.getByRole('button',{name:'前往 远方灯火'}).click();
  await expect(preview.getByTestId('studio-local-ending-style')).toBeVisible();
  await expect(preview.getByRole('button',{name:'返回首页'})).toBeVisible();
  await preview.getByRole('button',{name:'保存记录'}).click();
  await expect(preview.getByTestId('studio-save-load')).toBeVisible();
  await expect(preview.getByRole('tab',{name:'存档',exact:true})).toHaveAttribute('aria-selected','true');
  await preview.getByRole('button',{name:'取消',exact:true}).click();
  await preview.getByRole('button',{name:'关闭全局预览'}).click();
  await page.reload();
  await page.getByTestId('studio-node-ending').click();
  await expect(dialog.getByRole('textbox',{name:'结局标题'})).toHaveValue('远方灯火');
  await expect(dialog.getByRole('textbox',{name:'结局描述'})).toHaveValue('这是一段独立本地测试的结局。');
  await expect(dialog.getByTestId('ending-stage-button-restart')).toHaveCSS('background-color','rgb(86, 137, 235)');
  expect(outbound).toEqual([]);
});

test('ending editor warns before discarding and legacy ending drafts load with defaults', async ({page})=>{
  await page.goto(url);
  await page.getByRole('button',{name:'新章节'}).click();
  await page.getByRole('button',{name:'新建节点'}).click();
  await page.getByRole('menuitem',{name:/^结局/}).click();
  const dialog=page.getByRole('dialog',{name:'结局设置'});
  await dialog.getByRole('textbox',{name:'结局描述'}).fill('未保存的文案');
  await dialog.getByRole('button',{name:'关闭结局编辑器'}).click();
  const warning=page.getByRole('alertdialog',{name:'放弃未保存的修改？'});
  await expect(warning).toBeVisible();
  await warning.getByRole('button',{name:'继续编辑'}).click();
  await expect(dialog.getByRole('textbox',{name:'结局描述'})).toHaveValue('未保存的文案');
  await dialog.getByRole('button',{name:'丢弃改动'}).click();
  await warning.getByRole('button',{name:'放弃修改'}).click();
  await expect(dialog).toHaveCount(0);
  await page.getByTestId('studio-node-ending').click();
  await expect(dialog.getByRole('textbox',{name:'结局描述'})).toHaveValue('');
  await dialog.getByRole('button',{name:'关闭结局编辑器'}).click();

  // v0.7 JSON drafts had no endingDesign. They must be normalized to safe defaults.
  await page.addInitScript(()=>{
    const doc={
      chapters:[{id:'legacy-chapter',title:'第 1 章',nodes:[
        {id:'legacy-root',type:'chapter',position:{x:80,y:250},data:{kind:'chapter',title:'第 1 章'}},
        {id:'legacy-ending',type:'story',position:{x:450,y:250},data:{kind:'ending',title:'旧版结局',outline:'旧版描述'}},
      ],edges:[]}],
      activeChapterId:'legacy-chapter',variables:[],characters:[],scenes:[],
      writingNotes:{overall:'',world:'',style:''},
    };
    localStorage.setItem('line.studio.local.v040',JSON.stringify({version:1,document:doc}));
  });
  await page.goto(url);
  await page.getByTestId('studio-node-ending').click();
  await expect(dialog.getByRole('textbox',{name:'结局标题'})).toHaveValue('旧版结局');
  await expect(dialog.getByTestId('ending-stage-button-restart')).toContainText('回到起始页');
  await expect(dialog.getByTestId('ending-stage-button-save')).toContainText('存档');
  await dialog.getByRole('button',{name:'保存',exact:true}).click();
  await dialog.getByRole('button',{name:'关闭结局编辑器'}).click();
  await page.reload();
  await page.getByTestId('studio-node-ending').click();
  await expect(dialog.getByRole('textbox',{name:'结局标题'})).toHaveValue('旧版结局');
});
