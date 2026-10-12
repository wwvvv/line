import { useCallback, useEffect, useRef, useState } from 'react';
import { addEdge, applyEdgeChanges, applyNodeChanges } from '@xyflow/react';
import type { Connection, Edge, EdgeChange, NodeChange } from '@xyflow/react';
import { Icon } from '../components/Icon';
import { StoryCanvas } from './StoryCanvas';
import { StudioInspector } from './StudioInspector';
import { WritingStudio } from './WritingStudio';
import type { WritingNotes } from './WritingStudio';
import { VisualCanvas } from './VisualCanvas';
import { UiSettings } from './UiSettings';
import { createChapter, createStoryNode, editorTabFromUrl, newNodeKinds, nextId, nodeKindMeta } from './model';
import type { ChapterModel, CharacterModel, NodeKind, SceneModel, StudioNode, StudioNodeData, StudioTab, VariableModel } from './model';
import './studio.css';

const topTabs: { id: StudioTab; name: string }[] = [
  { id: 'canvas', name: '剧情树' },
  { id: 'writing', name: '写作工作台' },
  { id: 'art-canvas', name: '无限画布' },
  { id: 'ui-settings', name: '界面设置' },
];

function LocalAssistant({ onClose, notify }: { onClose: () => void; notify: (message: string) => void }) {
  const [text, setText] = useState('');
  return <aside className="studio-assistant" aria-label="创作助手">
    <header className="studio-assistant-header"><Icon name="sparkles" size={16}/><span>（无标题）</span><button title="返回项目列表" onClick={onClose}><Icon name="folder" size={16}/></button></header>
    <div className="studio-assistant-empty">继续这个会话 · 在下方输入开始下一轮</div>
    <form className="studio-assistant-composer" onSubmit={event => { event.preventDefault(); notify('AI 创作助手尚未接入本地演示，不会发送提示词或消耗积分。'); }}>
      <textarea value={text} aria-label="创作助手输入" onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); notify('此版本未接入 AI，输入仅保留在本地。'); } }} placeholder="告诉创作助手下一步… @ 引用素材 · 按 Shift+Enter 换行" rows={3}/>
      <div className="studio-assistant-footer"><button type="button" title="本地媒体仅作演示" onClick={() => notify('AI 助手的素材引用将在正式数据模型后接入。')}><Icon name="plus" size={15}/></button><span><Icon name="magic-pencil" size={13}/>视觉小说</span><button type="submit" aria-label="发送给创作助手" disabled={!text.trim()}><Icon name="arrow-up" size={15}/></button></div>
    </form>
  </aside>;
}

function VariablePopover({ values, onChange, onClose }: { values: VariableModel[]; onChange: (next: VariableModel[]) => void; onClose: () => void }) {
  return <div className="studio-variable-popover" role="dialog" aria-label="变量设置">
    <header><strong>变量设置（{values.length}）</strong><button aria-label="关闭变量设置" onClick={onClose}><Icon name="x" size={14}/></button></header>
    <p>变量是影响剧情流程的核心；这里仅编辑本地演示数据。</p>
    {values.map(v => <div className="studio-variable-row" key={v.id}>
      <input aria-label="变量名称" value={v.name} onChange={event => onChange(values.map(x => x.id === v.id ? { ...x, name: event.target.value } : x))}/>
      <select aria-label="变量类型" value={v.type} onChange={event => onChange(values.map(x => x.id === v.id ? { ...x, type: event.target.value as VariableModel['type'] } : x))}>
        <option value="number">数字</option><option value="boolean">布尔</option><option value="text">文本</option>
      </select>
      <input aria-label="变量默认值" value={v.value} onChange={event => onChange(values.map(x => x.id === v.id ? { ...x, value: event.target.value } : x))}/>
      <button aria-label={'移除变量 ' + v.name} onClick={() => onChange(values.filter(x => x.id !== v.id))}><Icon name="x" size={13}/></button>
    </div>)}
    <button className="studio-btn" onClick={() => onChange([...values, { id: nextId('var'), name: '新变量' + (values.length + 1), type: 'number', value: '0' }])}>＋ 新建变量</button>
  </div>;
}

export function Editor() {
  const [tab, setTab] = useState<StudioTab>(editorTabFromUrl);
  const [chapters, setChapters] = useState<ChapterModel[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeMenuOpen, setNodeMenuOpen] = useState(false);
  const [variableOpen, setVariableOpen] = useState(false);
  const [variables, setVariables] = useState<VariableModel[]>([]);
  const [characters, setCharacters] = useState<CharacterModel[]>([]);
  const [scenes, setScenes] = useState<SceneModel[]>([]);
  const [writingNotes, setWritingNotes] = useState<WritingNotes>({ overall: '', world: '', style: '' });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [globalPreview, setGlobalPreview] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const timeout = useRef<number | null>(null);

  useEffect(() => {
    const pop = () => setTab(editorTabFromUrl());
    window.addEventListener('popstate', pop);
    return () => { window.removeEventListener('popstate', pop); if (timeout.current !== null) window.clearTimeout(timeout.current); };
  }, []);

  const notify = useCallback((value: string) => {
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    setNotice(value);
    timeout.current = window.setTimeout(() => setNotice(''), 5000);
  }, []);

  function switchTab(next: StudioTab) {
    setTab(next);
    setNodeMenuOpen(false);
    setVariableOpen(false);
    history.pushState(null, '', '/?session=local-demo&tab=' + next);
  }

  function createNewChapter() {
    const chapter = createChapter(chapters.length + 1);
    setChapters(old => [...old, chapter]);
    setActiveChapterId(chapter.id);
    setSelectedNodeId(null);
    setNodeMenuOpen(false);
  }

  const activeChapter = chapters.find(chapter => chapter.id === activeChapterId) || null;
  const selected = activeChapter?.nodes.find(item => item.id === selectedNodeId);

  function addNode(kind: NodeKind) {
    if (!activeChapter) { notify('请先新建章节，再为章节添加剧情节点。'); setNodeMenuOpen(false); return; }
    const chapter = activeChapter;
    const item = createStoryNode(kind, chapter.nodes.length);
    const source = chapter.nodes[chapter.nodes.length - 1];
    const edge: Edge = { id: nextId('edge'), source: source.id, target: item.id, sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep', style: { stroke: '#777683', strokeWidth: 1.8 } };
    setChapters(old => old.map(ch => ch.id === chapter.id ? { ...ch, nodes: [...ch.nodes, item], edges: [...ch.edges, edge] } : ch));
    setSelectedNodeId(item.id);
    setNodeMenuOpen(false);
  }

  const updateNode = useCallback((id: string, patch: Partial<StudioNodeData>) => {
    setChapters(old => old.map(ch => ({ ...ch, nodes: ch.nodes.map(node => node.id === id ? { ...node, data: { ...node.data, ...patch } } : node) })));
  }, []);

  const onNodesChange = useCallback((changes: NodeChange<StudioNode>[]) => {
    setChapters(old => old.map(ch => ch.id === activeChapterId ? { ...ch, nodes: applyNodeChanges(changes, ch.nodes) } : ch));
  }, [activeChapterId]);

  const onEdgesChange = useCallback((changes: EdgeChange<Edge>[]) => {
    setChapters(old => old.map(ch => ch.id === activeChapterId ? { ...ch, edges: applyEdgeChanges(changes, ch.edges) } : ch));
  }, [activeChapterId]);

  const onConnect = useCallback((connection: Connection) => {
    setChapters(old => old.map(ch => ch.id === activeChapterId ? { ...ch, edges: addEdge({ ...connection, type: 'smoothstep', style: { stroke: '#777683', strokeWidth: 1.8 } }, ch.edges) } : ch));
  }, [activeChapterId]);

  function arrangeNodes() {
    setChapters(old => old.map(ch => ch.id === activeChapterId ? { ...ch, nodes: ch.nodes.map((node, index) => ({ ...node, position: { x: 80 + index * 360, y: 260 } })) } : ch));
  }

  return <div className="studio-root" data-testid="studio-editor">
    <div className={'studio-sidebar-shell ' + (assistantOpen ? 'open' : '')}><LocalAssistant onClose={() => location.assign('/projects?demo=auth')} notify={notify}/></div>
    <section className="studio-workarea">
      <header className="studio-main-header">
        <button className="studio-mobile-sidebar" aria-label="打开创作助手" onClick={() => setAssistantOpen(!assistantOpen)}><Icon name="menu" size={16}/></button>
        <nav className="studio-main-tabs" aria-label="创作模块">
          {topTabs.map((item, index) => <span className="studio-main-tab-wrap" key={item.id}>{index > 0 && <span className="studio-nav-dot">·</span>}<button className={tab === item.id ? 'active' : ''} aria-current={tab === item.id ? 'page' : undefined} onClick={() => switchTab(item.id)}>{item.name}</button></span>)}
          <span className="studio-nav-dot">·</span><button onClick={() => setGlobalPreview(true)}><Icon name="play" size={13}/>全局预览</button>
        </nav>
        <div className="studio-main-actions">
          <span className="studio-demo-avatar" title="本地演示，无实际账号登录">创</span>
          <span className="studio-demo-points" title="没有接入实际积分余额"><Icon name="sparkles" size={14}/>演示</span>
          <button className="studio-publish-button" onClick={() => setPublishOpen(true)}>发布作品</button>
        </div>
      </header>
      {tab === 'canvas' && <section className="studio-editor-story">
        <div className="studio-chapter-strip">
          {chapters.map((ch, index) => <button key={ch.id} className={'studio-chapter-tab ' + (activeChapterId === ch.id ? 'active' : '')} onClick={() => { setActiveChapterId(ch.id); setSelectedNodeId(null); }}>{ch.title}<span>{index + 1}</span></button>)}
          <button className="studio-add-chapter" onClick={createNewChapter}>＋ 新章节</button>
        </div>
        <div className="studio-story-toolbar">
          <div className="studio-node-menu-wrap">
            <button className="studio-plain-button" aria-expanded={nodeMenuOpen} aria-label="新建节点" onClick={() => { setNodeMenuOpen(!nodeMenuOpen); setVariableOpen(false); }}>＋ 新建节点</button>
            {nodeMenuOpen && <div className="studio-node-menu" role="menu"><small>新建节点类型</small>{newNodeKinds.map((kind, index) => <button key={kind} role="menuitem" onClick={() => addNode(kind)}><strong>{index < 3 ? '添加' + nodeKindMeta[kind].title : nodeKindMeta[kind].title}</strong><small>{nodeKindMeta[kind].description}</small></button>)}</div>}
          </div>
          <button className="studio-plain-button" aria-label="变量设置" onClick={() => { setVariableOpen(!variableOpen); setNodeMenuOpen(false); }}><Icon name="sparkles" size={12}/>变量设置（{variables.length}）</button>
          <span className="studio-story-count">{activeChapter ? activeChapter.title + ' · ' + Math.max(0, activeChapter.nodes.length - 1) + ' 节点' : '（暂无章节）'}</span>
        </div>
        {activeChapter ? <div className="studio-story-canvas">
          <StoryCanvas chapter={activeChapter} selectedNodeId={selectedNodeId} onSelect={setSelectedNodeId} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onAddNode={addNode} onLayout={arrangeNodes}/>
        </div> : <div className="studio-empty-story">暂无章节 · 上方新建章节后开始</div>}
        {variableOpen && <VariablePopover values={variables} onChange={setVariables} onClose={() => setVariableOpen(false)}/>}
        {selected && activeChapter && <StudioInspector node={selected} nodes={activeChapter.nodes} scenes={scenes} variables={variables} onChange={patch => updateNode(selected.id, patch)} onClose={() => setSelectedNodeId(null)} notify={notify}/>}
      </section>}
      {/* Keep the local design workspaces mounted so switching modules never resets draft media or UI parameters. */}
      <div className="studio-pane" style={{ display: tab === 'writing' ? 'flex' : 'none' }}><WritingStudio notes={writingNotes} onNotesChange={setWritingNotes} characters={characters} onCharactersChange={setCharacters} scenes={scenes} onScenesChange={setScenes} chapters={chapters} activeChapterId={activeChapterId} onSelectChapter={setActiveChapterId} onCreateNode={() => addNode('base')} onSelectStoryNode={setSelectedNodeId} onUpdateStoryNode={updateNode} notify={notify}/></div>
      <div className="studio-pane" style={{ display: tab === 'art-canvas' ? 'flex' : 'none' }}><VisualCanvas notify={notify}/></div>
      <div className="studio-pane" style={{ display: tab === 'ui-settings' ? 'flex' : 'none' }}><UiSettings notify={notify}/></div>
    </section>
    {notice && <div className="studio-toast" role="status">{notice}<button aria-label="关闭提示" onClick={() => setNotice('')}><Icon name="x" size={13}/></button></div>}
    {globalPreview && <div className="studio-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setGlobalPreview(false); }}><div className="studio-preview-dialog" role="dialog" aria-label="本地剧情预览"><header><strong>全局预览 · 本地演示</strong><button aria-label="关闭全局预览" onClick={() => setGlobalPreview(false)}><Icon name="x"/></button></header><div className="studio-preview-content"><p>{chapters.length ? chapters[0].title : '暂无章节'}</p><p>当前剧本有 {chapters.reduce((sum, ch) => sum + ch.nodes.length - 1, 0)} 个剧情节点</p><button onClick={() => notify('完整剧情运行时尚未接入。')}>开始本地预览</button></div></div></div>}
    {publishOpen && <div className="studio-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPublishOpen(false); }}><div className="studio-preview-dialog" role="dialog" aria-label="发布作品"><header><strong>发布作品</strong><button aria-label="关闭发布作品" onClick={() => setPublishOpen(false)}><Icon name="x"/></button></header><div className="studio-preview-content"><p>本地复刻尚未接入真实账号与发布服务，作品不会对外公开。</p><button onClick={() => setPublishOpen(false)}>知道了</button></div></div></div>}
  </div>;
}
