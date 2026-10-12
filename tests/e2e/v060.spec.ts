import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = '/?session=local-demo&tab=canvas';

async function addFunctionNode(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加功能节点/ }).click();
  const editor = page.getByRole('dialog', { name: '编辑功能节点' });
  await expect(editor).toBeVisible();
  return editor;
}

test('function editor reproduces the observed modal, preview stage and element properties', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.getByRole('button', { name: '变量设置' }).click();
  const variables = page.getByRole('dialog', { name: '变量设置' });
  await variables.getByRole('button', { name: '添加变量' }).click();
  await variables.getByRole('textbox', { name: '变量名称' }).fill('能量');
  await variables.getByRole('combobox', { name: '变量类型' }).selectOption('number');
  await variables.getByRole('textbox', { name: '变量默认值' }).fill('12');
  await variables.getByRole('button', { name: '关闭变量设置' }).click();

  const editor = await addFunctionNode(page);
  await expect(editor.getByTestId('function-node-properties')).toBeVisible();
  await expect(editor.getByTestId('function-stage')).toBeVisible();
  await editor.getByRole('textbox', { name: '功能节点标题' }).fill('控制面板');
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v060-empty-stage.png', animations: 'disabled' });

  await editor.getByRole('button', { name: /添加按钮/ }).click();
  const buttonProperties = editor.getByTestId('function-button-properties');
  await expect(buttonProperties).toBeVisible();
  await buttonProperties.getByRole('textbox', { name: '功能按钮名称' }).fill('开启大门');
  await buttonProperties.getByRole('button', { name: '按钮底色 #f5ce4d' }).click();
  await buttonProperties.getByRole('spinbutton', { name: '按钮宽度（%）' }).fill('32');
  await buttonProperties.getByRole('checkbox', { name: '描边' }).check();
  await expect(editor.getByTestId('function-stage-button')).toContainText('开启大门');
  await expect(editor.getByTestId('function-stage-button')).toHaveCSS('background-color', 'rgb(245, 206, 77)');

  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v060-button-style.png', animations: 'disabled' });
  const before = Number(await buttonProperties.getByRole('spinbutton', { name: '按钮 X（%）' }).inputValue());
  const element = editor.getByTestId('function-stage-button');
  const bounds = await element.boundingBox();
  expect(bounds).toBeTruthy();
  if (bounds) {
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 30, bounds.y + bounds.height / 2 - 12, { steps: 5 });
    await page.mouse.up();
  }
  const after = Number(await buttonProperties.getByRole('spinbutton', { name: '按钮 X（%）' }).inputValue());
  expect(after).toBeGreaterThan(before);

  await editor.getByRole('button', { name: '添加计数器' }).click();
  const counterProperties = editor.getByTestId('function-counter-properties');
  await counterProperties.getByRole('combobox', { name: '计数器绑定变量' }).selectOption('var_1');
  await counterProperties.getByRole('textbox', { name: '计数器显示名' }).fill('能量值');
  await expect(editor.getByTestId('function-stage-counter')).toContainText('能量值: 12');
  await counterProperties.getByRole('checkbox', { name: '去掉文本底色' }).check();
  await editor.getByRole('group', { name: '功能舞台缩放' }).getByRole('button', { name: '1.5x' }).click();
  await expect(editor.getByRole('button', { name: '1.5x' })).toHaveAttribute('aria-pressed', 'true');

  await editor.getByRole('button', { name: /添加文本框/ }).click();
  await editor.getByRole('textbox', { name: '功能舞台文本内容' }).fill('选择你的道路');
  await expect(editor.getByTestId('function-stage-text')).toContainText('选择你的道路');
  await editor.getByRole('button', { name: /添加贴图/ }).click();
  await expect(editor.getByTestId('function-stage-media')).toHaveCount(1);
  await expect(editor.getByTestId('function-media-properties')).toContainText('占位');

  await editor.getByRole('button', { name: '保存并关闭' }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByTestId('studio-node-function')).toContainText('1 按钮 · 1 计数器');
  await page.reload();
  await page.getByTestId('studio-node-function').click();
  const restored = page.getByRole('dialog', { name: '编辑功能节点' });
  await expect(restored.getByRole('textbox', { name: '功能节点标题' })).toHaveValue('控制面板');
  await expect(restored.getByTestId('function-stage-button')).toContainText('开启大门');
  await expect(restored.getByTestId('function-stage-counter')).toContainText('能量值: 12');
  await expect(restored.getByTestId('function-stage-text')).toContainText('选择你的道路');
  expect(errors).toEqual([]);
});

test('function editor closing discards unsaved edits and save/preview runs only locally', async ({ page }) => {
  const outbound: string[] = [];
  const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== base) outbound.push(request.url());
  });
  await page.goto(url);
  const editor = await addFunctionNode(page);
  await editor.getByRole('button', { name: /添加按钮/ }).click();
  await editor.getByRole('textbox', { name: '功能按钮名称' }).fill('尚未保存');
  await editor.getByRole('button', { name: '关闭功能节点编辑器' }).click();
  const warning = page.getByRole('alertdialog', { name: '放弃未保存的修改？' });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('关闭后本次编辑不保存');
  await warning.getByRole('button', { name: '继续编辑' }).click();
  await expect(editor.getByRole('textbox', { name: '功能按钮名称' })).toHaveValue('尚未保存');
  await editor.getByRole('button', { name: '关闭功能节点编辑器' }).click();
  await warning.getByRole('button', { name: '放弃修改' }).click();
  await expect(editor).toHaveCount(0);

  await page.getByTestId('studio-node-function').click();
  await expect(editor.getByRole('button', { name: /添加按钮 0/ })).toBeVisible();
  await editor.getByRole('button', { name: /添加按钮/ }).click();
  await editor.getByRole('textbox', { name: '功能按钮名称' }).fill('已保存按钮');
  await editor.getByRole('button', { name: '保存并预览' }).click();
  await expect(page.getByRole('dialog', { name: '本地剧情预览' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: '本地剧情预览' })).toContainText('独立开发的离线剧情模拟器');
  await page.getByRole('button', { name: '关闭全局预览' }).click();
  await page.getByTestId('studio-node-function').click();
  await expect(editor.getByTestId('function-stage-button')).toContainText('已保存按钮');
  expect(outbound).toEqual([]);
});

test('function-stage counter bindings follow variable key rename and safely detach on deletion', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: '变量设置' }).click();
  const vars = page.getByRole('dialog', { name: '变量设置' });
  await vars.getByRole('button', { name: '添加变量' }).click();
  await vars.getByRole('textbox', { name: '变量名称' }).fill('体力');
  await vars.getByRole('button', { name: '关闭变量设置' }).click();

  const editor = await addFunctionNode(page);
  await editor.getByRole('button', { name: '添加计数器' }).click();
  await editor.getByRole('combobox', { name: '计数器绑定变量' }).selectOption('var_1');
  await editor.getByRole('textbox', { name: '计数器显示名' }).fill('体力');
  await editor.getByRole('button', { name: '保存并关闭' }).click();

  await page.getByRole('button', { name: '变量设置' }).click();
  await expect(vars).toContainText('被 1 条条件／动作引用');
  await vars.getByRole('textbox', { name: '变量键' }).fill('stamina');
  await vars.getByRole('textbox', { name: '变量名称' }).click();
  await vars.getByRole('button', { name: '关闭变量设置' }).click();
  await page.getByTestId('studio-node-function').click();
  await editor.getByTestId('function-stage-counter').click();
  await expect(editor.getByRole('combobox', { name: '计数器绑定变量' })).toHaveValue('stamina');
  await editor.getByRole('button', { name: '保存并关闭' }).click();

  await page.getByRole('button', { name: '变量设置' }).click();
  await vars.getByRole('button', { name: '移除变量 体力' }).click();
  await expect(vars.getByRole('alert')).toContainText('被引用 1 次');
  await vars.getByRole('button', { name: '确认删除变量及引用' }).click();
  await vars.getByRole('button', { name: '关闭变量设置' }).click();
  await page.getByTestId('studio-node-function').click();
  await editor.getByTestId('function-stage-counter').click();
  await expect(editor.getByRole('combobox', { name: '计数器绑定变量' })).toHaveValue('');
  await expect(editor.getByTestId('function-stage-counter')).toContainText('体力');
});

test('legacy v0.5 function nodes render with stage defaults without losing buttons or counters', async ({ page }) => {
  await page.addInitScript(() => {
    const root = {
      id: 'chapter-old', title: '第 1 章',
      nodes: [
        { id: 'root-old', position: { x:80,y:250 }, type:'chapter',
          data: { kind:'chapter', title:'第 1 章', outline:'', scene:'', transition:'无', dialogues:[], effects:[], next:'', background:'',
            entryActions:[], choiceActions:[], videoSkip:false,videoAutoAdvance:false,videoName:'',videoUrl:'',functionButtons:[],counters:[] } },
        { id: 'function-old', position: { x:450,y:250 }, type:'story',
          data: { kind:'function', title:'旧版功能节点', outline:'', scene:'', transition:'无', dialogues:[], effects:[], next:'', background:'',
            entryActions:[],choiceActions:[],videoSkip:false,videoAutoAdvance:false,videoName:'',videoUrl:'',
            functionButtons:[{id:'button-old',label:'旧版按钮',targetId:'',operations:[]}], counters:['旧版计数器'] } },
      ],edges:[{id:'old-edge',source:'root-old',target:'function-old',type:'smoothstep'}],
    };
    localStorage.setItem('line.studio.local.v040',JSON.stringify({version:1,document:{
      chapters:[root],activeChapterId:'chapter-old',variables:[],characters:[],scenes:[],writingNotes:{overall:'',world:'',style:''},
    }}));
  });
  await page.goto(url);
  await page.getByTestId('studio-node-function').click();
  const editor = page.getByRole('dialog', { name:'编辑功能节点' });
  await expect(editor.getByTestId('function-stage-button')).toContainText('旧版按钮');
  await expect(editor.getByTestId('function-stage-counter')).toContainText('旧版计数器');
  await editor.getByRole('button', { name:'保存并关闭' }).click();
  await page.reload();
  await expect(page.getByTestId('studio-node-function')).toContainText('1 按钮 · 1 计数器');
  await page.getByTestId('studio-node-function').click();
  await expect(editor.getByTestId('function-stage-button')).toContainText('旧版按钮');
});
