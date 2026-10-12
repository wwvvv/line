import { useRef } from 'react';
import { Icon } from '../components/Icon';
import { nextId, nodeKindMeta } from './model';
import type { ChapterModel, SceneModel, StudioNode, StudioNodeData, VariableModel } from './model';
import { VariableOperationEditor } from './VariableOperationEditor';

interface Props {
  node: StudioNode;
  nodes: StudioNode[];
  chapters: ChapterModel[];
  currentChapterId: string;
  onNavigateChapter: (chapterId: string) => void;
  scenes: SceneModel[];
  variables: VariableModel[];
  onChange: (patch: Partial<StudioNodeData>) => void;
  onLink: (targetId: string) => void;
  onVideoFile: (file: File) => void;
  onClose: () => void;
  onPreview: () => void;
  onDelete: () => void;
  notify: (message: string) => void;
}

export function StudioInspector({ node, nodes, chapters, currentChapterId, onNavigateChapter, scenes, variables, onChange, onLink, onVideoFile, onClose, onPreview, onDelete, notify }: Props) {
  const data = node.data;
  const title = nodeKindMeta[data.kind].title;
  const videoPicker = useRef<HTMLInputElement>(null);
  const linkOptions = nodes.filter(item => item.id !== node.id && item.data.kind !== 'chapter');
  return <aside className="studio-inspector" data-testid="studio-node-inspector" aria-label="节点属性">
    <header className="studio-inspector-head">
      <strong>编辑{title}</strong>
      <div><button onClick={onPreview}><Icon name="eye-round" size={14}/>开启预览</button><button aria-label="关闭节点属性" onClick={onClose}><Icon name="x" size={14}/></button></div>
    </header>
    <div className="studio-inspector-content">
      <label className="studio-field">
        <span>节点标题</span>
        <input data-testid="studio-node-title" maxLength={200} value={data.title} onChange={event => onChange({ title: event.target.value })}/>
      </label>
      {data.kind !== 'video' && <label className="studio-field">
        <span>大纲</span>
        <textarea data-testid="studio-node-outline" rows={5} placeholder="1-2 句话概述这个节点演绎什么..." value={data.outline} onChange={event => onChange({ outline: event.target.value })}/>
      </label>}

      {data.kind === 'base' && <>
        <section className="studio-field">
          <div className="studio-field-heading"><span>对话台词</span><button title="对话编辑" onClick={() => notify('此处可编辑本地台词，完整对话时间轴仍待复刻。')}><Icon name="square-pen" size={15}/></button></div>
          {data.dialogues.map((line, index) => <div className="studio-dialogue" key={line.id}>
            <label>角色 <input aria-label={'对话角色 ' + (index+1)} value={line.speaker} onChange={e => onChange({ dialogues: data.dialogues.map(x => x.id === line.id ? { ...x, speaker: e.target.value } : x) })} placeholder="旁白"/></label>
            <textarea aria-label={'对话内容 ' + (index+1)} rows={3} placeholder="输入台词" value={line.text} onChange={e => onChange({ dialogues: data.dialogues.map(x => x.id === line.id ? { ...x, text: e.target.value } : x) })}/>
            <button aria-label={'删除对话 ' + (index+1)} onClick={() => onChange({ dialogues: data.dialogues.filter(x => x.id !== line.id) })}>删除</button>
          </div>)}
          <button className="studio-add-muted" onClick={() => onChange({ dialogues: [...data.dialogues, { id: nextId('dialogue'), speaker: '', text: '' }] })}>＋ 新增对话</button>
        </section>
        <label className="studio-field">
          <span>场景</span>
          <select value={data.scene} onChange={e => onChange({ scene: e.target.value })}><option value="">无场景</option>{scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.name}</option>)}</select>
        </label>
        <section className="studio-field">
          <span>场景图片</span>
          <div className="studio-field-heading"><strong>背景</strong><label className="studio-checkbox"><input type="checkbox" checked={data.background === 'none'} onChange={e => onChange({ background: e.target.checked ? 'none' : '' })}/>不需要配图/视频</label></div>
          <div className="studio-media-dropzone"><div><button title="选择素材" onClick={() => notify('背景图片请在素材画布中创建，本地联动仍待完善。')}><Icon name="image" size={16}/></button><button title="AI 生成" onClick={() => notify('AI 图片生成未接入，不消耗积分。')}><Icon name="sparkles" size={16}/></button><button title="素材库" onClick={() => notify('素材云端库未接入。')}><Icon name="folder" size={16}/></button></div></div>
          <small>暂无背景图</small>
        </section>
      </>}

      {data.kind === 'video' && <section className="studio-field">
        <span>视频</span>
        <div className="studio-field-heading"><strong>视频</strong><label className="studio-checkbox"><input type="checkbox" checked={data.videoSkip} onChange={e => onChange({ videoSkip: e.target.checked })}/>不需要配图/视频</label></div>
        <div className="studio-media-dropzone studio-video-dropzone">
          {data.videoUrl ? <video controls src={data.videoUrl} playsInline/> :
            <button className="studio-video-upload" onClick={() => videoPicker.current?.click()}><Icon name="image" size={15}/><strong>上传视频</strong><small>MP4 / WebM / MOV · 上限 100MB</small></button>}
        </div>
        <input ref={videoPicker} type="file" hidden accept="video/mp4,video/webm,video/quicktime" aria-label="选择本地视频" onChange={e => { const file = e.target.files?.[0]; if (file) onVideoFile(file); e.target.value = ''; }}/>
        <div className="studio-media-mini-actions"><button onClick={() => notify('AI 视频生成未接入，不消耗积分。')}><Icon name="sparkles" size={14}/></button><button onClick={() => videoPicker.current?.click()}><Icon name="folder" size={14}/></button></div>
        <small>{data.videoName || '暂无视频（本地文件只保留在当前页面）'}</small>
        <label className="studio-checkbox"><input type="checkbox" checked={data.background === 'video-first-frame'} onChange={e => onChange({ background: e.target.checked ? 'video-first-frame' : '' })}/>应用视频帧替换背景图</label>
        <label className="studio-checkbox"><input type="checkbox" checked={data.videoAutoAdvance} onChange={e => onChange({ videoAutoAdvance: e.target.checked })}/>播放结束后自动推进到下一节点</label>
        <small>单出口线性播放；本地演示不引用原站视频。</small>
      </section>}

      {data.kind === 'function' && <section className="studio-field">
        <div className="studio-field-heading"><strong>跨时按钮 · {data.functionButtons.length}</strong><button className="studio-add-muted" onClick={() => onChange({ functionButtons: [...data.functionButtons, { id: nextId('button'), label: '新按钮', targetId: '', operations: [] }] })}>＋ 添加按钮</button></div>
        <small>以下按钮与计数器是本地流程模拟，原站详细操作仍待采集。</small>
        {data.functionButtons.map((button, index) => <div key={button.id} className="studio-function-button-edit">
          <label>按钮文字<input aria-label={'功能按钮名称 ' + (index+1)} value={button.label} onChange={e => onChange({ functionButtons: data.functionButtons.map(item => item.id === button.id ? { ...item, label: e.target.value } : item) })}/></label>
          <label>跳转目标<select aria-label={'功能按钮目标 ' + (index+1)} value={button.targetId} onChange={e => onChange({ functionButtons: data.functionButtons.map(item => item.id === button.id ? { ...item, targetId: e.target.value } : item) })}><option value="">未设置</option>{linkOptions.map(item => <option key={item.id} value={item.id}>{item.data.title}</option>)}</select></label>
          <VariableOperationEditor title={'按钮' + (index+1) + '效果'} variables={variables} operations={button.operations} onChange={operations => onChange({ functionButtons: data.functionButtons.map(item => item.id === button.id ? { ...item, operations } : item) })}/>
          <button onClick={() => onChange({ functionButtons: data.functionButtons.filter(item => item.id !== button.id) })}>删除按钮</button>
        </div>)}
        <div className="studio-field-heading"><strong>计数器 · {data.counters.length}</strong><button className="studio-add-muted" onClick={() => onChange({ counters: [...data.counters, '计数器' + (data.counters.length+1)] })}>＋ 添加计数器</button></div>
        {data.counters.map((item, i) => <div key={i} className="studio-inline-input"><input aria-label={'计数器名称 ' + (i+1)} value={item} onChange={e => onChange({ counters: data.counters.map((old,index) => index === i ? e.target.value : old) })}/><button aria-label={'删除计数器 ' + (i+1)} onClick={() => onChange({ counters: data.counters.filter((_old,index) => index !== i) })}>×</button></div>)}
      </section>}

      {(data.kind === 'base' || data.kind === 'video') && <section className="studio-field">
        <span>进入转场</span>
        <div className="studio-inline-input"><select value={data.transition} onChange={e => onChange({ transition: e.target.value })}><option>无</option><option>淡入</option><option>渐显</option><option>滑动</option></select><button onClick={() => notify('本地模拟预览暂不支持原站转场动画。')}>预览</button></div>
        <small>仅在推进进入本节点时播放，回退及载入不播放。</small>
      </section>}

      <VariableOperationEditor title="进入时执行" variables={variables} operations={data.entryActions} onChange={entryActions => onChange({ entryActions })}/>
      <VariableOperationEditor title="选择后效果" variables={variables} operations={data.choiceActions} onChange={choiceActions => onChange({ choiceActions })}/>
      {data.kind === 'exit' && <section className="studio-field studio-exit-settings">
        <strong>章节出口设置</strong>
        <p>此节点结束当前章节。选择下一个章节后，本地预览可以从目标章节的入口连线继续。</p>
        <label className="studio-field"><span>目标章节</span>
          <select aria-label="出口目标章节" value={data.exitTargetChapterId} onChange={e => onChange({ exitTargetChapterId: e.target.value })}>
            <option value="">未设置目标章节</option>
            {chapters.filter(ch => ch.id !== currentChapterId).map(ch => <option key={ch.id} value={ch.id}>{ch.title}</option>)}
          </select>
        </label>
        {data.exitTargetChapterId && chapters.some(ch => ch.id === data.exitTargetChapterId && ch.id !== currentChapterId) &&
          <button className="studio-add-muted" onClick={() => onNavigateChapter(data.exitTargetChapterId)}>查看目标章节 →</button>}
        {chapters.length < 2 && <small>至少需要两个章节。可先关闭属性面板，在顶部创建新章节。</small>}
        <small>仅为独立的本地跨章节模拟，原站连接语义尚未逐项验证。</small>
      </section>}
      {data.kind === 'ending' && <section className="studio-field studio-ending-settings">
        <strong>结局设置</strong>
        <p>进入结局节点后，本地剧情会终止，不再允许从结局继续向后连线。可以通过上方标题与大纲描述结局。</p>
      </section>}
      {data.kind !== 'exit' && data.kind !== 'ending' && <label className="studio-field">
        <span>{data.kind === 'video' ? '后续节点' : '去往'}</span>
        <select aria-label="后续节点" value={data.next} onChange={e => onLink(e.target.value)}>
          <option value="">未设置 · 播完不跳转</option>{linkOptions.map(item => <option key={item.id} value={item.id}>{item.data.title}</option>)}
        </select>
      </label>}
      <button className="studio-inspector-delete" onClick={onDelete}>删除节点</button>
      <button className="studio-inspector-save" onClick={() => notify('已记录本地修改；草稿将自动保存到此浏览器，不会同步原站。')}>保存</button>
      <p className="studio-note">独立本地编辑器，不调用原站生成、素材、发布或付费接口。</p>
    </div>
  </aside>;
}
