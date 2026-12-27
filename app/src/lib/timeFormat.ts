import type { MySekaiState } from '../types/mysekai';

const EIGHT_HOURS_MS = 8 * 3600 * 1000;
const ONE_HOUR_MS = 3600 * 1000;
const NINE_HOURS_MS = 9 * 3600 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getBeijingParts(d: Date) {
  const bjt = new Date(d.getTime() + EIGHT_HOURS_MS);
  return {
    yyyy: bjt.getUTCFullYear(),
    mm: pad2(bjt.getUTCMonth() + 1),
    dd: pad2(bjt.getUTCDate()),
    hh: pad2(bjt.getUTCHours()),
    mi: pad2(bjt.getUTCMinutes()),
    ss: pad2(bjt.getUTCSeconds()),
  };
}

export function toBeijingIsoString(d: Date = new Date()): string {
  const p = getBeijingParts(d);
  return `${p.yyyy}-${p.mm}-${p.dd}T${p.hh}:${p.mi}:${p.ss}+08:00`;
}

export function formatBeijingTime(raw: string | number | Date | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const d = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  const p = getBeijingParts(d);
  return `${p.yyyy}-${p.mm}-${p.dd} ${p.hh}:${p.mi}:${p.ss}`;
}

export function resolveStateDate(
  state: MySekaiState | null | undefined,
  nowMs = Date.now(),
): Date | null {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const ur = state.updatedResources;
  const gameNow = ur && typeof ur === 'object' && !Array.isArray(ur) ? ur.now : undefined;
  if (typeof gameNow === 'number' && Number.isFinite(gameNow) && gameNow > 1_000_000_000_000) {
    const d = new Date(gameNow);
    if (!Number.isNaN(d.getTime())) return d;
  }

  const raw = state.updatedAt;
  if (typeof raw !== 'string' || !raw) return null;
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
    return state && typeof state === 'object' && !Array.isArray(state) && typeof state.updatedAt === 'string' && state.updatedAt
      ? state.updatedAt.slice(0, 16)
      : '未同步';
  }
  const p = getBeijingParts(d);
  return `${p.mm}-${p.dd} ${p.hh}:${p.mi}`;
}

export function formatStateTimeFull(
  state: MySekaiState | null | undefined,
  nowMs = Date.now(),
): string {
  const d = resolveStateDate(state, nowMs);
  if (!d) {
    return state && typeof state === 'object' && !Array.isArray(state) && typeof state.updatedAt === 'string'
      ? state.updatedAt
      : '';
  }
  const p = getBeijingParts(d);
  return `${p.yyyy}-${p.mm}-${p.dd} ${p.hh}:${p.mi}:${p.ss}`;
}
