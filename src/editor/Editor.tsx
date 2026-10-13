import { useCallback, useEffect, useRef, useState } from 'react';
import { addEdge, applyEdgeChanges, applyNodeChanges } from '@xyflow/react';
import type { Connection, Edge, EdgeChange, NodeChange } from '@xyflow/react';
import { Icon } from '../components/Icon';
import { StoryCanvas } from './StoryCanvas';
import { StudioInspector } from './StudioInspector';
import { FunctionStageEditor } from './FunctionStageEditor';
import { EndingStageEditor } from './EndingStageEditor';
import { EdgeInspector } from './EdgeInspector';
import { VariableDialog } from './VariableDialog';
import { LocalStoryPreview } from './LocalStoryPreview';
import { WritingStudio } from './WritingStudio';
import { VisualCanvas } from './VisualCanvas';
import { UiSettings } from './UiSettings';
import { useStudioDocument, saveLocalDocument } from './studioDocument';
import { renameVariableKey, deleteVariableAndReferences, variableReferenceCount } from './variableIntegrity';
import { StudioDraftActions } from './StudioDraftActions';
import { createChapter, createStoryNode, editorTabFromUrl, newNodeKinds, nextId, nodeKindMeta } from './model';
import type { NodeKind, StudioNode, StudioNodeData, StudioTab, StoryEdgeData } from './model';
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

export function Editor() {
  const [tab, setTab] = useState<StudioTab>(editorTabFromUrl);
  const { doc, commit, undo, redo, replaceDocument, canUndo, canRedo } = useStudioDocument();
  const { chapters, activeChapterId, variables, characters, scenes, writingNotes, uiDesign } = doc;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [functionEditorId, setFunctionEditorId] = useState<string | null>(null);
  const [endingEditorId, setEndingEditorId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [nodeMenuOpen, setNodeMenuOpen] = useState(false);
  const [variableOpen, setVariableOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [globalPreview, setGlobalPreview] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const timeout = useRef<number | null>(null);
  const videoUrls = useRef<string[]>([]);

  useEffect(() => {
    const pop = () => setTab(editorTabFromUrl());
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      for (const url of videoUrls.current) URL.revokeObjectURL(url);
    };
  }, []);

  const notify = useCallback((value: string) => {
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    setNotice(value);
    timeout.current = window.setTimeout(() => setNotice(''), 5000);
  }, []);

  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'z' && event.key.toLowerCase() !== 'y') return;
      const focus = event.target as HTMLElement | null;
      if (focus?.closest('input,textarea,select,[contenteditable="true"],[role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); setSelectedNodeId(null); setSelectedEdgeId(null); }
      else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); redo(); setSelectedNodeId(null); setSelectedEdgeId(null); }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [undo, redo]);

  function switchTab(next: StudioTab) {
    setTab(next);
    setNodeMenuOpen(false);
    setVariableOpen(false);
    setSelectedEdgeId(null);
    history.pushState(null, '', '/?session=local-demo&tab=' + next);
  }

  const activeChapter = chapters.find(chapter => chapter.id === activeChapterId) || null;
  const selected = activeChapter?.nodes.find(item => item.id === selectedNodeId);
  const editingFunctionNode = activeChapter?.nodes.find(item => item.id === functionEditorId && item.data.kind === 'function');
  const editingEndingNode = activeChapter?.nodes.find(item => item.id === endingEditorId && item.data.kind === 'ending');
  function selectStoryNode(id: string | null) {
    setSelectedNodeId(id);
    const kind = id ? activeChapter?.nodes.find(item => item.id === id)?.data.kind : undefined;
    setFunctionEditorId(kind === 'function' && id ? id : null);
    setEndingEditorId(kind === 'ending' && id ? id : null);
  }
  const selectedEdge = activeChapter?.edges.find(item => item.id === selectedEdgeId);

  function createNewChapter() {
    const chapter = createChapter(chapters.length + 1);
    commit(d => ({ ...d, chapters: [...d.chapters, chapter], activeChapterId: chapter.id }));
    setSelectedNodeId(null); setSelectedEdgeId(null); setNodeMenuOpen(false);
  }
  function addNode(kind: NodeKind) {
    if (!activeChapter) { notify('请先新建章节，再为章节添加剧情节点。'); setNodeMenuOpen(false); return; }
    if (kind === 'exit' && chapters.length >= 50) { notify('最多支持 50 个本地章节，无法自动创建出口目标。'); return; }
    const item = createStoryNode(kind, activeChapter.nodes.length);
    // Observed source behavior: adding an exit creates the next chapter automatically.
    const createdChapter = kind === 'exit' ? createChapter(chapters.length + 1) : null;
    if (createdChapter) item.data.exitTargetChapterId = createdChapter.id;
    commit(d => ({ ...d, chapters: (createdChapter ? [...d.chapters, createdChapter] : d.chapters).map(ch => {
      if (ch.id !== activeChapter.id) return ch;
      // Source observation: adding a later node does not automatically connect it.
      // For an empty chapter only, attach the first node to the chapter entry.
      const first = ch.nodes.length === 1 && ch.nodes[0].data.kind === 'chapter' && kind !== 'exit' && kind !== 'ending';
      const edges = first ? [...ch.edges, { id: nextId('edge'), source: ch.nodes[0].id, target: item.id, sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep', style: { stroke: '#777683', strokeWidth: 1.8 } }] : ch.edges;
      return { ...ch, nodes: [...ch.nodes, item], edges };
    }) }));
    setSelectedNodeId(item.id); setSelectedEdgeId(null); setNodeMenuOpen(false);
    if (kind === 'function') setFunctionEditorId(item.id);
    if (kind === 'ending') setEndingEditorId(item.id);
  }

  const updateNode = useCallback((id: string, patch: Partial<StudioNodeData>) => {
    const key = Object.keys(patch).sort().join('-');
    commit(d => ({ ...d, chapters: d.chapters.map(ch => ({
      ...ch, nodes: ch.nodes.map(node => node.id === id ? { ...node, data: { ...node.data, ...patch } } : node),
    })) }), 'node-' + id + '-' + key);
  }, [commit]);

  const onNodesChange = useCallback((changes: NodeChange<StudioNode>[]) => {
    if (!changes.length) return;
    const record = changes.some(change => change.type === 'position' || change.type === 'remove' || change.type === 'add');
    commit(d => ({ ...d, chapters: d.chapters.map(ch => ch.id === d.activeChapterId ?
      { ...ch, nodes: applyNodeChanges(changes, ch.nodes) } : ch) }), 'graph-position', record);
  }, [commit]);

  const onEdgesChange = useCallback((changes: EdgeChange<Edge>[]) => {
    if (!changes.length) return;
    const record = changes.some(change => change.type === 'remove' || change.type === 'add');
    commit(d => ({ ...d, chapters: d.chapters.map(ch => ch.id === d.activeChapterId ?
      { ...ch, edges: applyEdgeChanges(changes, ch.edges) } : ch) }), 'edge-update', record);
  }, [commit]);

  const onConnect = useCallback((connection: Connection) => {
    if (connection.source === connection.target || !connection.source || !connection.target) { notify('不能把节点连接到自身。'); return; }
    commit(d => ({ ...d, chapters: d.chapters.map(ch => {
      if (ch.id !== d.activeChapterId) return ch;
      const source = ch.nodes.find(n => n.id === connection.source);
      const target = ch.nodes.find(n => n.id === connection.target);
      if (!source || !target || target.data.kind === 'chapter' || source.data.kind === 'ending' || source.data.kind === 'exit' || ch.edges.some(e => e.source === connection.source && e.target === connection.target)) return ch;
      return { ...ch, edges: addEdge({ ...connection, id: nextId('edge'), type: 'smoothstep', data: {}, style: { stroke: '#777683', strokeWidth: 1.8 } }, ch.edges) };
    }) }), 'connect');
  }, [commit, notify]);

  function onLinkNode(nodeId: string, targetId: string) {
    commit(d => ({ ...d, chapters: d.chapters.map(ch => {
      if (ch.id !== activeChapterId) return ch;
      const node = ch.nodes.find(n => n.id === nodeId);
      if (!node) return ch;
      const old = node.data.next;
      const nodes = ch.nodes.map(n => n.id === nodeId ? { ...n, data: { ...n.data, next: targetId } } : n);
      let edges = ch.edges.filter(edge => !(edge.source === nodeId && edge.target === old && old && old !== targetId));
      if (targetId && targetId !== nodeId && !edges.some(edge => edge.source === nodeId && edge.target === targetId) && nodes.some(n => n.id === targetId)) {
        edges = [...edges, { id: nextId('edge'), source: nodeId, target: targetId, sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep', style: { stroke: '#777683', strokeWidth: 1.8 } }];
      }
      return { ...ch, nodes, edges };
    }) }));
  }

  function onEdgeDataChange(id: string, patch: Partial<StoryEdgeData>) {
    commit(d => ({ ...d, chapters: d.chapters.map(ch => ({
      ...ch, edges: ch.edges.map(edge => edge.id === id ? { ...edge, data: { ...(edge.data || {}), ...patch } } : edge),
    })) }), 'edge-' + id + '-' + Object.keys(patch).join('-'));
  }

  function deleteStoryNode(id: string) {
    commit(d => ({ ...d, chapters: d.chapters.map(ch => {
      if (ch.id !== d.activeChapterId || !ch.nodes.some(n => n.id === id && n.data.kind !== 'chapter')) return ch;
      return {
        ...ch,
        nodes: ch.nodes.filter(n => n.id !== id).map(n => ({
          ...n,
          data: {
            ...n.data,
            next: n.data.next === id ? '' : n.data.next,
            functionButtons: n.data.functionButtons.map(button => ({
              ...button, targetId: button.targetId === id ? '' : button.targetId,
            })),
          },
        })),
        edges: ch.edges.filter(edge => edge.source !== id && edge.target !== id),
      };
    }) }));
    setSelectedNodeId(null); setSelectedEdgeId(null);
  }
  function deleteConnection(id: string) {
    commit(d => ({ ...d, chapters: d.chapters.map(ch => {
      if (ch.id !== d.activeChapterId) return ch;
      const removed = ch.edges.find(e => e.id === id);
      if (!removed) return ch;
      const edges = ch.edges.filter(e => e.id !== id);
      return {
        ...ch,
        edges,
        nodes: ch.nodes.map(n => n.id === removed.source && n.data.next === removed.target &&
          !edges.some(e => e.source === removed.source && e.target === removed.target)
          ? { ...n, data: { ...n.data, next: '' } } : n),
      };
    }) }));
    setSelectedEdgeId(null);
  }

  function arrangeNodes() {
    commit(d => ({ ...d, chapters: d.chapters.map(ch => ch.id === d.activeChapterId ?
      { ...ch, nodes: ch.nodes.map((node,index) => ({ ...node, position: { x: 80 + index * 350, y: 250 } })) } : ch) }), 'layout');
  }

  function onVideoFile(nodeId: string, file: File) {
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || /\.(mp4|webm|mov)$/i.test(file.name);
    if (!allowed || file.size > 100 * 1024 * 1024) { notify('只支持不超过 100MB 的 MP4 / WebM / MOV 本地文件。'); return; }
    const url = URL.createObjectURL(file);
    videoUrls.current.push(url);
    updateNode(nodeId, { videoUrl: url, videoName: file.name });
    notify('视频只保留在当前浏览器页面；刷新后需要重新选择，不会上传服务器。');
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
          <button className="studio-history-button" onClick={() => { undo(); setSelectedNodeId(null); setSelectedEdgeId(null); }} disabled={!canUndo} aria-label="撤销" title="撤销 Ctrl+Z">↶</button>
          <button className="studio-history-button" onClick={() => { redo(); setSelectedNodeId(null); setSelectedEdgeId(null); }} disabled={!canRedo} aria-label="重做" title="重做 Ctrl+Y">↷</button>
          <button className="studio-history-button studio-local-save" aria-label="保存本地草稿" title="保存到本浏览器" onClick={() => notify(saveLocalDocument(doc) ? '已保存到本浏览器，未同步原站。' : '本地存储受限，请减少文本或检查浏览器存储设置。')}><Icon name="folder" size={13}/></button>
          <StudioDraftActions document={doc} replaceDocument={replaceDocument} notify={notify} onImported={() => { setSelectedNodeId(null); setSelectedEdgeId(null); }}/>
          <span className="studio-demo-avatar" title="本地演示，无实际账号登录">创</span>
          <button className="studio-publish-button" onClick={() => setPublishOpen(true)}>发布作品</button>
        </div>
      </header>
      {tab === 'canvas' && <section className="studio-editor-story">
        <div className="studio-chapter-strip">
          {chapters.map((ch,index) => <button key={ch.id} className={'studio-chapter-tab ' + (activeChapterId === ch.id ? 'active' : '')} onClick={() => {
            commit(d => ({ ...d, activeChapterId: ch.id }), 'switch-chapter'); setSelectedNodeId(null); setSelectedEdgeId(null);
          }}>{ch.title}<span>{index+1}</span></button>)}
          <button className="studio-add-chapter" onClick={createNewChapter}>＋ 新章节</button>
        </div>
        <div className="studio-story-toolbar">
          <div className="studio-node-menu-wrap">
            <button className="studio-plain-button" aria-expanded={nodeMenuOpen} aria-label="新建节点" onClick={() => { setNodeMenuOpen(!nodeMenuOpen); setVariableOpen(false); }}>＋ 新建节点</button>
            {nodeMenuOpen && <div className="studio-node-menu" role="menu"><small>新建节点类型</small>{newNodeKinds.map((kind,index) => <button key={kind} role="menuitem" onClick={() => addNode(kind)}><strong>{index < 3 ? '添加' + nodeKindMeta[kind].title : nodeKindMeta[kind].title}</strong><small>{nodeKindMeta[kind].description}</small></button>)}</div>}
          </div>
          <button className="studio-plain-button" aria-label="变量设置" onClick={() => { setVariableOpen(true); setNodeMenuOpen(false); }}><Icon name="sparkles" size={12}/>变量设置（{variables.length}）</button>
          <span className="studio-story-count">{activeChapter ? activeChapter.title + ' · ' + activeChapter.nodes.filter(node => ['base','video','function'].includes(node.data.kind)).length + ' 节点' + (activeChapter.nodes.some(node => node.data.kind === 'ending') ? ' · ' + activeChapter.nodes.filter(node => node.data.kind === 'ending').length + ' 结局' : '') : '（暂无章节）'}</span>
        </div>
        {activeChapter ? <div className="studio-story-canvas">
          <StoryCanvas chapter={activeChapter} chapters={chapters} onExitTargetChange={(id, chapterId) => updateNode(id, { exitTargetChapterId: chapterId })} selectedNodeId={selectedNodeId} selectedEdgeId={selectedEdgeId} onSelectEdge={setSelectedEdgeId} onSelect={selectStoryNode} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onAddNode={addNode} onLayout={arrangeNodes}/>
        </div> : <div className="studio-empty-story">暂无章节 · 上方新建章节后开始</div>}
        {selected && selected.data.kind !== 'function' && selected.data.kind !== 'exit' && selected.data.kind !== 'ending' && activeChapter && <StudioInspector key={selected.id} node={selected} nodes={activeChapter.nodes} chapters={chapters} currentChapterId={activeChapter.id} onNavigateChapter={chapterId => { commit(d => ({ ...d, activeChapterId: chapterId }), 'navigate-exit-target'); setSelectedNodeId(null); setSelectedEdgeId(null); }} scenes={scenes} variables={variables} onChange={patch => updateNode(selected.id, patch)} onLink={target => onLinkNode(selected.id, target)} onVideoFile={file => onVideoFile(selected.id, file)} onPreview={() => setGlobalPreview(true)} onDelete={() => deleteStoryNode(selected.id)} onClose={() => setSelectedNodeId(null)} notify={notify}/>}
        {selectedEdge && activeChapter && <EdgeInspector key={selectedEdge.id} edge={selectedEdge} nodes={activeChapter.nodes} variables={variables} onChange={patch => onEdgeDataChange(selectedEdge.id, patch)} onDelete={() => deleteConnection(selectedEdge.id)} onClose={() => setSelectedEdgeId(null)}/>}
        {editingFunctionNode && activeChapter && <FunctionStageEditor key={editingFunctionNode.id}
          node={editingFunctionNode} otherNodes={activeChapter.nodes} variables={variables}
          onSave={patch => updateNode(editingFunctionNode.id, patch)}
          onClose={() => { setFunctionEditorId(null); setSelectedNodeId(null); }}
          onDelete={() => { deleteStoryNode(editingFunctionNode.id); setFunctionEditorId(null); }}
          onPreview={() => setGlobalPreview(true)} notify={notify}/>}
        {editingEndingNode && <EndingStageEditor key={editingEndingNode.id}
          node={editingEndingNode} onSave={patch => updateNode(editingEndingNode.id, patch)}
          onClose={() => { setEndingEditorId(null); setSelectedNodeId(null); }}
          onDelete={() => { deleteStoryNode(editingEndingNode.id); setEndingEditorId(null); }}
          notify={notify}/>}
      </section>}
      {/* Keep non-graph workspaces mounted when tabs switch; draft settings must not be lost. */}
      <div className="studio-pane" style={{ display: tab === 'writing' ? 'flex' : 'none' }}>
        <WritingStudio notes={writingNotes} onNotesChange={writingNotes => commit(d => ({ ...d, writingNotes }), 'writing-notes')}
          characters={characters} onCharactersChange={characters => commit(d => ({ ...d, characters }), 'writing-characters')}
          scenes={scenes} onScenesChange={scenes => commit(d => ({ ...d, scenes }), 'writing-scenes')}
          chapters={chapters} activeChapterId={activeChapterId}
          onSelectChapter={activeChapterId => commit(d => ({ ...d, activeChapterId }), 'switch-chapter')}
          onCreateNode={() => addNode('base')} onSelectStoryNode={setSelectedNodeId} onUpdateStoryNode={updateNode} notify={notify}/>
      </div>
      <div className="studio-pane" style={{ display: tab === 'art-canvas' ? 'flex' : 'none' }}><VisualCanvas notify={notify}/></div>
      <div className="studio-pane" style={{ display: tab === 'ui-settings' ? 'flex' : 'none' }}><UiSettings active={tab === 'ui-settings' && !globalPreview} design={uiDesign} onSave={uiDesign => {
        const next = { ...doc, uiDesign };
        if (!saveLocalDocument(next)) return false;
        commit(() => next);
        return true;
      }} notify={notify}/></div>
    </section>
    <VariableDialog open={variableOpen} onOpenChange={setVariableOpen} values={variables}
      referenceCounts={Object.fromEntries(variables.map(v => [v.key, variableReferenceCount(doc, v.key)]))}
      onChange={variables => commit(d => ({ ...d, variables }), 'variables')}
      onRenameKey={(id, key) => commit(d => renameVariableKey(d, id, key))}
      onDeleteVariable={id => commit(d => deleteVariableAndReferences(d, id))}/>
    {globalPreview && <LocalStoryPreview chapters={chapters} variables={variables} screenDesign={uiDesign} onClose={() => setGlobalPreview(false)}/>}
    {notice && <div className="studio-toast" role="status">{notice}<button aria-label="关闭提示" onClick={() => setNotice('')}><Icon name="x" size={14}/></button></div>}
    {publishOpen && <div className="studio-modal-layer" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setPublishOpen(false); }}><div className="studio-preview-dialog" role="dialog" aria-label="发布作品"><header><strong>发布作品</strong><button aria-label="关闭发布作品" onClick={() => setPublishOpen(false)}><Icon name="x"/></button></header><div className="studio-preview-content"><p>本地复刻尚未接入真实账号与发布服务，作品不会对外公开。</p><button onClick={() => setPublishOpen(false)}>知道了</button></div></div></div>}
  </div>;
}
