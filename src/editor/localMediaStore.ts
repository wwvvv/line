import type { BackgroundMediaKind, BackgroundMediaRef } from './backgroundMediaModel';
import { normalizeBackgroundMedia } from './backgroundMediaModel';

const DB_NAME = 'line.studio.media.v1';
const STORE = 'assets';
const MB = 1024 * 1024;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const videoTypes = ['video/mp4', 'video/webm'];
export interface LocalMediaAsset extends BackgroundMediaRef { size: number; createdAt: number }
interface StoredAsset extends LocalMediaAsset { blob: Blob }

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('无法打开本地素材库，请检查浏览器存储权限。'));
    };
    const timer = window.setTimeout(fail, 8000);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onerror = fail;
    request.onblocked = fail;
    request.onsuccess = () => {
      if (settled) { request.result.close(); return; }
      settled = true;
      clearTimeout(timer);
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

function validAsset(raw: unknown): raw is StoredAsset {
  if (!normalizeBackgroundMedia(raw)) return false;
  const item = raw as StoredAsset;
  return item.blob instanceof Blob && item.blob.size > 0 &&
    (item.kind === 'image' ? imageTypes : videoTypes).includes(item.blob.type);
}

async function readAssets(id?: string): Promise<StoredAsset[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly');
    const request = id ? transaction.objectStore(STORE).get(id) : transaction.objectStore(STORE).getAll();
    let result: StoredAsset[] = [];
    request.onsuccess = () => { result = (id ? [request.result] : request.result).filter(validAsset); };
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onabort = () => { db.close(); reject(new Error('读取本地素材失败，请重试。')); };
    transaction.onerror = () => { /* onabort handles request errors. */ };
  });
}

export async function getLocalMedia(id: string): Promise<StoredAsset | null> {
  return (await readAssets(id))[0] ?? null;
}
export async function listLocalMedia(): Promise<LocalMediaAsset[]> {
  return (await readAssets()).map(({ id, kind, name, size, createdAt }) => ({ id, kind, name, size, createdAt }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

function verifyDecode(file: File, kind: BackgroundMediaKind): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = kind === 'image' ? new Image() : document.createElement('video');
    const video = element instanceof HTMLVideoElement ? element : null;
    const finish = (error?: string) => {
      clearTimeout(timer);
      element.onload = null;
      element.onerror = null;
      if (video) { video.onloadeddata = null; video.pause(); video.removeAttribute('src'); video.load(); }
      else element.removeAttribute('src');
      URL.revokeObjectURL(url);
      if (error) reject(new Error(error)); else resolve();
    };
    const timer = window.setTimeout(() => finish('素材读取超时，请尝试较小或其他格式的文件。'), 12000);
    element.onerror = () => finish('文件无法解码，请选择浏览器支持的图片或 MP4 / WebM 视频。');
    if (video) {
      video.muted = true;
      video.preload = 'auto';
      video.onloadeddata = () => finish();
    } else {
      element.onload = () => {
        const image = element as HTMLImageElement;
        finish(image.naturalWidth * image.naturalHeight > 40_000_000 ? '图片分辨率过大，请缩小到 4000 万像素以内。' : undefined);
      };
    }
    element.src = url;
  });
}

function newMediaId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return 'media-' + hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
}

export async function importLocalMedia(file: File, kind: BackgroundMediaKind): Promise<BackgroundMediaRef> {
  if (!(kind === 'image' ? imageTypes : videoTypes).includes(file.type)) {
    throw new Error(kind === 'image' ? '请选择 PNG / JPEG / WebP / GIF / AVIF 图片。' : '请选择 MP4 / WebM 视频。');
  }
  const limit = kind === 'image' ? 8 : 40;
  if (!file.size || file.size > limit * MB) throw new Error('请选择非空且不超过 ' + limit + ' MB 的' + (kind === 'image' ? '图片。' : '视频。'));
  await verifyDecode(file, kind);
  const ref: BackgroundMediaRef = { id: newMediaId(), kind, name: file.name.slice(0, 180) };
  const record: StoredAsset = { ...ref, blob: file, size: file.size, createdAt: Date.now() };
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    // Read and write in one transaction so simultaneous tabs cannot overrun the budget.
    const transaction = db.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    let message = '素材保存失败，浏览器空间可能不足；原背景未被替换。';
    const request = store.getAll();
    request.onsuccess = () => {
      const existing = request.result as StoredAsset[];
      const total = existing.reduce((sum, item) => sum + (item.blob?.size || 0), 0);
      if (existing.length >= 80 || total + file.size > 100 * MB) {
        message = '本地素材库已达上限（80 项 / 100 MB），请选择已有素材。';
        transaction.abort();
        return;
      }
      store.add(record);
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(new Error(message)); };
    transaction.onerror = () => { /* Wait for the atomic transaction to abort. */ };
  });
  return ref;
}
