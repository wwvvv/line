import { useState } from 'react';
import { Icon } from '../components/Icon';
import type { ScreenTab } from './model';

const screens: { id: ScreenTab; title: string; icon: string }[] = [
  { id: 'intro', title: '片头', icon: 'film' },
  { id: 'title', title: '起始页', icon: 'image' },
  { id: 'game', title: '游戏界面', icon: 'layout-grid' },
  { id: 'menu', title: '菜单', icon: 'menu' },
  { id: 'save', title: '读/存档', icon: 'folder' },
];

type Orientation = 'portrait' | 'landscape';
type ButtonName = 'start' | 'load';

export function UiSettings({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState<ScreenTab>('title');
  const [orientation, setOrientation] = useState<Orientation>('landscape');
  const [buttonName, setButtonName] = useState<ButtonName>('start');
  const [buttonState, setButtonState] = useState('默认');
  const [backgroundColor, setBackgroundColor] = useState('#111116');
  const [fill, setFill] = useState('#ffffff');
  const [foreground, setForeground] = useState('#111111');
  const [fontSize, setFontSize] = useState(12);
  const [width, setWidth] = useState(40);
  const [height, setHeight] = useState(8);
  const [x, setX] = useState(5);
  const [y, setY] = useState(12);
  const [shadow, setShadow] = useState(true);
  const [titles, setTitles] = useState({ start: '开始游戏', load: '读档' });
  const [horizontalAlign, setHorizontalAlign] = useState<'left' | 'center' | 'right'>('left');
  const [verticalAlign, setVerticalAlign] = useState<'top' | 'middle' | 'bottom'>('top');
  const [savedSignature, setSavedSignature] = useState<string | null>(null);
  const configSignature = JSON.stringify({ orientation, backgroundColor, fill, foreground, fontSize, width, height, x, y, shadow, titles, horizontalAlign, verticalAlign });
  const saved = savedSignature === configSignature;
  const activeTitle = screens.find(screen => screen.id === tab)?.title || '起始页';
  function resetPreview() {
    setOrientation('landscape'); setButtonName('start'); setButtonState('默认');
    setBackgroundColor('#111116'); setFill('#ffffff'); setForeground('#111111');
    setFontSize(12); setWidth(40); setHeight(8); setX(5); setY(12);
    setShadow(true); setTitles({ start: '开始游戏', load: '读档' });
    setHorizontalAlign('left'); setVerticalAlign('top'); setSavedSignature(null);
    notify('本地演示的界面参数已恢复默认值，不影响原站作品。');
  }

  return <section className="studio-ui-designer" data-testid="studio-ui-settings">
    <header className="studio-ui-toolbar">
      <nav aria-label="界面设计类型">{screens.map(screen => <button key={screen.id} aria-current={tab === screen.id ? 'page' : undefined} className={tab === screen.id ? 'active' : ''} onClick={() => setTab(screen.id)}><Icon name={screen.icon} size={14}/>{screen.title}</button>)}</nav>
      <div className="studio-ui-toolbar-actions">
        <div role="group" aria-label="游戏画幅"><button aria-pressed={orientation === 'portrait'} onClick={() => setOrientation('portrait')}>竖屏</button><button aria-pressed={orientation === 'landscape'} onClick={() => setOrientation('landscape')}>横屏</button></div>
        <button onClick={resetPreview}>丢弃改动</button>
        <button className="studio-ui-save" onClick={() => { setSavedSignature(configSignature); notify('本地界面参数已保存在当前演示状态，未调用线上保存接口。'); }}>保存</button>
      </div>
    </header>
    <div className="studio-ui-content">
      <main className="studio-ui-preview-area">
        <div className={'studio-ui-stage ' + orientation} style={{ backgroundColor }}>
          {tab === 'title' ? <div className="studio-ui-title-actions" style={{ width: `${Math.max(5, Math.min(100, width))}%` }}>
            {(['start', 'load'] as const).map(name => <button key={name} className={name === buttonName ? 'selected' : ''} onClick={() => setButtonName(name)} style={{ background: fill, color: foreground, fontSize, height: `${Math.max(20, Math.min(100, height) * 4)}px`, filter: name === buttonName && buttonState !== '默认' ? (buttonState === '悬停' ? 'brightness(.9)' : 'brightness(.75)') : 'none', boxShadow: shadow ? '0 1px 8px #0006' : 'none' }}>{titles[name]}</button>)}
          </div> : tab === 'intro' ? <div className="studio-ui-stage-message">片头画面 · 本地预览</div> : tab === 'game' ? <div className="studio-ui-dialogue-preview" style={{ position: 'absolute', left: `${Math.max(0, Math.min(80, x))}%`, bottom: `${Math.max(0, Math.min(80, y))}%`, width: `${Math.max(10, Math.min(90, 100 - x))}%`, display: 'flex', flexDirection: 'column', justifyContent: verticalAlign === 'top' ? 'flex-start' : verticalAlign === 'middle' ? 'center' : 'flex-end', textAlign: horizontalAlign }}>对话框预览 <span>点击按钮编辑布局</span></div> : tab === 'menu' ? <div className="studio-ui-stage-message">继续游戏　设置　返回</div> : <div className="studio-ui-stage-message">存档列表　｜　读档</div>}
        </div>
        <span className="studio-ui-preview-label">{activeTitle} · {orientation === 'landscape' ? '16:9' : '9:16'} · 预览</span>
      </main>
      <aside className="studio-ui-props" aria-label="界面属性">
        <section className="studio-ui-prop-group">
          <div className="studio-field-heading"><strong>背景图</strong><small>—</small></div>
          <div className="studio-ui-background-controls">
            <button aria-label="背景图片" onClick={() => notify('本地演示尚未接入图片上传与原站素材库。')}><Icon name="image" size={14}/></button>
            <button aria-label="AI 生成背景图" onClick={() => notify('未接入 AI 图片生成，不消耗积分。')}><Icon name="sparkles" size={14}/></button>
            <button aria-label="本地素材库" onClick={() => notify('素材库联动将在后续实现。')}><Icon name="folder" size={14}/></button>
            <label>背景色 <input type="color" value={backgroundColor} onChange={e => setBackgroundColor(e.target.value)}/></label>
          </div>
        </section>
        <section className="studio-ui-prop-card">
          <div className="studio-field-heading"><strong>{titles[buttonName]} <small>0|0 水平居中</small></strong><div><button className={buttonState === '默认' ? 'active' : ''} onClick={() => setButtonState('默认')}>默认按钮</button><button onClick={() => notify('上传原站按钮图像尚未接入。')}>上传图片</button></div></div>
          <label className="studio-field"><span>按钮状态</span><div className="studio-ui-state-buttons">{['默认', '悬停', '点击'].map(item => <button key={item} aria-pressed={buttonState === item} onClick={() => setButtonState(item)}>{item}</button>)}</div></label>
          <div className="studio-field"><span>底色</span><div className="studio-ui-colors">{['#0b0b0b', '#ffffff', '#f7c84e', '#5f87e5', '#28bd8b'].map(value => <button key={value} aria-label={'背景色 ' + value} style={{ background: value }} onClick={() => setFill(value)} />)}<input aria-label="自定义按钮背景色" type="color" value={fill} onChange={e => setFill(e.target.value)} /></div></div>
          <label className="studio-checkbox"><input type="checkbox" checked={shadow} onChange={e => setShadow(e.target.checked)}/>投影</label>
          <div className="studio-field"><span>宽度 × 高度 (%)</span><div className="studio-ui-number-grid"><input aria-label="按钮宽度" type="number" min="1" max="100" value={width} onChange={e => setWidth(Number(e.target.value))}/><span>×</span><input aria-label="按钮高度" type="number" min="1" max="100" value={height} onChange={e => setHeight(Number(e.target.value))}/></div></div>
          <label className="studio-field"><span>按钮文字</span><input aria-label="按钮文案" value={titles[buttonName]} onChange={e => setTitles({ ...titles, [buttonName]: e.target.value })}/></label>
          <div className="studio-field"><span>文字色</span><div className="studio-ui-colors"><input type="color" aria-label="文字颜色" value={foreground} onChange={e => setForeground(e.target.value)}/></div></div>
          <label className="studio-field"><span>字号 (px)</span><input type="number" aria-label="按钮字号" min="8" max="80" value={fontSize} onChange={e => setFontSize(Number(e.target.value))}/></label>
          <div className="studio-field"><span>文本框区域</span><div className="studio-ui-number-grid"><label>X (%)<input type="number" value={x} onChange={e => setX(Number(e.target.value))}/></label><label>Y (%)<input type="number" value={y} onChange={e => setY(Number(e.target.value))}/></label></div></div>
          <div className="studio-ui-align"><span>横向对齐</span>{([['left', '左'], ['center', '居中'], ['right', '右']] as const).map(([value, label]) => <button key={value} aria-pressed={horizontalAlign === value} className={horizontalAlign === value ? 'active' : ''} onClick={() => setHorizontalAlign(value)}>{label}</button>)}</div>
          <div className="studio-ui-align"><span>纵向对齐</span>{([['top', '顶'], ['middle', '居中'], ['bottom', '底']] as const).map(([value, label]) => <button key={value} aria-pressed={verticalAlign === value} className={verticalAlign === value ? 'active' : ''} onClick={() => setVerticalAlign(value)}>{label}</button>)}</div>
        </section>
        <section className="studio-ui-prop-card"><button onClick={() => setButtonName(buttonName === 'start' ? 'load' : 'start')}>切换编辑另一个按钮：{buttonName === 'start' ? '读档' : '开始游戏'}</button></section>
        <p className="studio-ui-status">{saved ? '已保存本地演示参数' : '尚未保存 · 无真实发布接口'}</p>
      </aside>
    </div>
  </section>;
}
