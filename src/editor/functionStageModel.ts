import type {
  FunctionButton, FunctionCounterVisual, FunctionElementLayout,
  FunctionStage, FunctionTextVisual, FunctionMediaVisual,
} from './model';

const clamp = (value: unknown, fallback: number, min: number, max: number): number => {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};
const string = (value: unknown, fallback = '', limit = 160): string =>
  typeof value === 'string' ? value.slice(0, limit) : fallback;
const color = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const items = (value: unknown, count: number): unknown[] => Array.isArray(value) ? value.slice(0, count) : [];

export function defaultFunctionButtonVisual(index = 0): FunctionElementLayout {
  return {
    x: 22 + (index % 4) * 5, y: 63 + Math.floor(index / 4) * 10,
    width: 20, height: 9,
    fill: '#000000', textColor: '#ffffff', fontSize: 14,
    shadow: true, outline: false, bold: false, align: 'center',
  };
}

export function normalizeFunctionButtonVisual(value: unknown, index = 0): FunctionElementLayout {
  const v = record(value), base = defaultFunctionButtonVisual(index);
  return {
    x: clamp(v.x, base.x, 0, 95), y: clamp(v.y, base.y, 0, 95),
    width: clamp(v.width, base.width, 4, 90), height: clamp(v.height, base.height, 4, 85),
    fill: color(v.fill, base.fill), textColor: color(v.textColor, base.textColor),
    fontSize: clamp(v.fontSize, base.fontSize, 8, 60),
    shadow: v.shadow === undefined ? base.shadow : v.shadow === true,
    outline: v.outline === true,
    bold: v.bold === true,
    align: v.align === 'left' || v.align === 'right' ? v.align : 'center',
  };
}

export function defaultFunctionCounterVisual(index = 0, label = ''): FunctionCounterVisual {
  return {
    id: 'counter-legacy-' + index, variableKey: '', label,
    format: '{label}: {value}', x: 6 + (index % 4) * 15, y: 6,
    fontSize: 16, textColor: '#ffffff', transparent: false,
  };
}
export function defaultFunctionStage(): FunctionStage {
  return { backgroundColor: '#ffffff', transition: '无', showBackButton: false, counters: [], texts: [], media: [] };
}

export function normalizeFunctionStage(value: unknown, legacyCounters: string[] = []): FunctionStage {
  const v = record(value), base = defaultFunctionStage();
  const rawCounters = Array.isArray(v.counters) ? items(v.counters, 30) :
    legacyCounters.slice(0, 30).map((label, i) => ({ id: 'counter-legacy-' + i, label }));
  const counters: FunctionCounterVisual[] = rawCounters.map((candidate, i) => {
    const raw = record(candidate), fallback = defaultFunctionCounterVisual(i, string(raw.label, legacyCounters[i] || ''));
    return {
      id: string(raw.id, fallback.id, 95) || fallback.id,
      variableKey: string(raw.variableKey, '', 80), label: string(raw.label, fallback.label, 150),
      format: string(raw.format, fallback.format, 400),
      x: clamp(raw.x, fallback.x, 0, 95), y: clamp(raw.y, fallback.y, 0, 95),
      fontSize: clamp(raw.fontSize, 16, 8, 60),
      textColor: color(raw.textColor, '#ffffff'),
      transparent: raw.transparent === true,
    };
  });
  const texts: FunctionTextVisual[] = items(v.texts, 30).map((candidate, i) => {
    const raw = record(candidate);
    return {
      id: string(raw.id, 'text-' + i, 95),
      content: string(raw.content, '文本框', 3000),
      x: clamp(raw.x, 15, 0, 95), y: clamp(raw.y, 26, 0, 95),
      fontSize: clamp(raw.fontSize, 14, 8, 60), color: color(raw.color, '#191919'),
    };
  });
  const media: FunctionMediaVisual[] = items(v.media, 30).map((candidate, i) => {
    const raw = record(candidate);
    return {
      id: string(raw.id, 'media-' + i, 95),
      kind: raw.kind === 'video' ? 'video' : 'image',
      x: clamp(raw.x, 10, 0, 95), y: clamp(raw.y, 10, 0, 95),
    };
  });
  return {
    backgroundColor: color(v.backgroundColor, base.backgroundColor),
    transition: string(v.transition, base.transition, 40) || '无',
    showBackButton: v.showBackButton === true,
    counters, texts, media,
  };
}

export function hydrateFunctionButtons(buttons: FunctionButton[]): FunctionButton[] {
  return buttons.map((button, index) => ({
    ...button,
    operations: button.operations || [],
    visual: normalizeFunctionButtonVisual(button.visual, index),
  }));
}
