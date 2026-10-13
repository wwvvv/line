export const PLAYER_STORAGE = 'line.player.mechanical-girl.v1';
export const FIRST_NARRATION = '无人关心的插曲。\n正如同，如今的人生。';
export interface ReadingPreferences { typewriter: boolean; speed: number }
export interface PlayerSave { point: 'opening-narration'; savedAt: number }
export interface PlayerProgress { version: 1; preferences: ReadingPreferences; slots: (PlayerSave | null)[] }
export function readPlayerProgress(): PlayerProgress {
  const result: PlayerProgress = { version: 1, preferences: { typewriter: true, speed: 103 }, slots: Array(32).fill(null) };
  try {
    const raw = localStorage.getItem(PLAYER_STORAGE);
    if (!raw || raw.length > 20000) return result;
    const data = JSON.parse(raw);
    if (data?.version !== 1) return result;
    const prefs = data.preferences;
    if (typeof prefs?.typewriter === 'boolean') result.preferences.typewriter = prefs.typewriter;
    if (Number.isFinite(prefs?.speed)) result.preferences.speed = Math.min(120, Math.max(1, Math.round(prefs.speed)));
    if (Array.isArray(data.slots)) result.slots = result.slots.map((_, index) => {
      const slot = data.slots[index];
      return slot?.point === 'opening-narration' && Number.isFinite(slot.savedAt) && slot.savedAt > 0 && slot.savedAt <= 8640000000000000
        ? { point: 'opening-narration', savedAt: slot.savedAt } : null;
    });
  } catch { /* Invalid or unavailable browser storage starts with empty local slots. */ }
  return result;
}
export function writePlayerProgress(progress: PlayerProgress): boolean {
  try { localStorage.setItem(PLAYER_STORAGE, JSON.stringify(progress)); return true; }
  catch { return false; }
}
