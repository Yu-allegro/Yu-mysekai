export type ThemeMode = 'light' | 'dark' | 'system';

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: Math.round(h * 60), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linear = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function hsl(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s));
  const lig = Math.max(0, Math.min(100, l));
  return `hsl(${hue} ${sat}% ${lig}%)`;
}

function hsla(h: number, s: number, l: number, a: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s));
  const lig = Math.max(0, Math.min(100, l));
  return `hsla(${hue}, ${sat}%, ${lig}%, ${a})`;
}

export function resolveEffectiveMode(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function buildMd3Tokens(seedHex: string, mode: 'light' | 'dark'): Record<string, string> {
  const [r, g, b] = hexToRgb(seedHex);
  const { h, s } = rgbToHsl(r, g, b);
  const sat = Math.max(42, Math.min(82, s));
  const neuSat = Math.min(18, Math.max(8, Math.round(s * 0.22)));

  if (mode === 'dark') {
    const pLum = relativeLuminance(r, g, b);
    const primaryL = pLum > 0.65 ? 74 : 70;
    return {
      '--md-primary': hsl(h, sat, primaryL),
      '--md-on-primary': hsl(h, sat, 14),
      '--md-primary-container': hsl(h, Math.min(60, sat), 24),
      '--md-on-primary-container': hsl(h, sat, 90),
      '--md-secondary': hsl(h, Math.round(sat * 0.48), 72),
      '--md-secondary-container': hsl(h, Math.round(sat * 0.4), 24),
      '--md-on-secondary-container': hsl(h, Math.round(sat * 0.5), 90),
      '--md-tertiary': hsl(h + 34, Math.round(sat * 0.56), 74),
      '--md-tertiary-container': hsl(h + 34, Math.round(sat * 0.45), 25),
      '--md-surface': hsl(h, neuSat, 8),
      '--md-surface-dim': hsl(h, neuSat, 6),
      '--md-surface-container-lowest': hsl(h, neuSat, 5),
      '--md-surface-container-low': hsl(h, neuSat, 11),
      '--md-surface-container': hsl(h, neuSat, 14),
      '--md-surface-container-high': hsl(h, neuSat, 18),
      '--md-surface-container-highest': hsl(h, neuSat, 22),
      '--md-on-surface': hsl(h, 12, 92),
      '--md-on-surface-variant': hsl(h, 10, 72),
      '--md-outline': hsl(h, 10, 52),
      '--md-outline-variant': hsla(h, 14, 76, 0.14),
      '--md-glass': hsla(h, neuSat, 13, 0.78),
      '--md-glass-thick': hsla(h, neuSat, 14, 0.9),
      '--md-glass-border': hsla(h, 16, 84, 0.14),
      '--md-glass-selected': hsla(h, sat, 66, 0.22),
      '--md-ok': '#5fe0b7',
      '--md-ok-container': 'rgba(43, 182, 138, 0.2)',
      '--md-warn': '#f5b864',
      '--md-warn-container': 'rgba(229, 155, 56, 0.2)',
      '--md-info': '#74c8f4',
      '--md-info-container': 'rgba(72, 168, 224, 0.2)',
      '--md-danger': '#f27c8d',
      '--md-danger-container': 'rgba(226, 86, 110, 0.22)',
    };
  }

  // Light mode: ensure strong WCAG AA contrast on light surfaces for pastel seeds (e.g., yellow/pink)
  const isWarmLight = (h >= 38 && h <= 82) || (h >= 150 && h <= 190 && s > 60);
  const primaryL = isWarmLight ? 36 : 42;
  return {
    '--md-primary': hsl(h, Math.min(82, sat + 4), primaryL),
    '--md-on-primary': '#ffffff',
    '--md-primary-container': hsl(h, Math.min(85, sat + 6), 90),
    '--md-on-primary-container': hsl(h, sat, 18),
    '--md-secondary': hsl(h, Math.round(sat * 0.45), 38),
    '--md-secondary-container': hsl(h, Math.round(sat * 0.45), 90),
    '--md-on-secondary-container': hsl(h, Math.round(sat * 0.5), 18),
    '--md-tertiary': hsl(h + 34, Math.round(sat * 0.55), 40),
    '--md-tertiary-container': hsl(h + 34, Math.round(sat * 0.65), 90),
    '--md-surface': hsl(h, Math.min(26, neuSat + 6), 97),
    '--md-surface-dim': hsl(h, neuSat, 89),
    '--md-surface-container-lowest': '#ffffff',
    '--md-surface-container-low': hsl(h, neuSat + 2, 95),
    '--md-surface-container': hsl(h, neuSat, 92),
    '--md-surface-container-high': hsl(h, neuSat, 89),
    '--md-surface-container-highest': hsl(h, neuSat, 86),
    '--md-on-surface': hsl(h, 18, 12),
    '--md-on-surface-variant': hsl(h, 12, 30),
    '--md-outline': hsl(h, 10, 50),
    '--md-outline-variant': hsla(h, 18, 34, 0.14),
    '--md-glass': hsla(h, 25, 99, 0.8),
    '--md-glass-thick': hsla(h, 25, 99, 0.92),
    '--md-glass-border': hsla(h, 25, 100, 0.72),
    '--md-glass-selected': hsla(h, sat, primaryL, 0.14),
    '--md-ok': '#167d5c',
    '--md-ok-container': '#d3f5e7',
    '--md-warn': '#a85a12',
    '--md-warn-container': '#ffebd4',
    '--md-info': '#1b6999',
    '--md-info-container': '#d8eeff',
    '--md-danger': '#be374f',
    '--md-danger-container': '#ffe2e7',
  };
}

export function applyMd3Theme(seedHex: string, seedId: string, mode: ThemeMode): 'light' | 'dark' {
  const effective = resolveEffectiveMode(mode);
  if (typeof document === 'undefined') return effective;
  const root = document.documentElement;
  root.setAttribute('data-theme', effective);
  root.setAttribute('data-seed', seedId);
  const tokens = buildMd3Tokens(seedHex, effective);
  for (const [k, v] of Object.entries(tokens)) {
    root.style.setProperty(k, v);
  }
  return effective;
}
