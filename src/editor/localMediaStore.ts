import type { BackgroundMediaKind, BackgroundMediaRef } from './backgroundMediaModel';
import { normalizeBackgroundMedia } from './backgroundMediaModel';

const DB_NAME = 'line.studio.media.v1';
const STORE = 'assets';
const FOLDERS = 'folders';
export const MEDIA_LIBRARY_LIMIT = { files: 80, bytes: 100 * 1024 * 1024, folders: 100 } as const;
const MB = 1024 * 1024;
const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const videoTypes = ['video/mp4', 'video/webm'];
export interface LocalMediaAsset extends BackgroundMediaRef { size: number; createdAt: number; folderId: string | null }
export interface LocalMediaFolder { id: string; name: string; parentId: string | null; createdAt: number }
export interface LocalMediaLibrary { assets: LocalMediaAsset[]; folders: LocalMediaFolder[]; bytes: number; count: number }
interface StoredAsset extends LocalMediaAsset { blob: Blob }
const folderIdPattern = /^folder-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const normalizeFolderId = (value: unknown): string | null => typeof value === 'string' && folderIdPattern.test(value) ? value : null;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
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
      if (!request.result.objectStoreNames.contains(FOLDERS)) request.result.createObjectStore(FOLDERS, { keyPath: 'id' });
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
function normalizedFolder(raw: unknown): LocalMediaFolder | null {
  if (!raw || typeof raw !== 'object') return null;
  const folder = raw as LocalMediaFolder;
  if (!normalizeFolderId(folder.id) || typeof folder.name !== 'string' || !folder.name.trim() || folder.name.length > 80) return null;
  return { id: folder.id, name: folder.name, parentId: normalizeFolderId(folder.parentId), createdAt: Number.isFinite(folder.createdAt) ? folder.createdAt : 0 };
}

export async function listLocalLibrary(): Promise<LocalMediaLibrary> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE, FOLDERS], 'readonly');
    const assetsRequest = transaction.objectStore(STORE).getAll();
    const foldersRequest = transaction.objectStore(FOLDERS).getAll();
    transaction.oncomplete = () => {
      db.close();
      const folders = (foldersRequest.result as unknown[]).map(normalizedFolder).filter((item): item is LocalMediaFolder => item !== null);
      const ids = new Set(folders.map(folder => folder.id));
      for (const folder of folders) if (!ids.has(folder.parentId || '') || folder.parentId === folder.id) folder.parentId = null;
      const rawAssets = assetsRequest.result as StoredAsset[];
      const assets = rawAssets.filter(validAsset).map(item => ({
        ...normalizeBackgroundMedia(item)!,
        size: item.blob.size,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
        folderId: ids.has(item.folderId || '') ? item.folderId : null,
      })).sort((a, b) => b.createdAt - a.createdAt);
      resolve({ assets, folders: folders.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
        bytes: rawAssets.reduce((sum, item) => sum + (item?.blob instanceof Blob ? item.blob.size : 0), 0), count: rawAssets.length });
    };
    transaction.onabort = () => { db.close(); reject(new Error('读取本地素材失败，请重试。')); };
    transaction.onerror = () => { /* onabort handles request errors. */ };
  });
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

function newLocalId(prefix: 'media' | 'folder'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return prefix + '-' + hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
}

export async function importLocalMedia(file: File, kind: BackgroundMediaKind, folderId: string | null = null): Promise<BackgroundMediaRef> {
  if (!(kind === 'image' ? imageTypes : videoTypes).includes(file.type)) {
    throw new Error(kind === 'image' ? '请选择 PNG / JPEG / WebP / GIF / AVIF 图片。' : '请选择 MP4 / WebM 视频。');
  }
  const limit = kind === 'image' ? 8 : 40;
  if (!file.size || file.size > limit * MB) throw new Error('请选择非空且不超过 ' + limit + ' MB 的' + (kind === 'image' ? '图片。' : '视频。'));
  await verifyDecode(file, kind);
  const ref: BackgroundMediaRef = { id: newLocalId('media'), kind, name: file.name.slice(0, 180) };
  const record: StoredAsset = { ...ref, blob: file, size: file.size, createdAt: Date.now(), folderId };
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    // Both stores share one transaction: target checks and capacity cannot race other tabs.
    const transaction = db.transaction([STORE, FOLDERS], 'readwrite');
    const store = transaction.objectStore(STORE);
    let message = '素材保存失败，浏览器空间可能不足；原背景未被替换。';
    const assets = store.getAll();
    const folders = transaction.objectStore(FOLDERS).getAll();
    folders.onsuccess = () => {
      const existing = assets.result as StoredAsset[];
      if (folderId !== null && !(folders.result as unknown[]).map(normalizedFolder).some(folder => folder?.id === folderId)) {
        message = '目标文件夹不存在，请重新打开素材库。'; transaction.abort(); return;
      }
      const total = existing.reduce((sum, item) => sum + (item?.blob instanceof Blob ? item.blob.size : 0), 0);
      if (existing.length >= MEDIA_LIBRARY_LIMIT.files || total + file.size > MEDIA_LIBRARY_LIMIT.bytes) {
        message = '本地素材库已达上限（80 项 / 100 MB），请选择已有素材。'; transaction.abort(); return;
      }
      store.add(record);
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(new Error(message)); };
    transaction.onerror = () => { /* Wait for the atomic transaction to abort. */ };
  });
  return ref;
}

export async function createLocalMediaFolder(name: string, parentId: string | null): Promise<LocalMediaFolder> {
  const normalizedName = name.normalize('NFKC').trim();
  if (!normalizedName || normalizedName.length > 80 || /[\\/\x00-\x1f]/.test(normalizedName) || normalizedName === '.' || normalizedName === '..') {
    throw new Error('文件夹名称需为 1–80 个字符，不能包含斜杠或控制字符。');
  }
  const folder: LocalMediaFolder = { id: newLocalId('folder'), name: normalizedName, parentId, createdAt: Date.now() };
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(FOLDERS, 'readwrite');
    const store = transaction.objectStore(FOLDERS);
    const request = store.getAll();
    let message = '文件夹保存失败，请检查浏览器存储空间。';
    request.onsuccess = () => {
      const existing = (request.result as unknown[]).map(normalizedFolder).filter((item): item is LocalMediaFolder => item !== null);
      if (parentId !== null && !existing.some(item => item.id === parentId)) message = '目标文件夹不存在，请返回根目录。';
      else if (request.result.length >= MEDIA_LIBRARY_LIMIT.folders) message = '本地文件夹已达上限（100 个）。';
      else if (existing.some(item => item.parentId === parentId && item.name.normalize('NFKC').toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) message = '当前目录已存在同名文件夹。';
      else { store.add(folder); return; }
      transaction.abort();
    };
    transaction.oncomplete = () => { db.close(); resolve(folder); };
    transaction.onabort = () => { db.close(); reject(new Error(message)); };
    transaction.onerror = () => { /* onabort owns failure reporting. */ };
  });
}

export async function moveLocalMedia(id: string, folderId: string | null): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE, FOLDERS], 'readwrite');
    const store = transaction.objectStore(STORE);
    const asset = store.get(id);
    const folders = transaction.objectStore(FOLDERS).getAll();
    let message = '移动素材失败，请重试。';
    folders.onsuccess = () => {
      if (!validAsset(asset.result)) message = '素材已失效，请重新选择。';
      else if (folderId !== null && !(folders.result as unknown[]).map(normalizedFolder).some(folder => folder?.id === folderId)) message = '目标文件夹不存在。';
      else { store.put({ ...asset.result, folderId }); return; }
      transaction.abort();
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(new Error(message)); };
    transaction.onerror = () => { /* Preserve the old location on failure. */ };
  });
}
