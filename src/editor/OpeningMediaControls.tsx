import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import type { BackgroundMediaRef } from './backgroundMediaModel';
import { importLocalMedia } from './localMediaStore';
import { LocalMediaLibrary } from './LocalMediaLibrary';
import './backgroundMedia.css';
import './opening.css';

export function OpeningMediaControls({ media, onChange, onBusy, active, notify }: {
  media: BackgroundMediaRef | null;
  onChange: (media: BackgroundMediaRef | null) => void;
  onBusy: (busy: boolean) => void;
  active: boolean;
  notify: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const libraryButton = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active) { generation.current++; setBusy(false); onBusy(false); setOpen(false); }
    return () => { generation.current++; onBusy(false); };
  }, [active, onBusy]);
  function cancel() { generation.current++; setBusy(false); onBusy(false); setError(''); }
  async function choose(file: File | undefined) {
    if (!file) return;
    const request = ++generation.current;
    setBusy(true); onBusy(true); setError('');
    try {
      const selected = await importLocalMedia(file, 'video');
      if (request !== generation.current) return;
      onChange(selected); notify('片头已存入本浏览器；点击保存应用到全局预览。');
    } catch (cause) {
      if (request === generation.current) setError(cause instanceof Error ? cause.message : '片头读取失败，请重试。');
    } finally {
      if (request === generation.current) { setBusy(false); onBusy(false); }
    }
  }
  return <section className="studio-ui-prop-group" data-testid="studio-opening-controls">
    <div className="studio-field-heading"><strong>片头视频</strong></div>
    <button type="button" className="studio-opening-upload" disabled={busy} onClick={() => input.current?.click()}>
      <Icon name="film" size={20}/><span>上传视频<small>MP4 / WebM · 本地上限 40 MiB</small></span>
    </button>
    <button ref={libraryButton} type="button" className="studio-opening-library" aria-label="片头素材库" disabled={busy} onClick={() => setOpen(true)}><Icon name="folder" size={16}/></button>
    <input ref={input} type="file" hidden accept="video/mp4,video/webm" aria-label="选择片头视频文件" data-testid="studio-opening-file"
      onChange={event => { void choose(event.target.files?.[0]); event.currentTarget.value = ''; }}/>
    {media && <div className="studio-media-selection"><span title={media.name}>{media.name}</span>
      <button type="button" aria-label="清除片头视频" onClick={() => { cancel(); onChange(null); }}>清除</button></div>}
    {busy && <div className="studio-media-selection" role="status"><span>正在读取并保存片头…</span><button type="button" onClick={cancel}>取消选择</button></div>}
    {error && <p className="studio-media-error" role="alert">{error}</p>}
    <p className="studio-media-hint">建议 1920×1080、H.264 MP4、60 秒以内。仅保存在当前浏览器，JSON 备份不含视频文件。</p>
    <p className="studio-media-hint">片头播放一次，结束或跳过进入起始页；不提供暂停和进度拖动。自动播放受限时静音播放，点击画面尝试恢复声音。</p>
    {open && <LocalMediaLibrary mediaKind="video" selectedId={media?.id} onClose={() => setOpen(false)}
      onReturnFocus={() => libraryButton.current?.focus()} onSelect={selected => {
        if (selected.kind !== 'video') return;
        cancel(); onChange(selected); setOpen(false);
      }}/>}
  </section>;
}
