import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';

async function capture(page: import('@playwright/test').Page, project: string, name: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + project + '-editor-' + name + '.png', animations: 'disabled' });
}

test('editor route is explicit, guest or unknown session does not inherit local editor', async ({ page }) => {
  await page.goto('/?session=unknown-id&tab=canvas');
  await expect(page.locator('.studio-root')).toHaveCount(0);
  await expect(page.locator('.home-portal')).toBeVisible();
  await page.goto(editorUrl);
  await expect(page.getByTestId('studio-editor')).toBeVisible();
  await expect(page).toHaveURL(/session=local-demo/);
  await expect(page.getByText('暂无章节 · 上方新建章节后开始')).toBeVisible();
});

test('chapter creation, node kinds and inspector edit persist through tabs in current session', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(editorUrl);
  await capture(page, info.project.name, 'empty-canvas');
  await page.getByRole('button', { name: '新章节' }).click();
  await expect(page.getByTestId('studio-chapter-card')).toHaveCount(1);
  await expect(page.getByText('第 1 章 · 0 节点')).toBeVisible();
  await capture(page, info.project.name, 'chapter');
  await page.getByRole('button', { name: '新建节点' }).click();
  const menu = page.getByRole('menu', { name: '' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await expect(page.getByTestId('studio-node-base')).toBeVisible();
  const inspector = page.getByTestId('studio-node-inspector');
  await expect(inspector).toBeVisible();
  await inspector.getByTestId('studio-node-title').fill('雪夜的第一幕');
  await inspector.getByTestId('studio-node-outline').fill('主角推开门，发现失踪的朋友。');
  await expect(page.getByTestId('studio-node-base')).toContainText('雪夜的第一幕');
  await expect(page.getByTestId('studio-node-base')).toContainText('失踪的朋友');
  await inspector.getByRole('button', { name: '新增对话' }).click();
  await inspector.getByRole('textbox', { name: '对话内容 1' }).fill('你终于来了。');
  await capture(page, info.project.name, 'basic-inspector');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await expect(inspector).toHaveCount(0);
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加视频节点/ }).click();
  await expect(page.getByTestId('studio-node-video')).toBeVisible();
  await page.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加功能节点/ }).click();
  await expect(page.getByTestId('studio-node-function')).toBeVisible();
  // Later nodes on the source site appear detached; only the first node is auto-connected.
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  // The observed function node uses a full visual editor instead of a right inspector.
  const functionDialog = page.getByRole('dialog', { name: '编辑功能节点' });
  await expect(functionDialog).toBeVisible();
  await functionDialog.getByRole('button', { name: '保存并关闭' }).click();
  await page.getByRole('button', { name: '整理布局' }).click();
  await page.getByRole('button', { name: '新章节' }).click();
  await expect(page.getByTestId('studio-chapter-card')).toHaveCount(1);
  await page.getByRole('button', { name: /第 1 章/ }).first().click();
  await expect(page.getByTestId('studio-node-base')).toBeVisible();
  expect(errors).toEqual([]);
});

test('variables are locally editable and effects available for nodes', async ({ page }) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '变量设置' }).click();
  const settings = page.getByRole('dialog', { name: '变量设置' });
  await settings.getByRole('button', { name: '添加变量' }).click();
  await expect(settings.getByRole('textbox', { name: '变量名称' })).toHaveValue('变量1');
  await settings.getByRole('textbox', { name: '变量名称' }).fill('好感度');
  await settings.getByRole('combobox', { name: '变量类型' }).selectOption('number');
  await settings.getByRole('textbox', { name: '变量默认值' }).fill('10');
  await settings.getByRole('button', { name: '关闭变量设置' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByRole('button', { name: '添加选择后效果' }).click();
  await expect(inspector).toContainText('选择后效果（1）');
  await expect(inspector.getByRole('combobox', { name: '选择后效果变量 1' })).toHaveValue('var_1');
});

test('writing workspace outline and scene/character/node sections', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '写作工作台' }).click();
  await expect(page).toHaveURL(/tab=writing/);
  const tabs = page.getByRole('navigation', { name: '写作工作台模块' });
  await expect(page.getByRole('textbox', { name: '整体大纲' })).toBeVisible();
  await page.getByRole('textbox', { name: '整体大纲' }).fill('暴雪围城的三幕结构');
  await page.getByRole('button', { name: '世界观' }).click();
  await page.getByRole('textbox', { name: '世界观' }).fill('架空北方城邦');
  await capture(page, info.project.name, 'writing-outline');
  await tabs.getByRole('button', { name: '角色' }).click();
  await page.getByRole('button', { name: '新增角色' }).click();
  await page.getByRole('textbox', { name: '角色名称' }).fill('主角');
  await tabs.getByRole('button', { name: '场景' }).click();
  await page.getByRole('button', { name: '新增场景' }).click();
  await page.getByRole('textbox', { name: '场景名称' }).fill('雪夜');
  await tabs.getByRole('button', { name: '节点' }).click();
  await expect(page.getByText('雪夜的第一幕')).toHaveCount(0);
  await expect(page.getByText('（基础节点：待写）')).toBeVisible();
  await tabs.getByRole('button', { name: '大纲' }).click();
  await page.getByRole('button', { name: '整体大纲' }).click();
  await expect(page.getByRole('textbox', { name: '整体大纲' })).toHaveValue('暴雪围城的三幕结构');
});

test('art canvas empty state, context creation and no asset upload', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '无限画布' }).click();
  await expect(page).toHaveURL(/tab=art-canvas/);
  await expect(page.getByTestId('studio-art-empty')).toBeVisible();
  await capture(page, info.project.name, 'art-empty');
  await page.getByRole('button', { name: '资产管理' }).click();
  await expect(page.getByText('当前会话有 0 个视觉节点')).toBeVisible();
  await page.getByRole('button', { name: '关闭资产管理' }).click();
  await page.locator('.studio-visual-canvas .react-flow__pane').click({ button: 'right', position: { x: 130, y: 170 } });
  await expect(page.getByRole('menu', { name: '' })).toBeVisible();
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await expect(page.locator('.studio-media-node')).toHaveCount(1);
  await expect(page.getByTestId('studio-art-empty')).toHaveCount(0);
  await page.getByRole('button', { name: '移除节点' }).click();
  await expect(page.getByTestId('studio-art-empty')).toBeVisible();
});

test('UI designer direction and page types are reactive', async ({ page }, info) => {
  await page.goto(editorUrl);
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '界面设置' }).click();
  await expect(page).toHaveURL(/tab=ui-settings/);
  await expect(page.getByTestId('studio-ui-settings')).toBeVisible();
  await expect(page.getByRole('button', { name: '开始游戏', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '竖屏' }).click();
  await expect(page.getByRole('button', { name: '竖屏' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('textbox', { name: '按钮文案' }).fill('启程');
  const previewButton = page.getByRole('button', { name: '启程', exact: true });
  await expect(previewButton).toBeVisible();
  const beforeSize = await previewButton.boundingBox();
  await page.getByRole('spinbutton', { name: '按钮宽度' }).fill('65');
  const afterSize = await previewButton.boundingBox();
  expect(afterSize?.width ?? 0).toBeGreaterThan((beforeSize?.width ?? 0) + 10);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('本地界面参数');
  await capture(page, info.project.name, 'ui-settings');
  await page.getByRole('spinbutton', { name: '按钮字号' }).fill('16');
  await expect(page.getByText('尚未保存 · 无真实发布接口')).toBeVisible();
  await page.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '游戏界面' }).click();
  await expect(page.getByTestId('studio-game-dialogue-text')).toHaveText('这里是对话文本示例');
  await page.getByRole('button', { name: '右', exact: true }).click();
  await page.getByRole('button', { name: '底', exact: true }).click();
  await expect(page.getByTestId('studio-game-dialogue-region')).toHaveCSS('text-align', 'right');
  await expect(page.locator('.studio-game-dialogue-layout')).toHaveCSS('justify-content', 'flex-end');
  await page.getByRole('button', { name: '丢弃改动' }).click();
  await expect(page.getByRole('button', { name: '竖屏' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '起始页' }).click();
  await expect(page.getByRole('button', { name: '启程', exact: true })).toBeVisible();
});

test('switching top-level modules preserves in-memory visual and UI drafts', async ({ page }) => {
  await page.goto(editorUrl);
  const nav = page.getByRole('navigation', { name: '创作模块' });
  await nav.getByRole('button', { name: '无限画布' }).click();
  await expect(page.getByTestId('studio-art-empty')).toBeVisible();
  await page.locator('.studio-visual-canvas .react-flow__pane').click({ button: 'right', position: { x: 130, y: 170 } });
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await expect(page.locator('.studio-media-node')).toBeVisible();

  await nav.getByRole('button', { name: '写作工作台' }).click();
  await page.getByRole('navigation', { name: '写作工作台模块' }).getByRole('button', { name: '角色' }).click();
  await expect(page.getByRole('button', { name: '新增角色' })).toBeVisible();
  await nav.getByRole('button', { name: '无限画布' }).click();
  await expect(page.locator('.studio-media-node')).toBeVisible();

  await nav.getByRole('button', { name: '界面设置' }).click();
  await page.getByRole('textbox', { name: '按钮文案' }).fill('继续旅途');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await nav.getByRole('button', { name: '剧情树' }).click();
  await nav.getByRole('button', { name: '界面设置' }).click();
  await expect(page.getByRole('button', { name: '继续旅途', exact: true })).toBeVisible();
  await expect(page.getByText('已保存本地演示参数')).toBeVisible();

  await nav.getByRole('button', { name: '写作工作台' }).click();
  await expect(page.getByRole('button', { name: '新增角色' })).toBeVisible();
});

test('preview and publication display explicit unsupported states, and editor has no external writes', async ({ page }) => {
  const errors: string[] = [], outbound: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const expectedOrigin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => { const url = request.url(); if (/^https?:/.test(url) && new URL(url).origin !== expectedOrigin) outbound.push(url); });
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '全局预览' }).click();
  await expect(page.getByRole('dialog', { name: '本地剧情预览' })).toBeVisible();
  await page.getByRole('button', { name: '关闭全局预览' }).click();
  await page.getByRole('button', { name: '发布作品' }).click();
  await expect(page.getByRole('dialog', { name: '发布作品' })).toContainText('不会对外公开');
  await page.getByRole('button', { name: '知道了' }).click();
  await expect(page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).resolves.toBe(true);
  expect(errors).toEqual([]);
  expect(outbound).toEqual([]);
});
