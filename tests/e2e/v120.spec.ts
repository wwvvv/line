import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs/promises';

const id = 'prd_01M1WTBSGYKTTYXS1JB9WAJBMV';
const key = 'line.player.mechanical-girl.v1';
const text = '无人关心的插曲。\n正如同，如今的人生。';
async function start(page: Page) {
  await page.goto(`/?still=1&work=${id}`);
  await page.getByRole('button', { name: '开始游戏', exact: true }).click();
  await page.getByRole('button', { name: '继续剧情', exact: true }).click();
  await expect(page.locator('.player-stage')).toHaveAttribute('data-screen', 'narration');
}
async function menu(page: Page) { await page.getByRole('button', { name: '菜单', exact: true }).click(); }
async function capture(page: Page, device: string, state: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.player-stage img')].every(image => image.complete && image.naturalWidth > 0));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `evidence/local/${device}-v120-${state}.png` });
}

test('natural opening end enters narration, menu geometry and reading preferences persist', async ({ page }, info) => {
  const errors: string[] = [], external: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(info.project.use.baseURL as string).origin) external.push(request.url()); });
  await page.goto(`/?still=1&work=${id}`);
  await page.getByRole('button', { name: '开始游戏', exact: true }).click();
  await expect(page.locator('.player-stage')).toHaveAttribute('data-screen', 'narration', { timeout: 20000 });
  await expect(page.locator('.player-dialogue p')).toHaveText(text);
  await capture(page, info.project.name, 'narration');
  await menu(page);
  await expect(page.getByRole('heading', { name: '菜单' })).toBeFocused();
  await expect(page.getByRole('slider', { name: '文字速度' })).toHaveValue('103');
  for (const name of ['读档', '存档', '重新开始', '返回']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    const stage = await page.locator('.player-stage').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(stage!.x);
    expect(box!.y).toBeGreaterThanOrEqual(stage!.y);
    expect(box!.x + box!.width).toBeLessThanOrEqual(stage!.x + stage!.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(stage!.y + stage!.height + 1);
  }
  await capture(page, info.project.name, 'menu');
  const speed = page.getByRole('slider', { name: '文字速度' });
  await speed.focus(); await speed.press('Home');
  await expect(speed).toHaveValue('1');
  await speed.press('End'); await expect(speed).toHaveValue('120');
  await page.getByRole('radio', { name: '开', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '关', exact: true })).toBeChecked();
  await expect(speed).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.player-stage')).toHaveAttribute('data-screen', 'narration');
  await page.reload();
  await page.getByRole('button', { name: '开始游戏' }).click();
  await page.getByRole('button', { name: '继续剧情' }).click();
  await menu(page);
  await expect(page.getByRole('radio', { name: '关', exact: true })).toBeChecked();
  await expect(speed).toHaveValue('120');
  await page.getByRole('button', { name: '重新开始', exact: true }).click();
  const restartDialog = page.getByRole('alertdialog');
  await expect(restartDialog.getByRole('button', { name: '取消', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(restartDialog.getByRole('button', { name: '重新开始', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(restartDialog.getByRole('button', { name: '取消', exact: true })).toBeFocused();
  await capture(page, info.project.name, 'restart-confirm');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '重新开始', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await expect(page.locator('.player-dialogue p')).toHaveText(text);
  await menu(page);
  await page.getByRole('button', { name: '重新开始', exact: true }).click();
  await restartDialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('heading', { name: '菜单', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重新开始', exact: true }).click();
  await restartDialog.getByRole('button', { name: '重新开始', exact: true }).click();
  await expect(page.getByRole('button', { name: '开始游戏', exact: true })).toBeFocused();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).preferences, key)).toEqual({ typewriter: false, speed: 120 });
  expect(errors).toEqual([]); expect(external).toEqual([]);
});

test('32 local slots survive refresh, reset selection on pagination and confirm overwrite', async ({ page }, info) => {
  await start(page); await menu(page);
  await page.getByRole('button', { name: '存档', exact: true }).click();
  await expect(page.getByRole('button', { name: '确认存档' })).toBeDisabled();
  await page.getByRole('button', { name: '存档槽 1：空档位', exact: true }).click();
  await page.getByRole('button', { name: '下一页存档' }).click();
  await expect(page.getByRole('button', { name: '确认存档' })).toBeDisabled();
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: '下一页存档' }).click();
  await expect(page.getByRole('button', { name: '下一页存档' })).toBeDisabled();
  await page.getByRole('button', { name: '存档槽 32：空档位', exact: true }).click();
  await capture(page, info.project.name, 'save');
  await page.getByRole('button', { name: '确认存档' }).click();
  await expect(page.locator('.toast')).toContainText('已保存至本浏览器');
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).slots[31].savedAt, key);
  await page.reload();
  await page.getByRole('button', { name: '读档', exact: true }).click();
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: '下一页存档' }).click();
  await page.getByRole('button', { name: '存档槽 32：第 1 章', exact: true }).click();
  await page.getByRole('button', { name: '确认读档' }).click();
  await expect(page.locator('.player-dialogue p')).toHaveText(text);
  await menu(page); await page.getByRole('button', { name: '存档', exact: true }).click();
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: '下一页存档' }).click();
  await page.getByRole('button', { name: '存档槽 32：第 1 章', exact: true }).click();
  await page.getByRole('button', { name: '确认存档' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: '存档', exact: true })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).slots[31].savedAt, key)).toBe(before);
  await page.getByRole('button', { name: '确认存档' }).click();
  await page.getByRole('button', { name: '确认覆盖', exact: true }).click();
  await expect(page.getByRole('heading', { name: '菜单', exact: true })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).slots[31].savedAt, key)).toBeGreaterThan(before);
});

test('slow typewriter click reveals text before reaching the captured-story boundary', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({ version: 1, preferences: { typewriter: true, speed: 1 }, slots: [] })), key);
  await start(page);
  await expect.poll(() => page.locator('.player-dialogue p span').textContent()).not.toBe('');
  expect((await page.locator('.player-dialogue p span').textContent())!.length).toBeLessThan(text.length);
  await page.getByRole('button', { name: '继续剧情', exact: true }).click();
  await expect(page.locator('.player-dialogue p')).toHaveText(text);
  await expect(page.locator('.toast')).toHaveCount(0);
  await page.getByRole('button', { name: '继续剧情', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('后续剧情与分支尚未实现');
  await menu(page); await page.getByRole('button', { name: '返回', exact: true }).click();
  await expect(page.locator('.player-dialogue p')).toHaveText(text);
  await expect(page.getByRole('button', { name: '继续剧情', exact: true })).toBeFocused();
});

test('invalid saves are ignored and blocked storage never reports a successful save', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ version: 1, preferences: { typewriter: 'bad', speed: 9999 }, slots: [{ point: 'unknown', savedAt: 10 }, { point: 'opening-narration', savedAt: 'bad' }] }));
    Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
  }, key);
  await start(page); await menu(page);
  await expect(page.getByRole('slider', { name: '文字速度' })).toHaveValue('120');
  await page.getByRole('button', { name: '读档', exact: true }).click();
  await expect(page.locator('.player-slot:disabled')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '存档', exact: true }).click();
  await page.getByRole('button', { name: '存档槽 1：空档位', exact: true }).click();
  await page.getByRole('button', { name: '确认存档' }).click();
  await expect(page.locator('.toast')).toContainText('存档未保存');
  await expect(page.getByRole('heading', { name: '存档', exact: true })).toBeVisible();
});

test('animated game menu uses its local video and returning stops playback', async ({ page }) => {
  const segments: string[] = [];
  page.on('request', request => { if (request.url().includes('/reference/player/menu-loop/segment-')) segments.push(request.url()); });
  await page.goto(`/?work=${id}`);
  await page.getByRole('button', { name: '开始游戏', exact: true }).click();
  await page.getByRole('button', { name: '继续剧情', exact: true }).click();
  await menu(page);
  const video = page.locator('.player-video');
  await expect.poll(() => video.evaluate(el => (el as HTMLVideoElement).currentTime), { timeout: 15000 }).toBeGreaterThan(.1);
  expect(segments.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await expect(page.locator('.player-video')).toHaveCount(0);
});
