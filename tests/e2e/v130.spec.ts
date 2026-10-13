import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
import { PNG } from 'pngjs';

const editorUrl = '/?session=local-demo&tab=ui-settings';
const draftKey = 'line.studio.local.v040';
const fixture = new PNG({ width: 640, height: 360 });
for (let y = 0; y < fixture.height; y++) for (let x = 0; x < fixture.width; x++) {
  const i = (y * fixture.width + x) * 4;
  fixture.data[i] = 18 + Math.floor(x / 8);
  fixture.data[i + 1] = 22 + Math.floor(y / 6);
  fixture.data[i + 2] = 65 + Math.floor(x / 10);
  fixture.data[i + 3] = 255;
}
const png = PNG.sync.write(fixture);

function ui(page: Page) { return page.getByTestId('studio-ui-settings'); }
async function chooseImage(page: Page, name = '背景一.png') {
  await ui(page).getByTestId('studio-background-image-file').setInputFiles({ name, mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByTitle(name, { exact: true })).toBeVisible();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
}
async function save(page: Page) {
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await expect(ui(page).getByText('已保存本地演示参数')).toBeVisible();
}
async function screen(page: Page, name: '起始页' | '菜单') {
  await ui(page).getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name, exact: true }).click();
}
async function exportDraft(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出本地草稿' }).click()]);
  return fs.readFile((await download.path())!);
}
async function snapshot(page: Page, info: TestInfo, label: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v130-' + label + '.png', animations: 'disabled' });
}
async function filledFrame(image: Locator) {
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  const bounds = await image.evaluate(element => {
    const a = element.getBoundingClientRect(), b = element.parentElement!.getBoundingClientRect();
    return { dx: Math.abs(a.x - b.x), dy: Math.abs(a.y - b.y), dw: Math.abs(a.width - b.width), dh: Math.abs(a.height - b.height), fit: getComputedStyle(element).objectFit };
  });
  expect(bounds).toEqual({ dx: 0, dy: 0, dw: 0, dh: 0, fit: 'cover' });
}
async function videoFile(page: Page) {
  const encoded = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 90;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#203f64'; ctx.fillRect(0, 0, 160, 90);
    const stream = canvas.captureStream(12);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const chunks: Blob[] = [];
    const blob = await new Promise<Blob>(resolve => {
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      recorder.start();
      setTimeout(() => { ctx.fillStyle = '#80509e'; ctx.fillRect(60, 20, 40, 50); }, 100);
      setTimeout(() => recorder.stop(), 500);
    });
    stream.getTracks().forEach(track => track.stop());
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  });
  return { name: '菜单动态背景.webm', mimeType: 'video/webm', buffer: Buffer.from(encoded, 'base64') };
}

test('background images persist, stay independent, and share through the local library and JSON', async ({ page }, info) => {
  const outward: string[] = [];
  const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) outward.push(request.url()); });
  await page.goto(editorUrl);
  await chooseImage(page);
  await filledFrame(ui(page).getByTestId('studio-background-image'));
  await save(page);
  await screen(page, '菜单');
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  const library = page.getByRole('dialog', { name: '本地素材库', exact: true });
  await expect(library.getByRole('button', { name: '使用素材 背景一.png' })).toBeVisible();
  await snapshot(page, info, 'library');
  await library.getByRole('button', { name: '使用素材 背景一.png' }).click();
  await expect(library).toHaveCount(0);
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  await save(page);
  const backup = await exportDraft(page);
  const saved = JSON.parse(backup.toString());
  expect(saved.version).toBe(1);
  expect(saved.document.uiDesign.startMedia).toEqual(saved.document.uiDesign.menuMedia);
  expect(saved.document.uiDesign.startMedia.id).toMatch(/^media-/);
  expect(backup.toString()).not.toContain('blob:');
  expect(backup.toString()).not.toContain('data:image');
  expect(backup.length).toBeLessThan(12000);

  await page.reload();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
  await page.getByRole('button', { name: '全局预览', exact: true }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  for (const orientation of ['横屏', '竖屏']) {
    await preview.getByRole('group', { name: '预览方向' }).getByRole('button', { name: orientation }).click();
    for (const label of ['起始页', '菜单']) {
      await preview.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: label, exact: true }).click();
      await filledFrame(preview.getByTestId('studio-background-image'));
      await expect(preview.getByTestId(label === '起始页' ? 'studio-book-button-start' : 'studio-book-button-load')).toBeVisible();
      await snapshot(page, info, 'runtime-' + (label === '起始页' ? 'start' : 'menu') + '-' + (orientation === '横屏' ? 'landscape' : 'portrait'));
    }
  }
  await preview.getByRole('button', { name: '关闭全局预览' }).click();
  await ui(page).getByRole('button', { name: '清除背景媒体' }).click();
  await save(page);
  await page.getByTestId('studio-draft-file').setInputFiles({ name: 'media.json', mimeType: 'application/json', buffer: backup });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  expect(outward).toEqual([]);
});

test('replacement, discard, clear, undo and redo retain usable background assets', async ({ page }) => {
  await page.goto(editorUrl);
  await chooseImage(page);
  await save(page);
  await chooseImage(page, '背景二.png');
  await ui(page).getByRole('button', { name: '丢弃改动' }).click();
  await expect(ui(page).getByTitle('背景一.png', { exact: true })).toBeVisible();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
  await chooseImage(page, '背景二.png');
  await save(page);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(ui(page).getByTitle('背景一.png', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(ui(page).getByTitle('背景二.png', { exact: true })).toBeVisible();
  await ui(page).getByRole('button', { name: '清除背景媒体' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await save(page);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(ui(page).getByTitle('背景二.png', { exact: true })).toBeVisible();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
});

test('video persists and all playback URLs are released on screen changes, preview close and hidden document', async ({ page }, info) => {
  await page.addInitScript(() => {
    const state = { live: [] as string[], video: null as HTMLVideoElement | null };
    (window as any).__media = state;
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => { const value = create(blob); state.live.push(value); return value; };
    URL.revokeObjectURL = value => { state.live = state.live.filter(item => item !== value); revoke(value); };
  });
  await page.goto(editorUrl);
  await screen(page, '菜单');
  await ui(page).getByTestId('studio-background-video-file').setInputFiles(await videoFile(page));
  const video = ui(page).getByTestId('studio-background-video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState >= 2 && !element.paused && element.muted && element.loop)).toBe(true);
  await save(page);
  await snapshot(page, info, 'video-menu');
  await page.reload();
  await screen(page, '菜单');
  await expect(ui(page).getByTestId('studio-background-video')).toBeVisible();
  await video.evaluate(element => { (window as any).__media.video = element; });
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '剧情树', exact: true }).click();
  await expect.poll(() => page.evaluate(() => ({ live: (window as any).__media.live.length, paused: (window as any).__media.video.paused, src: (window as any).__media.video.getAttribute('src') }))).toEqual({ live: 0, paused: true, src: null });
  await page.getByRole('button', { name: '全局预览', exact: true }).click();
  const preview = page.getByRole('dialog', { name: '本地剧情预览' });
  await preview.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '菜单', exact: true }).click();
  await expect(preview.getByTestId('studio-background-video')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__media.live.length)).toBe(1);
  await preview.getByRole('button', { name: '关闭全局预览' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__media.live.length)).toBe(0);
  await page.getByRole('navigation', { name: '创作模块' }).getByRole('button', { name: '界面设置' }).click();
  await expect(video).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => (window as any).__media.live.length)).toBe(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(video).toBeVisible();
  await screen(page, '起始页');
  await expect.poll(() => page.evaluate(() => (window as any).__media.live.length)).toBe(0);
});

test('invalid, corrupt, oversized files and storage errors preserve the selected background', async ({ page }) => {
  await page.goto(editorUrl);
  await chooseImage(page);
  const input = ui(page).getByTestId('studio-background-image-file');
  for (const [name, mimeType, buffer, message] of [
    ['unsafe.svg', 'image/svg+xml', Buffer.from('<svg/>'), '请选择 PNG'],
    ['empty.png', 'image/png', Buffer.alloc(0), '非空'],
    ['large.png', 'image/png', Buffer.alloc(8 * 1024 * 1024 + 1), '8 MB'],
    ['corrupt.png', 'image/png', Buffer.from('not a picture'), '无法解码'],
  ] as const) {
    await input.setInputFiles({ name, mimeType, buffer });
    await expect(ui(page).getByRole('alert')).toContainText(message);
    await expect(ui(page).getByTitle('背景一.png', { exact: true })).toBeVisible();
  }
  await page.evaluate(() => { indexedDB.open = () => { throw new Error('存储权限受限'); }; });
  await input.setInputFiles({ name: '无法保存.png', mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByRole('alert')).toContainText('存储权限受限');
  await expect(ui(page).getByTitle('背景一.png', { exact: true })).toBeVisible();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
});

test('failed draft persistence keeps the media edit unsaved and can be retried', async ({ page }) => {
  await page.goto(editorUrl);
  await chooseImage(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'line.studio.local.v040') throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('界面设置未保存：浏览器存储受限。当前修改仍保留，请检查存储权限后重试。')).toBeVisible();
  await expect(ui(page).getByText('尚未保存 · 无真实发布接口')).toBeVisible();
  await expect(ui(page).getByTestId('studio-background-image')).toBeVisible();
  await page.evaluate(() => (window as any).__restoreStorage());
  await save(page);
  await page.reload();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
});

test('a full local library rejects a new file without changing the existing binding', async ({ page }) => {
  await page.goto(editorUrl);
  await chooseImage(page);
  await save(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('line.studio.media.v1', 1);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('assets', 'readwrite');
        const store = tx.objectStore('assets');
        const all = store.getAll();
        all.onsuccess = () => {
          const first = all.result[0];
          for (let index = 1; index < 80; index++) store.add({ ...first, id: 'fixture-capacity-' + index });
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(new Error('fixture setup failed')); };
      };
      request.onerror = () => reject(request.error);
    });
  });
  await ui(page).getByTestId('studio-background-image-file').setInputFiles({ name: '满额后.png', mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByRole('alert')).toContainText('80 项 / 100 MB');
  await expect(ui(page).getByTitle('背景一.png', { exact: true })).toBeVisible();
  await page.reload();
  await filledFrame(ui(page).getByTestId('studio-background-image'));
});

test('stale async selections cannot replace another screen or survive discard', async ({ page }) => {
  await page.goto(editorUrl);
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (...args: Parameters<IDBFactory['open']>) {
      const request = open(...args);
      let success: any;
      Object.defineProperty(request, 'onsuccess', {
        get: () => success,
        set: handler => {
          success = handler;
          request.addEventListener('success', event => { setTimeout(() => handler?.call(request, event), 600); }, { once: true });
        },
      });
      return request;
    };
  });
  await ui(page).getByTestId('studio-background-image-file').setInputFiles({ name: '异步起始页.png', mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByText('正在读取并保存素材…')).toBeVisible();
  await screen(page, '菜单');
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  const library = page.getByRole('dialog', { name: '本地素材库', exact: true });
  await expect(library.getByRole('button', { name: '使用素材 异步起始页.png' })).toBeVisible();
  await library.getByRole('button', { name: '关闭本地素材库' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await screen(page, '起始页');
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await ui(page).getByTestId('studio-background-image-file').setInputFiles({ name: '已丢弃.png', mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByText('正在读取并保存素材…')).toBeVisible();
  await ui(page).getByRole('button', { name: '丢弃改动' }).click();
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  await expect(library.getByRole('button', { name: '使用素材 已丢弃.png' })).toBeVisible();
  await library.getByRole('button', { name: '关闭本地素材库' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await expect(ui(page).getByRole('button', { name: '保存', exact: true })).toBeEnabled();
});

test('legacy and foreign JSON never turn background references into remote requests', async ({ page }) => {
  await page.goto(editorUrl);
  const incoming = { version: 1, document: {
    chapters: [], activeChapterId: null, variables: [], characters: [], scenes: [],
    writingNotes: { overall: '', world: '', style: '' },
    uiDesign: {
      startMedia: { id: 'https://invalid.example/bg.png', kind: 'image', url: 'https://invalid.example/track' },
      menuMedia: { id: 'media-00000000-0000-4000-8000-000000000000', kind: 'image', name: '来自另一个浏览器.png', url: 'javascript:alert(1)' },
    },
  } };
  await page.getByTestId('studio-draft-file').setInputFiles({ name: 'foreign.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming)) });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
  await expect(ui(page).getByTestId('studio-background-image')).toHaveCount(0);
  await screen(page, '菜单');
  await expect(ui(page).getByText('背景素材不可用，请重新选择')).toBeVisible();
  const normalized = JSON.parse((await exportDraft(page)).toString());
  expect(normalized.document.uiDesign.startMedia).toBeNull();
  expect(normalized.document.uiDesign.menuMedia).toEqual({ id: incoming.document.uiDesign.menuMedia.id, kind: 'image', name: '来自另一个浏览器.png' });
  expect(JSON.stringify(normalized)).not.toContain('javascript:');
  expect(JSON.stringify(normalized)).not.toContain('invalid.example');
  await ui(page).getByRole('button', { name: '清除背景媒体' }).click();
  await expect(ui(page).getByText('背景素材不可用，请重新选择')).toHaveCount(0);
  await save(page);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').document?.uiDesign.menuMedia, draftKey)).toBeNull();
});
