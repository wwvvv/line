/** Local-only visual theme for Start and Menu preview modules.
 *  This is an independent model derived from observed screen layouts;
 *  it is not the Storyline server's data format.
 */
export type ScreenButtonKey = 'start' | 'load' | 'save' | 'restart' | 'back';
export type ScreenMode = 'start' | 'menu';

export interface ScreenButtonDesign {
  label: string;
  fill: string;
  foreground: string;
  width: number;
  height: number;
  fontSize: number;
  bold: boolean;
  shadow: boolean;
}

export interface ScreenDesign {
  orientation: 'portrait' | 'landscape';
  startTitle: string;
  menuTitle: string;
  startBackground: string;
  menuBackground: string;
  startTitleFontSize: number;
  menuTitleFontSize: number;
  buttons: Record<ScreenButtonKey, ScreenButtonDesign>;
}

const color = (raw: unknown, fallback: string) =>
  typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fallback;
const boundedText = (raw: unknown, fallback: string, max: number) =>
  typeof raw === 'string' ? raw.slice(0, max) : fallback;
const boundedNumber = (raw: unknown, fallback: number, min: number, max: number) =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : fallback;
const object = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};

function button(label: string, fill: string, foreground: string, width: number, height: number, fontSize: number, bold = false, shadow = false): ScreenButtonDesign {
  return { label, fill, foreground, width, height, fontSize, bold, shadow };
}

export function defaultScreenDesign(): ScreenDesign {
  return {
    startTitle: '互动小说',
    orientation: 'landscape',
    menuTitle: '菜单',
    startBackground: '#0d0b12',
    menuBackground: '#0d0b12',
    startTitleFontSize: 36,
    menuTitleFontSize: 28,
    buttons: {
      start: button('开始阅读', '#ffc326', '#111111', 22, 13, 20, true, true),
      load: button('读档', '#ffffff', '#101014', 40, 8, 12),
      save: button('存档', '#ffffff', '#101014', 40, 8, 12),
      restart: button('重新开始', '#ffffff', '#101014', 40, 8, 12),
      back: button('返回', '#ffffff', '#101014', 40, 8, 12),
    },
  };
}

export function normalizeScreenDesign(raw: unknown): ScreenDesign {
  const fallback = defaultScreenDesign(), data = object(raw), buttons = object(data.buttons);
  const result: ScreenDesign = {
    orientation: data.orientation === 'portrait' ? 'portrait' : 'landscape',
    startTitle: boundedText(data.startTitle, fallback.startTitle, 120),
    menuTitle: boundedText(data.menuTitle, fallback.menuTitle, 120),
    startBackground: color(data.startBackground, fallback.startBackground),
    menuBackground: color(data.menuBackground, fallback.menuBackground),
    startTitleFontSize: boundedNumber(data.startTitleFontSize, fallback.startTitleFontSize, 8, 64),
    menuTitleFontSize: boundedNumber(data.menuTitleFontSize, fallback.menuTitleFontSize, 8, 64),
    buttons: { ...fallback.buttons },
  };
  for (const key of ['start','load','save','restart','back'] as const) {
    const input = object(buttons[key]);
    const base = fallback.buttons[key];
    result.buttons[key] = {
      label: boundedText(input.label, base.label, 140),
      fill: color(input.fill, base.fill),
      foreground: color(input.foreground, base.foreground),
      width: boundedNumber(input.width, base.width, 8, 90),
      height: boundedNumber(input.height, base.height, 4, 30),
      fontSize: boundedNumber(input.fontSize, base.fontSize, 8, 48),
      bold: typeof input.bold === 'boolean' ? input.bold : base.bold,
      shadow: typeof input.shadow === 'boolean' ? input.shadow : base.shadow,
    };
  }
  return result;
}
