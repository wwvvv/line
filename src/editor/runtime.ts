import type { Edge } from '@xyflow/react';
import type { BranchCondition, ChapterModel, StudioNode, StoryEdgeData, VariableModel, VariableOperation } from './model';

export type RuntimeValues = Record<string, string>;
export interface PlayState {
  chapterId: string | null;
  nodeId: string | null;
  values: RuntimeValues;
  steps: number;
  message: string;
}
const STEP_LIMIT = 80;

function isValidNumber(input: string): boolean {
  return input.trim() !== '' && Number.isFinite(Number(input));
}
function truth(input: string): boolean { return input === 'true'; }
function parseValue(value: string, type: VariableModel['type']): string {
  if (type === 'boolean') return value === 'true' || value === '1' ? 'true' : 'false';
  if (type === 'number') return isValidNumber(value) ? String(Number(value)) : '0';
  return value;
}

export function initialValues(definitions: VariableModel[]): RuntimeValues {
  const result: RuntimeValues = Object.create(null) as RuntimeValues;
  for (const definition of definitions) {
    if (!definition.key || Object.prototype.hasOwnProperty.call(result, definition.key)) continue;
    result[definition.key] = parseValue(definition.value, definition.type);
  }
  return result;
}

export function checkCondition(condition: BranchCondition | undefined, values: RuntimeValues, definitions: VariableModel[]): boolean {
  if (!condition) return true;
  // An incomplete conditional rule must never silently unlock a branch.
  if (!condition.variableKey) return false;
  const definition = definitions.find(item => item.key === condition.variableKey);
  if (!definition || !Object.prototype.hasOwnProperty.call(values, definition.key)) return false;
  const left = values[definition.key];
  const right = parseValue(condition.value, definition.type);
  if (definition.type !== 'number' && condition.operator !== 'eq' && condition.operator !== 'ne') return false;
  if (definition.type === 'number' && !isValidNumber(condition.value)) return false;
  const compareLeft = definition.type === 'number' ? Number(left) : left;
  const compareRight = definition.type === 'number' ? Number(right) : right;
  switch (condition.operator) {
    case 'eq': return compareLeft === compareRight;
    case 'ne': return compareLeft !== compareRight;
    case 'gt': return compareLeft > compareRight;
    case 'gte': return compareLeft >= compareRight;
    case 'lt': return compareLeft < compareRight;
    case 'lte': return compareLeft <= compareRight;
    default: return false;
  }
}

export function applyOperations(values: RuntimeValues, operations: VariableOperation[] | undefined, definitions: VariableModel[]): RuntimeValues {
  const copy: RuntimeValues = Object.assign(Object.create(null) as RuntimeValues, values);
  for (const operation of operations || []) {
    const definition = definitions.find(v => v.key === operation.variableKey);
    if (!definition || !Object.prototype.hasOwnProperty.call(copy, definition.key)) continue;
    const old = copy[definition.key];
    if (operation.operator === 'toggle' && definition.type === 'boolean') {
      copy[definition.key] = truth(old) ? 'false' : 'true';
    } else if (operation.operator === 'set') {
      copy[definition.key] = parseValue(operation.value, definition.type);
    } else if ((operation.operator === 'add' || operation.operator === 'subtract') && definition.type === 'number' && isValidNumber(operation.value)) {
      const next = Number(old) + (operation.operator === 'add' ? Number(operation.value) : -Number(operation.value));
      if (Number.isFinite(next)) copy[definition.key] = String(next);
    }
  }
  return copy;
}

export function outgoing(chapter: ChapterModel, id: string): Edge[] {
  const source = chapter.nodes.find(node => node.id === id);
  // Chapter exits and endings cannot advance along same-chapter edges.
  if (!source || source.data.kind === 'exit' || source.data.kind === 'ending') return [];
  return chapter.edges.filter(edge => edge.source === id && chapter.nodes.some(node => node.id === edge.target));
}

export function edgesForState(chapter: ChapterModel, id: string, values: RuntimeValues, definitions: VariableModel[]) {
  return outgoing(chapter, id).map(edge => ({
    edge,
    unlocked: checkCondition((edge.data as StoryEdgeData | undefined)?.condition, values, definitions),
    target: chapter.nodes.find(node => node.id === edge.target)!,
  }));
}

function enterNode(chapter: ChapterModel, targetId: string, values: RuntimeValues, definitions: VariableModel[], previousSteps: number): PlayState {
  const node = chapter.nodes.find(item => item.id === targetId);
  if (!node) return { chapterId: chapter.id, nodeId: null, values, steps: previousSteps, message: '目标剧情节点不存在。' };
  if (previousSteps >= STEP_LIMIT) return { chapterId: chapter.id, nodeId: null, values, steps: previousSteps, message: '已达到本地预览的最大跳转步数，请重新开始。' };
  return { chapterId: chapter.id, nodeId: node.id, values: applyOperations(values, node.data.entryActions, definitions), steps: previousSteps + 1, message: '' };
}

export function beginPreview(chapters: ChapterModel[], definitions: VariableModel[]): PlayState {
  const values = initialValues(definitions);
  const chapter = chapters[0];
  if (!chapter) return { chapterId: null, nodeId: null, values, steps: 0, message: '暂无章节：请在剧情树中创建章节和剧情节点。' };
  const root = chapter.nodes.find(node => node.data.kind === 'chapter');
  if (!root) return { chapterId: chapter.id, nodeId: null, values, steps: 0, message: '当前章节没有入口节点。' };
  const first = edgesForState(chapter, root.id, values, definitions).find(item => item.unlocked);
  if (!first) return { chapterId: chapter.id, nodeId: null, values, steps: 0, message: '章节入口尚未连接可进入的剧情节点。' };
  return enterNode(chapter, first.edge.target, applyOperations(values, (first.edge.data as StoryEdgeData | undefined)?.operations, definitions), definitions, 0);
}

export function followEdge(state: PlayState, chapter: ChapterModel, edge: Edge, definitions: VariableModel[]): PlayState {
  if (!state.nodeId || state.chapterId !== chapter.id) return state;
  if (edge.source !== state.nodeId || !chapter.nodes.some(node => node.id === edge.target)) return state;
  const metadata = edge.data as StoryEdgeData | undefined;
  if (!checkCondition(metadata?.condition, state.values, definitions)) return { ...state, message: '该分支的解锁条件未满足。' };
  return enterNode(chapter, edge.target, applyOperations(state.values, metadata?.operations, definitions), definitions, state.steps);
}

export function followTarget(state: PlayState, chapter: ChapterModel, targetId: string, operations: VariableOperation[], definitions: VariableModel[]): PlayState {
  if (!state.nodeId || state.chapterId !== chapter.id) return state;
  const current = chapter.nodes.find(n => n.id === state.nodeId);
  if (!current?.data.functionButtons.some(button => button.targetId === targetId)) return { ...state, message: '功能按钮尚未设置有效的跳转目标。' };
  return enterNode(chapter, targetId, applyOperations(state.values, operations, definitions), definitions, state.steps);
}


/**
 * Chapter-to-chapter transition is a standalone local simulation, not a claim
 * about Storyline's unpublished server-side runtime semantics. Exit cards are
 * terminal inside their own React Flow graph; their target is another chapter.
 */
export function chapterExitDestination(state: PlayState, chapters: ChapterModel[]): ChapterModel | undefined {
  const source = chapters.find(ch => ch.id === state.chapterId);
  const node = source?.nodes.find(n => n.id === state.nodeId);
  if (node?.data.kind !== 'exit' || !node.data.exitTargetChapterId ||
    node.data.exitTargetChapterId === state.chapterId) return undefined;
  return chapters.find(ch => ch.id === node.data.exitTargetChapterId);
}

export function advanceChapter(
  state: PlayState, chapters: ChapterModel[], definitions: VariableModel[],
): PlayState {
  const source = chapters.find(ch => ch.id === state.chapterId);
  const current = source?.nodes.find(n => n.id === state.nodeId);
  if (!current || current.data.kind !== 'exit') {
    return { ...state, message: '当前节点不是章节出口。' };
  }
  if (!current.data.exitTargetChapterId) {
    return { ...state, message: '出口尚未设置目标章节，请返回剧情树设置。' };
  }
  if (current.data.exitTargetChapterId === source?.id) {
    return { ...state, message: '章节出口必须指向另一个章节。' };
  }
  const destination = chapterExitDestination(state, chapters);
  if (!destination) return { ...state, message: '目标章节不存在，请重新选择出口目标章节。' };
  const root = destination.nodes.find(node => node.data.kind === 'chapter');
  if (!root) return { ...state, message: '目标章节尚未创建入口节点。' };

  // Choice effects and target-root edge effects are applied only after a valid
  // entry edge exists, so an incomplete chapter can never change game state.
  const afterChoice = applyOperations(state.values, current.data.choiceActions, definitions);
  const entrance = edgesForState(destination, root.id, afterChoice, definitions).find(option => option.unlocked);
  if (!entrance) return { ...state, message: '目标章节入口尚未连接可进入的剧情节点。' };
  const afterEdge = applyOperations(
    afterChoice, (entrance.edge.data as StoryEdgeData | undefined)?.operations, definitions,
  );
  return enterNode(destination, entrance.edge.target, afterEdge, definitions, state.steps);
}

export function currentPreviewNode(chapter: ChapterModel | undefined, state: PlayState): StudioNode | undefined {
  return chapter?.nodes.find(node => node.id === state.nodeId);
}
