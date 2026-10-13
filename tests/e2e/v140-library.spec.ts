import { test, expect, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
import { PNG } from 'pngjs';

const editorUrl = '/?session=local-demo&tab=ui-settings';
const fixture = new PNG({ width: 160, height: 90 });
for (let i = 0; i < fixture.data.length; i += 4) { fixture.data[i] = 74; fixture.data[i + 1] = 94; fixture.data[i + 2] = 151; fixture.data[i + 3] = 255; }
const png = PNG.sync.write(fixture);
const file = (name = '场景海报.png') => ({ name, mimeType: 'image/png', buffer: png });
const ui = (page: Page) => page.getByTestId('studio-ui-settings');
const library = (page: Page) => page.getByRole('dialog', { name: '本地素材库', exact: true });
const folderDialog = (page: Page) => page.getByRole('dialog', { name: '新建文件夹', exact: true });
async function openLibrary(page: Page) {
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  await expect(library(page).getByText('正在读取素材…')).toHaveCount(0);
}
async function newFolder(page: Page, name: string) {
  await library(page).getByRole('button', { name: '新建文件夹', exact: true }).click();
  await folderDialog(page).getByRole('textbox', { name: '文件夹名称' }).fill(name);
  await folderDialog(page).getByRole('button', { name: '确认', exact: true }).click();
}
async function upload(page: Page, name = '场景海报.png') {
  await library(page).getByTestId('studio-library-upload-file').setInputFiles(file(name));
  await expect(library(page).getByRole('button', { name: '使用素材 ' + name, exact: true })).toBeVisible();
}
async function snapshot(page: Page, info: TestInfo, label: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v140-library-' + label + '.png', animations: 'disabled' });
}
async function counts(page: Page) {
  return page.evaluate(async () => new Promise<{ version: number; assets: number; folders: number }>((resolve, reject) => {
    const request = indexedDB.open('line.studio.media.v1');
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction(['assets', 'folders'], 'readonly');
      const a = tx.objectStore('assets').count(), f = tx.objectStore('folders').count();
      tx.oncomplete = () => { db.close(); resolve({ version: db.version, assets: a.result, folders: f.result }); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
    request.onerror = () => reject(request.error);
  }));
}

test('v1 media database upgrades without losing its blob, reference or original root location', async ({ page }) => {
  await page.goto(editorUrl);
  const id = 'media-00000000-0000-4000-8000-000000000014';
  await page.evaluate(async ({ bytes, id }) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('line.studio.media.v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('assets', { keyPath: 'id' });
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('assets', 'readwrite');
        tx.objectStore('assets').put({ id, kind: 'image', name: '旧版背景.png', size: 99999999, createdAt: 1, blob: new Blob([new Uint8Array(bytes)], { type: 'image/png' }) });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
      request.onerror = () => reject(request.error);
    });
  }, { bytes: [...png], id });
  await openLibrary(page);
  await expect(library(page).getByRole('button', { name: '使用素材 旧版背景.png' })).toBeVisible();
  await expect(library(page).getByLabel('素材库容量')).toContainText((png.length / 1024 / 1024).toFixed(2) + ' MiB / 100 MiB');
  expect(await counts(page)).toEqual({ version: 2, assets: 1, folders: 0 });
  await library(page).getByRole('button', { name: '使用素材 旧版背景.png' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await page.reload();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('line.studio.local.v040')!).document.uiDesign.startMedia);
  expect(saved).toEqual({ id, kind: 'image', name: '旧版背景.png' });
});

test('folder navigation, current-folder search, category filters and empty states are usable at both viewports', async ({ page }, info) => {
  const outward: string[] = [];
  const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) outward.push(request.url()); });
  await page.goto(editorUrl);
  await openLibrary(page);
  await snapshot(page, info, 'empty');
  await newFolder(page, '场景');
  await expect(folderDialog(page)).toHaveCount(0);
  await newFolder(page, '场景');
  await expect(folderDialog(page).getByRole('alert')).toContainText('同名文件夹');
  await folderDialog(page).getByRole('textbox', { name: '文件夹名称' }).fill('错误/名称');
  await folderDialog(page).getByRole('button', { name: '确认' }).click();
  await expect(folderDialog(page).getByRole('alert')).toContainText('斜杠');
  await folderDialog(page).getByRole('button', { name: '取消' }).click();
  await library(page).getByRole('button', { name: '打开文件夹 场景' }).click();
  await newFolder(page, '夜晚');
  await expect(folderDialog(page)).toHaveCount(0);
  await library(page).getByRole('button', { name: '打开文件夹 夜晚' }).click();
  await upload(page, 'Night-海报.png');
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await library(page).getByRole('searchbox', { name: '搜索素材或文件夹名称' }).fill('NIGHT');
  await expect(library(page).getByRole('button', { name: '使用素材 Night-海报.png' })).toBeVisible();
  await library(page).getByRole('group', { name: '素材类型' }).getByRole('button', { name: '图片', exact: true }).click();
  await expect(library(page).getByRole('button', { name: '使用素材 Night-海报.png' })).toBeVisible();
  await library(page).getByRole('group', { name: '素材类型' }).getByRole('button', { name: '视频', exact: true }).click();
  await expect(library(page).getByText('没有匹配的素材')).toBeVisible();
  await library(page).getByRole('group', { name: '素材类型' }).getByRole('button', { name: '音频', exact: true }).click();
  await expect(library(page).getByText('背景仅支持图片和视频')).toBeVisible();
  await expect(library(page).getByRole('button', { name: '上传', exact: true })).toBeDisabled();
  await library(page).getByRole('navigation', { name: '素材文件夹路径' }).getByRole('button', { name: '根目录', exact: true }).click();
  await library(page).getByRole('group', { name: '素材类型' }).getByRole('button', { name: '文件夹', exact: true }).click();
  await expect(library(page).getByRole('button', { name: '打开文件夹 场景' })).toBeVisible();
  await library(page).getByRole('searchbox').fill('不存在');
  await expect(library(page).getByText('没有匹配的素材')).toBeVisible();
  await library(page).getByRole('button', { name: '清除搜索' }).click();
  await library(page).getByRole('button', { name: '打开文件夹 场景' }).click();
  await library(page).getByRole('button', { name: '打开文件夹 夜晚' }).click();
  const thumbnail = library(page).locator('.studio-library-thumbnail img').first();
  await expect(thumbnail).toBeVisible();
  await expect.poll(() => thumbnail.evaluate((element: HTMLImageElement) => ({ loaded: element.complete && element.naturalWidth === 160, width: element.getBoundingClientRect().width > 0, height: element.getBoundingClientRect().height > 0 }))).toEqual({ loaded: true, width: true, height: true });
  await snapshot(page, info, 'nested');
  const bounds = await library(page).evaluate(element => ({ rect: element.getBoundingClientRect().toJSON(), width: innerWidth, height: innerHeight, overflow: element.scrollWidth > element.clientWidth }));
  expect(bounds.rect.x).toBeGreaterThanOrEqual(0);
  expect(bounds.rect.right).toBeLessThanOrEqual(bounds.width);
  expect(bounds.rect.bottom).toBeLessThanOrEqual(bounds.height);
  expect(bounds.overflow).toBe(false);
  await library(page).getByRole('button', { name: '关闭本地素材库' }).click();
  await expect(ui(page).getByRole('button', { name: '本地素材库', exact: true })).toBeFocused();
  await page.reload();
  await openLibrary(page);
  await library(page).getByRole('button', { name: '打开文件夹 场景' }).click();
  await library(page).getByRole('button', { name: '打开文件夹 夜晚' }).click();
  await library(page).getByRole('button', { name: '使用素材 Night-海报.png' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  expect(await counts(page)).toEqual({ version: 2, assets: 1, folders: 2 });
  expect(outward).toEqual([]);
});

test('moving a selected background keeps its saved id, decoded image and undo history usable', async ({ page }, info) => {
  await page.goto(editorUrl);
  await ui(page).getByTestId('studio-background-image-file').setInputFiles(file());
  await expect(ui(page).getByTitle('场景海报.png', { exact: true })).toBeVisible();
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('line.studio.local.v040')!).document.uiDesign.startMedia);
  await openLibrary(page);
  await newFolder(page, '已整理');
  await expect(folderDialog(page)).toHaveCount(0);
  await library(page).getByRole('combobox', { name: '移动素材 场景海报.png' }).selectOption({ label: '已整理' });
  await expect(library(page).getByRole('button', { name: '使用素材 场景海报.png' })).toHaveCount(0);
  await library(page).getByRole('button', { name: '打开文件夹 已整理' }).click();
  await expect(library(page).getByRole('button', { name: '使用素材 场景海报.png' })).toHaveAttribute('aria-pressed', 'true');
  await snapshot(page, info, 'moved');
  await library(page).getByRole('button', { name: '关闭本地素材库' }).click();
  await ui(page).getByRole('button', { name: '清除背景媒体' }).click();
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  await page.reload();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('line.studio.local.v040')!).document.uiDesign.startMedia)).toEqual(before);
  await openLibrary(page);
  await library(page).getByRole('button', { name: '打开文件夹 已整理' }).click();
  await library(page).getByRole('combobox', { name: '移动素材 场景海报.png' }).selectOption({ label: '根目录' });
  await library(page).getByRole('navigation', { name: '素材文件夹路径' }).getByRole('button', { name: '根目录' }).click();
  await expect(library(page).getByRole('button', { name: '使用素材 场景海报.png' })).toBeVisible();
});

test('read failures can retry and aborted folder writes never create phantom entries', async ({ page }) => {
  await page.goto(editorUrl);
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    (window as any).__restoreOpen = () => { indexedDB.open = open; };
    indexedDB.open = () => { throw new DOMException('Denied', 'SecurityError'); };
  });
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  await expect(library(page).getByRole('alert')).toContainText('无法读取');
  await page.evaluate(() => (window as any).__restoreOpen());
  await library(page).getByRole('button', { name: '重试' }).click();
  await expect(library(page).getByText('这里还没有素材')).toBeVisible();
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    (window as any).__restoreAdd = () => { IDBObjectStore.prototype.add = add; };
    IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
      const request = add.apply(this, args);
      if (this.name === 'folders') request.addEventListener('success', () => this.transaction.abort());
      return request;
    };
  });
  await newFolder(page, '不能写入');
  await expect(folderDialog(page).getByRole('alert')).toContainText('保存失败');
  expect((await counts(page)).folders).toBe(0);
  await page.evaluate(() => (window as any).__restoreAdd());
  await folderDialog(page).getByRole('button', { name: '确认', exact: true }).click();
  await expect(folderDialog(page)).toHaveCount(0);
  await expect(library(page).getByRole('button', { name: '打开文件夹 不能写入' })).toBeVisible();
  expect((await counts(page)).folders).toBe(1);
});

test('closing during upload never binds a late result and thumbnails release their object URLs', async ({ page }) => {
  await page.addInitScript(() => {
    const live = new Set<string>();
    (window as any).__liveMediaUrls = live;
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = value => { const url = create(value); live.add(url); return url; };
    URL.revokeObjectURL = url => { live.delete(url); revoke(url); };
  });
  await page.goto(editorUrl);
  await openLibrary(page);
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    (window as any).__restoreOpen = () => { indexedDB.open = open; };
    indexedDB.open = function (...args: Parameters<IDBFactory['open']>) {
      const request = open(...args);
      let success: any;
      Object.defineProperty(request, 'onsuccess', {
        get: () => success,
        set: handler => { success = handler; request.addEventListener('success', event => setTimeout(() => handler?.call(request, event), 600), { once: true }); },
      });
      return request;
    };
  });
  await library(page).getByTestId('studio-library-upload-file').setInputFiles(file('延迟素材.png'));
  await expect(library(page).getByText('正在保存素材库…')).toBeVisible();
  await library(page).getByRole('button', { name: '关闭本地素材库' }).click();
  await page.evaluate(() => (window as any).__restoreOpen());
  await expect.poll(async () => (await counts(page)).assets).toBe(1);
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await openLibrary(page);
  await expect(library(page).getByRole('button', { name: '使用素材 延迟素材.png' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__liveMediaUrls.size)).toBe(1);
  await library(page).getByRole('button', { name: '关闭本地素材库' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__liveMediaUrls.size)).toBe(0);
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
});

test('concurrent tabs enforce sibling folder uniqueness atomically', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([page.goto(editorUrl), other.goto(editorUrl)]);
  await Promise.all([openLibrary(page), openLibrary(other)]);
  for (const target of [page, other]) {
    await library(target).getByRole('button', { name: '新建文件夹', exact: true }).click();
    await folderDialog(target).getByRole('textbox', { name: '文件夹名称' }).fill('同一个目录');
  }
  await Promise.all([folderDialog(page).getByRole('button', { name: '确认', exact: true }).click(), folderDialog(other).getByRole('button', { name: '确认', exact: true }).click()]);
  await expect.poll(async () => (await folderDialog(page).count()) + (await folderDialog(other).count())).toBe(1);
  const loser = await folderDialog(page).count() ? page : other;
  await expect(folderDialog(loser).getByRole('alert')).toContainText('同名文件夹');
  expect(await counts(page)).toEqual({ version: 2, assets: 0, folders: 1 });
  await other.close();
});

test('folder capacity is enforced before committing another folder', async ({ page }) => {
  await page.goto(editorUrl);
  await openLibrary(page);
  await page.evaluate(async () => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('line.studio.media.v1');
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('folders', 'readwrite');
      for (let index = 0; index < 100; index++) tx.objectStore('folders').add({ id: 'folder-00000000-0000-4000-8000-' + index.toString(16).padStart(12, '0'), name: '目录' + index, parentId: null, createdAt: index });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
    request.onerror = () => reject(request.error);
  }));
  await newFolder(page, '超额目录');
  await expect(folderDialog(page).getByRole('alert')).toContainText('100 个');
  expect((await counts(page)).folders).toBe(100);
});
