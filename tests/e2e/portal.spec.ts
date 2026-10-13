import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

async function capture(page: import('@playwright/test').Page, name: string, project: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: `evidence/local/${project}-${name}.png`, fullPage: true, animations: 'disabled' });
}

test('portal renders local media without outbound production requests', async ({ page, baseURL }, testInfo) => {
  const failures: string[] = [];
  const external: string[] = [];
  page.on('pageerror', error => failures.push(error.message));
  const localOrigin = new URL(baseURL!).origin;
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== localOrigin) external.push(request.url());
  });
  await page.goto('/?still=1');
  await expect(page.getByRole('heading', { name: '让想象 即刻实现', exact: true })).toBeVisible();
  await expect(page.locator('.gallery-card')).toHaveCount(3);
  await page.locator('.community-footer').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => Array.from(document.images).every(image => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => scrollTo(0, 0));
  await capture(page, 'home', testInfo.project.name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(failures).toEqual([]);
  expect(external).toEqual([]);
});

test('carousel arrows and indicators', async ({ page }) => {
  await page.goto('/?still=1');
  await expect(page.getByRole('button', { name: '查看第 1 个', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '下一个', exact: true }).click();
  await expect(page.getByRole('button', { name: '查看第 2 个', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '上一个', exact: true }).click();
  await expect(page.getByRole('button', { name: '查看第 1 个', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('prompt, mode menu, fullscreen, login gate and focus', async ({ page }, testInfo) => {
  await page.goto('/?still=1');
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '# 假面舞会的华尔兹', exact: true }).click();
  await expect(page.locator('.composer-textarea')).toHaveValue(/假面舞会的华尔兹.*选择分支/s);
  await page.getByRole('button', { name: '视觉小说', exact: true }).click();
  await expect(page.getByText('选择模式：视觉小说')).toBeVisible();
  await capture(page, 'mode', testInfo.project.name);
  await page.getByRole('button', { name: /测测-答题 测测心理/ }).click();
  await expect(page.locator('.mode-trigger')).toContainText('测测-答题');
  await page.getByRole('button', { name: '全屏编辑', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('textbox', { name: '编辑提示词', exact: true }).fill('本地测试剧本');
  await capture(page, 'prompt', testInfo.project.name);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.locator('.composer-textarea')).toHaveValue('本地测试剧本');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('手机号登录 / 注册');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('login is local-only and never sends SMS', async ({ page }, testInfo) => {
  const posts: string[] = [];
  page.on('request', request => { if (request.method() === 'POST') posts.push(request.url()); });
  await page.goto('/?still=1');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await capture(page, 'login', testInfo.project.name);
  await expect(page.getByRole('button', { name: '获取验证码', exact: true })).toBeDisabled();
  await page.getByRole('textbox', { name: '手机号', exact: true }).fill('13800000000');
  await page.getByRole('button', { name: '获取验证码', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('不会发送短信');
  await page.getByPlaceholder('6 位验证码').fill('123456');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '登录 / 注册', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('登录服务尚未接入');
  expect(posts).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('13800000000');
});

test('projects and assets preserve guest write gates', async ({ page }, testInfo) => {
  await page.goto('/projects');
  await expect(page.getByText('还没有项目', { exact: true })).toBeVisible();
  await capture(page, 'projects', testInfo.project.name);
  await page.getByRole('button', { name: '新建项目', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/assets');
  await expect(page.getByRole('heading', { name: '这里还没有素材' })).toBeVisible();
  await page.getByRole('button', { name: '图片', exact: true }).click();
  await expect(page.getByRole('button', { name: '图片', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await capture(page, 'assets', testInfo.project.name);
  await page.getByRole('button', { name: '新建文件夹', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('theme, search, contact and responsive navigation', async ({ page }, testInfo) => {
  await page.goto('/?still=1');
  await page.getByRole('switch', { name: '深色模式' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await capture(page, 'light', testInfo.project.name);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('switch', { name: '深色模式' }).click();
  await page.getByRole('searchbox', { name: '搜索社区' }).fill('甜心');
  await expect(page.locator('.gallery-card')).toHaveCount(1);
  await page.getByRole('button', { name: '联系我们', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('QQ扫码入群')).toBeVisible();
  await page.keyboard.press('Escape');
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: '打开导航菜单' }).click();
    await capture(page, 'navigation', testInfo.project.name);
    await page.getByRole('dialog').getByRole('link', { name: '项目', exact: true }).click();
  } else await page.getByRole('link', { name: '项目', exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.goBack();
  await expect(page.locator('.home-portal')).toBeVisible();
});

test('work entry and malformed work URLs are explicit', async ({ page }) => {
  await page.goto('/?work=unknown-reference');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.home-portal')).toBeVisible();
  await page.goto('/?still=1');
  await page.getByRole('link', { name: '机械姬 开始游玩', exact: true }).first().click();
  await expect(page.getByRole('button', { name: '开始游戏', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '关闭作品', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).not.toHaveURL(/work=/);
});

test('attachment validation is local and limited', async ({ page }) => {
  await page.goto('/?still=1');
  await page.getByLabel('选择附件').setInputFiles({ name: 'story.md', mimeType: 'text/markdown', buffer: Buffer.from('# Local script') });
  await expect(page.locator('.attachment')).toContainText('story.md');
  await page.getByRole('button', { name: '移除 story.md' }).click();
  await expect(page.locator('.attachment')).toHaveCount(0);
  await page.getByLabel('选择附件').setInputFiles({ name: 'unsafe.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('not executable') });
  await expect(page.getByRole('status')).toContainText('不支持的文件格式');
});
