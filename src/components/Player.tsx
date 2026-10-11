import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type Hls from 'hls.js';
import * as Dialog from '@radix-ui/react-dialog';
import { author, sourceAsset } from '../data';
import type { Work } from '../data';
import { Icon } from './Icon';
import '../player.css';

const media = (file: string) => `/reference/player/${file}`;
interface Props { work: Work; close: () => void; login: () => void; notify: (message: string) => void; returnFocus: () => void; overlayOpen: boolean }
type Screen = 'title' | 'load' | 'opening';

function HlsVideo({ onEnd, onFailure, muted, source = media('opening/index.m3u8'), loop = false }: { onEnd: () => void; onFailure: () => void; muted: boolean; source?: string; loop?: boolean }) {
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const ended = useRef(onEnd), failed = useRef(onFailure);
  ended.current = onEnd; failed.current = onFailure;
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    setReady(false);
    let cancelled = false;
    let hls: Hls | undefined;
    const start = () => { if (!cancelled) void video.play().catch(() => { if (!cancelled) failed.current(); }); };
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = source; video.addEventListener('loadedmetadata', start, { once: true });
    } else {
      void import('hls.js').then(({ default: HlsClient }) => {
        if (cancelled) return;
        if (!HlsClient.isSupported()) { failed.current(); return; }
        hls = new HlsClient({ enableWorker: true, maxBufferLength: 15 });
        hls.on(HlsClient.Events.MANIFEST_PARSED, start);
        hls.on(HlsClient.Events.ERROR, (_event, data) => { if (data.fatal && !cancelled) failed.current(); });
        hls.loadSource(source); hls.attachMedia(video);
      }).catch(() => { if (!cancelled) failed.current(); });
    }
    return () => { cancelled = true; video.removeEventListener('loadedmetadata', start); hls?.destroy(); video.pause(); video.removeAttribute('src'); video.load(); };
  }, [source]);
  return <video ref={ref} className="player-video" aria-label={loop ? '机械姬开始界面动态背景' : '机械姬已采集的开场片段'} style={{ opacity: ready ? 1 : 0 }} loop={loop} muted={muted} playsInline onLoadedData={() => setReady(true)} onEnded={() => ended.current()} onError={() => failed.current()} />;
}

function ImageButton({ name, image, hover, className = '', onClick, disabled = false, text }: { name: string; image: string; hover?: string; className?: string; onClick?: () => void; disabled?: boolean; text?: string }) {
  return <button type="button" className={`player-image-button ${className}`} aria-label={name} disabled={disabled} onClick={onClick}>
    <img src={media(image)} alt="" draggable={false} />
    {hover && <img className="player-image-hover" src={media(hover)} alt="" draggable={false} />}
    {text && <span>{text}</span>}
  </button>;
}

export function Player({ work, close, login, notify, returnFocus, overlayOpen }: Props) {
  const [screen, setScreen] = useState<Screen>('title');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [width, setWidth] = useState(0);
  const [muted, setMuted] = useState(true);
  const [clipEnded, setClipEnded] = useState(false);
  const [mediaFailure, setMediaFailure] = useState(false);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const firstMenuItem = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const captured = work.id === 'prd_01M1WTBSGYKTTYXS1JB9WAJBMV';
  useEffect(() => {
    if (!viewport) return;
    setWidth(viewport.getBoundingClientRect().width);
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewport]);
  useEffect(() => { if (menu) firstMenuItem.current?.focus(); }, [menu]);
  function restart() { setScreen('title'); setClipEnded(false); setMediaFailure(false); setMenu(false); }
  function begin() { setMediaFailure(false); setClipEnded(false); setScreen('opening'); }
  async function copyLink() {
    setMenu(false);
    try { await navigator.clipboard.writeText(`${location.origin}/?work=${encodeURIComponent(work.id)}`); notify('已复制本地作品链接'); }
    catch { notify('浏览器未允许复制，请复制地址栏中的本地作品链接。'); }
  }
  const canvasStyle = { '--player-scale': width / 1200 || 1 } as CSSProperties;
  return <Dialog.Root open onOpenChange={open => { if (!open && !overlayOpen) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="player-overlay" />
    <Dialog.Content ref={panel} className={`player-panel ${expanded ? 'player-expanded' : ''}`} aria-describedby={undefined} onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus({ preventScroll: true }); }} onCloseAutoFocus={event => { event.preventDefault(); returnFocus(); }} onInteractOutside={event => { if (overlayOpen) event.preventDefault(); }} onEscapeKeyDown={event => { if (overlayOpen) event.preventDefault(); else if (menu) { event.preventDefault(); setMenu(false); more.current?.focus(); } else if (expanded) { event.preventDefault(); setExpanded(false); } }}>
      <header className="player-topbar">
        <div className="player-heading"><Dialog.Title className="player-title">{work.title}</Dialog.Title><span className="player-author"><span className="player-divider" /><img className="player-avatar" src={media('avatar.jpg')} alt="" /><span>{author}</span></span></div>
        <div className="player-actions">
          <button ref={more} className="player-icon-button" aria-label="更多作品操作" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="more-horizontal" size={14} /></button>
          <Dialog.Close className="player-icon-button" aria-label="关闭作品"><Icon name="x" size={14} /></Dialog.Close>
          {menu && <div role="menu" className="player-more-menu" aria-label="作品操作" onKeyDown={event => {
            const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
            const index = items.indexOf(document.activeElement as HTMLElement);
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
          }}>
            <button ref={firstMenuItem} role="menuitem" onClick={() => { setMenu(false); login(); }}>举报该作品</button>
            <button role="menuitem" onClick={restart}>从头开始</button>
            <button role="menuitem" onClick={() => { setExpanded(!expanded); setMenu(false); }}>{expanded ? '收起全屏预览' : '展开全屏预览'}</button>
            <a role="menuitem" href={`/?work=${work.id}`} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(false)}>在新标签页打开</a>
            <button role="menuitem" onClick={() => void copyLink()}>复制分享链接</button>
          </div>}
        </div>
      </header>
      <div ref={setViewport} className="player-stage-wrap" style={width ? { height: Math.ceil(width * 9 / 16) } : undefined} onPointerDown={() => { if (menu) setMenu(false); }}>
        <div className="player-stage" style={canvasStyle} data-screen={screen}>
          {!captured ? <><img className="player-background" src={sourceAsset(work.banner)} alt={work.title} /><div className="player-pending">该作品的播放内页尚未复刻；当前仅展示已采集封面。</div></> : screen === 'title' ? <>
            <img className="player-background" src={media('title.webp')} alt="机械姬开始界面" />
            {new URLSearchParams(location.search).get('still') !== '1' && <HlsVideo source={media('title-loop/index.m3u8')} loop muted onEnd={() => {}} onFailure={() => { /* The captured poster remains visible when animation is unsupported. */ }} />}
            <ImageButton name="开始游戏" image="start.webp" hover="start-hover.webp" className="player-start" onClick={begin} />
            <ImageButton name="读档" image="load.webp" hover="load-hover.webp" className="player-load" onClick={() => { setPage(1); setScreen('load'); }} />
          </> : screen === 'load' ? <div className="player-load-screen">
            <h2 className="player-load-title">读档</h2><button className="player-load-back" onClick={() => setScreen('title')}>返回</button>
            <div className="player-save-preview"><span>空档位</span></div>
            <div className="player-slot-group"><div className="player-slot-grid">{[0,1,2,3].map(index => <button className="player-slot" key={`${page}-${index}`} aria-label={`存档槽 ${(page - 1) * 4 + index + 1}：空档位`} disabled><img src={media('slot.webp')} alt="" /><span>空档位</span></button>)}</div>
              <div className="player-pager"><button aria-label="上一页存档" disabled={page === 1} onClick={() => setPage(previous => Math.max(1, previous - 1))}><img src={media('pager.webp')} alt="" /></button><span aria-live="polite">第 {page} / 8 页</span><button className="player-pager-next" aria-label="下一页存档" disabled={page === 8} onClick={() => setPage(previous => Math.min(8, previous + 1))}><img src={media('pager.webp')} alt="" /></button></div>
            </div>
            <ImageButton name="返回开始界面" image="button.webp" hover="button-hover.webp" text="返回" className="player-load-cancel" onClick={() => setScreen('title')} />
            <ImageButton name="确认读档" image="button.webp" hover="button-hover.webp" text="确认" className="player-load-confirm" disabled />
          </div> : <>
            <HlsVideo muted={muted} onEnd={() => setClipEnded(true)} onFailure={() => setMediaFailure(true)} />
            <ImageButton name="继续剧情" image="advance.webp" className="player-advance" onClick={() => notify('已到达当前复刻边界：本地仅接入开场片段，后续剧情与分支尚未实现。')} />
            <button className="player-sound" onClick={() => setMuted(!muted)}>{muted ? '开启声音' : '关闭声音'}</button>
            {mediaFailure && <div className="player-media-error" role="alert">本地视频未能播放。<button onClick={restart}>返回开始界面</button></div>}
            <span className="sr-only" role="status">{clipEnded ? '开场片段播放完毕；后续剧情尚未接入' : '正在播放已采集开场片段'}</span>
          </>}
        </div>
      </div>
      <footer className="player-stats"><span><Icon name="eye-round" size={16} />{work.plays}</span><button aria-label="点赞作品" onClick={login}><Icon name="heart-round" size={16} />{work.likes}</button><button aria-label="收藏作品" onClick={login}><Icon name="star" size={16} />0</button></footer>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
