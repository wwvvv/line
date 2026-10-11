import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ChangeEvent } from 'react';
import { alternateInspiration, author, inspiration, inspirationPrompt, placeholder, sourceAsset, works } from '../data';
import type { Work } from '../data';
import { ATTACHMENT_ACCEPT, validateAttachments } from '../validation.mjs';
import { Icon } from './Icon';

interface Props {
  prompt: string;
  setPrompt: (value: string) => void;
  mode: string;
  setMode: (value: string) => void;
  login: () => void;
  fullscreen: () => void;
  openWork: (work: Work) => void;
  notify: (message: string) => void;
}

function Carousel({ openWork }: { openWork: Props['openWork'] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef<number | null>(null);
  const still = new URLSearchParams(location.search).has('still');
  useEffect(() => {
    if (paused || still || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive(index => (index + 1) % works.length), 6500);
    return () => clearInterval(timer);
  }, [paused, still]);
  const step = (delta: number) => setActive(index => (index + delta + works.length) % works.length);
  return <section className="banner-section" aria-label="精选作品轮播" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} onKeyDown={event => { if (event.key === 'ArrowLeft') step(-1); if (event.key === 'ArrowRight') step(1); }}>
    <div className="banner-track" onTouchStart={event => { touchStart.current = event.touches[0].clientX; }} onTouchEnd={event => { if (touchStart.current !== null) { const distance = event.changedTouches[0].clientX - touchStart.current; if (Math.abs(distance) > 35) step(distance > 0 ? -1 : 1); touchStart.current = null; } }}>
      {works.map((work, index) => {
        const offset = (index - active + works.length + 1) % works.length - 1;
        const style = { '--offset': offset, zIndex: offset === 0 ? 3 : 2, transform: `translate(calc(-50% + ${offset * 52}%), -50%) translateZ(${Math.abs(offset) * -140}px) rotateY(${offset * -22}deg) scale(${offset === 0 ? 1 : .9})` } as CSSProperties;
        return <div key={work.id} className={`banner-slide ${offset === 0 ? 'active' : ''}`} style={style}>
          <a href={`/?work=${work.id}`} className="banner-link" aria-label={`${work.title} 开始游玩`} tabIndex={offset === 0 ? 0 : -1} onClick={event => { event.preventDefault(); if (offset !== 0) setActive(index); else openWork(work); }}>
            <img className="banner-image" src={sourceAsset(work.banner)} alt={work.title} fetchPriority={index === 0 ? 'high' : 'auto'} />
            {work.video && offset === 0 && !still && <video className="banner-video" src={sourceAsset(work.video)} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />}
            <span className="banner-play">开始游玩</span>
          </a>
        </div>;
      })}
    </div>
    <button className="banner-arrow previous" aria-label="上一个" onClick={() => step(-1)}><Icon name="chevron-left" /></button>
    <button className="banner-arrow next" aria-label="下一个" onClick={() => step(1)}><Icon name="chevron-right" /></button>
    <div className="banner-dots">{works.map((work, index) => <button key={work.id} className={`banner-dot ${active === index ? 'active' : ''}`} aria-label={`查看第 ${index + 1} 个`} aria-pressed={active === index} onClick={() => setActive(index)} />)}</div>
  </section>;
}

export function Home({ prompt, setPrompt, mode, setMode, login, fullscreen, openWork, notify }: Props) {
  const [modeOpen, setModeOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [category, setCategory] = useState('全部');
  const [search, setSearch] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const modeRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => { if (!modeRef.current?.contains(event.target as Node)) setModeOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setModeOpen(false); };
    document.addEventListener('pointerdown', dismiss); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); };
  }, []);
  function addAttachments(files: File[]) {
    const incoming = [...attachments, ...files];
    const problem = validateAttachments(incoming);
    if (problem) notify(problem); else setAttachments(incoming);
  }
  function attach(event: ChangeEvent<HTMLInputElement>) {
    addAttachments(Array.from(event.target.files || []));
    event.target.value = '';
  }
  const chips = rotation === 0 ? inspiration : alternateInspiration;
  const filtered = category === '互动文游' ? [] : works.filter(work => [work.title, ...work.tags, author].some(text => text.includes(search.trim())));
  return <main className="home-portal">
    <h1 className="sr-only">Storyline - AI 互动剧情创作与游玩平台</h1>
    <Carousel openWork={openWork} />
    <section className="composer-section">
      <div className="home-composer">
        <h2 className="composer-heading" aria-label="让想象 即刻实现"><picture className="theme-image-dark"><source media="(max-width: 480px)" srcSet="/reference/slogan-mobile-dark.png" /><img src="/reference/slogan-desktop-dark.png" alt="" /></picture><picture className="theme-image-light"><source media="(max-width: 480px)" srcSet="/reference/slogan-mobile-light.png" /><img src="/reference/slogan-desktop-light.png" alt="" /></picture></h2>
        <div className={`composer-shell ${modeOpen ? 'menu-open' : ''}`}>
          <div className={`composer ${prompt ? 'has-input' : ''}`}>
            <div className="composer-row"><textarea ref={textarea} className="composer-textarea" value={prompt} onPaste={event => { const files = Array.from(event.clipboardData.files); if (files.length) { event.preventDefault(); addAttachments(files); } }} onChange={event => setPrompt(event.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={20000} /></div>
            {attachments.length > 0 && <div className="attachment-row">{attachments.map((file, index) => <span className="attachment" key={`${file.name}-${index}`} title={`${file.name} · 仅保留在当前页面内存，不会上传`}>{file.name}<button aria-label={`移除 ${file.name}`} onClick={() => setAttachments(attachments.filter((_, i) => i !== index))}><Icon name="x" size={12} /></button></span>)}</div>}
            <div className="composer-toolbar">
              <div className="composer-toolbar-left">
                <div className="mode-select" ref={modeRef}>
                  <button className={`mode-trigger ${modeOpen ? 'open' : ''}`} aria-expanded={modeOpen} onClick={() => setModeOpen(!modeOpen)}><Icon name="magic-pencil" size={14} /><span>{mode}</span><Icon name="chevron-down" size={12} /></button>
                  {modeOpen && <div className="mode-menu" aria-label="选择创作模式">
                    <p className="mode-menu-title">选择模式：{mode}</p>
                    {[['视觉小说', '专业的AVG视觉小说创作工具，全流程可视化编辑管理'], ['测测-答题', '测测心理测验，享受精准推荐算法与创作收益扶持']].map(([name, description], index) => <button key={name} className={`mode-option ${mode === name ? 'active' : ''}`} onClick={() => { setMode(name); setModeOpen(false); }}>
                      <Icon name={index ? 'sparkles' : 'magic-pencil'} size={13} /><span className="mode-option-body"><span className="mode-option-head">{name}{index === 0 && <span className="mode-recommended">推荐</span>}</span><span className="mode-option-description">{description}</span></span><span className="mode-check">{mode === name && <Icon name="check" size={14} />}</span>
                    </button>)}
                  </div>}
                </div>
                <button className="composer-icon" aria-label="全屏编辑" onClick={fullscreen}><Icon name="square-pen" size={14} /></button>
                <button className="composer-icon" aria-label="添加图片或剧本文档" title="最多 6 个；文档支持 txt / md / docx / html / xlsx，合计 5MB。仅本地预览。" onClick={() => fileInput.current?.click()}><Icon name="plus" size={16} /></button>
                <input ref={fileInput} type="file" multiple hidden aria-label="选择附件" accept={ATTACHMENT_ACCEPT} onChange={attach} />
              </div>
              <button className="send-button" aria-label="发送" disabled={!prompt.trim() && attachments.length === 0} onClick={login}><Icon name="arrow-up" /></button>
            </div>
          </div>
        </div>
        <div className="inspiration"><div className="chip-row">{chips.map(chip => <button className="inspiration-chip" key={chip} onClick={() => { setPrompt(inspirationPrompt(chip)); textarea.current?.focus(); }}>{rotation === 0 && <><span className="chip-hash">#</span> </>}{chip}</button>)}</div><button className="shuffle" onClick={() => setRotation(rotation === 0 ? 1 : 0)}><Icon name="rotate" size={12} />换一批</button></div>
      </div>
    </section>
    <section className="quick-create">
      <span className="quick-create-icon"><Icon name="sparkles" size={18} /></span>
      <div className="quick-create-copy"><h2>快速创建项目<span className="canvas-tag">自由画布</span></h2><p>立即开启一个全新项目进入画布创作，也可以在下方灵感框输入创意，让 Agent 为你快速生成剧本。</p></div>
      <button className="quick-create-button" onClick={login}><Icon name="plus" size={14} />立即创建项目</button>
    </section>
    <section className="community">
      <div className="community-header"><h2>热门</h2><p>查找模板和社区项目，开始创作</p></div>
      <div className="community-toolbar"><div className="category-tabs">{['全部', '互动剧本', '互动文游'].map(item => <button key={item} aria-pressed={category === item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div><label className="community-search"><Icon name="search" size={14} /><input type="search" aria-label="搜索社区" placeholder="搜索社区..." value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      <div className="community-grid">{filtered.map(work => <article className="gallery-card" key={work.id}>
        <a className="card-cover" href={`/?work=${work.id}`} onClick={event => { event.preventDefault(); openWork(work); }} aria-label={`${work.title} 开始游玩`}><img src={sourceAsset(work.poster)} alt={work.title} loading="lazy" /><span className="card-play">开始游玩</span></a>
        <div className="card-detail"><div className="card-title-row"><a href={`/?work=${work.id}`} onClick={event => { event.preventDefault(); openWork(work); }}>{work.title}</a><span className="orientation">横屏</span></div><div className="card-meta"><span className="card-tags">{work.tags.map(tag => <span key={tag}>{tag}</span>)}</span><span className="card-author" title={author}>{author}</span></div><div className="card-stats"><span><Icon name="eye-round" size={14} />{work.plays}</span><span><Icon name="copy" size={14} />{work.remixes}</span><button aria-label={`点赞 ${work.title}`} onClick={login}><Icon name="heart-round" size={14} />{work.likes}</button></div></div>
      </article>)}</div>
      {filtered.length === 0 && <p className="community-empty">{category === '互动文游' ? '社区还空着，等你来发布第一篇。' : '没有找到匹配的作品'}</p>}
      {filtered.length > 0 && <><div className="community-sentinel" /><div className="community-footer">没有更多了</div></>}
    </section>
  </main>;
}
