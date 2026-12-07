import type { MySekaiState } from '../types/mysekai';

const EIGHT_HOURS_MS = 8 * 3600 * 1000;
const ONE_HOUR_MS = 3600 * 1000;
const NINE_HOURS_MS = 9 * 3600 * 1000;

export function resolveStateDate(
  state: MySekaiState | null | undefined,
  nowMs = Date.now(),
): Date | null {
  const gameNow = state?.updatedResources?.now;
  if (typeof gameNow === 'number' && Number.isFinite(gameNow) && gameNow > 1_000_000_000_000) {
    const d = new Date(gameNow);
    if (!Number.isNaN(d.getTime())) return d;
  }

  const raw = state?.updatedAt;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;

  const diff = d.getTime() - nowMs;
  if (raw.endsWith('Z') && diff > ONE_HOUR_MS && diff < NINE_HOURS_MS) {
    return new Date(d.getTime() - EIGHT_HOURS_MS);
  }
  return d;
}

export function formatStateTimeShort(
  state: MySekaiState | null | undefined,
  nowMs = Date.now(),
): string {
  const d = resolveStateDate(state, nowMs);
  if (!d) {
    return state?.updatedAt ? state.updatedAt.slice(0, 16) : '未同步';
  }
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function formatStateTimeFull(
  state: MySekaiState | null | undefined,
  nowMs = Date.now(),
): string {
  const d = resolveStateDate(state, nowMs);
  if (!d) {
    return state?.updatedAt || '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}
