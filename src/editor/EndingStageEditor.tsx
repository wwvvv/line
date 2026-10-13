import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../components/Icon';
import type { EndingAppearance, EndingButton, EndingButtonState, EndingDesign, EndingRect, StudioNode, StudioNodeData } from './model';
import { defaultEndingDesign, endingStates, normalizeEndingDesign } from './endingModel';
import './functionStage.css';
import './endingStage.css';

type ButtonKey = 'restart' | 'save';
type Draft = { title: string; description: string; design: EndingDesign };
const palette = ['#000000', '#ffffff', '#f5ce4d', '#5689eb', '#29bd82'];
const pct = (value: number) => String(value) + '%';
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;

function NumberField({ label, value, min = 0, max = 100, onChange }: {
  label: string; value: number; min?: number; max?: number; onChange: (value: number) => void;
}) {
  return <label className="ending-number-field">
    <span>{label}</span>
    <input aria-label={label} type="number" min={min} max={max} value={value}
      onChange={event => onChange(clamp(Number(event.target.value), min, max))}/>
  </label>;
}

function ColorChoices({ label, value, onChange }: {
  label: string; value: string; onChange: (color: string) => void;
}) {
  return <div className="ending-colors" role="group" aria-label={label}>
    {palette.map(hex => <button key={hex} type="button" title={hex} aria-label={label + ' ' + hex}
      aria-pressed={value.toLowerCase() === hex}
      className={value.toLowerCase() === hex ? 'active' : ''}
      style={{ backgroundColor: hex }} onClick={() => onChange(hex)}/>)}
    <input aria-label={label + ' 自定义'} type="color" value={value}
      onChange={event => onChange(event.target.value)}/>
  </div>;
}

const horizontalItems = [
  { value: 'left' as const, label: '左' },
  { value: 'center' as const, label: '居中' },
  { value: 'right' as const, label: '右' },
];
const verticalItems = [
  { value: 'top' as const, label: '顶' },
  { value: 'middle' as const, label: '居中' },
  { value: 'bottom' as const, label: '底' },
];

function Alignment<T extends string>({ title, value, items, onChange }: {
  title: string; value: T; items: {value:T; label:string}[]; onChange: (next:T)=>void;
}) {
  return <div className="ending-align" role="group" aria-label={title}>
    <span>{title}</span>
    <div>{items.map(item => <button type="button" key={item.value} aria-pressed={item.value === value}
      className={item.value === value ? 'active' : ''}
      onClick={() => onChange(item.value)}>{item.label}</button>)}</div>
  </div>;
}

export function EndingStageEditor({ node, onSave, onClose, onDelete, notify }: {
  node: StudioNode;
  onSave: (patch: Partial<StudioNodeData>) => void;
  onClose: () => void;
  onDelete: () => void;
  notify: (message: string) => void;
}) {
  const original = useRef<Draft>({
    title: node.data.title,
    description: node.data.outline,
    design: normalizeEndingDesign(node.data.endingDesign),
  });
  const [draft, setDraft] = useState<Draft>(original.current);
  const [buttonState, setButtonState] = useState<EndingButtonState>('default');
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewMessage, setPreviewMessage] = useState('');
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [graphics, setGraphics] = useState<Record<ButtonKey,'default'|'image'>>({restart:'default',save:'default'});
  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);

  const changeDesign = (patch: Partial<EndingDesign>) =>
    setDraft(old => ({...old,design:{...old.design,...patch}}));
  const changeButton = (kind: ButtonKey, patch: Partial<EndingButton>) =>
    setDraft(old => ({...old,design:{...old.design,buttons:{
      ...old.design.buttons,[kind]:{...old.design.buttons[kind],...patch},
    }}}));
  const changeAppearance = (kind: ButtonKey, patch: Partial<EndingAppearance>) =>
    setDraft(old => {
      const button = old.design.buttons[kind];
      return {...old,design:{...old.design,buttons:{...old.design.buttons,
        [kind]:{...button,states:{...button.states,[buttonState]:{...button.states[buttonState],...patch}}},
      }}};
    });
  const changeRect = (patch: Partial<EndingRect>) =>
    changeDesign({textBox:{...draft.design.textBox,...patch}});
  const closeRequest = () => { if(dirty) setConfirm('discard'); else onClose(); };
  function save() {
    onSave({title:draft.title,outline:draft.description,endingDesign:draft.design});
    original.current = JSON.parse(JSON.stringify(draft)) as Draft;
    notify('结局配置已保存在本地浏览器草稿中，不会同步原站。');
  }
  function discard() {
    setDraft(JSON.parse(JSON.stringify(original.current)) as Draft);
    setButtonState('default');
    setConfirm(null);
    notify('已放弃结局编辑器中未保存的改动。');
  }

  function actionButton(key: ButtonKey) {
    const button = draft.design.buttons[key], state = button.states[buttonState];
    return <button key={key} type="button" className="ending-stage-action"
      data-testid={'ending-stage-button-' + key}
      style={{
        width:pct(button.width),height:pct(button.height),
        backgroundColor:state.fill,color:state.textColor,fontSize:button.fontSize,
        fontWeight:button.bold?700:400,
        border:state.outline?'1px solid #b4b4bf':'1px solid transparent',
        boxShadow:state.shadow?'0 1px 7px #0008':'none',
      }}
      onClick={() => {
        if(!preview) return;
        setPreviewMessage(key==='restart' ?
          '这是离线结局预览；请使用全局预览执行重新开始。' :
          '本地未接入真实游戏存档，不能写入原站。');
      }}>
      {button.label}
    </button>;
  }

  function buttonProperties(key: ButtonKey) {
    const button = draft.design.buttons[key];
    const state = button.states[buttonState];
    const name = key==='restart'?'回到起始页':'存档';
    return <section key={key} className="ending-button-settings" data-testid={'ending-button-properties-' + key}>
      <div className="ending-button-heading">
        <strong>{name}</strong><small>◉ 居中</small>
        <div className="ending-button-tabs">
          <button className={graphics[key]==='default'?'active':''}
            onClick={() => setGraphics(old=>({...old,[key]:'default'}))}>默认按钮</button>
          <button className={graphics[key]==='image'?'active':''} onClick={()=>{
            setGraphics(old=>({...old,[key]:'image'}));
            notify('按钮图片上传未接入本地演示。');
          }}>上传图片</button>
        </div>
      </div>
      <div className="ending-field"><span>按钮状态</span>
        <div className="ending-state-tabs" role="group" aria-label={name+'按钮状态'}>
          {endingStates.map(item=><button type="button" key={item}
            aria-pressed={item===buttonState} onClick={()=>setButtonState(item)}>
            {item==='default'?'默认':item==='hover'?'悬停':'点击'}</button>)}
        </div>
      </div>
      <div className="ending-field"><span>底色</span>
        <ColorChoices label={name+'底色'} value={state.fill}
          onChange={fill=>changeAppearance(key,{fill})}/>
      </div>
      <label className="ending-check"><input type="checkbox" checked={state.outline}
        onChange={e=>changeAppearance(key,{outline:e.target.checked})}/>描边</label>
      <div className="ending-field"><span>宽度 × 高度 (%)</span>
        <div className="ending-size-preset">
          {[['窄',22],['中',40],['宽',62]].map(([label,number]) =>
            <button key={label} onClick={()=>changeButton(key,{width:Number(number)})}>{label}</button>)}
        </div>
        <div className="ending-pair">
          <NumberField label={name+'宽度'} value={button.width} min={5}
            onChange={width=>changeButton(key,{width})}/>
          <NumberField label={name+'高度'} value={button.height} min={4} max={60}
            onChange={height=>changeButton(key,{height})}/>
        </div>
      </div>
      <label className="ending-check"><input type="checkbox" checked={state.shadow}
        onChange={e=>changeAppearance(key,{shadow:e.target.checked})}/>投影</label>
      <div className="ending-field"><span>按钮文字</span>
        <label className="ending-field"><span>文案</span>
          <input aria-label={name+'文案'} maxLength={130} value={button.label}
            onChange={e=>changeButton(key,{label:e.target.value})}/>
        </label>
        <span>文字色</span>
        <ColorChoices label={name+'文字色'} value={state.textColor}
          onChange={textColor=>changeAppearance(key,{textColor})}/>
        <div className="ending-pair">
          <NumberField label={name+'字号'} min={8} max={72}
            value={button.fontSize} onChange={fontSize=>changeButton(key,{fontSize})}/>
          <label className="ending-check"><input type="checkbox" checked={button.bold}
            onChange={e=>changeButton(key,{bold:e.target.checked})}/>加粗</label>
        </div>
      </div>
      <div className="ending-field"><div className="ending-field-head">
        <span>文本框区域</span>
        <button onClick={()=>changeButton(key,{textBox:{x:5,y:12,width:90,height:74}})}>恢复默认</button>
      </div>
        <div className="ending-grid-four">
          {(['x','y','width','height'] as const).map(field=>
            <NumberField key={field} label={name+'文本'+field.toUpperCase()}
              value={button.textBox[field]} onChange={number=>
                changeButton(key,{textBox:{...button.textBox,[field]:number}})}/>)}
        </div>
      </div>
      <Alignment title="横向对齐" value={button.align} items={horizontalItems}
        onChange={align=>changeButton(key,{align})}/>
      <Alignment title="纵向对齐" value={button.verticalAlign} items={verticalItems}
        onChange={verticalAlign=>changeButton(key,{verticalAlign})}/>
    </section>;
  }

  return <Dialog.Root open onOpenChange={open=>{if(!open)closeRequest();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="function-editor-overlay"/>
      <Dialog.Content className={'function-editor-dialog ending-editor-dialog '+(expanded?'full':'')}
        data-testid="ending-stage-dialog" aria-describedby="ending-stage-description">
        <header className="function-editor-header ending-editor-header">
          <Dialog.Title>结局设置</Dialog.Title>
          <div className="ending-header-actions">
            <button aria-pressed={preview} onClick={()=>{setPreview(!preview);setPreviewMessage('');}}>
              <Icon name="eye-round" size={13}/>{preview?'退出预览':'开启预览'}</button>
            <button onClick={()=>setConfirm('discard')}>丢弃改动</button>
            <button onClick={save}>保存</button>
            <button aria-label="结局编辑器全屏" onClick={()=>setExpanded(!expanded)}>
              <Icon name="layout-grid" size={13}/></button>
            <button aria-label="关闭结局编辑器" onClick={closeRequest}><Icon name="x" size={14}/></button>
          </div>
        </header>
        <p id="ending-stage-description" className="ending-sr">离线结局舞台编辑器，不上传图片或调用原站服务。</p>
        <div className="function-editor-body ending-editor-body">
          <section className="ending-preview-area" aria-label="结局预览舞台">
            <div className="ending-stage" data-testid="ending-stage"
              style={{backgroundColor:draft.design.backgroundColor}}>
              {draft.description && <div className="ending-stage-description" style={{
                left:pct(draft.design.textBox.x),top:pct(draft.design.textBox.y),
                width:pct(draft.design.textBox.width),height:pct(draft.design.textBox.height),
                color:draft.design.textColor,fontSize:draft.design.fontSize,
                fontWeight:draft.design.bold?700:400,textAlign:draft.design.align,
                display:'flex',flexDirection:'column',
                justifyContent:draft.design.verticalAlign==='middle'?'center':
                  draft.design.verticalAlign==='bottom'?'flex-end':'flex-start',
              }}>{draft.description}</div>}
              <div className="ending-stage-actions">
                {actionButton('restart')}{actionButton('save')}
              </div>
              {previewMessage && <p role="status" className="ending-stage-message">{previewMessage}</p>}
            </div>
          </section>
          <aside className="function-properties ending-editor-properties" aria-label="结局属性">
            <div className="function-properties-content">
              <h3>结局设置</h3>
              <div className="ending-field"><span>背景图</span>
                <div className="ending-background-controls">
                  <button aria-label="上传结局背景图" onClick={()=>notify('本地未接入结局背景上传。')}>
                    <Icon name="image" size={14}/></button>
                  <button aria-label="AI生成结局背景" onClick={()=>notify('结局AI生成未接入，不消耗积分。')}>
                    <Icon name="sparkles" size={14}/></button>
                  <button aria-label="选择结局素材库" onClick={()=>notify('原站素材库未接入本地。')}>
                    <Icon name="folder" size={14}/></button>
                  <input type="color" aria-label="结局背景色" value={draft.design.backgroundColor}
                    onChange={e=>changeDesign({backgroundColor:e.target.value})}/>
                </div>
              </div>
              <label className="ending-field"><span>标题</span>
                <input aria-label="结局标题" value={draft.title} maxLength={200}
                  onChange={e=>setDraft(old=>({...old,title:e.target.value}))}/>
              </label>
              <label className="ending-field"><span>结局描述</span>
                <textarea aria-label="结局描述" rows={5} value={draft.description} maxLength={12000}
                  onChange={e=>setDraft(old=>({...old,description:e.target.value}))}/>
              </label>
              <div className="ending-field"><span>文字色</span>
                <ColorChoices label="结局文字色" value={draft.design.textColor}
                  onChange={textColor=>changeDesign({textColor})}/>
              </div>
              <div className="ending-pair">
                <NumberField label="结局字号" value={draft.design.fontSize} min={8} max={72}
                  onChange={fontSize=>changeDesign({fontSize})}/>
                <label className="ending-check"><input type="checkbox" checked={draft.design.bold}
                  onChange={e=>changeDesign({bold:e.target.checked})}/>加粗</label>
              </div>
              <div className="ending-field"><div className="ending-field-head">
                <span>文本框区域</span>
                <button onClick={()=>changeDesign({textBox:defaultEndingDesign().textBox})}>恢复默认</button>
              </div><div className="ending-grid-four">
                  {(['x','y','width','height'] as const).map(field=>
                    <NumberField key={field} label={'结局文本'+field.toUpperCase()}
                      value={draft.design.textBox[field]}
                      onChange={value=>changeRect({[field]:value})}/>)}
                </div></div>
              <Alignment title="横向对齐" value={draft.design.align} items={horizontalItems}
                onChange={align=>changeDesign({align})}/>
              <Alignment title="纵向对齐" value={draft.design.verticalAlign} items={verticalItems}
                onChange={verticalAlign=>changeDesign({verticalAlign})}/>
              {buttonProperties('restart')}
              {buttonProperties('save')}
              <button className="ending-delete" onClick={()=>setConfirm('delete')}>删除</button>
              <small className="ending-local-note">本地草稿专用，不调用原站AI、上传和发布接口。</small>
            </div>
          </aside>
        </div>
        {confirm && <div className="ending-confirm-overlay">
          <div className="ending-confirm-box" role="alertdialog" aria-modal="true"
            aria-label={confirm==='delete'?'删除结局节点？':'放弃未保存的修改？'}>
            <strong>{confirm==='delete'?'删除结局节点？':'放弃未保存的修改？'}</strong>
            <p>{confirm==='delete'?'删除结局会移除对应的本地剧情连线。':'未保存的结局文字和样式将不会保留。'}</p>
            <div>
              <button onClick={()=>setConfirm(null)}>继续编辑</button>
              <button className="primary" onClick={()=>{
                if(confirm==='delete') onDelete();
                else {discard();onClose();}
              }}>{confirm==='delete'?'确认删除':'放弃修改'}</button>
            </div>
          </div>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
