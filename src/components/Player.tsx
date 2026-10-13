import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type Hls from 'hls.js';
import * as Dialog from '@radix-ui/react-dialog';
import { author, sourceAsset } from '../data';
import type { Work } from '../data';
import { Icon } from './Icon';
import { FIRST_NARRATION, readPlayerProgress, writePlayerProgress } from '../playerProgress';
import type { ReadingPreferences } from '../playerProgress';
import '../player.css';

const media = (file: string) => `/reference/player/${file}`;
interface Props { work: Work; close: () => void; login: () => void; notify: (message: string) => void; returnFocus: () => void; overlayOpen: boolean }
type Screen = 'title' | 'load' | 'save' | 'opening' | 'narration' | 'game-menu';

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
  return <video ref={ref} className="player-video" aria-label={loop ? '机械姬界面动态背景' : '机械姬已采集的开场片段'} style={{ opacity: ready ? 1 : 0 }} loop={loop} muted={muted} playsInline onLoadedData={() => setReady(true)} onEnded={() => ended.current()} onError={() => failed.current()} />;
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
  const [progress, setProgress] = useState(readPlayerProgress);
  const [visibleCharacters, setVisibleCharacters] = useState(0);
  const [saveReturn, setSaveReturn] = useState<'title' | 'game-menu'>('title');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [restartPending, setRestartPending] = useState(false);
  const restartWasOpen = useRef(false);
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
  useEffect(() => {
    if (screen !== 'narration') return;
    if (!progress.preferences.typewriter) { setVisibleCharacters(FIRST_NARRATION.length); return; }
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const count = (now - last) * progress.preferences.speed / 1000;
      last = now;
      setVisibleCharacters(value => Math.min(FIRST_NARRATION.length, value + count));
    }, 20);
    return () => window.clearInterval(timer);
  }, [screen, progress.preferences.typewriter, progress.preferences.speed]);
  useEffect(() => {
    if (screen === 'title' || screen === 'opening') return;
    panel.current?.querySelector<HTMLElement>('[data-player-focus]')?.focus({ preventScroll: true });
  }, [screen]);
  useEffect(() => {
    if (!restartPending && restartWasOpen.current) panel.current?.querySelector<HTMLButtonElement>('.player-menu-restart, .player-start')?.focus({ preventScroll: true });
    restartWasOpen.current = restartPending;
  }, [restartPending]);
  function restart() { setRestartPending(false); setScreen('title'); setVisibleCharacters(0); setMediaFailure(false); setMenu(false); setOverwrite(false); setSelectedSlot(null); }
  function begin() { setMediaFailure(false); setVisibleCharacters(0); setScreen('opening'); }
  function openSlots(mode: 'load' | 'save', from: 'title' | 'game-menu') { setPage(1); setSelectedSlot(null); setOverwrite(false); setSaveReturn(from); setScreen(mode); }
  function returnFromSlots() { setOverwrite(false); setScreen(saveReturn); }
  function setPreferences(change: Partial<ReadingPreferences>) {
    const next = { ...progress, preferences: { ...progress.preferences, ...change } };
    setProgress(next);
    if (!writePlayerProgress(next)) notify('阅读设置仅在本次打开期间生效：浏览器存储不可用。');
  }
  function confirmSlot() {
    if (selectedSlot === null) return;
    if (screen === 'load') {
      if (!progress.slots[selectedSlot]) return;
      setVisibleCharacters(FIRST_NARRATION.length); setMediaFailure(false); setScreen('narration');
      notify('已读取本浏览器存档。');
    } else {
      if (progress.slots[selectedSlot] && !overwrite) { setOverwrite(true); return; }
      const next = { ...progress, slots: progress.slots.map((slot, index) => index === selectedSlot ? { point: 'opening-narration' as const, savedAt: Date.now() } : slot) };
      if (!writePlayerProgress(next)) { setOverwrite(false); notify('存档未保存：浏览器存储不可用或空间不足。'); return; }
      setProgress(next); returnFromSlots(); notify('已保存至本浏览器，未上传云端。');
    }
  }
  function continueNarration() {
    if (visibleCharacters < FIRST_NARRATION.length) setVisibleCharacters(FIRST_NARRATION.length);
    else notify('已到达当前复刻边界：后续剧情与分支尚未实现。');
  }
  async function copyLink() {
    setMenu(false);
    try { await navigator.clipboard.writeText(`${location.origin}/?work=${encodeURIComponent(work.id)}`); notify('已复制本地作品链接'); }
    catch { notify('浏览器未允许复制，请复制地址栏中的本地作品链接。'); }
  }
  const canvasStyle = { '--player-scale': width / 1200 || 1 } as CSSProperties;
  return <Dialog.Root open onOpenChange={open => { if (!open && !overlayOpen) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="player-overlay" />
    <Dialog.Content ref={panel} className={`player-panel ${expanded ? 'player-expanded' : ''}`} aria-describedby={undefined} onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus({ preventScroll: true }); }} onCloseAutoFocus={event => { event.preventDefault(); returnFocus(); }} onInteractOutside={event => { if (overlayOpen) event.preventDefault(); }} onEscapeKeyDown={event => { if (overlayOpen) event.preventDefault(); else if (restartPending) { event.preventDefault(); setRestartPending(false); } else if (menu) { event.preventDefault(); setMenu(false); more.current?.focus(); } else if (overwrite) { event.preventDefault(); setOverwrite(false); } else if (screen === 'load' || screen === 'save') { event.preventDefault(); returnFromSlots(); } else if (screen === 'game-menu') { event.preventDefault(); setScreen('narration'); } else if (expanded) { event.preventDefault(); setExpanded(false); } }}>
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
            <ImageButton name="读档" image="load.webp" hover="load-hover.webp" className="player-load" onClick={() => openSlots('load', 'title')} />
          </> : screen === 'load' || screen === 'save' ? <div className="player-load-screen">
            <h2 className="player-load-title" data-player-focus tabIndex={-1}>{screen === 'save' ? '存档' : '读档'}</h2><button className="player-load-back" onClick={returnFromSlots}>返回</button>
            <div className="player-save-preview"><span>{selectedSlot !== null && progress.slots[selectedSlot] ? <>第 1 章<br />{new Date(progress.slots[selectedSlot]!.savedAt).toLocaleString('zh-CN')}<br />本浏览器存档</> : '空档位'}</span></div>
            <div className="player-slot-group"><div className="player-slot-grid">{[0,1,2,3].map(index => {
              const slotIndex = (page - 1) * 4 + index, slot = progress.slots[slotIndex];
              return <button className="player-slot" key={slotIndex} aria-label={`存档槽 ${slotIndex + 1}：${slot ? '第 1 章' : '空档位'}`} aria-pressed={selectedSlot === slotIndex} disabled={screen === 'load' && !slot} onClick={() => { setSelectedSlot(slotIndex); setOverwrite(false); }}><img src={media('slot.webp')} alt="" /><span>{slot ? <>第 1 章<small>{new Date(slot.savedAt).toLocaleString('zh-CN')}</small></> : <>空档位{screen === 'save' && <small>可选择存档</small>}</>}</span></button>;
            })}</div>
              <div className="player-pager"><button aria-label="上一页存档" disabled={page === 1} onClick={() => { setPage(previous => Math.max(1, previous - 1)); setSelectedSlot(null); }}><img src={media('pager.webp')} alt="" /></button><span aria-live="polite">第 {page} / 8 页</span><button className="player-pager-next" aria-label="下一页存档" disabled={page === 8} onClick={() => { setPage(previous => Math.min(8, previous + 1)); setSelectedSlot(null); }}><img src={media('pager.webp')} alt="" /></button></div>
            </div>
            <ImageButton name={saveReturn === 'title' ? '返回开始界面' : '返回游戏菜单'} image="button.webp" hover="button-hover.webp" text="返回" className="player-load-cancel" onClick={returnFromSlots} />
            <ImageButton name={screen === 'save' ? '确认存档' : '确认读档'} image="button.webp" hover="button-hover.webp" text="确认" className="player-load-confirm" disabled={selectedSlot === null} onClick={confirmSlot} />
            {overwrite && <div className="player-overwrite" role="alertdialog" aria-label="覆盖本浏览器存档" aria-modal="true" onKeyDown={event => {
              if (event.key === 'Tab') { event.preventDefault(); const buttons = event.currentTarget.querySelectorAll('button'); (document.activeElement === buttons[0] ? buttons[1] : buttons[0]).focus(); }
            }}><p>覆盖存档槽 {selectedSlot! + 1}？</p><button autoFocus onClick={() => setOverwrite(false)}>取消覆盖</button><button onClick={confirmSlot}>确认覆盖</button></div>}
          </div> : screen === 'game-menu' ? <><div className="player-game-menu-screen" inert={restartPending}>
            <img className="player-background" src={media('menu-background.webp')} alt="" />
            {new URLSearchParams(location.search).get('still') !== '1' && <HlsVideo source={media('menu-loop/index.m3u8')} loop muted onEnd={() => {}} onFailure={() => { /* Keep the observed poster when animation cannot play. */ }} />}
            <h2 className="player-load-title" data-player-focus tabIndex={-1}>菜单</h2>
            <div className="player-typewriter-toggle"><span>打字机</span><div role="radiogroup" aria-label="打字机" onKeyDown={event => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); const next = !progress.preferences.typewriter; setPreferences({ typewriter: next }); event.currentTarget.querySelectorAll<HTMLButtonElement>('button')[next ? 0 : 1].focus(); }
            }}>{[true, false].map(enabled => <button key={String(enabled)} role="radio" aria-checked={progress.preferences.typewriter === enabled} tabIndex={progress.preferences.typewriter === enabled ? 0 : -1} onClick={() => setPreferences({ typewriter: enabled })}>{enabled ? '开' : '关'}</button>)}</div></div>
            <label className="player-text-speed"><span>文字速度 <output>{progress.preferences.speed} 字/秒</output></span><input style={{ '--reading-fill': `${(progress.preferences.speed - 1) / 119 * 100}%` } as CSSProperties} type="range" aria-label="文字速度" min="1" max="120" step="1" value={progress.preferences.speed} disabled={!progress.preferences.typewriter} onChange={event => setPreferences({ speed: Number(event.target.value) })} /></label>
            <ImageButton name="读档" image="menu-load.webp" hover="menu-load-hover.webp" className="player-menu-load" onClick={() => openSlots('load', 'game-menu')} />
            <ImageButton name="存档" image="menu-save.webp" hover="menu-save-hover.webp" className="player-menu-save" onClick={() => openSlots('save', 'game-menu')} />
            <ImageButton name="重新开始" image="menu-restart.webp" hover="menu-restart-hover.webp" className="player-menu-restart" onClick={() => setRestartPending(true)} />
            <ImageButton name="返回" image="menu-return.webp" hover="menu-return-hover.webp" className="player-menu-return" onClick={() => setScreen('narration')} />
            </div>{restartPending && <div className="player-restart-backdrop"><div className="player-restart-dialog" role="alertdialog" aria-modal="true" aria-labelledby="player-restart-prompt" onKeyDown={event => {
              if (event.key === 'Tab') { event.preventDefault(); const buttons = event.currentTarget.querySelectorAll('button'); (document.activeElement === buttons[0] ? buttons[1] : buttons[0]).focus(); }
            }}><p id="player-restart-prompt">确定从头重新开始吗？当前进度会清空。</p><div><button autoFocus onClick={() => setRestartPending(false)}>取消</button><button onClick={restart}>重新开始</button></div></div></div>}
          </> : screen === 'narration' ? <>
            <button className="player-scene-advance" data-player-focus aria-label="继续剧情" onClick={continueNarration} />
            <div className="player-dialogue"><p aria-label={FIRST_NARRATION}><span aria-hidden="true">{FIRST_NARRATION.slice(0, Math.floor(visibleCharacters))}</span></p><span className="player-dialogue-hint">轻点屏幕继续</span></div>
            <button className="player-game-menu" aria-label="菜单" onClick={() => setScreen('game-menu')}>☰</button>
          </> : <>
            <HlsVideo muted={muted} onEnd={() => setScreen('narration')} onFailure={() => setMediaFailure(true)} />
            <button className="player-scene-advance" aria-label="继续剧情" onClick={() => setScreen('narration')} />
            <button className="player-sound" onClick={() => setMuted(!muted)}>{muted ? '开启声音' : '关闭声音'}</button>
            {mediaFailure && <div className="player-media-error" role="alert">本地视频未能播放。<button onClick={restart}>返回开始界面</button></div>}
            <span className="sr-only" role="status">正在播放已采集开场片段</span>
          </>}
        </div>
      </div>
      <footer className="player-stats"><span><Icon name="eye-round" size={16} />{work.plays}</span><button aria-label="点赞作品" onClick={login}><Icon name="heart-round" size={16} />{work.likes}</button><button aria-label="收藏作品" onClick={login}><Icon name="star" size={16} />0</button></footer>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
