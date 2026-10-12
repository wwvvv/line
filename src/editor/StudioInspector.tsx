import { useState } from 'react';
import { Icon } from '../components/Icon';
import { nextId, nodeKindMeta } from './model';
import type { SceneModel, StudioNode, StudioNodeData, VariableModel } from './model';

interface Props {
  node: StudioNode;
  nodes: StudioNode[];
  scenes: SceneModel[];
  variables: VariableModel[];
  onChange: (patch: Partial<StudioNodeData>) => void;
  onClose: () => void;
  notify: (message: string) => void;
}

export function StudioInspector({ node, nodes, scenes, variables, onChange, onClose, notify }: Props) {
  const data = node.data;
  const [effectName, setEffectName] = useState('');
  const title = nodeKindMeta[data.kind].title;
  return <aside className="studio-inspector" data-testid="studio-node-inspector" aria-label="节点属性">
    <header className="studio-inspector-head">
      <strong>编辑{title}</strong>
      <div><button onClick={() => notify('这是本地编辑器演示：节点预览将在剧情运行时模块实现。')}><Icon name="eye-round" size={14}/>开启预览</button><button aria-label="关闭节点属性" onClick={onClose}><Icon name="x" size={14}/></button></div>
    </header>
    <div className="studio-inspector-content">
      <label className="studio-field">
        <span>节点标题</span>
        <input data-testid="studio-node-title" value={data.title} onChange={event => onChange({ title: event.target.value })} />
      </label>
      <label className="studio-field">
        <span>大纲</span>
        <textarea data-testid="studio-node-outline" rows={6} placeholder="1–2 句话概述这个节点演绎什么..." value={data.outline} onChange={event => onChange({ outline: event.target.value })} />
      </label>
      {data.kind === 'base' && <>
        <section className="studio-field">
          <div className="studio-field-heading"><span>对话台词</span><button title="更多对话编辑功能待实现" onClick={() => notify('台词的本地编辑已可使用；独立台词编辑器尚未还原。')}><Icon name="square-pen" size={15}/></button></div>
          {data.dialogues.map((line, index) => <div className="studio-dialogue" key={line.id}>
            <label>角色 <input aria-label={'对话角色 ' + (index + 1)} value={line.speaker} onChange={event => onChange({ dialogues: data.dialogues.map(x => x.id === line.id ? { ...x, speaker: event.target.value } : x) })} placeholder="旁白" /></label>
            <textarea aria-label={'对话内容 ' + (index + 1)} rows={2} value={line.text} placeholder="输入台词" onChange={event => onChange({ dialogues: data.dialogues.map(x => x.id === line.id ? { ...x, text: event.target.value } : x) })}/>
            <button aria-label={'删除对话 ' + (index + 1)} onClick={() => onChange({ dialogues: data.dialogues.filter(x => x.id !== line.id) })}>删除</button>
          </div>)}
          <button className="studio-add-muted" onClick={() => onChange({ dialogues: [...data.dialogues, { id: nextId('dialogue'), speaker: '', text: '' }] })}>＋ 新增对话</button>
        </section>
        <label className="studio-field">
          <span>场景</span>
          <select value={data.scene} onChange={event => onChange({ scene: event.target.value })}>
            <option value="">无场景</option>
            {scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.name}</option>)}
          </select>
        </label>
        <section className="studio-field">
          <span>场景图片</span>
          <div className="studio-field-heading"><strong>背景</strong><label className="studio-checkbox"><input type="checkbox" checked={data.background === 'none'} onChange={event => onChange({ background: event.target.checked ? 'none' : '' })}/>不需要配图/视频</label></div>
          <div className="studio-media-dropzone">
            <div>
              <button title="图片本地文件需在素材管理中配置" onClick={() => notify('本地图片资源选择尚未接入，仅保留界面入口。')}><Icon name="image" size={16}/></button>
              <button title="原站的 AI 生成不接入" onClick={() => notify('AI 绘图服务未接入，未消耗积分。')}><Icon name="sparkles" size={16}/></button>
              <button title="查看本地素材库" onClick={() => notify('素材管理将在下一阶段与无限画布联动。')}><Icon name="folder" size={16}/></button>
            </div>
          </div>
          <small>暂无背景图</small>
        </section>
        <section className="studio-field">
          <span>进入转场</span>
          <div className="studio-inline-input"><select value={data.transition} onChange={event => onChange({ transition: event.target.value })}><option>无</option><option>淡入</option><option>渐显</option><option>滑动</option></select><button onClick={() => notify('预览效果仅在本地视觉演示中显示。')}>预览</button></div>
          <small>只在由推进进入本节点时播放；回退与存档加载不播。</small>
        </section>
      </>}
      {data.kind === 'video' && <section className="studio-field"><span>视频内容</span><div className="studio-media-dropzone"><button onClick={() => notify('视频素材上传尚未接入；此节点保留线性播放出口。')}>＋ 选择视频素材</button></div><small>单出口线性播放，结束后进入下一节点</small></section>}
      {data.kind === 'function' && <section className="studio-field"><span>功能动作</span><p>按钮触发变量变化或剧情跳转。请先在变量设置中建立变量。</p></section>}
      <section className="studio-field studio-effect-box">
        <div className="studio-field-heading"><strong>选择后效果（{data.effects.length}）</strong><span><Icon name="sparkles" size={13}/></span></div>
        {data.effects.map(effect => <button className="studio-effect-chip" key={effect} onClick={() => onChange({ effects: data.effects.filter(item => item !== effect) })}>{effect} ×</button>)}
        {variables.length ? <div className="studio-inline-input"><select aria-label="选择效果变量" value={effectName} onChange={event => setEffectName(event.target.value)}><option value="">选择变量</option>{variables.map(v => <option key={v.id} value={v.name}>{v.name}</option>)}</select><button disabled={!effectName} onClick={() => { onChange({ effects: [...data.effects, effectName] }); setEffectName(''); }}>＋添加效果</button></div> : <small>尚未声明变量，先到「变量设置」创建</small>}
      </section>
      <section className="studio-field">
        <span>去往</span>
        <select value={data.next} onChange={event => onChange({ next: event.target.value })}><option value="">搜索或输入标题新建…</option>{nodes.filter(item => item.id !== node.id && item.data.kind !== 'chapter').map(item => <option value={item.id} key={item.id}>{item.data.title}</option>)}</select>
      </section>
      <p className="studio-note">本地演示：属性可编辑，但不调用原站保存接口或生成服务。</p>
    </div>
  </aside>;
}
