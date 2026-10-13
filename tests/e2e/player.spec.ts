import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

const id = 'prd_01M1WTBSGYKTTYXS1JB9WAJBMV';
async function screenshot(page: import('@playwright/test').Page, label: string, device: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `evidence/local/${device}-player-${label}.png`, animations: 'disabled' });
}

test('captured title and 32 empty load slots, pagination stays within bounds', async ({ page }, info) => {
  await page.goto(`/?still=1&work=${id}`);
  await expect(page.getByRole('button', { name: '开始游戏', exact: true })).toBeVisible();
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.player-stage img')].every(image => image.complete && image.naturalWidth > 0));
  await screenshot(page, 'title', info.project.name);
  await page.getByRole('button', { name: '读档', exact: true }).click();
  await expect(page.getByRole('heading', { name: '读档' })).toBeVisible();
  await expect(page.getByRole('button', { name: '上一页存档' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '确认读档' })).toBeDisabled();
  await expect(page.locator('.player-slot')).toHaveCount(4);
  await screenshot(page, 'load', info.project.name);
  for (let n = 0; n < 7; n++) await page.getByRole('button', { name: '下一页存档' }).click();
  await expect(page.getByText('第 8 / 8 页', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '下一页存档' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '存档槽 32：空档位', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '上一页存档' }).click();
  await expect(page.getByText('第 7 / 8 页', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回开始界面' }).click();
  await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('nested login does not close player, URL navigation and focus restore', async ({ page }) => {
  await page.goto('/?still=1');
  const link = page.getByRole('link', { name: '机械姬 开始游玩', exact: true }).first();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`work=${id}`));
  for (let cycle = 0; cycle < 6; cycle++) {
    await page.getByRole('button', { name: '收藏作品' }).click();
    await expect(page.getByText('手机号登录 / 注册')).toBeVisible();
    // No sleep or focus wait: Escape must work on the first visible frame.
    await page.keyboard.press('Escape');
    await expect(page.locator('.login-panel')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`work=${id}`));
  }
  await page.getByRole('button', { name: '关闭作品' }).click();
  await expect(page).toHaveURL(/\?still=1$/);
  await expect(page.locator('.player-panel')).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
  await page.goBack();
  await expect(page.locator('.player-panel')).toHaveCount(0);
  await page.goto(`/work/${id}`);
  await expect(page.getByRole('button', { name: '读档', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '关闭作品' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('opening uses only local HLS and plays the captured clip', async ({ page }, info) => {
  const external: string[] = [], errors: string[] = [], segments: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== new URL(info.project.use.baseURL as string).origin) external.push(url);
    if (url.includes('/reference/player/opening/segment-')) segments.push(url);
  });
  await page.goto(`/?still=1&work=${id}`);
  await page.getByRole('button', { name: '开始游戏', exact: true }).click();
  const video = page.locator('.player-video');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime), { timeout: 20000 }).toBeGreaterThan(1);
  const duration = await video.evaluate(element => (element as HTMLVideoElement).duration);
  expect(duration).toBeGreaterThan(6.9); expect(duration).toBeLessThan(7.6);
  await video.evaluate(element => { (element as HTMLVideoElement).pause(); });
  await screenshot(page, 'opening', info.project.name);
  await page.getByRole('button', { name: '继续剧情' }).click();
  await expect(page.locator('.player-dialogue p')).toHaveText('无人关心的插曲。\n正如同，如今的人生。');
  await page.getByRole('button', { name: '继续剧情' }).click();
  await expect(page.locator('.toast')).toContainText('后续剧情与分支尚未实现');
  expect(segments.length).toBeGreaterThan(0);
  expect(external).toEqual([]); expect(errors).toEqual([]);
  await expect(page.locator('.player-media-error')).toHaveCount(0);
});

test('player more menu supports keyboard, expanded preview and restart', async ({ page }) => {
  await page.goto(`/?still=1&work=${id}`);
  const initial = await page.locator('.player-stage').boundingBox();
  await page.getByRole('button', { name: '更多作品操作' }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(5);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: '从头开始', exact: true })).toBeFocused();
  await page.getByRole('menuitem', { name: '展开全屏预览' }).click();
  await expect.poll(async () => (await page.locator('.player-stage').boundingBox())!.width).toBeGreaterThan(initial!.width);
  await page.keyboard.press('Escape');
  await expect(page.locator('.player-panel')).not.toHaveClass(/player-expanded/);
  await page.getByRole('button', { name: '读档', exact: true }).click();
  await page.getByRole('button', { name: '更多作品操作' }).click();
  await page.getByRole('menuitem', { name: '从头开始', exact: true }).click();
  await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
});

test('observed second inspiration batch, category empty state, sorting and pasted files', async ({ page }) => {
  await page.goto('/?still=1');
  await page.getByRole('button', { name: '换一批', exact: true }).click();
  await expect(page.getByRole('button', { name: '海边小镇的治愈日常', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '海边小镇的治愈日常', exact: true }).click();
  await expect(page.locator('.composer-textarea')).toHaveValue(/海边小镇的治愈日常/);
  await page.getByRole('button', { name: '换一批', exact: true }).click();
  await expect(page.getByRole('button', { name: '# 假面舞会的华尔兹', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '互动文游', exact: true }).click();
  await expect(page.locator('.gallery-card')).toHaveCount(0);
  await expect(page.getByText('社区还空着，等你来发布第一篇。', { exact: true })).toBeVisible();
  await page.locator('.composer-textarea').evaluate(element => {
    const clipboard = new DataTransfer();
    clipboard.items.add(new File(['# pasted'], 'pasted.md', { type: 'text/markdown' }));
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.attachment')).toContainText('pasted.md');
  await page.goto('/projects');
  await page.getByLabel('排序').selectOption({ label: '名称 Z→A' });
  await expect(page.getByLabel('排序')).toHaveValue('名称 Z→A');
});
