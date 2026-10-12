import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const editorUrl = '/?session=local-demo&tab=canvas';

async function addBasicNode(page: import('@playwright/test').Page, title: string) {
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  const inspector = page.getByTestId('studio-node-inspector');
  await inspector.getByTestId('studio-node-title').fill(title);
  return inspector;
}

async function setupProtectedBranch(page: import('@playwright/test').Page) {
  await page.goto(editorUrl);
  await page.getByRole('button', { name: '变量设置' }).click();
  const vars = page.getByRole('dialog', { name: '变量设置' });
  await vars.getByRole('button', { name: '添加变量' }).click();
  await vars.getByRole('textbox', { name: '变量名称' }).fill('钥匙');
  await vars.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByRole('button', { name: '新章节' }).click();
  let inspector = await addBasicNode(page, '走廊');
  await inspector.getByRole('button', { name: '添加进入时执行' }).click();
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  inspector = await addBasicNode(page, '上锁房间');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByTestId('studio-node-base').first().click();
  await inspector.getByRole('combobox', { name: '后续节点' }).selectOption({ index: 1 });
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.react-flow__edge').last().click({ force: true });
  const edgeInspector = page.getByTestId('studio-edge-inspector');
  await edgeInspector.getByRole('button', { name: '添加条件' }).click();
  await edgeInspector.getByRole('button', { name: '关闭连接线属性' }).click();
}

test('variable key rename updates all dependent references, undo and refresh retain integrity', async ({ page }, info) => {
  await setupProtectedBranch(page);
  await page.getByRole('button', { name: '变量设置' }).click();
  const dialog = page.getByRole('dialog', { name: '变量设置' });
  await expect(dialog).toContainText('被 2 条条件／动作引用');
  await dialog.getByRole('textbox', { name: '变量键' }).fill('has_key');
  await dialog.getByRole('textbox', { name: '变量名称' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveValue('has_key');
  await expect(dialog).toContainText('被 2 条条件／动作引用');
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v050-key-reference.png', animations: 'disabled' });
  await dialog.getByRole('tab', { name: /全局变量 0/ }).click();
  await dialog.getByRole('button', { name: '添加变量' }).click();
  await dialog.getByRole('textbox', { name: '变量键' }).fill('has_key');
  await dialog.getByRole('textbox', { name: '变量名称' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog).toContainText('已被其他变量使用');
  await dialog.getByRole('textbox', { name: '变量键' }).fill('__proto__');
  await dialog.getByRole('textbox', { name: '变量名称' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog).toContainText('系统保留名称');
  await dialog.getByRole('textbox', { name: '变量键' }).fill('global_mark');
  await dialog.getByRole('textbox', { name: '变量名称' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量键' })).toHaveAttribute('aria-invalid', 'false');
  await dialog.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByTestId('studio-node-base').first().click();
  const inspector = page.getByTestId('studio-node-inspector');
  await expect(inspector.getByRole('combobox', { name: '进入时执行变量 1' })).toHaveValue('has_key');
  await inspector.getByRole('button', { name: '关闭节点属性' }).click();
  await page.locator('.react-flow__edge').last().click({ force: true });
  await expect(page.getByTestId('studio-edge-inspector').getByRole('combobox', { name: '条件变量' })).toHaveValue('has_key');
  await page.getByRole('button', { name: '关闭连接线属性' }).click();

  await page.getByRole('button', { name: '全局预览' }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await expect(preview.getByRole('button', { name: '前往 上锁房间' })).toBeEnabled();
  await page.getByRole('button', { name: '关闭全局预览' }).click();

  // Mobile hides the compact save icon; all devices must still auto-save.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('line.studio.local.v040') || '')).toContain('has_key');
  await page.reload();
  await page.getByRole('button', { name: '变量设置' }).click();
  await expect(page.getByRole('dialog', { name: '变量设置' }).getByRole('textbox', { name: '变量键' })).toHaveValue('has_key');
});

test('deleting a referenced variable requires confirmation and keeps protected branches locked', async ({ page }) => {
  await setupProtectedBranch(page);
  await page.getByRole('button', { name: '变量设置' }).click();
  const dialog = page.getByRole('dialog', { name: '变量设置' });
  await dialog.getByRole('button', { name: '移除变量 钥匙' }).click();
  await expect(dialog.getByRole('alert')).toContainText('被引用 2 次');
  await dialog.getByRole('button', { name: '取消删除' }).click();
  await expect(dialog.getByRole('textbox', { name: '变量名称' })).toHaveValue('钥匙');
  await dialog.getByRole('button', { name: '移除变量 钥匙' }).click();
  await dialog.getByRole('button', { name: '确认删除变量及引用' }).click();
  await expect(dialog).toContainText('还没有变量');
  await dialog.getByRole('button', { name: '关闭变量设置' }).click();

  await page.getByTestId('studio-node-base').first().click();
  await expect(page.getByTestId('studio-node-inspector')).toContainText('进入时执行（0）');
  await page.getByRole('button', { name: '关闭节点属性' }).click();
  await page.getByRole('button', { name: '全局预览' }).click();
  await expect(page.getByRole('dialog', { name: '本地剧情预览' }).getByRole('button', { name: '锁定 上锁房间' })).toBeDisabled();
});

test('versioned JSON export and import provide an offline backup with confirmation and undo', async ({ page }, info) => {
  const requests: string[] = [];
  const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', req => { if (req.url().startsWith('http') && new URL(req.url()).origin !== base) requests.push(req.url()); });

  await page.goto(editorUrl);
  await page.getByRole('button', { name: '新章节' }).click();
  await page.getByRole('button', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: /添加基础节点/ }).click();
  await page.getByTestId('studio-node-title').fill('雨夜存档测试');
  await page.getByRole('button', { name: '关闭节点属性' }).click();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '导出本地草稿' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^line-local-story-.*\.json$/);
  const pathname = await download.path();
  expect(pathname).toBeTruthy();
  const buffer = await fs.readFile(pathname!);
  const serialized = JSON.parse(buffer.toString('utf8'));
  expect(serialized.version).toBe(1);
  expect(serialized.document.chapters).toHaveLength(1);
  expect(serialized.document.chapters[0].nodes[1].data.title).toBe('雨夜存档测试');
  expect(buffer.toString('utf8')).not.toContain('blob:');

  await page.getByRole('button', { name: '新章节' }).click();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await page.getByTestId('studio-draft-file').setInputFiles({ name: 'story-backup.json', mimeType: 'application/json', buffer });
  const dialog = page.getByRole('dialog', { name: '导入本地草稿' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('章节：1');
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v050-draft-import.png', animations: 'disabled' });

  await dialog.getByRole('button', { name: '确认替换当前草稿' }).click();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(1);
  await expect(page.getByTestId('studio-node-base')).toContainText('雨夜存档测试');

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(2);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(1);

  await page.getByTestId('studio-draft-file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{incomplete') });
  await expect(page.getByRole('status')).toContainText('导入失败');
  await expect(page.getByRole('dialog', { name: '导入本地草稿' })).toHaveCount(0);
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(1);
  const badVariable = JSON.parse(buffer.toString('utf8'));
  badVariable.document.variables = [{ id: 'unsafe', name: 'unsafe', key: '__proto__', type: 'text', value: 'x', scope: 'story' }];
  await page.getByTestId('studio-draft-file').setInputFiles({
    name: 'unsafe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(badVariable)),
  });
  await expect(page.getByRole('status')).toContainText('导入失败');
  await expect(page.locator('.studio-chapter-tab')).toHaveCount(1);
  expect(requests).toEqual([]);
});