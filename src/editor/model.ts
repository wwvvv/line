import type { Edge, Node } from '@xyflow/react';

export type StudioTab = 'canvas' | 'writing' | 'art-canvas' | 'ui-settings';
export type NodeKind = 'chapter' | 'base' | 'video' | 'function' | 'exit' | 'ending';
export type WritingTab = 'outline' | 'characters' | 'scenes' | 'nodes';
export type ScreenTab = 'intro' | 'title' | 'game' | 'menu' | 'save';

export type VariableType = 'boolean' | 'number' | 'text';
export type VariableScope = 'story' | 'global';
export type ConditionOperator = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte';
export interface BranchCondition { variableKey: string; operator: ConditionOperator; value: string }
export interface VariableOperation { variableKey: string; operator: 'set' | 'add' | 'subtract' | 'toggle'; value: string }
export interface FunctionElementLayout {
  x: number; y: number; width: number; height: number;
  fill: string; textColor: string; fontSize: number;
  shadow: boolean; outline: boolean; bold: boolean;
  align: 'left' | 'center' | 'right';
}
export interface FunctionButton { id: string; label: string; targetId: string; operations: VariableOperation[]; visual?: FunctionElementLayout }
export interface FunctionCounterVisual {
  id: string; variableKey: string; label: string; format: string;
  x: number; y: number; fontSize: number; textColor: string; transparent: boolean;
}
export interface FunctionTextVisual { id: string; content: string; x: number; y: number; fontSize: number; color: string }
export interface FunctionMediaVisual { id: string; kind: 'image' | 'video'; x: number; y: number }
export interface FunctionStage {
  backgroundColor: string; transition: string; showBackButton: boolean;
  counters: FunctionCounterVisual[]; texts: FunctionTextVisual[]; media: FunctionMediaVisual[];
}
export type EndingButtonState = 'default' | 'hover' | 'click';
export interface EndingRect { x: number; y: number; width: number; height: number }
export interface EndingAppearance { fill: string; textColor: string; outline: boolean; shadow: boolean }
export interface EndingButton {
  label: string; width: number; height: number; fontSize: number; bold: boolean;
  textBox: EndingRect; align: 'left' | 'center' | 'right'; verticalAlign: 'top' | 'middle' | 'bottom';
  states: Record<EndingButtonState, EndingAppearance>;
}
export interface EndingDesign {
  backgroundColor: string; textColor: string; fontSize: number; bold: boolean;
  textBox: EndingRect; align: 'left' | 'center' | 'right'; verticalAlign: 'top' | 'middle' | 'bottom';
  buttons: { restart: EndingButton; save: EndingButton };
}
export interface StoryEdgeData extends Record<string, unknown> { condition?: BranchCondition; operations?: VariableOperation[]; label?: string }
export interface DialogueLine { id: string; speaker: string; text: string }
export interface StudioNodeData extends Record<string, unknown> {
  kind: NodeKind;
  title: string;
  outline: string;
  scene: string;
  transition: string;
  dialogues: DialogueLine[];
  effects: string[];
  next: string;
  /** Independent local simulation: destination chapter chosen on an exit node. */
  exitTargetChapterId: string;
  background: string;
  entryActions: VariableOperation[];
  choiceActions: VariableOperation[];
  videoSkip: boolean;
  videoAutoAdvance: boolean;
  videoName: string;
  videoUrl: string;
  functionButtons: FunctionButton[];
  functionStage?: FunctionStage;
  endingDesign?: EndingDesign;
  counters: string[];
}
export type StudioNode = Node<StudioNodeData>;
export interface ChapterModel { id: string; title: string; nodes: StudioNode[]; edges: Edge[] }
export interface VariableModel { id: string; name: string; key: string; scope: VariableScope; type: VariableType; value: string }
export interface CharacterModel { id: string; name: string; description: string }
export interface SceneModel { id: string; name: string; description: string }

let serial = 0;
export function nextId(prefix: string): string { serial += 1; return prefix + '-' + Date.now().toString(36) + '-' + serial; }

export const nodeKindMeta: Record<NodeKind, { title: string; description: string }> = {
  chapter: { title: '章节', description: '本章剧情的入口' },
  base: { title: '基础节点', description: '标题 / 人物 / 正文 / 场景图 / 去往分支' },
  video: { title: '视频节点', description: '单出口线性播放，播完自动进下一节点' },
  function: { title: '功能节点', description: '按钮触发变量变化或跳转' },
  exit: { title: '章节出口节点', description: '本章收束到另一章，连过去' },
  ending: { title: '结局', description: '从尾节点过去绑定' },
};

export const newNodeKinds: NodeKind[] = ['base', 'video', 'function', 'exit', 'ending'];

function blankData(kind: NodeKind, title: string): StudioNodeData {
  return { kind, title, outline: '', scene: '', transition: '无', dialogues: [], effects: [], next: '', exitTargetChapterId: '', background: '', entryActions: [], choiceActions: [], videoSkip: false, videoAutoAdvance: false, videoName: '', videoUrl: '', functionButtons: [], counters: [] };
}

export function createChapter(index: number): ChapterModel {
  const id = nextId('chapter');
  const title = '第 ' + index + ' 章';
  return {
    id, title,
    nodes: [{ id: 'root-' + id, type: 'chapter', position: { x: 80, y: 250 }, data: blankData('chapter', title + ' · ' + title) }],
    edges: [],
  };
}

export function createStoryNode(kind: NodeKind, index: number): StudioNode {
  const label = kind === 'base' ? '（基础节点：待写）' :
    kind === 'video' ? '（视频节点：待添加）' :
    kind === 'function' ? '（功能节点：待写）' :
    kind === 'exit' ? '（章节出口：待连接）' : '新结局' + Math.max(1, index);
  return { id: nextId(kind), type: 'story', position: { x: 450 + Math.max(0, index - 1) * 330, y: 250 }, data: blankData(kind, label) };
}

export function editorTabFromUrl(): StudioTab {
  const tab = new URLSearchParams(location.search).get('tab');
  return tab === 'writing' || tab === 'art-canvas' || tab === 'ui-settings' ? tab : 'canvas';
}
