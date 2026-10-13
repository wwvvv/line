import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../components/Icon';
import type { BackgroundMediaKind, BackgroundMediaRef } from './backgroundMediaModel';
import { importLocalMedia, listLocalMedia } from './localMediaStore';
import type { LocalMediaAsset } from './localMediaStore';
import './backgroundMedia.css';

export function BackgroundMediaControls({ media, color, onColor, onChange, onBusy, active, notify }: {
  media: BackgroundMediaRef | null;
  color: string;
  onColor: (value: string) => void;
  onChange: (media: BackgroundMediaRef | null) => void;
  onBusy: (busy: boolean) => void;
  active: boolean;
  notify: (message: string) => void;
}) {
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<LocalMediaAsset[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  useEffect(() => {
    if (!active) {
      generation.current++;
      setBusy(false);
      onBusy(false);
      setOpen(false);
    }
    return () => { generation.current++; onBusy(false); };
  }, [active, onBusy]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingLibrary(true);
    setLibraryError('');
    void listLocalMedia().then(items => {
      if (!cancelled) setAssets(items);
    }).catch(() => {
      if (!cancelled) setLibraryError('无法读取本地素材库，请检查浏览器存储权限。');
    }).finally(() => { if (!cancelled) setLoadingLibrary(false); });
    return () => { cancelled = true; };
  }, [open]);

  function cancelPending() {
    generation.current++;
    setBusy(false);
    onBusy(false);
    setError('');
  }
  async function selectFile(file: File | undefined, kind: BackgroundMediaKind) {
    if (!file) return;
    const request = ++generation.current;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const selected = await importLocalMedia(file, kind);
      if (request !== generation.current) return;
      onChange(selected);
      notify('素材已存入本浏览器；点击保存应用到全局预览。');
    } catch (cause) {
      if (request === generation.current) setError(cause instanceof Error ? cause.message : '素材读取失败，请重试。');
    } finally {
      if (request === generation.current) { setBusy(false); onBusy(false); }
    }
  }

  return <section className="studio-ui-prop-group">
    <div className="studio-field-heading"><strong>背景图</strong><small>{media ? media.kind === 'image' ? '图片' : '视频' : '—'}</small></div>
    <div className="studio-ui-background-controls">
      <button type="button" aria-label="背景图片" title="选择背景图片（不超过 8 MB）" disabled={busy} onClick={() => imageInput.current?.click()}><Icon name="image" size={14}/></button>
      <button type="button" aria-label="AI 生成背景图" onClick={() => notify('未接入AI图片生成，不消耗积分。')}><Icon name="sparkles" size={14}/></button>
      <button type="button" aria-label="本地素材库" disabled={busy} onClick={() => setOpen(true)}><Icon name="folder" size={14}/></button>
      <button type="button" aria-label="背景视频" title="选择背景视频（不超过 40 MB）" disabled={busy} onClick={() => videoInput.current?.click()}><Icon name="film" size={14}/></button>
      <label>背景色<input aria-label="预览背景色" type="color" value={color} onChange={event => onColor(event.target.value)}/></label>
    </div>
    <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" aria-label="选择背景图片文件" data-testid="studio-background-image-file"
      onChange={event => { void selectFile(event.target.files?.[0], 'image'); event.currentTarget.value = ''; }}/>
    <input ref={videoInput} hidden type="file" accept="video/mp4,video/webm" aria-label="选择背景视频文件" data-testid="studio-background-video-file"
      onChange={event => { void selectFile(event.target.files?.[0], 'video'); event.currentTarget.value = ''; }}/>
    {media && <div className="studio-media-selection"><span title={media.name}>{media.name}</span>
      <button type="button" aria-label="清除背景媒体" onClick={() => { cancelPending(); onChange(null); }}>清除</button></div>}
    {busy && <div className="studio-media-selection" role="status"><span>正在读取并保存素材…</span><button type="button" onClick={cancelPending}>取消选择</button></div>}
    {error && <p className="studio-media-error" role="alert">{error}</p>}
    <p className="studio-media-hint">仅保存在当前浏览器 · JSON 备份不含媒体文件</p>
    {media?.kind === 'video' && <p className="studio-media-hint">静音循环播放 · 居中铺满画面</p>}
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="studio-variable-overlay"/>
        <Dialog.Content className="studio-media-dialog">
          <div className="studio-media-dialog-heading"><Dialog.Title>本地素材库</Dialog.Title><Dialog.Close asChild><button aria-label="关闭本地素材库"><Icon name="x" size={16}/></button></Dialog.Close></div>
          <Dialog.Description>当前浏览器中的图片与视频，可重复用于起始页和菜单。清除背景只解除引用，素材仍保留在此处。</Dialog.Description>
          <p className="studio-media-hint">图片 ≤ 8 MB · 视频 ≤ 40 MB · 素材库最多 80 项 / 100 MB</p>
          {loadingLibrary ? <p role="status">正在读取素材…</p> : libraryError ? <p role="alert">{libraryError}</p> :
            assets.length ? <ul className="studio-media-list">{assets.map(asset => <li key={asset.id}>
              <button type="button" aria-label={'使用素材 ' + asset.name} onClick={() => {
                cancelPending();
                onChange({ id: asset.id, kind: asset.kind, name: asset.name });
                setOpen(false);
              }}>
                <Icon name={asset.kind === 'image' ? 'image' : 'film'} size={20}/>
                <span><strong>{asset.name}</strong><small>{asset.kind === 'image' ? '图片' : '视频'} · {(asset.size / (1024 * 1024)).toFixed(2)} MB</small></span>
                {asset.id === media?.id && <small>当前背景</small>}
              </button>
            </li>)}</ul> : <p className="studio-media-empty">暂无本地素材，请先选择背景图片或视频。</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </section>;
}
