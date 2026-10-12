import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const url = '/?session=local-demo&tab=canvas';

async function createNode(page: import('@playwright/test').Page, kind: 'base' | 'exit' | 'ending', title: string) {
  await page.getByRole('button', { name: '新建节点' }).click();
  const menu = page.getByRole('menu');
  const label = kind === 'base' ? '添加基础节点' : kind === 'exit' ? '章节出口节点' : '结局';
  await menu.getByRole('menuitem', { name: kind === 'base' ? /添加基础节点/ : kind === 'exit' ? /章节出口节点/ : /^结局/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await expect(inspector).toBeVisible();
  await inspector.getByTestId('studio-node-title').fill(title);
  return inspector;
}

async function screenshot(page: import('@playwright/test').Page, device: string, state: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + device + '-v070-' + state + '.png', animations: 'disabled' });
}

test('chapter exit transitions to another chapter, reaches ending, supports backward and persists', async ({ page }, info) => {
  const errors: string[] = [], external: string[] = [];
  const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.url().startsWith('http') && new URL(request.url()).origin !== origin) external.push(request.url()); });

  await page.goto(url);
  await page.getByRole('button', { name: '新章节' }).click();
  let inspector = await createNode(page, 'base', '第一幕');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  inspector = await createNode(page, 'exit', '前往第二章');
  await expect(inspector.getByRole('combobox', { name: '出口目标章节' }).locator('option')).toHaveCount(1);
  await expect(page.getByTestId('studio-node-exit').locator('.react-flow__handle.source')).toHaveCount(0);
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '新章节' }).click();
  inspector = await createNode(page, 'base', '第二幕');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  inspector = await createNode(page, 'ending', '最终结局');
  await inspector.getByTestId('studio-node-outline').fill('故事终于落幕。');
  await expect(page.getByTestId('studio-node-ending').locator('.react-flow__handle.source')).toHaveCount(0);
  await expect(inspector).toContainText('结局设置');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.locator('.studio-chapter-tab').first().click();
  await expect(page.getByTestId('studio-node-base')).toContainText('第一幕');
  await page.getByTestId('studio-node-base').click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByTestId('studio-node-exit').click();
  await inspector.getByRole('combobox', { name: '出口目标章节' }).selectOption({ index: 1 });
  await expect(inspector.getByRole('button', { name: /查看目标章节/ })).toBeVisible();
  await screenshot(page, info.project.name, 'exit-inspector');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview).toContainText('第一幕');
  await preview.getByRole('button', { name: '前往 前往第二章' }).click();
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('目标章节：第 2 章');
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview).toContainText('第二幕');
  await expect(preview).toContainText('第 2 章');
  await screenshot(page, info.project.name, 'second-chapter-preview');
  await preview.getByRole('button', { name: '前往 最终结局' }).click();
  await expect(preview).toContainText('故事终于落幕');
  await expect(preview).toContainText('本地模拟结局');
  await preview.getByRole('button', { name: /回退一步/ }).click();
  await expect(preview).toContainText('第二幕');
  await preview.getByRole('button', { name: /回退一步/ }).click();
  await expect(preview.getByTestId('studio-local-chapter-exit')).toBeVisible();
  await preview.getByRole('button', { name: /重新开始/ }).first().click();
  await expect(preview).toContainText('第一幕');
  await preview.getByRole('button', { name: '关闭全局预览' }).click();

  await page.reload();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await page.getByTestId('studio-node-exit').click();
  await expect(inspector.getByRole('combobox', { name: '出口目标章节' })).not.toHaveValue('');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('unset and orphan chapter destinations fail safely without changing game steps', async ({ page }, info) => {
  await page.goto(url);
  await page.getByRole('button', { name: '新章节' }).click();
  const inspector = await createNode(page, 'exit', '尚未设置出口');
  await expect(inspector).toContainText('至少需要两个章节');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  let preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('未配置目标章节');
  await expect(preview.getByTestId('studio-local-advance-chapter')).toBeDisabled();
  await screenshot(page, info.project.name, 'missing-target');
  await preview.getByRole('button', { name: '关闭全局预览' }).click();

  await page.addInitScript(() => {
    const doc = {
      chapters: [{
        id: 'chapter-A', title: '第 1 章',
        nodes: [
          { id: 'root-A', type: 'chapter', position: { x: 80, y: 250 }, data: { kind: 'chapter', title: '第 1 章' } },
          { id: 'exit-A', type: 'story', position: { x: 450, y: 250 },
            data: { kind: 'exit', title: '无效出口', exitTargetChapterId: 'removed-chapter' } },
        ],
        edges: [{ id: 'edge-A', source: 'root-A', target: 'exit-A', type: 'smoothstep' }],
      }],
      activeChapterId: 'chapter-A', variables: [], characters: [], scenes: [],
      writingNotes: { overall: '', world: '', style: '' },
    };
    localStorage.setItem('line.studio.local.v040', JSON.stringify({ version: 1, document: doc }));
  });
  await page.goto(url);
  await page.getByRole('button', { name: '全局预览' }).click();
  preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview.getByTestId('studio-local-chapter-exit')).toContainText('目标章节已失效');
  await expect(preview.getByTestId('studio-local-advance-chapter')).toBeDisabled();
});

test('target entrance condition is checked; chapter transfer carries runtime variables', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('button', { name: '变量设置' }).click();
  const vars = page.getByRole('dialog', { name: '变量设置' });
  await vars.getByRole('button', { name: '添加变量' }).click();
  await vars.getByRole('textbox', { name: '变量名称' }).fill('跨章通行证');
  await vars.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByRole('button', { name: '新章节' }).click();
  let inspector = await createNode(page, 'exit', '章节出口');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '新章节' }).click();
  inspector = await createNode(page, 'base', '目标章入口');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.react-flow__edge').first().click({ force: true });
  const edge = page.getByTestId('studio-edge-inspector');
  await edge.getByRole('button', { name: '添加条件' }).click();
  await expect(edge.getByRole('combobox', { name: '条件变量' })).toHaveValue('var_1');
  await edge.getByRole('button', { name: '关闭连接线属性' }).click();

  await page.locator('.studio-chapter-tab').first().click();
  await page.getByTestId('studio-node-exit').click();
  await inspector.getByRole('combobox', { name: '出口目标章节' }).selectOption({ index: 1 });
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();

  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview.getByRole('status')).toContainText('尚未连接可进入');
  await expect(preview.getByTestId('studio-local-chapter-exit')).toBeVisible();
  await expect(preview.getByRole('button', { name: /回退一步/ })).toBeDisabled();
  await preview.getByRole('button', { name: '关闭全局预览' }).click();

  await page.getByTestId('studio-node-exit').click();
  await inspector.getByRole('button', { name: '添加进入时执行' }).click();
  await expect(inspector.getByRole('combobox', { name: '进入时执行变量 1' })).toHaveValue('var_1');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  await preview.getByTestId('studio-local-advance-chapter').click();
  await expect(preview).toContainText('目标章入口');
  await preview.locator('summary').click();
  await expect(preview.locator('.studio-local-vars')).toContainText('true');
});
