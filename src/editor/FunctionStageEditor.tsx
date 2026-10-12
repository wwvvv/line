import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../components/Icon';
import { VariableOperationEditor } from './VariableOperationEditor';
import { nextId } from './model';
import type {
  FunctionButton, FunctionCounterVisual, FunctionElementLayout, FunctionMediaVisual,
  FunctionStage, FunctionTextVisual, StudioNode, StudioNodeData, VariableModel,
} from './model';
import {
  defaultFunctionButtonVisual, defaultFunctionCounterVisual, hydrateFunctionButtons,
  normalizeFunctionButtonVisual, normalizeFunctionStage,
} from './functionStageModel';
import './functionStage.css';

type Selection =
  | { kind: 'node' }
  | { kind: 'button' | 'counter' | 'text' | 'media'; id: string };

type StageDraft = {
  title: string;
  buttons: FunctionButton[];
  stage: FunctionStage;
};

interface Props {
  node: StudioNode;
  otherNodes: StudioNode[];
  variables: VariableModel[];
  onSave: (patch: Partial<StudioNodeData>) => void;
  onClose: () => void;
  onDelete: () => void;
  onPreview: () => void;
  notify: (message: string) => void;
}

const colors = ['#000000', '#ffffff', '#f5ce4d', '#5689eb', '#29bd82', '#202024'];
const pct = (value: number) => String(value) + '%';
const numeric = (input: string, fallback: number, min: number, max: number): number => {
  const value = Number(input);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

function NumberField({ label, value, onChange, min = 0, max = 100 }: {
  label: string; value: number; onChange: (next: number) => void; min?: number; max?: number;
}) {
  return <label className="function-field">
    <span>{label}</span>
    <input type="number" min={min} max={max} aria-label={label} value={value}
      onChange={e => onChange(numeric(e.target.value, value, min, max))}/>
  </label>;
}

function ColorPicker({ title, selected, onPick }: {
  title: string; selected: string; onPick: (value: string) => void;
}) {
  return <div className="function-color-controls" role="group" aria-label={title}>
    {colors.map(value => <button key={value} type="button" aria-label={title + ' ' + value}
      aria-pressed={selected === value} title={value}
      className={'function-color-swatch ' + (selected === value ? 'chosen' : '')}
      style={{ backgroundColor: value }} onClick={() => onPick(value)}/>)}
    <input type="color" aria-label={title + ' 自定义'} value={selected} onChange={e => onPick(e.target.value)} />
  </div>;
}

export function FunctionStageEditor({ node, otherNodes, variables, onSave, onClose, onDelete, onPreview, notify }: Props) {
  const [draft, setDraft] = useState<StageDraft>(() => ({
    title: node.data.title,
    buttons: hydrateFunctionButtons(node.data.functionButtons),
    stage: normalizeFunctionStage(node.data.functionStage, node.data.counters),
  }));
  const [selected, setSelected] = useState<Selection>({ kind: 'node' });
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [buttonState, setButtonState] = useState<'默认' | '悬停' | '点击'>('默认');
  const [buttonGraphic, setButtonGraphic] = useState<'default' | 'image'>('default');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const baselineDraft = useRef(JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== baselineDraft.current;
  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: 'button' | 'counter' | 'text' | 'media'; id: string; x: number; y: number; px: number; py: number } | null>(null);

  const activeButton = selected.kind === 'button' ? draft.buttons.find(item => item.id === selected.id) : undefined;
  const activeCounter = selected.kind === 'counter' ? draft.stage.counters.find(item => item.id === selected.id) : undefined;
  const activeText = selected.kind === 'text' ? draft.stage.texts.find(item => item.id === selected.id) : undefined;
  const activeMedia = selected.kind === 'media' ? draft.stage.media.find(item => item.id === selected.id) : undefined;

  function updateButton(id: string, update: (item: FunctionButton) => FunctionButton) {
    setDraft(old => ({ ...old, buttons: old.buttons.map(item => item.id === id ? update(item) : item) }));
  }
  function updateButtonStyle(id: string, patch: Partial<FunctionElementLayout>) {
    setDraft(old => ({
      ...old,
      buttons: old.buttons.map((item, i) => item.id === id ?
        { ...item, visual: { ...normalizeFunctionButtonVisual(item.visual, i), ...patch } } : item),
    }));
  }
  function updateStage(patch: Partial<FunctionStage>) {
    setDraft(old => ({ ...old, stage: { ...old.stage, ...patch } }));
  }
  function updateCounter(id: string, patch: Partial<FunctionCounterVisual>) {
    setDraft(old => ({
      ...old, stage: {
        ...old.stage,
        counters: old.stage.counters.map(item => item.id === id ? { ...item, ...patch } : item),
      },
    }));
  }
  function updateText(id: string, patch: Partial<FunctionTextVisual>) {
    setDraft(old => ({
      ...old, stage: {
        ...old.stage,
        texts: old.stage.texts.map(item => item.id === id ? { ...item, ...patch } : item),
      },
    }));
  }
  function updateMedia(id: string, patch: Partial<FunctionMediaVisual>) {
    setDraft(old => ({
      ...old, stage: {
        ...old.stage,
        media: old.stage.media.map(item => item.id === id ? { ...item, ...patch } : item),
      },
    }));
  }
  function addButton() {
    if (draft.buttons.length >= 30) { notify('本地每个功能节点最多设置 30 个按钮。'); return; }
    const id = nextId('button'), index = draft.buttons.length + 1;
    setDraft(old => ({
      ...old,
      buttons: [...old.buttons, {
        id, label: '按钮' + index, targetId: '', operations: [],
        visual: defaultFunctionButtonVisual(index - 1),
      }],
    }));
    setSelected({ kind: 'button', id });
  }
  function addCounter() {
    if (draft.stage.counters.length >= 30) { notify('本地最多添加 30 个计数器。'); return; }
    const id = nextId('counter'), index = draft.stage.counters.length;
    const counter = { ...defaultFunctionCounterVisual(index), id };
    updateStage({ counters: [...draft.stage.counters, counter] });
    setSelected({ kind: 'counter', id });
  }
  function addText() {
    if (draft.stage.texts.length >= 30) return;
    const id = nextId('text');
    updateStage({ texts: [...draft.stage.texts, { id, content: '文本框', x: 15, y: 26, fontSize: 14, color: '#191919' }] });
    setSelected({ kind: 'text', id });
  }
  function addMedia(kind: 'image' | 'video') {
    if (draft.stage.media.length >= 30) return;
    const id = nextId('media');
    updateStage({ media: [...draft.stage.media, { id, kind, x: 10 + draft.stage.media.length * 9, y: 30 }] });
    setSelected({ kind: 'media', id });
    notify('当前只创建本地媒体占位，尚未连接上传服务或 AI 生成。');
  }
  function removeSelected() {
    if (selected.kind === 'button') {
      setDraft(old => ({ ...old, buttons: old.buttons.filter(item => item.id !== selected.id) }));
    } else if (selected.kind === 'counter') {
      updateStage({ counters: draft.stage.counters.filter(item => item.id !== selected.id) });
    } else if (selected.kind === 'text') {
      updateStage({ texts: draft.stage.texts.filter(item => item.id !== selected.id) });
    } else if (selected.kind === 'media') {
      updateStage({ media: draft.stage.media.filter(item => item.id !== selected.id) });
    }
    setSelected({ kind: 'node' });
  }

  function startDrag(e: ReactPointerEvent<HTMLElement>, item: Selection, x: number, y: number) {
    if (item.kind === 'node') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind: item.kind, id: item.id, px: e.clientX, py: e.clientY, x, y };
    setSelected(item);
  }
  function moveDrag(e: ReactPointerEvent<HTMLElement>) {
    const active = drag.current, stage = stageRef.current;
    if (!active || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dx = (e.clientX - active.px) / rect.width * 100;
    const dy = (e.clientY - active.py) / rect.height * 100;
    const x = Math.round(Math.max(0, Math.min(94, active.x + dx)) * 10) / 10;
    const y = Math.round(Math.max(0, Math.min(94, active.y + dy)) * 10) / 10;
    if (active.kind === 'button') updateButtonStyle(active.id, { x, y });
    else if (active.kind === 'counter') updateCounter(active.id, { x, y });
    else if (active.kind === 'text') updateText(active.id, { x, y });
    else updateMedia(active.id, { x, y });
  }
  function stopDrag() { drag.current = null; }

  function persist() {
    onSave({
      title: draft.title,
      functionButtons: draft.buttons,
      functionStage: draft.stage,
      counters: draft.stage.counters.map(item => item.label),
      transition: draft.stage.transition,
    });
  }
  function saveAndClose() { persist(); onClose(); }
  function saveAndPreview() { persist(); onClose(); onPreview(); }

  const labelForCounter = (item: FunctionCounterVisual): string => {
    const variable = variables.find(v => v.key === item.variableKey);
    return item.format.replaceAll('{label}', item.label || variable?.name || '').replaceAll('{value}', variable?.value || '—');
  };
  const buttonVisual = activeButton ? normalizeFunctionButtonVisual(activeButton.visual, draft.buttons.findIndex(v => v.id === activeButton.id)) : undefined;

  return <Dialog.Root open onOpenChange={open => { if (!open) requestClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="function-editor-overlay"/>
      <Dialog.Content className={'function-editor-dialog ' + (full ? 'full' : '')} aria-describedby="function-editor-description" data-testid="function-stage-dialog">
        <header className="function-editor-header">
          <Dialog.Title><Icon name="magic-pencil" size={14}/> 编辑功能节点</Dialog.Title>
          <nav aria-label="功能节点工具" className="function-editor-toolbar">
            <button onClick={saveAndPreview}><Icon name="eye-round" size={13}/>保存并预览</button>
            <button onClick={() => notify('角色名称设置将在下一阶段与角色资料联动。')}><Icon name="sparkles" size={13}/>角色名称设置</button>
            <button onClick={addButton}><Icon name="plus" size={13}/>添加按钮 {draft.buttons.length}</button>
            <button onClick={() => addMedia('image')}><Icon name="image" size={13}/>添加贴图 {draft.stage.media.filter(item => item.kind === 'image').length}</button>
            <button onClick={addText}><Icon name="square-pen" size={13}/>添加文本框 {draft.stage.texts.length}</button>
            <button onClick={addCounter}><Icon name="plus" size={13}/>添加计数器</button>
            <button aria-label="功能舞台全屏" onClick={() => setFull(!full)}><Icon name="layout-grid" size={14}/></button>
          </nav>
          <button type="button" aria-label="关闭功能节点编辑器" onClick={requestClose}><Icon name="x" size={14}/></button>
        </header>
        <p className="function-editor-accessible-note" id="function-editor-description">独立本地的功能节点舞台编辑器；只有「保存并关闭」后才更新草稿，不会向原站提交。</p>
        <div className="function-editor-body">
          <section className="function-stage-shell" aria-label="功能节点舞台区域">
            <div className="function-stage-viewport">
              <div className="function-stage-surface" role="group" aria-label="功能节点舞台" data-testid="function-stage"
                ref={stageRef} style={{ backgroundColor: draft.stage.backgroundColor, transform: 'scale(' + zoom + ')' }}
                onPointerDown={() => setSelected({ kind: 'node' })}>
                {!draft.buttons.length && !draft.stage.counters.length && !draft.stage.texts.length && !draft.stage.media.length &&
                  <p className="function-stage-empty">点上方「添加按钮 / 添加计数器」开始，元素可在舞台上拖拽摆放</p>}
                {draft.buttons.map((button, i) => {
                  const v = normalizeFunctionButtonVisual(button.visual, i);
                  return <button key={button.id} className={'function-stage-button ' + (selected.kind === 'button' && selected.id === button.id ? 'selected' : '')}
                    data-testid="function-stage-button" aria-label={'舞台按钮 ' + button.label}
                    style={{
                      left: pct(v.x), top: pct(v.y), width: pct(v.width), height: pct(v.height),
                      backgroundColor: v.fill, color: v.textColor, fontSize: v.fontSize,
                      textAlign: v.align, fontWeight: v.bold ? 700 : 400,
                      boxShadow: v.shadow ? '0 2px 8px #0005' : 'none',
                      border: v.outline ? '2px solid #b9b9c4' : '1px solid transparent',
                      filter: selected.kind === 'button' && selected.id === button.id && buttonState !== '默认'
                        ? (buttonState === '悬停' ? 'brightness(.88)' : 'brightness(.7)') : 'none',
                    }}
                    onPointerDown={e => startDrag(e, {kind:'button', id:button.id}, v.x, v.y)}
                    onPointerMove={moveDrag} onPointerUp={stopDrag}
                    onClick={e => { e.stopPropagation(); setSelected({kind:'button', id:button.id}); }}>
                    {button.label}
                  </button>;
                })}
                {draft.stage.counters.map(item =>
                  <button className={'function-stage-counter ' + (selected.kind === 'counter' && selected.id === item.id ? 'selected' : '')}
                    key={item.id} aria-label={'舞台计数器 ' + (item.label || item.id)} data-testid="function-stage-counter"
                    style={{left:pct(item.x),top:pct(item.y),fontSize:item.fontSize,color:item.textColor,
                      backgroundColor:item.transparent ? 'transparent' : '#58585f'}}
                    onPointerDown={e => startDrag(e, {kind:'counter',id:item.id},item.x,item.y)}
                    onPointerMove={moveDrag} onPointerUp={stopDrag}
                    onClick={e => { e.stopPropagation(); setSelected({kind:'counter',id:item.id}); }}>
                    {labelForCounter(item) || '计数器'}
                  </button>
                )}
                {draft.stage.texts.map(item =>
                  <button className={'function-stage-text ' + (selected.kind === 'text' && selected.id === item.id ? 'selected' : '')}
                    key={item.id} data-testid="function-stage-text" aria-label={'舞台文本 ' + item.content.slice(0,20)}
                    style={{left:pct(item.x),top:pct(item.y),fontSize:item.fontSize,color:item.color}}
                    onPointerDown={e => startDrag(e,{kind:'text',id:item.id},item.x,item.y)}
                    onPointerMove={moveDrag} onPointerUp={stopDrag}
                    onClick={e => { e.stopPropagation(); setSelected({kind:'text',id:item.id}); }}>
                    {item.content}
                  </button>)}
                {draft.stage.media.map(item =>
                  <button className={'function-stage-media ' + (selected.kind === 'media' && selected.id === item.id ? 'selected' : '')}
                    key={item.id} data-testid="function-stage-media" aria-label={item.kind === 'image' ? '舞台贴图占位' : '舞台视频占位'}
                    style={{left:pct(item.x),top:pct(item.y)}}
                    onPointerDown={e => startDrag(e,{kind:'media',id:item.id},item.x,item.y)}
                    onPointerMove={moveDrag} onPointerUp={stopDrag}
                    onClick={e => { e.stopPropagation(); setSelected({kind:'media',id:item.id}); }}>
                    <Icon name={item.kind === 'image' ? 'image' : 'film'} size={18}/>{item.kind === 'image' ? '贴图待添加' : '视频待添加'}
                  </button>)}
                {draft.stage.showBackButton && <div className="function-stage-back-button">返回</div>}
              </div>
            </div>
            <div className="function-stage-zoom" role="group" aria-label="功能舞台缩放">
              {([1, 1.5, 2] as const).map(value => <button key={value} aria-pressed={zoom === value}
                onClick={() => setZoom(value)}>{value === 1 ? '1x' : String(value) + 'x'}</button>)}
            </div>
          </section>
          <aside className="function-properties" aria-label="功能舞台属性">
            {selected.kind === 'node' && <div className="function-properties-content" data-testid="function-node-properties">
              <h3>节点属性</h3>
              <label className="function-field"><span>节点标题</span><input aria-label="功能节点标题" value={draft.title}
                onChange={e => setDraft(old => ({ ...old, title: e.target.value }))} placeholder="请输入节点标题"/></label>
              <div className="function-field"><span>背景资源</span>
                <p className="function-description">每次进入该节点按变量取值选择背景；满足条件的第一张优先，否则显示无条件的默认底图。</p>
                <div className="function-inline-buttons">
                  <button onClick={() => notify('本地素材上传尚未接入，未调用原站媒体接口。')}><Icon name="image" size={13}/>上传图片</button>
                  <button onClick={() => notify('本地视频资源尚未接入此舞台。')}><Icon name="film" size={13}/>上传视频</button>
                  <button onClick={() => notify('原站资源库未接入本地演示。')}><Icon name="folder" size={13}/>从资源库添加</button>
                </div>
                <label className="function-field"><span>舞台背景色（本地）</span><input type="color" aria-label="舞台背景色" value={draft.stage.backgroundColor} onChange={e => updateStage({backgroundColor:e.target.value})}/></label>
              </div>
              <label className="function-field"><span>进入转场</span><select aria-label="功能节点进入转场"
                value={draft.stage.transition} onChange={e => updateStage({transition:e.target.value})}>
                <option>无</option><option>淡入</option><option>滑动</option><option>渐显</option>
              </select><small>仅在正向推进进入此节点时播放；回退、读档不播放。</small></label>
              <label className="function-checkbox"><input type="checkbox" checked={draft.stage.showBackButton}
                onChange={e => updateStage({showBackButton:e.target.checked})}/>显示返回按钮</label>
              <div className="function-field"><span>使用说明</span>
                <ul><li>舞台上拖拽按钮、计数器改变位置</li><li>选中元素后可编辑其属性</li><li>按钮可配置跳转至目标节点</li><li>连接条件由剧情树中的连线设置管理</li></ul>
              </div>
            </div>}
            {activeButton && buttonVisual && <div className="function-properties-content" data-testid="function-button-properties">
              <div className="function-property-heading"><h3>按钮属性</h3>
                <div className="function-button-graphic-tabs">
                  <button className={buttonGraphic === 'default' ? 'active' : ''} onClick={() => setButtonGraphic('default')}>默认按钮</button>
                  <button className={buttonGraphic === 'image' ? 'active' : ''} onClick={() => setButtonGraphic('image')}>上传图片</button>
                </div>
              </div>
              <div className="function-inline-buttons right">
                <button onClick={() => {
                  const id = nextId('button');
                  const source = activeButton;
                  setDraft(old => ({...old, buttons:[...old.buttons,{...source,id,label:source.label+' 副本'}]}));
                  setSelected({kind:'button',id});
                }}>复制</button>
                <button onClick={removeSelected}>删除按钮</button>
              </div>
              {buttonGraphic === 'image' && <p className="function-note">此版本暂不上传按钮图片；仍可使用默认按钮编辑样式。</p>}
              <div className="function-field"><span>按钮状态</span>
                <div className="function-segmented" role="group" aria-label="按钮状态">
                  {(['默认','悬停','点击'] as const).map(value => <button key={value} aria-pressed={buttonState === value}
                    onClick={() => setButtonState(value)}>{value}</button>)}
                </div>
              </div>
              <div className="function-field"><span>底色</span><ColorPicker title="按钮底色" selected={buttonVisual.fill}
                onPick={fill => updateButtonStyle(activeButton.id,{fill})}/></div>
              <label className="function-checkbox"><input type="checkbox" checked={buttonVisual.outline}
                onChange={e => updateButtonStyle(activeButton.id,{outline:e.target.checked})}/>描边</label>
              <div className="function-field"><span>宽度 × 高度（%）</span>
                <div className="function-button-size-presets">
                  <button onClick={() => updateButtonStyle(activeButton.id,{width:12})}>窄</button>
                  <button onClick={() => updateButtonStyle(activeButton.id,{width:20})}>中</button>
                  <button onClick={() => updateButtonStyle(activeButton.id,{width:34})}>宽</button>
                </div>
                <div className="function-property-grid two">
                  <NumberField label="按钮宽度（%）" value={buttonVisual.width} min={4} onChange={width => updateButtonStyle(activeButton.id,{width})}/>
                  <NumberField label="按钮高度（%）" value={buttonVisual.height} min={4} onChange={height => updateButtonStyle(activeButton.id,{height})}/>
                </div>
              </div>
              <label className="function-checkbox"><input type="checkbox" checked={buttonVisual.shadow}
                onChange={e => updateButtonStyle(activeButton.id,{shadow:e.target.checked})}/>投影</label>
              <div className="function-field"><span>按钮文字</span>
                <label className="function-field"><span>文字</span><input aria-label="功能按钮名称" value={activeButton.label}
                  onChange={e => updateButton(activeButton.id,v => ({...v,label:e.target.value}))}/></label>
                <span>文字色</span>
                <ColorPicker title="按钮文字色" selected={buttonVisual.textColor}
                  onPick={textColor => updateButtonStyle(activeButton.id,{textColor})}/>
                <div className="function-property-grid two">
                  <NumberField label="按钮字号（px）" value={buttonVisual.fontSize} min={8} max={60}
                    onChange={fontSize => updateButtonStyle(activeButton.id,{fontSize})}/>
                  <label className="function-checkbox"><input type="checkbox" checked={buttonVisual.bold}
                    onChange={e => updateButtonStyle(activeButton.id,{bold:e.target.checked})}/>加粗</label>
                </div>
              </div>
              <div className="function-field"><span>文本框区域</span>
                <div className="function-property-grid two">
                  <NumberField label="按钮 X（%）" value={buttonVisual.x} onChange={x => updateButtonStyle(activeButton.id,{x})}/>
                  <NumberField label="按钮 Y（%）" value={buttonVisual.y} onChange={y => updateButtonStyle(activeButton.id,{y})}/>
                </div>
                <div className="function-property-grid three">
                  {(['left','center','right'] as const).map(value => <button key={value} className={buttonVisual.align === value ? 'active' : ''}
                    onClick={() => updateButtonStyle(activeButton.id,{align:value})}>{value === 'left'?'左':value==='right'?'右':'居中'}</button>)}
                </div>
              </div>
              <label className="function-field"><span>跳转目标</span><select aria-label="功能按钮目标" value={activeButton.targetId}
                onChange={e => updateButton(activeButton.id,b => ({...b,targetId:e.target.value}))}>
                <option value="">未设置</option>
                {otherNodes.filter(item => item.id !== node.id).map(item => <option key={item.id} value={item.id}>{item.data.title}</option>)}
              </select></label>
              <VariableOperationEditor title="按钮效果" variables={variables} operations={activeButton.operations}
                onChange={operations => updateButton(activeButton.id,b => ({...b,operations}))}/>
            </div>}
            {activeCounter && <div className="function-properties-content" data-testid="function-counter-properties">
              <div className="function-property-heading"><h3>计数器属性</h3><button onClick={removeSelected}>删除计数器</button></div>
              <label className="function-field"><span>绑定变量</span>
                <select aria-label="计数器绑定变量" value={activeCounter.variableKey}
                  onChange={e => updateCounter(activeCounter.id,{variableKey:e.target.value})}>
                  <option value="">选择变量</option>{variables.map(v => <option key={v.id} value={v.key}>{v.name} ({v.key})</option>)}
                </select>
              </label>
              <label className="function-field"><span>显示名（可选）</span>
                <input aria-label="计数器显示名" placeholder="留空则用变量名"
                  value={activeCounter.label} onChange={e => updateCounter(activeCounter.id,{label:e.target.value})}/></label>
              <label className="function-field"><span>格式串（可选）</span>
                <input aria-label="计数器格式串" value={activeCounter.format}
                  onChange={e => updateCounter(activeCounter.id,{format:e.target.value})}/>
                <small>支持 { '{label}' } 和 { '{value}' } 两个本地变量占位符</small>
              </label>
              <div className="function-field"><span>区域范围</span>
                <div className="function-property-grid two">
                  <NumberField label="计数器 X（%）" value={activeCounter.x} onChange={x => updateCounter(activeCounter.id,{x})}/>
                  <NumberField label="计数器 Y（%）" value={activeCounter.y} onChange={y => updateCounter(activeCounter.id,{y})}/>
                </div>
              </div>
              <div className="function-property-grid two">
                <NumberField label="计数器字号（px）" value={activeCounter.fontSize} min={8} max={60}
                  onChange={fontSize => updateCounter(activeCounter.id,{fontSize})}/>
                <label className="function-field"><span>文字颜色</span><input type="color"
                  aria-label="计数器文字颜色" value={activeCounter.textColor}
                  onChange={e => updateCounter(activeCounter.id,{textColor:e.target.value})}/></label>
              </div>
              <label className="function-checkbox"><input type="checkbox" checked={activeCounter.transparent}
                onChange={e => updateCounter(activeCounter.id,{transparent:e.target.checked})}/>去掉文本底色</label>
            </div>}
            {activeText && <div className="function-properties-content" data-testid="function-text-properties">
              <div className="function-property-heading"><h3>文本框属性</h3><button onClick={removeSelected}>删除文本框</button></div>
              <label className="function-field"><span>文本内容</span><textarea aria-label="功能舞台文本内容" rows={4}
                value={activeText.content} onChange={e => updateText(activeText.id,{content:e.target.value})}/></label>
              <div className="function-property-grid two">
                <NumberField label="文本 X（%）" value={activeText.x} onChange={x => updateText(activeText.id,{x})}/>
                <NumberField label="文本 Y（%）" value={activeText.y} onChange={y => updateText(activeText.id,{y})}/>
                <NumberField label="文本字号（px）" value={activeText.fontSize} min={8} max={60} onChange={fontSize => updateText(activeText.id,{fontSize})}/>
                <label className="function-field"><span>文字色</span><input type="color" aria-label="舞台文字色" value={activeText.color}
                  onChange={e => updateText(activeText.id,{color:e.target.value})}/></label>
              </div>
            </div>}
            {activeMedia && <div className="function-properties-content" data-testid="function-media-properties">
              <div className="function-property-heading"><h3>{activeMedia.kind === 'image' ? '贴图' : '视频'}属性</h3>
                <button onClick={removeSelected}>移除占位</button></div>
              <p className="function-note">此处为舞台媒体布局占位，不包含真实媒体内容。上传与素材库服务未接入。</p>
              <div className="function-property-grid two">
                <NumberField label="素材 X（%）" value={activeMedia.x} onChange={x => updateMedia(activeMedia.id,{x})}/>
                <NumberField label="素材 Y（%）" value={activeMedia.y} onChange={y => updateMedia(activeMedia.id,{y})}/>
              </div>
            </div>}
          </aside>
        </div>
        {confirmDiscard && <div className="function-confirm-backdrop">
          <div role="alertdialog" aria-modal="true" aria-labelledby="function-confirm-title" aria-describedby="function-confirm-detail" className="function-confirm-box">
            <strong id="function-confirm-title">放弃未保存的修改？</strong>
            <p id="function-confirm-detail">关闭后本次编辑不保存。</p>
            <div>
              <button type="button" onClick={() => { setConfirmDiscard(false); onClose(); }}>放弃修改</button>
              <button type="button" className="primary" onClick={() => setConfirmDiscard(false)}>继续编辑</button>
            </div>
          </div>
        </div>}
        <footer className="function-editor-footer">
          <button className="function-editor-delete" onClick={onDelete}>删除节点</button>
          <button className="function-editor-save" onClick={saveAndClose}>保存并关闭</button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
