import { describe, expect, it } from 'vitest';
import {
  formatBeijingTime,
  formatStateTimeFull,
  formatStateTimeShort,
  resolveStateDate,
  toBeijingIsoString,
} from './timeFormat';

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

  it('formats UTC and +08:00 timestamps strictly in Beijing Time', () => {
    expect(formatBeijingTime('2026-12-14T05:49:42.750Z')).toBe('2026-12-14 13:49:42');
    expect(formatBeijingTime('2026-12-14T14:15:00+08:00')).toBe('2026-12-14 14:15:00');
    expect(formatBeijingTime('')).toBe('');
    expect(toBeijingIsoString(new Date('2026-12-14T05:49:42.750Z'))).toBe(
      '2026-12-14T13:49:42+08:00',
    );
    const state = { updatedAt: '2026-12-14T05:49:42.750Z' };
    const nowMs = Date.parse('2026-12-14T06:00:00Z');
    expect(formatStateTimeFull(state, nowMs)).toBe('2026-12-14 13:49:42');
    expect(formatStateTimeShort(state, nowMs)).toBe('12-14 13:49');
  });

  it('survives non-string updatedAt and corrupted primitive state values', () => {
    for (const bad of [
      { updatedAt: 1700000000000 },
      { updatedAt: {} },
      { updatedAt: [] },
      { updatedResources: 'bad', updatedAt: 42 },
      'corrupt',
      123,
      [],
    ]) {
      expect(() => resolveStateDate(bad as never)).not.toThrow();
      expect(formatStateTimeShort(bad as never)).toBe('未同步');
      expect(formatStateTimeFull(bad as never)).toBe('');
    }
  });
});
