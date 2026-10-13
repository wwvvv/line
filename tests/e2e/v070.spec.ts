import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';

async function capture(page: import('@playwright/test').Page, project: string, name: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({
    path: 'evidence/local/' + project + '-v070-' + name + '.png',
    animations: 'disabled',
  });
}

async function createBase(page: import('@playwright/test').Page, title: string) {
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill(title);
  return inspector;
}

async function createExit(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /章节出口节点/ }).click();
  const exit = page.getByTestId('studio-node-exit');
  await expect(exit).toBeVisible();
  await expect(exit.getByRole('combobox', { name: '出口目标章节' })).not.toHaveValue('');
  return exit;
}

test('inline exit automatically creates a destination, crosses chapters, and ends at styled finale', async ({ page }, info) => {
  const errors: string[] = [], outbound: string[] = [];
  const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== base) outbound.push(req.url()); });

  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  const inspector = await createBase(page, '第一幕');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  const exit = await createExit(page);
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await expect(page.getByTestId('studio-node-inspector')).toHaveCount(0);
  await expect(exit.getByRole('combobox', { name: '出口目标章节' })).toContainText('第 2 章');
  await expect(exit.locator('.react-flow__handle.source')).toHaveCount(0);
  await capture(page, info.project.name, 'exit-inline');

  await page.locator('.studio-chapter-tab').last().click();
  const secondInspector = await createBase(page, '第二幕');
  await secondInspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /^结局/ }).click();
  const finale = page.getByRole('dialog', { name: '结局设置' });
  await expect(finale).toBeVisible();
  await finale.getByRole('textbox', { name: '结局标题' }).fill('最终结局');
  await finale.getByRole('textbox', { name: '结局描述' }).fill('故事终于落幕。');
  await finale.getByRole('button', { name: '保存', exact: true }).click();
  await finale.getByRole('button', { name: '关闭结局编辑器' }).click();
  await expect(page.getByTestId('studio-node-ending').locator('.react-flow__handle.source')).toHaveCount(0);

  await page.getByTestId('studio-node-base').click();
  await secondInspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await secondInspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.studio-chapter-tab').first().click();

  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview).toContainText('第一幕');
  await preview.getByRole('button', { name: /前往.*章节出口/ }).click();
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('目标章节：第 2 章');
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview).toContainText('第二幕');
  await capture(page, info.project.name, 'second-chapter-preview');
  await preview.getByRole('button', { name: '前往 最终结局' }).click();
  await expect(preview).toContainText('故事终于落幕');
  await expect(preview).toContainText('本地模拟结局');
  await expect(preview.getByTestId('studio-local-ending-style')).toBeVisible();
  await expect(preview.getByTestId('studio-local-ending-style').getByRole('button', { name: '存档', exact:true })).toBeVisible();
  await preview.getByRole('button', { name: '回退一步' }).click();
  await expect(preview).toContainText('第二幕');
  await preview.getByRole('button', { name: '回退一步' }).click();
  await expect(preview.getByTestId('studio-local-chapter-exit')).toBeVisible();
  await preview.getByRole('button', { name: /重新开始/ }).first().click();
  await expect(preview).toContainText('第一幕');
  await preview.getByRole('button', { name: '关闭全局预览' }).click();

  await page.reload();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await expect(page.getByTestId('studio-node-exit').getByRole('combobox', { name: '出口目标章节' })).not.toHaveValue('');
  expect(errors).toEqual([]);
  expect(outbound).toEqual([]);
});

test('invalid, absent and orphan exit targets remain safe', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  const inspector = await createBase(page, '起点');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  const exit = await createExit(page);
  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({index:1});
  await inspector.getByRole('button', {name:'关闭节点属性'}).click();
  await exit.getByRole('combobox', {name:'出口目标章节'}).selectOption('');
  await page.getByRole('button', {name:'全局预览'}).click();
  let preview = page.getByRole('dialog', {name:'本地剧情预览'});
  await preview.getByRole('button', {name:/前往.*章节出口/}).click();
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('未配置目标章节');
  await expect(preview.getByTestId('studio-local-advance-chapter')).toBeDisabled();
  await capture(page,info.project.name,'exit-no-target');
  await preview.getByRole('button',{name:'关闭全局预览'}).click();

  await page.addInitScript(() => {
    const doc={
      chapters:[{
        id:'chapter-A',title:'第 1 章',
        nodes:[
          {id:'root-A',type:'chapter',position:{x:80,y:250},data:{kind:'chapter',title:'第 1 章'}},
          {id:'exit-A',type:'story',position:{x:450,y:250},data:{kind:'exit',title:'无效出口',exitTargetChapterId:'removed-chapter'}},
        ],
        edges:[{id:'edge-A',source:'root-A',target:'exit-A',type:'smoothstep'}],
      }],
      activeChapterId:'chapter-A',variables:[],characters:[],scenes:[],
      writingNotes:{overall:'',world:'',style:''},
    };
    localStorage.setItem('line.studio.local.v040',JSON.stringify({version:1,document:doc}));
  });
  await page.goto(editorUrl);
  await page.getByRole('button',{name:'全局预览'}).click();
  preview = page.getByRole('dialog',{name:'本地剧情预览'});
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('目标章节已失效');
  await expect(preview.getByTestId('studio-local-advance-chapter')).toBeDisabled();
});

test('target chapter entrance conditions gate travel and runtime variables survive transfer', async ({page})=>{
  await page.goto(editorUrl);
  await page.getByRole('button',{name:'变量设置'}).click();
  const vars=page.getByRole('dialog',{name:'变量设置'});
  await vars.getByRole('button',{name:'添加变量'}).click();
  await vars.getByRole('button',{name:'关闭变量设置'}).click();

  await page.getByRole('button',{name:'新章节'}).click();
  const inspector=await createBase(page,'第一幕');
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();
  await createExit(page);
  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox',{name:'后续节点'}).selectOption({index:1});
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();

  await page.locator('.studio-chapter-tab').last().click();
  const second=await createBase(page,'目标章入口');
  await second.getByRole('button',{name:'关闭节点属性'}).click();
  // Hit the actual invisible interaction path instead of force-clicking the SVG group,
  // whose bounding box can overlap a neighboring node while the graph is fitting.
  await page.locator('.react-flow__edge .react-flow__edge-interaction').first().click();
  const edge=page.getByTestId('studio-edge-inspector');
  await expect(edge).toBeVisible();
  await edge.getByRole('button',{name:'添加条件'}).click();
  await expect(edge.getByRole('combobox',{name:'条件变量'})).toHaveValue('var_1');
  await edge.getByRole('button',{name:'关闭连接线属性'}).click();

  await page.locator('.studio-chapter-tab').first().click();
  await page.getByRole('button',{name:'全局预览'}).click();
  const preview=page.getByRole('dialog',{name:'本地剧情预览'});
  await preview.getByRole('button',{name:/前往.*章节出口/}).click();
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview.getByRole('status')).toContainText('尚未连接可进入');
  await expect(preview.getByTestId('studio-local-chapter-exit')).toBeVisible();
  await preview.getByRole('button',{name:'关闭全局预览'}).click();

  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('button',{name:'添加进入时执行'}).click();
  await inspector.getByRole('button',{name:'关闭节点属性'}).click();
  await page.getByRole('button',{name:'全局预览'}).click();
  await preview.getByRole('button',{name:/前往.*章节出口/}).click();
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview).toContainText('目标章入口');
  await preview.locator('summary').click();
  await expect(preview.locator('.studio-local-vars')).toContainText('true');
});
