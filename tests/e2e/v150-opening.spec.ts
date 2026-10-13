import { test, expect, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
import { PNG } from 'pngjs';

const editorUrl = '/?session=local-demo&tab=ui-settings';
const draftKey = 'line.studio.local.v040';
const picture = new PNG({ width: 160, height: 90 });
picture.data.fill(180);
const png = PNG.sync.write(picture);
const ui = (page: Page) => page.getByTestId('studio-ui-settings');
async function opening(page: Page) {
  await ui(page).getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '片头', exact: true }).click();
}
async function videoFile(page: Page, duration = 1600, name = '本地片头.webm') {
  const encoded = await page.evaluate(async milliseconds => {
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 90;
    const ctx = canvas.getContext('2d')!;
    const stream = canvas.captureStream(16);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const chunks: Blob[] = [];
    let frame = 0;
    const draw = () => { ctx.fillStyle = frame++ % 2 ? '#476288' : '#714879'; ctx.fillRect(0, 0, 160, 90); };
    draw();
    const drawing = setInterval(draw, 60);
    const blob = await new Promise<Blob>(resolve => {
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      recorder.start(); setTimeout(() => recorder.stop(), milliseconds);
    });
    clearInterval(drawing); stream.getTracks().forEach(track => track.stop());
    return btoa(Array.from(new Uint8Array(await blob.arrayBuffer()), byte => String.fromCharCode(byte)).join(''));
  }, duration);
  return { name, mimeType: 'video/webm', buffer: Buffer.from(encoded, 'base64') };
}
async function choose(page: Page, file: Awaited<ReturnType<typeof videoFile>>) {
  await ui(page).getByTestId('studio-opening-file').setInputFiles(file);
  await expect(ui(page).getByTitle(file.name, { exact: true })).toBeVisible();
  await expect.poll(() => ui(page).getByTestId('studio-opening-video').evaluate((v: HTMLVideoElement) => v.readyState >= 2)).toBe(true);
}
async function save(page: Page) {
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await expect(ui(page).getByText('已保存本地演示参数')).toBeVisible();
}
async function exportDraft(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出本地草稿' }).click()]);
  return JSON.parse(await fs.readFile((await download.path())!, 'utf8'));
}
async function preview(page: Page) {
  await page.getByRole('button', { name: '全局预览', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '本地剧情预览' });
  await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '片头', exact: true }).click();
  return dialog;
}
async function screenshot(page: Page, info: TestInfo, label: string) {
  await fs.mkdir('evidence/local', { recursive: true });
  await page.screenshot({ path: 'evidence/local/' + info.project.name + '-v150-' + label + '.png', animations: 'disabled' });
}

test('opening video persists separately, plays once and naturally enters the start screen', async ({ page }, info) => {
  const requests: string[] = [], errors: string[] = [];
  const origin = new URL(process.env.BASE_URL || 'http://127.0.0.1:5173').origin;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) requests.push(request.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(editorUrl); await opening(page);
  await choose(page, await videoFile(page));
  const editorVideo = ui(page).getByTestId('studio-opening-video');
  await expect.poll(() => editorVideo.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await screenshot(page, info, 'opening-editor');
  await save(page);
  const saved = await exportDraft(page);
  expect(saved.version).toBe(1);
  expect(saved.document.uiDesign.openingMedia.kind).toBe('video');
  expect(saved.document.uiDesign.startMedia).toBeNull();
  expect(saved.document.uiDesign.menuMedia).toBeNull();
  expect(JSON.stringify(saved)).not.toContain('blob:');
  await page.reload(); await opening(page);
  await expect(ui(page).getByTitle('本地片头.webm')).toBeVisible();
  const dialog = await preview(page), video = dialog.getByTestId('studio-opening-video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
  expect(await video.evaluate((v: HTMLVideoElement) => ({ loop: v.loop, controls: v.controls }))).toEqual({ loop: false, controls: false });
  await expect(dialog.getByTestId('studio-preview-start')).toBeVisible({ timeout: 8000 });
  await expect(video).toHaveCount(0);
  expect(requests).toEqual([]); expect(errors).toEqual([]);
});

test('opening library only exposes video, supports reuse and rejects an image without changing the binding', async ({ page }) => {
  await page.goto(editorUrl);
  await ui(page).getByTestId('studio-background-image-file').setInputFiles({ name: '背景.png', mimeType: 'image/png', buffer: png });
  await expect(ui(page).getByTitle('背景.png')).toBeVisible();
  await opening(page); await choose(page, await videoFile(page)); await save(page);
  const original = (await exportDraft(page)).document.uiDesign.openingMedia;
  await ui(page).getByRole('button', { name: '清除片头视频' }).click();
  await ui(page).getByRole('button', { name: '片头素材库' }).click();
  const library = page.getByRole('dialog', { name: '本地素材库', exact: true });
  await expect(library.getByRole('button', { name: '使用素材 背景.png' })).toHaveCount(0);
  await expect(library.getByRole('button', { name: '图片', exact: true })).toHaveCount(0);
  await library.getByTestId('studio-library-upload-file').setInputFiles({ name: '不应上传.png', mimeType: 'image/png', buffer: png });
  await expect(library.getByRole('alert')).toContainText('片头仅支持');
  await library.getByRole('button', { name: '使用素材 本地片头.webm' }).click();
  await expect(library).toHaveCount(0); await save(page);
  expect((await exportDraft(page)).document.uiDesign.openingMedia).toEqual(original);
  await ui(page).getByRole('button', { name: '清除片头视频' }).click();
  await ui(page).getByRole('button', { name: '丢弃改动' }).click();
  await expect(ui(page).getByTitle('本地片头.webm')).toBeVisible();
  const dialog = await preview(page);
  await dialog.getByRole('button', { name: '跳过', exact: true }).click();
  await expect(dialog.getByTestId('studio-preview-start')).toBeVisible();
});

test('visibility preserves position and URLs, while switching or closing releases playback and ignores late completion', async ({ page }) => {
  await page.goto(editorUrl);
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    (window as any).__openingUrls = new Set<string>();
    URL.createObjectURL = value => { const url = create(value); (window as any).__openingUrls.add(url); return url; };
    URL.revokeObjectURL = url => { (window as any).__openingUrls.delete(url); revoke(url); };
  });
  await opening(page); await choose(page, await videoFile(page, 3500)); await save(page);
  await expect.poll(() => page.evaluate(() => (window as any).__openingUrls.size)).toBe(1);
  const dialog = await preview(page), video = dialog.getByTestId('studio-opening-video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > .1)).toBe(true);
  await video.evaluate((v: HTMLVideoElement) => { (window as any).__openingElement = v; });
  const before = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  expect(await page.evaluate(() => (window as any).__openingUrls.size)).toBe(1);
  expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThanOrEqual(before);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement, time) => !v.paused && v.currentTime >= time, before)).toBe(true);
  await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '菜单', exact: true }).click();
  await expect.poll(() => page.evaluate(() => ({ count: (window as any).__openingUrls.size, paused: (window as any).__openingElement.paused, src: (window as any).__openingElement.getAttribute('src') }))).toEqual({ count: 0, paused: true, src: null });
  await page.evaluate(() => (window as any).__openingElement.dispatchEvent(new Event('ended')));
  await expect(dialog.getByTestId('studio-preview-menu')).toBeVisible();
  await dialog.getByRole('button', { name: '关闭全局预览' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__openingUrls.size)).toBe(1);
  await ui(page).getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '起始页', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__openingUrls.size)).toBe(0);
});

test('delayed upload cannot bind another page and missing or unsafe imported videos remain recoverable', async ({ page }) => {
  await page.goto(editorUrl); await opening(page);
  const file = await videoFile(page);
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (...args: Parameters<IDBFactory['open']>) {
      const request = open(...args); let success: any;
      Object.defineProperty(request, 'onsuccess', { get: () => success, set: handler => {
        success = handler; request.addEventListener('success', event => { setTimeout(() => handler?.call(request, event), 400); }, { once: true });
      } }); return request;
    };
  });
  await ui(page).getByTestId('studio-opening-file').setInputFiles(file);
  await expect(ui(page).getByText('正在读取并保存片头…')).toBeVisible();
  await ui(page).getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '起始页', exact: true }).click();
  await ui(page).getByRole('button', { name: '本地素材库', exact: true }).click();
  const library = page.getByRole('dialog', { name: '本地素材库', exact: true });
  await expect(library.getByRole('button', { name: '使用素材 本地片头.webm' })).toBeVisible();
  await library.getByRole('button', { name: '关闭本地素材库' }).click(); await save(page);
  expect((await exportDraft(page)).document.uiDesign.openingMedia).toBeNull();
  const incoming = await exportDraft(page);
  incoming.document.uiDesign.openingMedia = { id: 'media-11111111-1111-4111-9111-111111111111', kind: 'video', name: '其他浏览器.webm', url: 'https://invalid.example/track' };
  await page.getByTestId('studio-draft-file').setInputFiles({ name: 'missing.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming)) });
  await page.getByRole('dialog', { name: '导入本地草稿' }).getByRole('button', { name: '确认替换当前草稿' }).click();
  const dialog = await preview(page);
  await expect(dialog.getByRole('alert')).toContainText('片头素材不可用');
  await expect(dialog.getByRole('button', { name: '重试片头' })).toBeVisible();
  await dialog.getByRole('button', { name: '跳过', exact: true }).click();
  await expect(dialog.getByTestId('studio-preview-start')).toBeVisible();
  await dialog.getByRole('button', { name: '关闭全局预览' }).click();
  const normalized = await exportDraft(page);
  expect(JSON.stringify(normalized)).not.toContain('invalid.example');
});

test('blocked audible autoplay falls back to silent playback and a gesture can restore sound', async ({ page }) => {
  await page.goto(editorUrl); await opening(page); await choose(page, await videoFile(page, 3200)); await save(page);
  await page.evaluate(() => {
    const native = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!this.muted && !(window as any).__allowOpeningSound) return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      return native.call(this);
    };
  });
  const dialog = await preview(page), video = dialog.getByTestId('studio-opening-video');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.muted)).toBe(true);
  await page.evaluate(() => { (window as any).__allowOpeningSound = true; });
  await video.click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && !v.muted)).toBe(true);
  await dialog.getByRole('button', { name: '跳过', exact: true }).click();
  await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '片头', exact: true }).click();
  await page.evaluate(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('All playback blocked', 'NotAllowedError')); });
  // Remount to exercise the blocked state with the new browser policy.
  await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '菜单', exact: true }).click();
  await dialog.getByRole('navigation', { name: '预览模块' }).getByRole('button', { name: '片头', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '播放片头', exact: true })).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText('阻止了自动播放');
  await dialog.getByRole('button', { name: '跳过', exact: true }).click();
  await expect(dialog.getByTestId('studio-preview-start')).toBeVisible();
});

test('decode, size and storage failures preserve the selected opening and unsaved edits can retry', async ({ page }) => {
  await page.goto(editorUrl); await opening(page); const file = await videoFile(page); await choose(page, file); await save(page);
  for (const [name, mimeType, buffer, message] of [
    ['bad.png', 'image/png', png, '请选择 MP4'],
    ['empty.webm', 'video/webm', Buffer.alloc(0), '非空'],
    ['corrupt.webm', 'video/webm', Buffer.from('not a video'), '无法解码'],
    ['huge.webm', 'video/webm', Buffer.alloc(40 * 1024 * 1024 + 1), '40 MB'],
  ] as const) {
    await ui(page).getByTestId('studio-opening-file').setInputFiles({ name, mimeType, buffer });
    await expect(ui(page).getByRole('alert')).toContainText(message);
    await expect(ui(page).getByTitle(file.name)).toBeVisible();
  }
  const second = { ...file, name: '第二段片头.webm' };
  await choose(page, second);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreDraftStore = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) { if (key === 'line.studio.local.v040') throw new DOMException('Full', 'QuotaExceededError'); return original.call(this, key, value); };
  });
  await ui(page).getByRole('button', { name: '保存', exact: true }).click();
  await expect(ui(page).getByText('尚未保存 · 无真实发布接口')).toBeVisible();
  await expect(page.getByText('界面设置未保存：浏览器存储受限。当前修改仍保留，请检查存储权限后重试。')).toBeVisible();
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').document.uiDesign.openingMedia.name, draftKey);
  expect(stored).toBe(file.name);
  await page.evaluate(() => (window as any).__restoreDraftStore()); await save(page);
  await page.evaluate(() => { indexedDB.open = () => { throw new Error('存储权限受限'); }; });
  await ui(page).getByTestId('studio-opening-file').setInputFiles(file);
  await expect(ui(page).getByRole('alert')).toContainText('存储权限');
  await expect(ui(page).getByTitle(second.name)).toBeVisible();
});

test('editor can replay after skipping a still-loading local opening', async ({ page }) => {
  await page.goto(editorUrl); await opening(page); await choose(page, await videoFile(page, 2400)); await save(page);
  await ui(page).getByRole('navigation', { name: '界面设计类型' }).getByRole('button', { name: '起始页', exact: true }).click();
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (...args: Parameters<IDBFactory['open']>) {
      const request = open(...args); let success: any;
      Object.defineProperty(request, 'onsuccess', { get: () => success, set: handler => {
        success = handler; request.addEventListener('success', event => { setTimeout(() => handler?.call(request, event), 900); }, { once: true });
      } }); return request;
    };
  });
  await opening(page);
  await expect(ui(page).getByText('正在读取片头…')).toBeVisible();
  await ui(page).getByRole('button', { name: '跳过', exact: true }).click();
  await ui(page).getByRole('button', { name: '重新播放片头', exact: true }).click();
  await expect.poll(() => ui(page).getByTestId('studio-opening-video').evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
});

test('queued editor replay can be cancelled and cannot begin while the page is hidden', async ({ page }) => {
  await page.goto(editorUrl); await opening(page); await choose(page, await videoFile(page, 2200)); await save(page);
  const navigation = ui(page).getByRole('navigation', { name: '界面设计类型' });
  await navigation.getByRole('button', { name: '起始页', exact: true }).click();
  await page.evaluate(() => {
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = function (...args: Parameters<IDBFactory['open']>) {
      const request = open(...args); let success: any;
      Object.defineProperty(request, 'onsuccess', { get: () => success, set: handler => {
        success = handler; request.addEventListener('success', event => { setTimeout(() => handler?.call(request, event), 700); }, { once: true });
      } }); return request;
    };
  });
  for (const action of ['cancel', 'hidden']) {
    await opening(page);
    await expect(ui(page).getByText('正在读取片头…')).toBeVisible();
    await ui(page).getByRole('button', { name: '跳过', exact: true }).click();
    await ui(page).getByRole('button', { name: '重新播放片头', exact: true }).click();
    if (action === 'cancel') await ui(page).getByRole('button', { name: '跳过', exact: true }).click();
    else await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    const video = ui(page).getByTestId('studio-opening-video');
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState >= 2)).toBe(true);
    expect(await video.evaluate((v: HTMLVideoElement) => ({ paused: v.paused, time: v.currentTime }))).toEqual({ paused: true, time: 0 });
    if (action === 'hidden') {
      await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
      await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
    } else await expect(ui(page).getByRole('button', { name: '重新播放片头', exact: true })).toBeVisible();
    await navigation.getByRole('button', { name: '起始页', exact: true }).click();
  }
});


