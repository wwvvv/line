import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Background, BackgroundVariant, Handle, Position, ReactFlow, useNodesState } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { Icon } from '../components/Icon';
import { nextId } from './model';

type MediaKind = 'image' | 'video' | 'audio' | 'text';
interface MediaData extends Record<string, unknown> { title: string; kind: MediaKind; source?: string }
type MediaNode = Node<MediaData>;

function MediaCard({ data }: NodeProps) {
  const item = data as MediaData;
  return <div className="studio-media-node">
    <strong>{item.title}</strong>
    {item.source && item.kind === 'image' ? <img src={item.source} alt={item.title}/> : item.source && item.kind === 'video' ? <video src={item.source} controls playsInline /> : item.source && item.kind === 'audio' ? <audio src={item.source} controls/> : <p>{item.kind === 'text' ? '文本节点' : '待添加素材'}</p>}
    <Handle type="target" position={Position.Left} />
    <Handle type="source" position={Position.Right} />
  </div>;
}

const visualNodeTypes = { media: MediaCard };

export function VisualCanvas({ notify }: { notify: (value: string) => void }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<MediaNode>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const createdUrls = useRef<string[]>([]);
  useEffect(() => () => { for (const url of createdUrls.current) URL.revokeObjectURL(url); }, []);

  function addNode(kind: MediaKind, x?: number, y?: number, source?: string, title?: string) {
    const item: MediaNode = {
      id: nextId('media'), type: 'media',
      position: { x: x ?? 250 + nodes.length * 40, y: y ?? 160 + nodes.length * 40 },
      data: { kind, title: title ?? (kind === 'image' ? '图片节点' : kind === 'video' ? '视频节点' : kind === 'audio' ? '音频节点' : '文本节点'), ...(source ? { source } : {}) },
    };
    setNodes(old => [...old, item]);
    setSelected(item.id);
    setMenu(null);
  }

  function attachFiles(files: FileList | null) {
    if (!files?.length) return;
    for (const file of Array.from(files).slice(0, 12)) {
      const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : null;
      if (!kind || file.size > 25 * 1024 * 1024) { notify('仅接受不超过 25MB 的本地图片、视频、音频。'); continue; }
      const url = URL.createObjectURL(file);
      createdUrls.current.push(url);
      addNode(kind, undefined, undefined, url, file.name);
    }
  }

  function showContext(event: MouseEvent<Element> | globalThis.MouseEvent) {
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ x: Math.min(Math.max(10, event.clientX - rect.left), rect.width - 180), y: Math.min(Math.max(10, event.clientY - rect.top), rect.height - 220) });
  }

  const current = nodes.find(node => node.id === selected);
  return <section className="studio-visual-canvas" data-testid="studio-art-canvas"
    onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); attachFiles(event.dataTransfer.files); }}>
    <ReactFlow<MediaNode>
      nodes={nodes} edges={[]} nodeTypes={visualNodeTypes} onNodesChange={onNodesChange}
      onPaneClick={() => { setMenu(null); setSelected(null); }}
      onNodeClick={(_event, node) => setSelected(node.id)}
      onPaneContextMenu={showContext}
      fitView minZoom={.2} maxZoom={2}
      deleteKeyCode={null}
      proOptions={{ hideAttribution: true }}
    ><Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#333139"/></ReactFlow>
    <div className="studio-art-toolbar"><button onClick={() => setAssetsOpen(!assetsOpen)}><Icon name="layout-grid" size={14}/>资产管理</button></div>
    {!nodes.length && <div className="studio-art-empty" data-testid="studio-art-empty"><strong>空画布</strong><p>在空白处右键「创建节点」开始，或从节点拖线到空白处新建</p><p>也可把电脑里的图片 / 视频 / 音频直接拖进来，或复制后粘贴一张图</p></div>}
    {assetsOpen && <aside className="studio-art-assets"><header><strong>资产管理</strong><button aria-label="关闭资产管理" onClick={() => setAssetsOpen(false)}><Icon name="x" size={14}/></button></header><button onClick={() => inputRef.current?.click()}><Icon name="upload" size={14}/>添加本地媒体</button><p>当前会话有 {nodes.length} 个视觉节点，文件不会上传服务器。</p><div>{nodes.map(n => <button key={n.id} onClick={() => setSelected(n.id)}>{n.data.title}</button>)}</div></aside>}
    {menu && <div className="studio-art-menu" style={{ left: menu.x, top: menu.y }} role="menu"><small>创建节点（本地）</small>{(['image', 'video', 'audio', 'text'] as const).map(kind => <button key={kind} role="menuitem" onClick={() => addNode(kind, 180 + nodes.length * 45, 120 + nodes.length * 30)}>{kind === 'image' ? '图片节点' : kind === 'video' ? '视频节点' : kind === 'audio' ? '音频节点' : '文本节点'}</button>)}</div>}
    {current && <aside className="studio-art-node-inspector"><button className="studio-art-close" onClick={() => setSelected(null)} aria-label="关闭素材详情"><Icon name="x" size={14}/></button><strong>{current.data.title}</strong><p>独立素材节点 · 本地演示</p><button onClick={() => { setNodes(old => old.filter(n => n.id !== selected)); setSelected(null); }}>移除节点</button></aside>}
    <input type="file" ref={inputRef} hidden multiple accept="image/*,video/*,audio/*" aria-label="选择本地媒体" onChange={e => { attachFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
  </section>;
}
