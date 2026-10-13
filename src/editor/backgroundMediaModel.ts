export type BackgroundMediaKind = 'image' | 'video';
export interface BackgroundMediaRef {
  id: string;
  kind: BackgroundMediaKind;
  name: string;
}

export function normalizeBackgroundMedia(raw: unknown): BackgroundMediaRef | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || !/^media-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.id) ||
      (value.kind !== 'image' && value.kind !== 'video')) return null;
  return { id: value.id, kind: value.kind, name: typeof value.name === 'string' ? value.name.slice(0, 180) : '本地素材' };
}
