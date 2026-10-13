import type { ChapterModel, VariableModel } from './model';
import { initialValues } from './runtime';
import type { PlayState } from './runtime';

export const LOCAL_GAME_SAVES_KEY = 'line.studio.local.game-saves.v090';
export const SAVE_SLOTS_PER_PAGE = 6;
export const SAVE_PAGE_COUNT = 5;
export const SAVE_SLOT_COUNT = SAVE_SLOTS_PER_PAGE * SAVE_PAGE_COUNT;
const MAX_SAVES_BYTES = 450_000;
const MAX_STEPS = 80;

export interface LocalGameSave {
  chapterId: string;
  nodeId: string;
  steps: number;
  dialogueIndex: number;
  values: Record<string, string>;
  savedAt: string;
}

export type LocalGameSaves = Array<LocalGameSave | null>;

const blankSlots = (): LocalGameSaves => Array.from({ length: SAVE_SLOT_COUNT }, () => null);
const object = (raw: unknown): raw is Record<string, unknown> =>
  Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw);
const validId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= 120;
const validIndex = (index: number) => Number.isInteger(index) && index >= 0 && index < SAVE_SLOT_COUNT;

function safeRecord(raw: unknown): LocalGameSave | null {
  if (!object(raw) || !validId(raw.chapterId) || !validId(raw.nodeId)) return null;
  if (typeof raw.steps !== 'number' || !Number.isInteger(raw.steps) ||
    raw.steps < 0 || raw.steps > MAX_STEPS) return null;
  if (typeof raw.dialogueIndex !== 'number' || !Number.isInteger(raw.dialogueIndex) ||
    raw.dialogueIndex < 0 || raw.dialogueIndex > 150) return null;
  if (typeof raw.savedAt !== 'string' || raw.savedAt.length > 40 ||
    !Number.isFinite(Date.parse(raw.savedAt))) return null;
  if (!object(raw.values) || Object.entries(raw.values).length > 150) return null;
  const values: Record<string,string> = Object.create(null) as Record<string,string>;
  for (const [key, value] of Object.entries(raw.values)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(key) ||
      ['__proto__','constructor','prototype'].includes(key) ||
      typeof value !== 'string' || value.length > 1000) return null;
    values[key] = value;
  }
  return {
    chapterId: raw.chapterId, nodeId: raw.nodeId, steps: raw.steps,
    dialogueIndex: raw.dialogueIndex, values, savedAt: new Date(raw.savedAt).toISOString(),
  };
}

export function readLocalGameSaves(): LocalGameSaves {
  try {
    const source = window.localStorage.getItem(LOCAL_GAME_SAVES_KEY);
    if (!source || source.length > MAX_SAVES_BYTES) return blankSlots();
    const parsed: unknown = JSON.parse(source);
    if (!object(parsed) || parsed.version !== 1 || !Array.isArray(parsed.slots) ||
      parsed.slots.length !== SAVE_SLOT_COUNT) return blankSlots();
    return parsed.slots.map(value => value === null ? null : safeRecord(value));
  } catch {
    return blankSlots();
  }
}

export function writeLocalGameSave(
  slotIndex: number, state: PlayState, dialogueIndex: number,
  chapters: ChapterModel[], variables: VariableModel[],
): { ok: boolean; message: string; slots: LocalGameSaves } {
  const slots = readLocalGameSaves();
  if (!validIndex(slotIndex)) return { ok:false, slots, message:'存档位置无效。' };
  const chapter = chapters.find(item => item.id === state.chapterId);
  const node = chapter?.nodes.find(item => item.id === state.nodeId && item.data.kind !== 'chapter');
  if (!chapter || !node || state.steps < 0 || state.steps > MAX_STEPS) {
    return { ok:false, slots, message:'当前没有可以保存的有效剧情节点。' };
  }
  const values: Record<string,string> = Object.create(null) as Record<string,string>;
  for (const variable of variables) {
    if (!variable.key || Object.prototype.hasOwnProperty.call(values,variable.key)) continue;
    const value = state.values[variable.key];
    if (typeof value === 'string' && value.length <= 1000) values[variable.key] = value;
  }
  slots[slotIndex] = {
    chapterId: chapter.id, nodeId: node.id, values, steps: Math.floor(state.steps),
    dialogueIndex: Math.max(0, Math.min(150, Math.floor(dialogueIndex))),
    savedAt: new Date().toISOString(),
  };
  try {
    const json = JSON.stringify({ version:1, slots });
    if (json.length > MAX_SAVES_BYTES) {
      return {ok:false,slots:readLocalGameSaves(),message:'本地存档已超过大小限制，请减少作品变量。'};
    }
    window.localStorage.setItem(LOCAL_GAME_SAVES_KEY,json);
    return {ok:true,slots,message:'本地存档已写入当前浏览器，不会同步原站。'};
  } catch {
    return {ok:false,slots:readLocalGameSaves(),message:'本地存储不可用或空间不足，未能保存。'};
  }
}

export function restoreLocalGameSave(
  saved: LocalGameSave | null, chapters: ChapterModel[], definitions: VariableModel[],
): { ok: boolean; state: PlayState | null; dialogueIndex: number; message: string } {
  if (!saved) return {ok:false,state:null,dialogueIndex:0,message:'该位置还没有存档。'};
  const chapter = chapters.find(item => item.id === saved.chapterId);
  const node = chapter?.nodes.find(item => item.id === saved.nodeId && item.data.kind !== 'chapter');
  if (!node || !chapter) {
    return {ok:false,state:null,dialogueIndex:0,message:'存档对应的剧情节点已不存在，无法读取。'};
  }
  const values = initialValues(definitions);
  for (const variable of definitions) {
    const old = saved.values[variable.key];
    if (old === undefined) continue;
    if (variable.type === 'boolean' && (old === 'true' || old === 'false')) values[variable.key] = old;
    else if (variable.type === 'number' && old.trim() !== '' && Number.isFinite(Number(old))) {
      values[variable.key] = String(Number(old));
    } else if (variable.type === 'text' && old.length <= 1000) values[variable.key] = old;
  }
  return {
    ok:true,
    state:{chapterId:chapter.id,nodeId:node.id,steps:saved.steps,values,message:''},
    dialogueIndex:Math.min(saved.dialogueIndex,Math.max(0,node.data.dialogues.length - 1)),
    message:'已读取本地存档，未访问原站。',
  };
}
