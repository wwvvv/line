import { normalizeBackgroundMedia } from './backgroundMediaModel';
import type { BackgroundMediaRef } from './backgroundMediaModel';
import { defaultGameDialogueDesign, normalizeGameDialogueDesign } from './gameDialogueModel';
import type { GameDialogueDesign } from './gameDialogueModel';

/** Local-only visual theme for Start and Menu preview modules.
 *  This is an independent model derived from observed screen layouts;
 *  it is not the Storyline server's data format.
 */
export type ScreenButtonKey = 'start' | 'startLoad' | 'load' | 'save' | 'restart' | 'back';
export type ScreenMode = 'start' | 'menu';
export type ScreenButtonState = 'default' | 'hover' | 'click';

export interface ScreenButtonAppearance {
  fill: string;
  foreground: string;
  shadow: boolean;
}

export interface ScreenButtonDesign {
  label: string;
  width: number;
  height: number;
  fontSize: number;
  bold: boolean;
  states: {
    default: ScreenButtonAppearance;
    hover: Partial<ScreenButtonAppearance>;
    click: Partial<ScreenButtonAppearance>;
  };
}

export interface ScreenDesign {
  startLayout: 'single' | 'start-load';
  orientation: 'portrait' | 'landscape';
  startTitle: string;
  menuTitle: string;
  startBackground: string;
  menuBackground: string;
  startMedia: BackgroundMediaRef | null;
  menuMedia: BackgroundMediaRef | null;
  openingMedia: BackgroundMediaRef | null;
  gameDialogue: GameDialogueDesign;
  startTitleFontSize: number;
  menuTitleFontSize: number;
  buttons: Record<ScreenButtonKey, ScreenButtonDesign>;
}

const validColor = (raw: unknown): raw is string =>
  typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw);
const color = (raw: unknown, fallback: string) =>
  validColor(raw) ? raw.toLowerCase() : fallback;
const boundedText = (raw: unknown, fallback: string, max: number) =>
  typeof raw === 'string' ? raw.slice(0, max) : fallback;
const boundedNumber = (raw: unknown, fallback: number, min: number, max: number) =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : fallback;
const object = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};

function button(label: string, fill: string, foreground: string, width: number, height: number, fontSize: number, bold = false, shadow = false): ScreenButtonDesign {
  return { label, width, height, fontSize, bold,
    states: { default: { fill, foreground, shadow }, hover: {}, click: {} } };
}

export function screenButtonAppearance(button: ScreenButtonDesign, state: ScreenButtonState): ScreenButtonAppearance {
  return state === 'default' ? button.states.default : { ...button.states.default, ...button.states[state] };
}

function normalizeAppearance(raw: unknown, fallback: ScreenButtonAppearance): ScreenButtonAppearance {
  const input = object(raw);
  return {
    fill: color(input.fill, fallback.fill),
    foreground: color(input.foreground, fallback.foreground),
    shadow: typeof input.shadow === 'boolean' ? input.shadow : fallback.shadow,
  };
}

function normalizeOverride(raw: unknown): Partial<ScreenButtonAppearance> {
  const input = object(raw);
  // Keep only valid overrides. Missing or malformed fields inherit the default.
  return {
    ...(validColor(input.fill) ? { fill: input.fill.toLowerCase() } : {}),
    ...(validColor(input.foreground) ? { foreground: input.foreground.toLowerCase() } : {}),
    ...(typeof input.shadow === 'boolean' ? { shadow: input.shadow } : {}),
  };
}

function legacyScreenDesign(): ScreenDesign {
  return {
    startLayout: 'single',
    startTitle: '互动小说',
    orientation: 'landscape',
    menuTitle: '菜单',
    startBackground: '#0d0b12',
    menuBackground: '#0d0b12',
    startMedia: null,
    menuMedia: null,
    openingMedia: null,
    gameDialogue: defaultGameDialogueDesign(),
    startTitleFontSize: 36,
    menuTitleFontSize: 28,
    buttons: {
      start: button('开始阅读', '#ffc326', '#111111', 22, 13, 20, true, true),
      startLoad: button('读档', '#ffffff', '#101014', 40, 8, 12),
      load: button('读档', '#ffffff', '#101014', 40, 8, 12),
      save: button('存档', '#ffffff', '#101014', 40, 8, 12),
      restart: button('重新开始', '#ffffff', '#101014', 40, 8, 12),
      back: button('返回', '#ffffff', '#101014', 40, 8, 12),
    },
  };
}

/** Initial template matches the authenticated test project observed in v1.4. */
export function defaultScreenDesign(): ScreenDesign {
  const legacy = legacyScreenDesign();
  return { ...legacy, startLayout: 'start-load', startTitle: '', buttons: {
    ...legacy.buttons,
    start: button('开始游戏', '#ffffff', '#101014', 40, 8, 12),
  } };
}

export function screenButtonKeys(kind: ScreenMode, design: ScreenDesign): ScreenButtonKey[] {
  return kind === 'menu' ? ['load','save','restart','back'] :
    design.startLayout === 'start-load' ? ['start','startLoad'] : ['start'];
}

export function normalizeScreenDesign(raw: unknown): ScreenDesign {
  const data = object(raw), buttons = object(data.buttons);
  const openingMedia = normalizeBackgroundMedia(data.openingMedia);
  // Stored v1.0-v1.3 documents have no layout marker. Keep their complete defaults,
  // including documents predating uiDesign; only fresh documents use the new template.
  const fallback = data.startLayout === 'start-load' ? defaultScreenDesign() : legacyScreenDesign();
  const result: ScreenDesign = {
    startLayout: fallback.startLayout,
    orientation: data.orientation === 'portrait' ? 'portrait' : 'landscape',
    startTitle: boundedText(data.startTitle, fallback.startTitle, 120),
    menuTitle: boundedText(data.menuTitle, fallback.menuTitle, 120),
    startBackground: color(data.startBackground, fallback.startBackground),
    menuBackground: color(data.menuBackground, fallback.menuBackground),
    startMedia: normalizeBackgroundMedia(data.startMedia),
    menuMedia: normalizeBackgroundMedia(data.menuMedia),
    openingMedia: openingMedia?.kind === 'video' ? openingMedia : null,
    gameDialogue: normalizeGameDialogueDesign(data.gameDialogue),
    startTitleFontSize: boundedNumber(data.startTitleFontSize, fallback.startTitleFontSize, 8, 64),
    menuTitleFontSize: boundedNumber(data.menuTitleFontSize, fallback.menuTitleFontSize, 8, 64),
    buttons: { ...fallback.buttons },
  };
  for (const key of ['start','startLoad','load','save','restart','back'] as const) {
    const input = object(buttons[key]);
    const base = fallback.buttons[key];
    const states = object(input.states);
    // v1.0 stores one flat appearance; retain it as the default when migrating.
    const legacy = normalizeAppearance(input, base.states.default);
    result.buttons[key] = {
      label: boundedText(input.label, base.label, 140),
      width: boundedNumber(input.width, base.width, 8, 90),
      height: boundedNumber(input.height, base.height, 4, 30),
      fontSize: boundedNumber(input.fontSize, base.fontSize, 8, 48),
      bold: typeof input.bold === 'boolean' ? input.bold : base.bold,
      states: {
        default: normalizeAppearance(states.default, legacy),
        hover: normalizeOverride(states.hover),
        click: normalizeOverride(states.click),
      },
    };
  }
  return result;
}
