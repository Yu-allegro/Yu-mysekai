import { describe, expect, it } from 'vitest';
import { formatStateTimeFull, formatStateTimeShort, resolveStateDate } from './timeFormat';

describe('timeFormat', () => {
  it('prefers updatedResources.now over legacy fake-Z updatedAt', () => {
    // 1796446378250 ms -> 2026-12-05T04:52:58.250Z -> 2026-12-05 12:52:58 in UTC+8
    const state = {
      updatedAt: '2026-12-05T12:52:58Z',
      updatedResources: {
        now: 1796446378250,
      },
    };
    const resolved = resolveStateDate(state);
    expect(resolved?.getTime()).toBe(1796446378250);
  });

  it('preserves valid UTC updatedAt when updatedResources.now is absent', () => {
    const nowMs = Date.parse('2026-12-07T12:40:00Z');
    const state = {
      updatedAt: '2026-12-07T11:40:00Z',
    };
    const resolved = resolveStateDate(state, nowMs);
    expect(resolved?.toISOString()).toBe('2026-12-07T11:40:00.000Z');
  });

  it('corrects legacy fake-Z updatedAt that appears >1h in the future by -8h', () => {
    // User local time 2026-12-07 20:40+08 = 2026-12-07T12:40:00Z
    // Server bug wrote 19:40+08 as "2026-12-07T19:40:00Z" (7h ahead of actual UTC now)
    const nowMs = Date.parse('2026-12-07T12:40:00Z');
    const state = {
      updatedAt: '2026-12-07T19:40:00Z',
    };
    const resolved = resolveStateDate(state, nowMs);
    expect(resolved?.toISOString()).toBe('2026-12-07T11:40:00.000Z');
  });

  it('returns fallback labels when state is null or empty', () => {
    expect(formatStateTimeShort(null)).toBe('未同步');
    expect(formatStateTimeFull(null)).toBe('');
    expect(formatStateTimeShort({})).toBe('未同步');
  });
});
