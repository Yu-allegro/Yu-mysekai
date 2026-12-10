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

export function buildMd3Tokens(
  seedHex: string,
  mode: 'light' | 'dark',
  isDefaultSeed = false,
): Record<string, string> {
  const [r, g, b] = hexToRgb(seedHex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const pLum = relativeLuminance(r, g, b);
  const sat = Math.max(42, Math.min(82, s));

  if (mode === 'dark') {
    const primaryL = pLum > 0.65 ? 74 : 70;
    const accentBg = hsl(h, Math.min(82, sat), pLum > 0.65 ? 74 : 68);
    const accentText = hsl(h, Math.min(82, sat), pLum > 0.65 ? 76 : 70);
    const airSilver = isDefaultSeed ? '#171513' : hsla(h, Math.min(52, sat), 22, 0.32);
    const airMint = isDefaultSeed ? '#0d1916' : hsla(h, Math.min(52, sat), 22, 0.38);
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
      '--md-surface': '#0b0c10',
      '--md-surface-dim': '#08090c',
      '--md-surface-container-lowest': 'rgba(25, 26, 31, 0.88)',
      '--md-surface-container-low': 'rgba(255, 255, 255, 0.055)',
      '--md-surface-container': 'rgba(255, 255, 255, 0.08)',
      '--md-surface-container-high': 'rgba(255, 255, 255, 0.11)',
      '--md-surface-container-highest': 'rgba(255, 255, 255, 0.14)',
      '--md-on-surface': '#f4f4f7',
      '--md-on-surface-variant': '#a0a0aa',
      '--md-outline': '#72727c',
      '--md-outline-variant': 'rgba(255, 255, 255, 0.08)',
      '--md-glass': 'rgba(28, 29, 35, 0.78)',
      '--md-glass-thick': 'rgba(24, 25, 31, 0.90)',
      '--md-glass-border': 'rgba(255, 255, 255, 0.16)',
      '--md-glass-selected': hsla(h, sat, 64, 0.2),
      '--md-ok': '#34c48b',
      '--md-ok-container': 'rgba(52, 196, 139, 0.14)',
      '--md-warn': '#e5a04c',
      '--md-warn-container': 'rgba(229, 160, 76, 0.15)',
      '--md-info': '#a0a0aa',
      '--md-info-container': 'rgba(255, 255, 255, 0.10)',
      '--md-danger': '#f06a3e',
      '--md-danger-container': 'rgba(240, 106, 62, 0.16)',

      /* Liquid Glass Design System Tokens (Dark) */
      '--lg-air': '#0b0c10',
      '--lg-air-ice': '#111822',
      '--lg-air-silver': airSilver,
      '--lg-air-mint': airMint,
      '--lg-surface': 'rgba(25, 26, 31, 0.88)',
      '--lg-surface-elevated': 'rgba(31, 32, 38, 0.95)',
      '--lg-tile': 'rgba(255, 255, 255, 0.055)',
      '--lg-tile-hover': 'rgba(255, 255, 255, 0.09)',
      '--lg-tile-strong': 'rgba(255, 255, 255, 0.13)',
      '--lg-ink': '#f4f4f7',
      '--lg-ink-solid': 'rgba(244, 244, 247, 0.92)',
      '--lg-on-ink': '#111114',
      '--lg-titanium': '#a0a0aa',
      '--lg-titanium-2': '#72727c',
      '--lg-hair': 'rgba(255, 255, 255, 0.08)',
      '--lg-jade': '#34c48b',
      '--lg-jade-wash': 'rgba(52, 196, 139, 0.14)',
      '--lg-amber': '#e5a04c',
      '--lg-amber-wash': 'rgba(229, 160, 76, 0.15)',
      '--lg-ember': '#f06a3e',
      '--lg-ember-wash': 'rgba(240, 106, 62, 0.16)',
      '--lg-lens': 'rgba(255, 255, 255, 0.13)',
      '--lg-accent': accentBg,
      '--lg-on-accent': '#111114',
      '--lg-accent-text': accentText,
      '--lg-accent-soft': hsla(h, sat, 64, 0.2),
      '--lg-accent-ring': hsla(h, sat, 68, 0.36),
    };
  }

  // Light mode: keep bright pastel seeds vivid with dark ink text, and deep seeds with white text
  const isWarmLight = (h >= 38 && h <= 82) || (h >= 150 && h <= 190 && s > 60);
  const primaryL = isWarmLight ? 36 : 42;
  const isBrightSeed = pLum > 0.42;
  const accentBg = isBrightSeed
    ? hsl(h, Math.min(88, Math.max(58, s)), Math.min(74, Math.max(58, l)))
    : hsl(h, Math.min(82, sat + 4), isWarmLight ? 38 : 44);
  const onAccent = isBrightSeed ? '#111114' : '#ffffff';
  const accentText = hsl(h, Math.min(82, sat + 6), isWarmLight ? 34 : 40);
  const accentSoft = hsla(h, Math.min(78, Math.max(45, sat)), 50, 0.14);
  const accentRing = hsla(h, Math.min(78, Math.max(45, sat)), 45, 0.32);
  const airSilver = isDefaultSeed
    ? '#f1eeea'
    : hsla(h, Math.min(68, Math.max(36, s)), 84, 0.42);
  const airMint = isDefaultSeed
    ? '#dceee6'
    : hsla(h, Math.min(65, Math.max(34, s)), 87, 0.48);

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
    '--md-surface': '#f3f4f6',
    '--md-surface-dim': '#e5e7eb',
    '--md-surface-container-lowest': 'rgba(255, 255, 255, 0.90)',
    '--md-surface-container-low': '#f4f4f6',
    '--md-surface-container': '#ebebf0',
    '--md-surface-container-high': '#e4e4ea',
    '--md-surface-container-highest': '#dcdce2',
    '--md-on-surface': '#111114',
    '--md-on-surface-variant': '#63636a',
    '--md-outline': '#9c9ca3',
    '--md-outline-variant': 'rgba(17, 17, 20, 0.07)',
    '--md-glass': 'rgba(255, 255, 255, 0.78)',
    '--md-glass-thick': 'rgba(255, 255, 255, 0.90)',
    '--md-glass-border': 'rgba(255, 255, 255, 0.88)',
    '--md-glass-selected': accentSoft,
    '--md-ok': '#1a9e6f',
    '--md-ok-container': 'rgba(26, 158, 111, 0.11)',
    '--md-warn': '#a86018',
    '--md-warn-container': 'rgba(168, 96, 24, 0.11)',
    '--md-info': '#63636a',
    '--md-info-container': '#e4e4ea',
    '--md-danger': '#d9480f',
    '--md-danger-container': 'rgba(217, 72, 15, 0.11)',

    /* Liquid Glass Design System Tokens (Light) */
    '--lg-air': '#f3f4f6',
    '--lg-air-ice': '#e4ecf4',
    '--lg-air-silver': airSilver,
    '--lg-air-mint': airMint,
    '--lg-surface': 'rgba(255, 255, 255, 0.90)',
    '--lg-surface-elevated': 'rgba(255, 255, 255, 0.96)',
    '--lg-tile': '#f4f4f6',
    '--lg-tile-hover': '#ebebf0',
    '--lg-tile-strong': '#e4e4ea',
    '--lg-ink': '#111114',
    '--lg-ink-solid': 'rgba(17, 17, 20, 0.90)',
    '--lg-on-ink': '#ffffff',
    '--lg-titanium': '#63636a',
    '--lg-titanium-2': '#9c9ca3',
    '--lg-hair': 'rgba(17, 17, 20, 0.07)',
    '--lg-jade': '#1a9e6f',
    '--lg-jade-wash': 'rgba(26, 158, 111, 0.11)',
    '--lg-amber': '#a86018',
    '--lg-amber-wash': 'rgba(168, 96, 24, 0.11)',
    '--lg-ember': '#d9480f',
    '--lg-ember-wash': 'rgba(217, 72, 15, 0.11)',
    '--lg-lens': 'rgba(17, 17, 20, 0.075)',
    '--lg-accent': accentBg,
    '--lg-on-accent': onAccent,
    '--lg-accent-text': accentText,
    '--lg-accent-soft': accentSoft,
    '--lg-accent-ring': accentRing,
  };
}

export function applyMd3Theme(seedHex: string, seedId: string, mode: ThemeMode): 'light' | 'dark' {
  const effective = resolveEffectiveMode(mode);
  if (typeof document === 'undefined') return effective;
  const root = document.documentElement;
  root.setAttribute('data-theme', effective);
  root.classList.toggle('dark', effective === 'dark');
  root.setAttribute('data-seed', seedId);
  const tokens = buildMd3Tokens(seedHex, effective, seedId === 'mysekai_mint');
  for (const [k, v] of Object.entries(tokens)) {
    root.style.setProperty(k, v);
  }
  return effective;
}
