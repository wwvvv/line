import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../components/Icon';
import type { BackgroundMediaKind, BackgroundMediaRef } from './backgroundMediaModel';
import { createLocalMediaFolder, getLocalMedia, importLocalMedia, listLocalLibrary, MEDIA_LIBRARY_LIMIT, moveLocalMedia } from './localMediaStore';
import type { LocalMediaAsset, LocalMediaFolder, LocalMediaLibrary } from './localMediaStore';

const categories = [
  { id: 'all', label: '全部', icon: 'inbox' }, { id: 'folder', label: '文件夹', icon: 'folder' },
  { id: 'image', label: '图片', icon: 'image' }, { id: 'video', label: '视频', icon: 'film' },
  { id: 'audio', label: '音频', icon: 'music' }, { id: 'text', label: '文本', icon: 'square-pen' },
] as const;
type Category = typeof categories[number]['id'];
const emptyLibrary: LocalMediaLibrary = { assets: [], folders: [], bytes: 0, count: 0 };
const sizeLabel = (bytes: number) => (bytes / 1024 / 1024).toFixed(2) + ' MiB';

function folderTrail(folders: LocalMediaFolder[], id: string | null): LocalMediaFolder[] {
  const trail: LocalMediaFolder[] = [], visited = new Set<string>();
  let current = id;
  while (current && !visited.has(current)) {
    visited.add(current);
    const folder = folders.find(item => item.id === current);
    if (!folder) break;
    trail.unshift(folder);
    current = folder.parentId;
  }
  return trail;
}

function MediaThumbnail({ asset }: { asset: LocalMediaAsset }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (asset.kind !== 'image') return;
    let cancelled = false, objectUrl = '';
    void getLocalMedia(asset.id).then(item => {
      if (!item || cancelled) return;
      objectUrl = URL.createObjectURL(item.blob);
      setUrl(objectUrl);
    }).catch(() => { /* The card remains usable with its type icon. */ });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [asset.id, asset.kind]);
  return <span className="studio-library-thumbnail">
    {url ? <img src={url} alt="" loading="lazy" decoding="async"/> : <Icon name={asset.kind === 'image' ? 'image' : 'film'} size={30}/>}
    <small>{asset.kind === 'image' ? '图片' : '视频'}</small>
  </span>;
}

export function LocalMediaLibrary({ selectedId, onSelect, onClose, onReturnFocus, mediaKind }: {
  selectedId?: string;
  mediaKind?: BackgroundMediaKind;
  onSelect: (media: BackgroundMediaRef) => void;
  onClose: () => void;
  onReturnFocus: () => void;
}) {
  const [library, setLibrary] = useState<LocalMediaLibrary>(emptyLibrary);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [readError, setReadError] = useState('');
  const [status, setStatus] = useState('');
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderError, setFolderError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setReadError('');
    void listLocalLibrary().then(value => { if (!cancelled) setLibrary(value); })
      .catch(() => { if (!cancelled) setReadError('无法读取本地素材库，请检查浏览器存储权限后重试。'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  const needle = query.trim().toLocaleLowerCase();
  const unavailableCategory = category === 'audio' || category === 'text';
  const folders = library.folders.filter(item => item.parentId === folderId && (category === 'all' || category === 'folder') && item.name.toLocaleLowerCase().includes(needle));
  const assets = library.assets.filter(item => (!mediaKind || item.kind === mediaKind) && item.folderId === folderId && (category === 'all' || category === item.kind) && item.name.toLocaleLowerCase().includes(needle));
  const trail = folderTrail(library.folders, folderId);
  const percent = Math.min(100, library.bytes / MEDIA_LIBRARY_LIMIT.bytes * 100);

  function navigate(id: string | null) {
    setFolderId(id); setQuery(''); setCategory('all'); setError(''); setStatus('');
  }
  async function mutate(task: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setStatus('');
    try {
      await task();
      if (alive.current) { setRevision(value => value + 1); setStatus(message); }
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : '操作失败，请重试。');
    } finally { if (alive.current) setBusy(false); }
  }
  async function createFolder() {
    setBusy(true); setFolderError('');
    try {
      await createLocalMediaFolder(folderName, folderId);
      if (alive.current) { setFolderOpen(false); setRevision(value => value + 1); setCategory('all'); setQuery(''); setStatus('文件夹已创建。'); }
    } catch (cause) {
      if (alive.current) setFolderError(cause instanceof Error ? cause.message : '文件夹创建失败。');
    } finally { if (alive.current) setBusy(false); }
  }
  function chooseFile(file: File | undefined) {
    if (!file) return;
    if (mediaKind && !file.type.startsWith(mediaKind + '/')) { setError('片头仅支持 MP4 / WebM 视频。'); return; }
    void mutate(() => importLocalMedia(file, file.type.startsWith('video/') ? 'video' : 'image', folderId), '素材已加入素材库，点击素材即可用于' + (mediaKind === 'video' ? '片头' : '背景') + '。');
  }

  return <Dialog.Root open onOpenChange={value => { if (!value) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="studio-variable-overlay"/>
      <Dialog.Content className="studio-media-dialog" onCloseAutoFocus={event => { event.preventDefault(); onReturnFocus(); }}>
        <header className="studio-media-dialog-heading">
          <div className="studio-library-title"><Dialog.Title>本地素材库</Dialog.Title><span>本浏览器</span></div>
          <div className="studio-library-capacity" aria-label="素材库容量">
            <span>{sizeLabel(library.bytes)} / 100 MiB</span>
            <div role="progressbar" aria-label="素材空间使用率" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percent.toFixed(2))}><i style={{ width: percent + '%' }}/></div>
            <small>{library.count} / 80 项</small>
          </div>
          <Dialog.Close asChild><button aria-label="关闭本地素材库"><Icon name="x" size={16}/></button></Dialog.Close>
        </header>
        <div className="studio-library-toolbar">
          <div className="studio-library-categories" role="group" aria-label="素材类型">
            {categories.filter(item => !mediaKind || ['all', 'folder', mediaKind].includes(item.id)).map(item => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => { setCategory(item.id); setStatus(''); }}>
              <Icon name={item.icon} size={14}/>{item.label}
            </button>)}
          </div>
          <label className="studio-library-search"><Icon name="search" size={15}/><input type="search" aria-label="搜索素材或文件夹名称" placeholder="搜索素材或文件夹名称…" value={query} maxLength={180} onChange={event => setQuery(event.target.value)}/></label>
          <button className="studio-library-new-folder" type="button" disabled={loading || busy || !!readError} onClick={() => { setFolderName(''); setFolderError(''); setFolderOpen(true); }}><Icon name="plus" size={14}/>新建文件夹</button>
          <button className="studio-library-upload" type="button" disabled={loading || busy || !!readError || unavailableCategory} onClick={() => fileInput.current?.click()}><Icon name="upload" size={14}/>上传</button>
          <input ref={fileInput} hidden type="file" accept={mediaKind === 'video' ? 'video/mp4,video/webm' : 'image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm'} data-testid="studio-library-upload-file" aria-label="上传本地背景素材"
            onChange={event => { chooseFile(event.target.files?.[0]); event.currentTarget.value = ''; }}/>
        </div>
        <nav className="studio-library-breadcrumb" aria-label="素材文件夹路径">
          <button type="button" onClick={() => navigate(null)} aria-current={folderId === null ? 'page' : undefined}><Icon name="home" size={13}/>根目录</button>
          {trail.map(folder => <span key={folder.id}><Icon name="chevron-right" size={13}/><button type="button" onClick={() => navigate(folder.id)} aria-current={folder.id === folderId ? 'page' : undefined}>{folder.name}</button></span>)}
        </nav>
        {error && <p className="studio-media-error studio-library-feedback" role="alert">{error}</p>}
        {(busy || status) && <p className="studio-library-feedback" role="status">{busy ? '正在保存素材库…' : status}</p>}
        <section className="studio-library-content" aria-label="素材内容" aria-busy={loading || busy}>
          {loading ? <p className="studio-media-empty" role="status">正在读取素材…</p> : readError ? <div className="studio-library-empty"><p role="alert">{readError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>重试</button></div> :
            unavailableCategory ? <div className="studio-library-empty"><Icon name={category === 'audio' ? 'music' : 'square-pen'} size={24}/><strong>背景仅支持图片和视频</strong><p>音频与文本背景尚未接入。</p></div> :
            folders.length || assets.length ? <ul className="studio-media-list">
              {folders.map(folder => <li key={folder.id} className="studio-library-folder">
                <button type="button" aria-label={'打开文件夹 ' + folder.name} onClick={() => navigate(folder.id)}>
                  <span className="studio-library-thumbnail"><Icon name="folder" size={38}/></span>
                  <strong>{folder.name}</strong><small>文件夹</small>
                </button>
              </li>)}
              {assets.map(asset => <li key={asset.id}>
                <button type="button" aria-label={'使用素材 ' + asset.name} aria-pressed={asset.id === selectedId} disabled={busy} onClick={() => { if (!mediaKind || asset.kind === mediaKind) onSelect({ id: asset.id, kind: asset.kind, name: asset.name }); }}>
                  <MediaThumbnail asset={asset}/><strong>{asset.name}</strong><small>{sizeLabel(asset.size)}{asset.id === selectedId ? mediaKind === 'video' ? ' · 当前片头' : ' · 当前背景' : ''}</small>
                </button>
                <label className="studio-library-move">移动到<select aria-label={'移动素材 ' + asset.name} value={asset.folderId || ''} disabled={busy} onChange={event => { const target = event.target.value || null; void mutate(() => moveLocalMedia(asset.id, target), '素材已移动，已保存的背景引用保持可用。'); }}>
                  <option value="">根目录</option>
                  {library.folders.map(folder => <option key={folder.id} value={folder.id}>{folderTrail(library.folders, folder.id).map(item => item.name).join(' / ')}</option>)}
                </select></label>
              </li>)}
            </ul> : <div className="studio-library-empty">
              <Icon name={needle ? 'search' : 'image'} size={24}/>
              <strong>{needle ? '没有匹配的素材' : '这里还没有素材'}</strong>
              <p>{needle ? '试试其他关键词；搜索范围为当前文件夹。' : '上传素材或新建文件夹开始整理'}</p>
              {needle ? <button type="button" onClick={() => setQuery('')}>清除搜索</button> : <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}><Icon name="upload" size={14}/>上传本地素材</button>}
            </div>}
        </section>
        <Dialog.Description className="studio-library-description">{mediaKind === 'video' ? '片头仅显示视频素材。' : ''}仅保存在当前浏览器；图片 ≤ 8 MiB，视频 ≤ 40 MiB。JSON 备份不含文件及文件夹，清除背景只解除引用。</Dialog.Description>
        <Dialog.Root open={folderOpen} onOpenChange={value => { if (!busy) setFolderOpen(value); }}>
          <Dialog.Portal>
            <Dialog.Overlay className="studio-variable-overlay studio-media-folder-overlay"/>
            <Dialog.Content className="studio-media-folder-dialog">
              <Dialog.Title>新建文件夹</Dialog.Title>
              <Dialog.Description>将在{trail.length ? '「' + trail[trail.length - 1].name + '」' : '根目录'}创建文件夹。</Dialog.Description>
              <form onSubmit={event => { event.preventDefault(); if (!busy) void createFolder(); }}>
                <input aria-label="文件夹名称" placeholder="输入名称" maxLength={80} value={folderName} onChange={event => setFolderName(event.target.value)} disabled={busy}/>
                {folderError && <p className="studio-media-error" role="alert">{folderError}</p>}
                <div><Dialog.Close asChild><button type="button" disabled={busy}>取消</button></Dialog.Close><button type="submit" disabled={busy || !folderName.trim()}>{busy ? '创建中…' : '确认'}</button></div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
