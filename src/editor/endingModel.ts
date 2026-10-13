import type { EndingAppearance, EndingButton, EndingButtonState, EndingDesign, EndingRect } from './model';

const bounds = (raw: unknown, fallback: number, min = 0, max = 100): number =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : fallback;
const color = (raw: unknown, fallback: string): string =>
  typeof raw === 'string' && /^#[\da-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fallback;
const text = (raw: unknown, fallback: string, limit = 300): string =>
  typeof raw === 'string' ? raw.slice(0, limit) : fallback;
const record = (raw: unknown): Record<string, unknown> =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
const horizontal = (raw: unknown): 'left' | 'center' | 'right' =>
  raw === 'left' || raw === 'right' ? raw : 'center';
const vertical = (raw: unknown): 'top' | 'middle' | 'bottom' =>
  raw === 'middle' || raw === 'bottom' ? raw : 'top';

export const endingStates: EndingButtonState[] = ['default', 'hover', 'click'];

export function defaultEndingAppearance(): EndingAppearance {
  return { fill: '#ffffff', textColor: '#111111', outline: false, shadow: true };
}

export function defaultEndingButton(kind: 'restart' | 'save'): EndingButton {
  const defaultAppearance = defaultEndingAppearance();
  return {
    label: kind === 'restart' ? '回到起始页' : '存档',
    width: 40, height: 8, fontSize: 12, bold: false,
    textBox: { x: 5, y: 12, width: 90, height: 74 },
    align: 'left', verticalAlign: 'top',
    states: {
      default: { ...defaultAppearance },
      hover: { ...defaultAppearance },
      click: { ...defaultAppearance },
    },
  };
}

export function defaultEndingDesign(): EndingDesign {
  return {
    backgroundColor: '#15151b',
    textColor: '#ffffff',
    fontSize: 12, bold: false,
    textBox: { x: 10, y: 30, width: 80, height: 28 },
    align: 'center', verticalAlign: 'top',
    buttons: { restart: defaultEndingButton('restart'), save: defaultEndingButton('save') },
  };
}

function normalizeRect(input: unknown, fallback: EndingRect): EndingRect {
  const obj = record(input);
  return {
    x: bounds(obj.x, fallback.x, 0, 95),
    y: bounds(obj.y, fallback.y, 0, 95),
    width: bounds(obj.width, fallback.width, 5, 100),
    height: bounds(obj.height, fallback.height, 4, 100),
  };
}

function normalizeAppearance(input: unknown, base: EndingAppearance): EndingAppearance {
  const obj = record(input);
  return {
    fill: color(obj.fill, base.fill),
    textColor: color(obj.textColor, base.textColor),
    outline: typeof obj.outline === 'boolean' ? obj.outline : base.outline,
    shadow: typeof obj.shadow === 'boolean' ? obj.shadow : base.shadow,
  };
}

function normalizeButton(input: unknown, kind: 'restart' | 'save'): EndingButton {
  const base = defaultEndingButton(kind);
  const obj = record(input), states = record(obj.states);
  return {
    label: text(obj.label, base.label, 130),
    width: bounds(obj.width, base.width, 5, 100),
    height: bounds(obj.height, base.height, 4, 60),
    fontSize: bounds(obj.fontSize, base.fontSize, 8, 72),
    bold: obj.bold === true,
    textBox: normalizeRect(obj.textBox, base.textBox),
    align: horizontal(obj.align),
    verticalAlign: vertical(obj.verticalAlign),
    states: {
      default: normalizeAppearance(states.default, base.states.default),
      hover: normalizeAppearance(states.hover, base.states.hover),
      click: normalizeAppearance(states.click, base.states.click),
    },
  };
}

export function normalizeEndingDesign(input: unknown): EndingDesign {
  const base = defaultEndingDesign();
  const obj = record(input), buttons = record(obj.buttons);
  return {
    backgroundColor: color(obj.backgroundColor, base.backgroundColor),
    textColor: color(obj.textColor, base.textColor),
    fontSize: bounds(obj.fontSize, base.fontSize, 8, 72),
    bold: obj.bold === true,
    textBox: normalizeRect(obj.textBox, base.textBox),
    align: horizontal(obj.align),
    verticalAlign: vertical(obj.verticalAlign),
    buttons: {
      restart: normalizeButton(buttons.restart, 'restart'),
      save: normalizeButton(buttons.save, 'save'),
    },
  };
}
