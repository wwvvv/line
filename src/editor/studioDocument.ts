import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChapterModel, CharacterModel, SceneModel, StudioNodeData, VariableModel } from './model';
import type { WritingNotes } from './WritingStudio';
import { isSafeVariableKey } from './variableIntegrity';
import { normalizeFunctionStage, normalizeFunctionButtonVisual } from './functionStageModel';
import { normalizeEndingDesign } from './endingModel';
import { defaultScreenDesign, normalizeScreenDesign } from './screenDesignModel';
import type { ScreenDesign } from './screenDesignModel';

export interface StudioDocument {
  chapters: ChapterModel[];
  activeChapterId: string | null;
  variables: VariableModel[];
  characters: CharacterModel[];
  scenes: SceneModel[];
  writingNotes: WritingNotes;
  uiDesign: ScreenDesign;
}

export const LOCAL_DRAFT_KEY = 'line.studio.local.v040';
const MAX_STORED_BYTES = 1_800_000;
const MAX_HISTORY = 45;
type History = { past: StudioDocument[]; present: StudioDocument; future: StudioDocument[]; group: string; at: number };

export function freshDocument(): StudioDocument {
  return { chapters: [], activeChapterId: null, variables: [], characters: [], scenes: [], writingNotes: { overall: '', world: '', style: '' }, uiDesign: defaultScreenDesign() };
}

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function boundedText(value: unknown, limit = 4000): string {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}
function normalizeNodeData(input: unknown): StudioNodeData | null {
  if (!object(input)) return null;
  const kind = input.kind;
  if (!['chapter', 'base', 'video', 'function', 'exit', 'ending'].includes(String(kind))) return null;
  const effects = Array.isArray(input.effects) ? input.effects.filter(x => typeof x === 'string').slice(0, 120) : [];
  const dialogues = Array.isArray(input.dialogues) ? input.dialogues.filter(object).slice(0, 150).map((x,i) => ({ id: boundedText(x.id, 120) || String(i), speaker: boundedText(x.speaker, 200), text: boundedText(x.text, 12000) })) : [];
  const entryActions = Array.isArray(input.entryActions) ? input.entryActions.filter(object).slice(0, 80).map(op => ({
    variableKey: boundedText(op.variableKey, 80),
    operator: ['set', 'add', 'subtract', 'toggle'].includes(String(op.operator)) ? op.operator as 'set' | 'add' | 'subtract' | 'toggle' : 'set',
    value: boundedText(op.value, 120),
  })) : [];
  const functionButtons = Array.isArray(input.functionButtons) ? input.functionButtons.filter(object).slice(0, 30).map((b, i) => ({
    id: boundedText(b.id, 80) || 'btn-' + i,
    label: boundedText(b.label, 200),
    targetId: boundedText(b.targetId, 100),
    operations: Array.isArray(b.operations) ? b.operations.filter(object).slice(0, 15).map(op => ({
      variableKey: boundedText(op.variableKey, 80),
      operator: ['set','add','subtract','toggle'].includes(String(op.operator)) ? op.operator as 'set' | 'add' | 'subtract' | 'toggle' : 'set',
      value: boundedText(op.value, 120),
    })) : [],
    ...(b.visual ? { visual: normalizeFunctionButtonVisual(b.visual, i) } : {}),
  })) : [];
  return {
    kind: kind as StudioNodeData['kind'],
    title: boundedText(input.title, 250),
    outline: boundedText(input.outline, 20000),
    scene: boundedText(input.scene, 120),
    transition: boundedText(input.transition, 80) || '无',
    dialogues,
    effects,
    next: boundedText(input.next, 120),
    // Retain legacy drafts (v0.4/v0.5/v0.6) which did not have chapter targets.
    exitTargetChapterId: boundedText(input.exitTargetChapterId, 120),
    background: boundedText(input.background, 100),
    entryActions,
    choiceActions: Array.isArray(input.choiceActions) ? input.choiceActions.filter(object).slice(0, 80).map(op => ({
      variableKey: boundedText(op.variableKey, 80),
      operator: ['set','add','subtract','toggle'].includes(String(op.operator)) ? op.operator as 'set'|'add'|'subtract'|'toggle' : 'set',
      value: boundedText(op.value, 120),
    })) : [],
    videoSkip: input.videoSkip === true,
    videoAutoAdvance: input.videoAutoAdvance === true,
    videoName: '', // Blob-backed video cannot survive refresh; do not claim it was retained.
    videoUrl: '',
    functionButtons,
    counters: Array.isArray(input.counters) ? input.counters.filter(x => typeof x === 'string').slice(0, 30) : [],
    ...(kind === 'function' ? { functionStage: normalizeFunctionStage(input.functionStage, Array.isArray(input.counters) ? input.counters.filter(x => typeof x === 'string').slice(0, 30) : []) } : {}),
    ...(kind === 'ending' ? { endingDesign: normalizeEndingDesign(input.endingDesign) } : {}),
  };
}

function normalizedDraft(raw: unknown): StudioDocument | null {
  if (!object(raw) || raw.version !== 1 || !object(raw.document)) return null;
  const doc = raw.document;
  if (!Array.isArray(doc.chapters) || doc.chapters.length > 50 ||
      !Array.isArray(doc.variables) || doc.variables.length > 150 ||
      !Array.isArray(doc.characters) || !Array.isArray(doc.scenes) || !object(doc.writingNotes)) return null;

  const chapters: ChapterModel[] = [];
  for (const rawChapter of doc.chapters) {
    if (!object(rawChapter) || typeof rawChapter.id !== 'string' || !Array.isArray(rawChapter.nodes) || !Array.isArray(rawChapter.edges) ||
        rawChapter.nodes.length > 250 || rawChapter.edges.length > 550) return null;
    const nodes: ChapterModel['nodes'] = [];
    for (const value of rawChapter.nodes) {
      if (!object(value) || typeof value.id !== 'string' || value.id.length > 120 || !object(value.position)) return null;
      const x = value.position.x, y = value.position.y;
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) ||
        Math.abs(x) > 100_000 || Math.abs(y) > 100_000) return null;
      const data = normalizeNodeData(value.data);
      if (!data) return null;
      nodes.push({ id: value.id, position: {x,y}, type: data.kind === 'chapter' ? 'chapter' : 'story', data });
    }
    const nodeIds = new Set(nodes.map(item => item.id));
    const edges: ChapterModel['edges'] = [];
    for (const value of rawChapter.edges) {
      if (!object(value) || typeof value.id !== 'string' || typeof value.source !== 'string' || typeof value.target !== 'string') return null;
      if (!nodeIds.has(value.source) || !nodeIds.has(value.target)) continue;
      const data = object(value.data) ? value.data : undefined;
      edges.push({
        id: boundedText(value.id, 120), source: value.source, target: value.target,
        type: 'smoothstep', sourceHandle: 'out', targetHandle: 'in',
        ...(data ? { data: {
          label: boundedText(data.label, 200),
          ...(object(data.condition) ? { condition: {
            variableKey: boundedText(data.condition.variableKey, 80),
            operator: ['eq','ne','gt','gte','lt','lte'].includes(String(data.condition.operator)) ? data.condition.operator : 'eq',
            value: boundedText(data.condition.value, 150),
          } } : {}),
          operations: Array.isArray(data.operations) ? data.operations.filter(object).slice(0, 30).map(op => ({
            variableKey: boundedText(op.variableKey, 80),
            operator: ['set','add','subtract','toggle'].includes(String(op.operator)) ? op.operator : 'set',
            value: boundedText(op.value, 150),
          })) : [],
        } } : {}),
      });
    }
    chapters.push({ id: rawChapter.id, title: boundedText(rawChapter.title, 250), nodes, edges });
  }
  const variables: VariableModel[] = [];
  const seenVariableKeys = new Set<string>();
  for (const rawVariable of doc.variables) {
    if (!object(rawVariable)) return null;
    const key = boundedText(rawVariable.key, 80) || boundedText(rawVariable.name, 80);
    if (!isSafeVariableKey(key) || seenVariableKeys.has(key)) return null;
    seenVariableKeys.add(key);
    const type = ['number','boolean','text'].includes(String(rawVariable.type)) ? rawVariable.type as VariableModel['type'] : 'boolean';
    variables.push({
      id: boundedText(rawVariable.id, 100),
      name: boundedText(rawVariable.name, 200),
      key,
      scope: rawVariable.scope === 'global' ? 'global' : 'story',
      type,
      value: boundedText(rawVariable.value, 1000),
    });
  }
  const people = (array: unknown[]): CharacterModel[] => array.filter(object).slice(0,100).map(x => ({ id: boundedText(x.id, 100), name: boundedText(x.name, 200), description: boundedText(x.description, 20000) }));
  const chaptersIds = new Set(chapters.map(x => x.id));
  return {
    chapters,
    activeChapterId: typeof doc.activeChapterId === 'string' && chaptersIds.has(doc.activeChapterId) ? doc.activeChapterId : chapters[0]?.id ?? null,
    variables,
    characters: people(doc.characters),
    scenes: people(doc.scenes),
    uiDesign: normalizeScreenDesign(doc.uiDesign),
    writingNotes: {
      overall: boundedText(doc.writingNotes.overall, 40000),
      world: boundedText(doc.writingNotes.world, 40000),
      style: boundedText(doc.writingNotes.style, 40000),
    },
  };
}

export function serializeStudioDraft(doc: StudioDocument): string {
  // Never persist temporary browser blob URLs as durable file references.
  const raw = JSON.stringify({ version: 1, document: doc }, (key, value) =>
    (key === 'videoUrl' && typeof value === 'string' && value.startsWith('blob:')) ? '' : value);
  if (raw.length > MAX_STORED_BYTES) throw new Error('草稿过大，无法保存或导出。');
  return raw;
}

export function parseStudioDraft(raw: string): StudioDocument | null {
  if (!raw || raw.length > MAX_STORED_BYTES) return null;
  try { return normalizedDraft(JSON.parse(raw)); }
  catch { return null; }
}

export function loadLocalDocument(): StudioDocument {
  try { return parseStudioDraft(localStorage.getItem(LOCAL_DRAFT_KEY) || '') ?? freshDocument(); }
  catch { return freshDocument(); }
}

export function saveLocalDocument(doc: StudioDocument): boolean {
  try {
    localStorage.setItem(LOCAL_DRAFT_KEY, serializeStudioDraft(doc));
    return true;
  } catch { return false; }
}

export function useStudioDocument() {
  const [history, setHistory] = useState<History>(() => ({ past: [], present: loadLocalDocument(), future: [], group: '', at: 0 }));
  // Keep a current snapshot for synchronous pagehide/visibility flushes. The normal
  // 450ms save stays debounced so dragging nodes does not block every frame.
  const latestDocument = useRef(history.present);
  latestDocument.current = history.present;
  useEffect(() => {
    const flush = () => { saveLocalDocument(latestDocument.current); };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  const commit = useCallback((update: (draft: StudioDocument) => StudioDocument, group = '', record = true) => {
    const at = Date.now();
    setHistory(current => {
      const next = update(current.present);
      if (next === current.present) return current;
      if (!record) return { ...current, present: next };
      const sameGroup = Boolean(group) && group === current.group && at - current.at < 800;
      const past = sameGroup ? current.past : [...current.past, current.present].slice(-MAX_HISTORY);
      return { past, present: next, future: [], group, at };
    });
  }, []);
  const replaceDocument = useCallback((next: StudioDocument) => {
    setHistory(h => ({ past: [...h.past, h.present].slice(-MAX_HISTORY), present: next, future: [], group: '', at: 0 }));
  }, []);
  const undo = useCallback(() => setHistory(h => {
    if (!h.past.length) return h;
    const prev = h.past[h.past.length - 1];
    return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future].slice(0, MAX_HISTORY), group: '', at: 0 };
  }), []);
  const redo = useCallback(() => setHistory(h => {
    if (!h.future.length) return h;
    return { past: [...h.past, h.present].slice(-MAX_HISTORY), present: h.future[0], future: h.future.slice(1), group: '', at: 0 };
  }), []);
  useEffect(() => {
    const timer = window.setTimeout(() => { saveLocalDocument(history.present); }, 450);
    return () => window.clearTimeout(timer);
  }, [history.present]);
  return { doc: history.present, commit, undo, redo, replaceDocument, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
