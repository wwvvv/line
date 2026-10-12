import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test('authenticated UI fixture reproduces project creation choices, no account or API activity', async ({ page }, testInfo) => {
  const writes: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && request.method() !== 'HEAD') writes.push(request.url()); });
  await page.goto('/projects?demo=auth');
  await expect(page.getByText('· 个人空间')).toBeVisible();
  await expect(page.getByText('还没有项目')).toBeVisible();
  await expect(page.getByRole('button', { name: '登录', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '新建项目', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '在个人空间新建项目' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByPlaceholder('给项目起个名字')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: '视觉小说' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radio', { name: /竖版/ })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('button', { name: '创建', exact: true })).toBeDisabled();
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: `evidence/local/${testInfo.project.name}-signed-in-create.png`, animations: 'disabled' });
  await dialog.getByRole('radio', { name: '测测-答题' }).click();
  await dialog.getByRole('radio', { name: /横版/ }).click();
  await expect(dialog.getByRole('radio', { name: '测测-答题' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByRole('radio', { name: /横版/ })).toHaveAttribute('aria-checked', 'true');
  await dialog.getByPlaceholder('给项目起个名字').fill('LINE reverse UI test');
  await dialog.getByRole('button', { name: '创建', exact: true }).click();
  await expect(page).toHaveURL(/session=local-demo&tab=canvas/);
  await expect(page.getByTestId('studio-editor')).toBeVisible();
  await expect(page.getByText('暂无章节 · 上方新建章节后开始')).toBeVisible();
  expect(writes).toEqual([]);
  await page.reload();
  await expect(page.getByTestId('studio-editor')).toBeVisible();
});

test('create project Escape/cancel reset and local signed-in navigation remain isolated', async ({ page }, testInfo) => {
  await page.goto('/projects?demo=auth');
  await page.getByRole('button', { name: '新建项目' }).click();
  const dialog = page.getByRole('dialog', { name: '在个人空间新建项目' });
  await dialog.getByPlaceholder('给项目起个名字').fill('Should be cleared');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: '新建项目' }).click();
  await expect(dialog.getByPlaceholder('给项目起个名字')).toHaveValue('');
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(dialog).toHaveCount(0);
  const mobile = testInfo.project.name === 'mobile';
  if (mobile) await page.getByRole('button', { name: '打开导航菜单' }).click();
  const nav = mobile ? page.getByRole('dialog', { name: '导航菜单' }) : page.getByRole('navigation', { name: '门户导航' });
  await nav.getByRole('link', { name: '首页' }).click();
  await expect(page).toHaveURL(/\?demo=auth$/);
  if (mobile) await page.getByRole('button', { name: '打开导航菜单' }).click();
  const nextNav = mobile ? page.getByRole('dialog', { name: '导航菜单' }) : nav;
  await nextNav.getByRole('link', { name: '项目' }).click();
  await expect(page).toHaveURL(/\/projects\?demo=auth$/);
});

test('guest project creation still opens local-only login', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: '新建项目' }).click();
  await expect(page.getByRole('dialog', { name: 'Storyline' })).toContainText('手机号登录 / 注册');
  await expect(page.getByText('在个人空间新建项目')).toHaveCount(0);
});
