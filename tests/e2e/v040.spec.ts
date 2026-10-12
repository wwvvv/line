import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';
async function capture(page: import('@playwright/test').Page, device: string, name: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + device + '-v040-' + name + '.png', animations: 'disabled' });
}

test('observed variable dialog supports scoped names, keys, three types and initial values', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '变量设置' }).click();
  const dialog = page.getByRole('dialog', { name: '变量设置' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('tab', { name: /剧情变量 0/ })).toHaveAttribute('aria-selected', 'true');
  await dialog.getByRole('button', { name: '添加变量' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量名称' })).toHaveValue('变量1');
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveValue('var_1');
  await expect(dialog.getByRole('combobox', { name: '变量默认值' })).toHaveValue('false');
  await dialog.getByRole('textbox', { name: '变量名称' }).fill('好感度');
  await dialog.getByRole('combobox', { name: '变量类型' }).selectOption('number');
  await dialog.getByRole('textbox', { name: '变量默认值' }).fill('10');
  await capture(page, info.project.name, 'variable-dialog');
  await dialog.getByRole('tab', { name: /全局变量 0/ }).click();
  await dialog.getByRole('button', { name: '添加变量' }).click();
  await dialog.getByRole('combobox', { name: '变量类型' }).selectOption('text');
  await dialog.getByRole('textbox', { name: '变量默认值' }).fill('章节标记');
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveValue('var_2');
  await dialog.getByRole('tab', { name: /剧情变量 1/ }).click();
  await expect(dialog.getByRole('textbox', { name: '变量名称' })).toHaveValue('好感度');
  await dialog.getByRole('button', { name: '关闭变量设置' }).click();
  await expect(page.getByRole('button', { name: '变量设置' })).toContainText('2');
});

test('manual node connections, locked branch and variable operations work in local preview', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '变量设置' }).click();
  const vars = page.getByRole('dialog', { name: '变量设置' });
  await vars.getByRole('button', { name: '添加变量' }).click();
  await vars.getByRole('textbox', { name: '变量名称' }).fill('密钥已获得');
  await vars.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill('雪夜入口');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await inspector.getByTestId('studio-node-title').fill('锁住的房间');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.react-flow__edge').last().click({ force: true });
  const connection = page.getByTestId('studio-edge-inspector');
  await expect(connection).toContainText('连接线设置');
  await connection.getByRole('button', { name: '添加条件' }).click();
  await expect(connection.getByRole('combobox', { name: '条件变量' })).toHaveValue('var_1');
  await expect(connection.getByRole('combobox', { name: '条件值' })).toHaveValue('true');
  await capture(page, info.project.name, 'branch-condition');
  await connection.getByRole('button', { name: '关闭连接线属性' }).click();

  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview).toContainText('雪夜入口');
  await expect(preview.getByRole('button', { name: '锁定 锁住的房间' })).toBeDisabled();
  await page.getByRole('button', { name: '关闭全局预览' }).click();

  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('button', { name: '添加进入时执行' }).click();
  await expect(inspector.getByRole('combobox', { name: '进入时执行变量 1' })).toHaveValue('var_1');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  await expect(preview.getByRole('button', { name: '前往 锁住的房间' })).toBeEnabled();
  await preview.getByRole('button', { name: '前往 锁住的房间' }).click();
  await expect(preview).toContainText('锁住的房间');
  await preview.getByRole('button', { name: '回退一步' }).click();
  await expect(preview).toContainText('雪夜入口');
});

test('video and function nodes expose the captured independent controls', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await page.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加视频节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await expect(inspector).toContainText('编辑视频节点');
  await expect(inspector).toContainText('100MB');
  await inspector.getByRole('checkbox', { name: '播放结束后自动推进到下一节点' }).check();
  await expect(inspector.getByRole('checkbox', { name: '播放结束后自动推进到下一节点' })).toBeChecked();
  await capture(page, info.project.name, 'video-inspector');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加功能节点/ }).click();
  const functionDialog = page.getByRole('dialog', { name: '编辑功能节点' });
  await expect(functionDialog).toBeVisible();
  await functionDialog.getByRole('button', { name: /添加按钮/ }).click();
  await functionDialog.getByRole('textbox', { name: '功能按钮名称' }).fill('检查状态');
  await functionDialog.getByRole('button', { name: '添加计数器' }).click();
  await expect(functionDialog.getByTestId('function-stage-button')).toContainText('检查状态');
  await capture(page, info.project.name, 'function-inspector');
  await functionDialog.getByRole('button', { name: '保存并关闭' }).click();
  await expect(page.getByTestId('studio-node-function')).toContainText('1 按钮 · 1 计数器');
});


test('link selection is an atomic undo step; deleting nodes and edges clears dangling targets', async ({ page }) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill('第一个房间');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await inspector.getByTestId('studio-node-title').fill('第二个房间');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  const baseNodes = page.getByTestId('studio-node-base');
  await expect(baseNodes).toHaveCount(2);
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  await baseNodes.first().click();
  const target = inspector.getByRole('combobox', { name: '后续节点' });
  await target.selectOption({ index: 1 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect(baseNodes).toHaveCount(2);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);

  await baseNodes.last().click();
  await inspector.getByRole('button', { name: '删除节点' }).click();
  await expect(baseNodes).toHaveCount(1);
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await baseNodes.first().click();
  await expect(inspector.getByRole('combobox', { name: '后续节点' })).toHaveValue('');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(baseNodes).toHaveCount(2);
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await page.locator('.react-flow__edge').last().click({ force: true });
  await page.getByTestId('studio-edge-inspector').getByRole('button', { name: '删除连接线' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await baseNodes.first().click();
  await expect(inspector.getByRole('combobox', { name: '后续节点' })).toHaveValue('');
});

test('an incomplete conditional rule remains locked instead of silently allowing passage', async ({ page }) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '变量设置' }).click();
  const variables = page.getByRole('dialog', { name: '变量设置' });
  await variables.getByRole('button', { name: '添加变量' }).click();
  await variables.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByRole('button', { name: '新章节' }).click();
  for (const title of ['起点', '受保护的终点']) {
    await page.getByRole('button', { name: '新建节点' }).click();
    await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
    const inspector = page.getByTestId('studio-node-inspector');
    await inspector.getByTestId('studio-node-title').fill(title);
    await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  }
  const inspector = page.getByTestId('studio-node-inspector');
  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.react-flow__edge').last().click({ force: true });
  const edgeInspector = page.getByTestId('studio-edge-inspector');
  await edgeInspector.getByRole('button', { name: '添加条件' }).click();
  await edgeInspector.getByRole('combobox', { name: '条件变量' }).selectOption('');
  await edgeInspector.getByRole('button', { name: '关闭连接线属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview.getByRole('button', { name: '锁定 受保护的终点' })).toBeDisabled();
});

test('undo, redo and versioned browser-local recovery are isolated from the real site', async ({ page }) => {
  const outbound: string[] = [];
  const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) outbound.push(request.url()); });
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await page.getByTestId('studio-node-title').fill('浏览器草稿保留测试');
  await page.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加视频节点/ }).click();
  await expect(page.getByTestId('studio-node-video')).toHaveCount(1);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.getByTestId('studio-node-video')).toHaveCount(0);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.getByTestId('studio-node-video')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('line.studio.local.v040') || '')).toContain('浏览器草稿保留测试');
  await page.reload();
  await expect(page.getByTestId('studio-node-base')).toContainText('浏览器草稿保留测试');
  await expect(page.getByTestId('studio-node-video')).toHaveCount(1);
  expect(outbound).toEqual([]);
});
