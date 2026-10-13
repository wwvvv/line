/** Local dialogue styling derived from the observed game-interface property panel.
 * The dialogue frame's stage placement is implemented by GameDialogue, not stored here.
 */
export interface GameDialogueDesign {
  fontSize: number;
  bold: boolean;
  fill: string;
  opacity: number;
  foreground: string;
  x: number;
  y: number;
  width: number;
  height: number;
  horizontalAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
}

export const GAME_DIALOGUE_FONT_LIMIT = { min: 8, max: 72 } as const;

export function defaultGameDialogueDesign(): GameDialogueDesign {
  return {
    fontSize: 17, bold: false, fill: '#000000', opacity: 28, foreground: '#ffffff',
    x: 5, y: 12, width: 90, height: 74,
    horizontalAlign: 'left', verticalAlign: 'top',
  };
}

const boundedNumber = (raw: unknown, fallback: number, min: number, max: number): number =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : fallback;
const color = (raw: unknown, fallback: string): string =>
  typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fallback;

export function normalizeGameDialogueDesign(raw: unknown): GameDialogueDesign {
  const fallback = defaultGameDialogueDesign();
  const input = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const x = boundedNumber(input.x, fallback.x, 0, 99);
  const y = boundedNumber(input.y, fallback.y, 0, 99);
  // Clamp after fallback too: a missing width must still fit an imported non-default x.
  const width = Math.min(100 - x, boundedNumber(input.width, fallback.width, 1, 100));
  const height = Math.min(100 - y, boundedNumber(input.height, fallback.height, 1, 100));
  return {
    fontSize: boundedNumber(input.fontSize, fallback.fontSize, GAME_DIALOGUE_FONT_LIMIT.min, GAME_DIALOGUE_FONT_LIMIT.max),
    bold: typeof input.bold === 'boolean' ? input.bold : fallback.bold,
    fill: color(input.fill, fallback.fill),
    opacity: boundedNumber(input.opacity, fallback.opacity, 0, 100),
    foreground: color(input.foreground, fallback.foreground),
    x, y, width, height,
    horizontalAlign: input.horizontalAlign === 'center' || input.horizontalAlign === 'right' ? input.horizontalAlign : 'left',
    verticalAlign: input.verticalAlign === 'middle' || input.verticalAlign === 'bottom' ? input.verticalAlign : 'top',
  };
}
