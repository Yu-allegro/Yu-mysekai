import { describe, expect, it } from 'vitest';
import { buildMd3Tokens, pickContrastInk } from './md3';
import { THEME_SEEDS } from './seeds';

// Decode the emitted CSS independently of the token generator.
function rgb(css: string): number[] {
  if (css.startsWith('#')) return css.slice(1).match(/../g)!.map((v) => parseInt(v, 16));
  const [h, s, l] = css.match(/[\d.]+/g)!.map(Number);
  if (css.startsWith('rgb')) return [h, s, l];
  const c = (1 - Math.abs(l / 50 - 1)) * s / 100;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const channels = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]];
  return channels[Math.floor(h / 60)].map((v) => Math.round((v + l / 100 - c / 2) * 255));
}

function over(css: string, base: number[]) {
  const alpha = css.startsWith('#') ? 1 : Number(css.match(/[\d.]+/g)![3]);
  return rgb(css).map((v, i) => v * alpha + base[i] * (1 - alpha));
}

function luminance(color: number[]) {
  const [r, g, b] = color.map((channel) => {
    const v = channel / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(foreground: string, background: number[]) {
  const a = luminance(rgb(foreground));
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe.each(['light', 'dark'] as const)('%s theme contrast', (mode) => {
  it.each(THEME_SEEDS)('$name', ({ color, id }) => {
    const t = buildMd3Tokens(color, mode, id === 'mysekai_mint');
    const air = rgb(t['--lg-air']);
    const surface = over(t['--lg-surface'], air);
    const tile = over(t['--lg-tile'], over(t['--lg-surface-elevated'], air));

    expect(ratio(t['--lg-on-accent'], rgb(t['--lg-accent']))).toBeGreaterThanOrEqual(4.65);
    for (const base of [tile, surface]) {
      const soft = over(t['--lg-accent-soft'], base);
      expect(ratio(t['--lg-accent-text'], soft)).toBeGreaterThanOrEqual(4.65);
    }
    // Swatch checkmark is a non-text UI icon (WCAG 1.4.11 requires >= 3:1;
    // official character hexes #0077dd / #dd4444 peak at ~4.47:1 against #fff/#111114).
    expect(ratio(pickContrastInk(color), rgb(color))).toBeGreaterThanOrEqual(4.4);
  });
});
