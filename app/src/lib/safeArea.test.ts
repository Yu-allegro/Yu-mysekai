import { describe, expect, it } from 'vitest';
import { computeAndroidFallbackInsets } from './safeArea';

describe('safeArea', () => {
  it('uses portrait fallback insets when Android env() reports zero', () => {
    expect(computeAndroidFallbackInsets(0, 0, false)).toEqual({ top: 44, bottom: 16 });
  });

  it('uses landscape fallback insets when Android env() reports zero', () => {
    expect(computeAndroidFallbackInsets(0, 0, true)).toEqual({ top: 24, bottom: 12 });
  });

  it('disables fallback when native env() already reports non-zero insets', () => {
    expect(computeAndroidFallbackInsets(36, 20, false)).toEqual({ top: 0, bottom: 0 });
    expect(computeAndroidFallbackInsets(36, 0, false)).toEqual({ top: 0, bottom: 16 });
    expect(computeAndroidFallbackInsets(0, 20, false)).toEqual({ top: 44, bottom: 0 });
  });
});
