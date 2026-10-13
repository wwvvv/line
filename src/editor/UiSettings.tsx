import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import type { ScreenTab } from './model';
import { ScreenPreview } from './ScreenPreview';
import { BackgroundMediaControls } from './BackgroundMediaControls';
import { normalizeScreenDesign, screenButtonAppearance, screenButtonKeys } from './screenDesignModel';
import type { ScreenButtonKey, ScreenButtonDesign, ScreenButtonState, ScreenButtonAppearance, ScreenDesign } from './screenDesignModel';

const screens: { id: ScreenTab; title: string; icon: string }[] = [
  { id: 'intro', title: '片头', icon: 'film' },
  { id: 'title', title: '起始页', icon: 'image' },
  { id: 'game', title: '游戏界面', icon: 'layout-grid' },
  { id: 'menu', title: '菜单', icon: 'menu' },
  { id: 'save', title: '读/存档', icon: 'folder' },
];
const menuKeys: ScreenButtonKey[] = ['load','save','restart','back'];
const palette = ['#000000','#ffffff','#ffc326','#5689eb','#29bd82'];
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

export function UiSettings({ design, onSave, notify, active }: {
  active: boolean;
  design: ScreenDesign;
  onSave: (design: ScreenDesign) => boolean;
  notify: (message: string) => void;
}) {
  const [draft, setDraft] = useState<ScreenDesign>(() => normalizeScreenDesign(design));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaReset, setMediaReset] = useState(0);
  const [tab, setTab] = useState<ScreenTab>('title');
  const [activeButton, setActiveButton] = useState<ScreenButtonKey>('start');
  const [buttonState, setButtonState] = useState<ScreenButtonState>('default');
  const [gameX, setGameX] = useState(5);
  const [gameY, setGameY] = useState(12);
  const [horizontalAlign, setHorizontalAlign] = useState<'left' | 'center' | 'right'>('left');
  const [verticalAlign, setVerticalAlign] = useState<'top' | 'middle' | 'bottom'>('top');

  useEffect(() => {
    setDraft(normalizeScreenDesign(design));
    setMediaReset(value => value + 1);
    setActiveButton(key => key === 'startLoad' && design.startLayout !== 'start-load' ? 'start' : key);
  }, [design]);
  const saved = JSON.stringify(draft) === JSON.stringify(design);
  const screenKind = tab === 'title' ? 'start' : tab === 'menu' ? 'menu' : null;
  const activeScreen = tab === 'menu' ? 'menu' : 'start';
  const activeTitle = screens.find(screen => screen.id === tab)?.title ?? '起始页';
  const buttonKeys = screenButtonKeys(screenKind ?? 'start', draft);
  const current = draft.buttons[activeButton];
  const currentAppearance = screenButtonAppearance(current, buttonState);
  const background = activeScreen === 'menu' ? draft.menuBackground : draft.startBackground;

  function changeTab(next: ScreenTab) {
    setTab(next);
    setButtonState('default');
    if (next === 'menu' && !menuKeys.includes(activeButton)) setActiveButton('load');
    if (next === 'title' && !screenButtonKeys('start', draft).includes(activeButton)) setActiveButton('start');
  }
  function updateButton(patch: Partial<ScreenButtonDesign>) {
    setDraft(old => ({
      ...old, buttons: {
        ...old.buttons,
        [activeButton]: { ...old.buttons[activeButton], ...patch },
      },
    }));
  }
  function updateAppearance(patch: Partial<ScreenButtonAppearance>) {
    setDraft(old => {
      const button = old.buttons[activeButton];
      return { ...old, buttons: { ...old.buttons, [activeButton]: {
        ...button, states: { ...button.states,
          [buttonState]: { ...button.states[buttonState], ...patch },
        },
      } } };
    });
  }
  function changeBackground(next: string) {
    setDraft(old => ({ ...old,
      [activeScreen === 'menu' ? 'menuBackground' : 'startBackground']: next,
    }));
  }
  function discard() {
    setMediaReset(value => value + 1);
    setDraft(normalizeScreenDesign(design));
    const keys = screenButtonKeys(tab === 'menu' ? 'menu' : 'start', design);
    setActiveButton(keys.includes(activeButton) ? activeButton : keys[0]);
    setButtonState('default');
    setGameX(5);setGameY(12);
    setHorizontalAlign('left');setVerticalAlign('top');
    notify('已放弃尚未保存的本地界面修改，不影响原站。');
  }
  function save() {
    if (!onSave(normalizeScreenDesign(draft))) {
      notify('界面设置未保存：浏览器存储受限。当前修改仍保留，请检查存储权限后重试。');
      return;
    }
    notify('本地界面参数已保存到当前浏览器草稿，未调用线上保存接口。');
  }

  return <section className="studio-ui-designer" data-testid="studio-ui-settings">
    <header className="studio-ui-toolbar">
      <nav aria-label="界面设计类型">{screens.map(screen =>
        <button key={screen.id} aria-current={tab === screen.id ? 'page' : undefined}
          className={tab === screen.id ? 'active' : ''} onClick={() => changeTab(screen.id)}>
          <Icon name={screen.icon} size={14}/>{screen.title}
        </button>)}</nav>
      <div className="studio-ui-toolbar-actions">
        <div role="group" aria-label="游戏画幅">
          <button aria-pressed={draft.orientation === 'portrait'}
            onClick={() => setDraft(old=>({...old,orientation:'portrait'}))}>竖屏</button>
          <button aria-pressed={draft.orientation === 'landscape'}
            onClick={() => setDraft(old=>({...old,orientation:'landscape'}))}>横屏</button>
        </div>
        <button onClick={discard}>丢弃改动</button>
        <button className="studio-ui-save" disabled={mediaBusy} onClick={save}>保存</button>
      </div>
    </header>
    <div className="studio-ui-content">
      <main className="studio-ui-preview-area">
        <div className={'studio-ui-stage ' + draft.orientation}
          style={{backgroundColor:background}}>
          {screenKind ? <ScreenPreview kind={screenKind} design={draft}
            onButton={setActiveButton} selected={activeButton}
            previewState={buttonState} active={active}/> :
          tab === 'intro' ? <div className="studio-ui-stage-message">片头画面 · 暂无本地视频素材</div> :
          tab === 'game' ? <div className="studio-ui-dialogue-preview" style={{
            position:'absolute',left:clamp(gameX,0,80)+'%',bottom:clamp(gameY,0,80)+'%',
            width:clamp(100-gameX,10,90)+'%',display:'flex',flexDirection:'column',
            justifyContent:verticalAlign === 'top' ? 'flex-start' : verticalAlign === 'middle' ? 'center' : 'flex-end',
            textAlign:horizontalAlign,
          }}>对话框预览 <span>点击按钮编辑布局</span></div> :
          <div className="studio-ui-stage-message">读／存档 · 30 个本地档位已在全局预览中实现</div>}
        </div>
        <span className="studio-ui-preview-label">
          {activeTitle} · {draft.orientation === 'landscape' ? '16:9' : '9:16'} · 预览
        </span>
      </main>
      <aside className="studio-ui-props" aria-label="界面属性">
        {screenKind ? <>
          <BackgroundMediaControls key={screenKind + '-' + mediaReset}
            media={screenKind === 'start' ? draft.startMedia : draft.menuMedia}
            color={background} onColor={changeBackground} active={active} notify={notify} onBusy={setMediaBusy}
            onChange={media => setDraft(old => ({ ...old, [screenKind === 'start' ? 'startMedia' : 'menuMedia']: media }))}/>
          <section className="studio-ui-prop-card">
            <label className="studio-field"><span>{screenKind === 'start' ? '起始页标题' : '菜单标题'}</span>
              <input aria-label={screenKind === 'start' ? '起始页标题' : '菜单标题'}
                value={screenKind === 'start' ? draft.startTitle : draft.menuTitle}
                onChange={e => setDraft(old => ({...old,
                  [screenKind === 'start' ? 'startTitle' : 'menuTitle']:e.target.value,
                }))}/></label>
            <label className="studio-field"><span>标题字号</span>
              <input type="number" aria-label="标题字号" min={8} max={64}
                value={screenKind === 'start' ? draft.startTitleFontSize : draft.menuTitleFontSize}
                onChange={e => setDraft(old => ({...old,
                  [screenKind === 'start' ? 'startTitleFontSize' : 'menuTitleFontSize']:clamp(Number(e.target.value),8,64),
                }))}/></label>
          </section>
          <section className="studio-ui-prop-card">
            <div className="studio-field-heading">
              <strong>{current.label} <small>0|0 水平居中</small></strong>
              <div><button className="active">默认按钮</button>
                <button onClick={() => notify('上传原站按钮图像尚未接入。')}>上传图片</button></div>
            </div>
            {buttonKeys.length > 1 && <label className="studio-field">
              <span>{screenKind === 'menu' ? '选择菜单按钮' : '选择起始页按钮'}</span>
              <select aria-label={screenKind === 'menu' ? '选择菜单按钮' : '选择起始页按钮'} value={activeButton}
                onChange={e => { setActiveButton(e.target.value as ScreenButtonKey); setButtonState('default'); }}>
                {buttonKeys.map(key => <option key={key} value={key}>{draft.buttons[key].label}</option>)}
              </select>
            </label>}
            <div className="studio-field"><span>按钮状态</span>
              <div className="studio-ui-state-buttons" role="group" aria-label="按钮状态">
                {([['default','默认'],['hover','悬停'],['click','点击']] as const).map(([state,label]) =>
                  <button key={state} aria-pressed={buttonState === state}
                    onClick={() => setButtonState(state)}>{label}</button>)}
              </div>
            </div>
            <div className="studio-field"><span>底色</span>
              <div className="studio-ui-colors">
                {palette.map(hex => <button key={hex} aria-label={'背景色 ' + hex}
                  style={{backgroundColor:hex}} onClick={() => updateAppearance({fill:hex})}/>)}
                <input aria-label="自定义按钮背景色" type="color" value={currentAppearance.fill}
                  onChange={e => updateAppearance({fill:e.target.value})}/>
              </div>
            </div>
            <label className="studio-checkbox"><input type="checkbox" checked={currentAppearance.shadow}
              onChange={e => updateAppearance({shadow:e.target.checked})}/>投影</label>
            <div className="studio-field"><span>宽度 × 高度 (%)</span>
              <div className="studio-ui-number-grid">
                <input aria-label="按钮宽度" type="number" min={8} max={90} value={current.width}
                  onChange={e => updateButton({width:clamp(Number(e.target.value),8,90)})}/>
                <span>×</span>
                <input aria-label="按钮高度" type="number" min={4} max={30} value={current.height}
                  onChange={e => updateButton({height:clamp(Number(e.target.value),4,30)})}/>
              </div>
            </div>
            <label className="studio-field"><span>按钮文字</span>
              <input aria-label="按钮文案" value={current.label}
                onChange={e => updateButton({label:e.target.value})}/></label>
            <div className="studio-field"><span>文字色</span>
              <div className="studio-ui-colors"><input type="color" aria-label="文字颜色"
                value={currentAppearance.foreground} onChange={e => updateAppearance({foreground:e.target.value})}/></div>
            </div>
            <label className="studio-field"><span>字号 (px)</span>
              <input type="number" aria-label="按钮字号" min={8} max={48} value={current.fontSize}
                onChange={e => updateButton({fontSize:clamp(Number(e.target.value),8,48)})}/>
            </label>
            <label className="studio-checkbox"><input type="checkbox" checked={current.bold}
              onChange={e => updateButton({bold:e.target.checked})}/>加粗</label>
          </section>
        </> :
        <section className="studio-ui-prop-card">
          <strong>{tab === 'game' ? '游戏界面设置' : activeTitle + '设置'}</strong>
          <p className="studio-note">此模块的素材与高级交互仍未接入，暂保留本地布局预览。</p>
        </section>}
        <section className="studio-ui-prop-card">
          <div className="studio-ui-align"><span>横向对齐</span>
            {([['left','左'],['center','居中'],['right','右']] as const).map(([value,label]) =>
              <button key={value} aria-pressed={horizontalAlign === value}
                className={horizontalAlign === value ? 'active' : ''}
                onClick={() => setHorizontalAlign(value)}>{label}</button>)}
          </div>
          <div className="studio-ui-align"><span>纵向对齐</span>
            {([['top','顶'],['middle','居中'],['bottom','底']] as const).map(([value,label]) =>
              <button key={value} aria-pressed={verticalAlign === value}
                className={verticalAlign === value ? 'active' : ''}
                onClick={() => setVerticalAlign(value)}>{label}</button>)}
          </div>
          {tab === 'game' && <div className="studio-ui-number-grid">
            <label>X (%) <input type="number" aria-label="游戏界面 X" value={gameX}
              onChange={e => setGameX(clamp(Number(e.target.value),0,80))}/></label>
            <label>Y (%) <input type="number" aria-label="游戏界面 Y" value={gameY}
              onChange={e => setGameY(clamp(Number(e.target.value),0,80))}/></label>
          </div>}
        </section>
        <p className="studio-ui-status">{saved ? '已保存本地演示参数' : '尚未保存 · 无真实发布接口'}</p>
      </aside>
    </div>
  </section>;
}
