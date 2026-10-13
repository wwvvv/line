import { createContext, useContext, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ReactFlow, Background, BackgroundVariant, Handle, Position,
  type NodeProps, type NodeTypes, type ReactFlowInstance,
  type NodeChange, type EdgeChange, type Connection, type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Icon } from '../components/Icon';
import type { ChapterModel, NodeKind, StudioNode, StudioNodeData } from './model';
import { newNodeKinds, nodeKindMeta } from './model';

function ChapterCard({ data, selected }: NodeProps) {
  const model = data as StudioNodeData;
  return <div className={'studio-node-card studio-chapter-card ' + (selected ? 'selected' : '')} data-testid="studio-chapter-card">
    <h4>{model.title}</h4>
    <small>从这里开始本章剧情</small>
    <Handle type="source" position={Position.Right} id="out" className="studio-handle" />
  </div>;
}

const ExitNodeContext = createContext<{ chapters: { id: string; title: string }[]; currentChapterId: string; onTargetChange: (id: string, chapterId: string) => void } | null>(null);

function PlotCard({ id, data, selected }: NodeProps) {
  const model = data as StudioNodeData;
  const exit = useContext(ExitNodeContext);
  if (model.kind === 'exit') {
    const candidates = (exit?.chapters || []).filter(ch => ch.id !== exit?.currentChapterId);
    const current = candidates.find(ch => ch.id === model.exitTargetChapterId);
    return <div className={'studio-inline-exit ' + (selected ? 'selected' : '')} data-testid="studio-node-exit">
      <Handle type="target" position={Position.Left} id="in" className="studio-handle" />
      <small>收束至</small>
      <select className="nodrag" aria-label="出口目标章节" value={current?.id || ''}
        onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
        onChange={event => exit?.onTargetChange(id, event.target.value)}>
        <option value="">{model.exitTargetChapterId ? '目标章节已失效' : '选择目标章节'}</option>
        {candidates.map(ch => <option key={ch.id} value={ch.id}>{ch.title}</option>)}
      </select>
    </div>;
  }
  return <div className={'studio-node-card studio-plot-card studio-kind-' + model.kind + ' ' + (selected ? 'selected' : '')} data-testid={'studio-node-' + model.kind}>
    <Handle type="target" position={Position.Left} id="in" className="studio-handle" />
    <h4>{model.kind === 'video' && <span className="studio-kind-indicator video">视</span>}{model.kind === 'function' && <span className="studio-kind-indicator function">功能</span>}{model.kind === 'ending' && <span className="studio-kind-indicator ending">结局</span>}{model.title}</h4>
    {model.outline && <p>{model.outline}</p>}
    {model.kind === 'function' && <small>{model.functionButtons.length} 按钮 · {model.counters.length} 计数器</small>}
    {model.kind === 'ending' && <small>终止剧情</small>}
    {model.kind !== 'ending' && <Handle type="source" position={Position.Right} id="out" className="studio-handle" />}
  </div>;
}

const nodeTypes: NodeTypes = { chapter: ChapterCard, story: PlotCard };

interface Props {
  chapter: ChapterModel;
  chapters: ChapterModel[];
  onExitTargetChange: (nodeId: string, chapterId: string) => void;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  onSelectEdge: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  onNodesChange: (changes: NodeChange<StudioNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<Edge>[]) => void;
  onConnect: (connection: Connection) => void;
  onAddNode: (kind: NodeKind) => void;
  onLayout: () => void;
}

export function StoryCanvas({ chapter, chapters, onExitTargetChange, selectedNodeId, selectedEdgeId, onSelectEdge, onSelect, onNodesChange, onEdgesChange, onConnect, onAddNode, onLayout }: Props) {
  const [instance, setInstance] = useState<ReactFlowInstance<StudioNode, Edge> | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [annotations, setAnnotations] = useState(false);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!instance) return;
    const timer = window.setTimeout(() => void instance.fitView({ padding: .28, duration: 180, maxZoom: 1 }), 80);
    return () => window.clearTimeout(timer);
  }, [instance, chapter.id, chapter.nodes.length]);

  function contextMenuAt(event: React.MouseEvent<Element> | MouseEvent) {
    event.preventDefault();
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setContext({ x: Math.min(Math.max(8, event.clientX - bounds.left), bounds.width - 224), y: Math.min(Math.max(8, event.clientY - bounds.top), bounds.height - 270) });
  }

  return <div className={'studio-graph-wrap ' + (expanded ? 'expanded' : '')} data-testid="studio-graph">
    <ExitNodeContext.Provider value={{ chapters, currentChapterId: chapter.id, onTargetChange: onExitTargetChange }}>
    <ReactFlow<StudioNode, Edge>
      key={chapter.id}
      nodes={chapter.nodes}
      edges={chapter.edges.map(edge => ({ ...edge, selected: edge.id === selectedEdgeId }))}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onNodeClick={(_event, node) => { setContext(null); onSelectEdge(null); onSelect(node.data.kind === 'chapter' ? null : node.id); }}
      onEdgeClick={(_event, edge) => { setContext(null); onSelect(null); onSelectEdge(edge.id); }}
      onPaneClick={() => { setContext(null); onSelect(null); onSelectEdge(null); }}
      onPaneContextMenu={contextMenuAt}
      onInit={setInstance}
      fitView
      fitViewOptions={{ padding: .28, maxZoom: 1 }}
      minZoom={.3}
      maxZoom={2}
      defaultEdgeOptions={{ type: 'smoothstep', interactionWidth: 40, style: { stroke: '#787887', strokeWidth: 1.7 } }}
      connectionLineStyle={{ stroke: '#8d8a9e', strokeWidth: 1.7 }}
      nodesDraggable
      nodesConnectable
      elementsSelectable
      deleteKeyCode={null}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} color="#313037" gap={20} size={1} />
    </ReactFlow>
    </ExitNodeContext.Provider>
    <div className="studio-canvas-actions">
      <button onClick={() => { setExpanded(!expanded); setContext(null); }}><Icon name="layout-grid" size={13} />{expanded ? '退出全屏' : '全屏展示'}</button>
      <button aria-pressed={annotations} onClick={() => setAnnotations(!annotations)}><Icon name="square-pen" size={13} />{annotations ? '隐藏批注' : '显示批注'}</button>
      <button onClick={() => { onLayout(); window.setTimeout(() => void instance?.fitView({ padding: .28, duration: 200 }), 80); }}><Icon name="rotate" size={13} />整理布局</button>
    </div>
    {annotations && <div className="studio-canvas-hint">批注显示已开启 · 本地演示没有远程批注记录</div>}
    {context && <div className="studio-graph-context" role="menu" style={{ left: context.x, top: context.y } as CSSProperties}>
      <span>新建节点</span>
      {newNodeKinds.map(kind => <button key={kind} role="menuitem" onClick={() => { onAddNode(kind); setContext(null); }}>{nodeKindMeta[kind].title}</button>)}
    </div>}
    <div className="studio-editor-watermark">本地画布演示 · 节点数据仅在当前页面</div>
    <div className="studio-graph-zoom"><button aria-label="缩小画布" onClick={() => void instance?.zoomOut()}>−</button><button aria-label="适应画布" onClick={() => void instance?.fitView({ padding: .28, duration: 180 })}><Icon name="layout-grid" size={13}/></button><button aria-label="放大画布" onClick={() => void instance?.zoomIn()}>＋</button></div>
    <div className="studio-selected-node-sr" aria-live="polite">{selectedNodeId ? '已选中剧情节点' : ''}</div>
  </div>;
}
