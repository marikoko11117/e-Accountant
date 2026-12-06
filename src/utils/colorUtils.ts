import { AppearanceConfig } from '../types/theme';

export interface HSLColor {
  h: number;
  s: number;
  l: number;
}

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Convert Hex string (#rrggbb or #rgb) to RGB
 */
export function hexToRgb(hex: string): RGBColor {
  let cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return {
    r: parseInt(cleanHex.substring(0, 2), 16) || 0,
    g: parseInt(cleanHex.substring(2, 4), 16) || 0,
    b: parseInt(cleanHex.substring(4, 6), 16) || 0,
  };
}

/**
 * Normalize #rgb or #rrggbb hex string to lowercase #rrggbb, or return null if invalid.
 */
export function normalizeHexColor(hex?: string | null): string | null {
  if (!hex || typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

/**
 * Compute WCAG relative luminance (0 to 1) for a hex color.
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Compute WCAG 2.1 contrast ratio between two hex colors (1 to 21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Mix two hex colors linearly by weight (0 = all hexA, 1 = all hexB).
 */
export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  const r = Math.round(a.r * (1 - t) + b.r * t);
  const g = Math.round(a.g * (1 - t) + b.g * t);
  const bl = Math.round(a.b * (1 - t) + b.b * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

/**
 * Derive a muted secondary text color that harmonizes with primary text and surface background.
 */
export function deriveSecondaryTextColor(primaryHex: string, surfaceHex: string): string {
  return mixHexColors(primaryHex, surfaceHex, 0.34);
}

/**
 * Return the active surface hex for a given appearance configuration.
 */
export function getThemeSurfaceHex(config: AppearanceConfig): string {
  if (config.preset === 'neomorph-amber') return '#f7941d';
  if (config.preset === 'neomorph-dark' || config.themeMode === 'dark') return '#1e0d42';
  return '#f7f8fc';
}

/**
 * Return the effective primary text color (custom override or preset default).
 */
export function getEffectiveTextColor(config: AppearanceConfig): string {
  const custom = normalizeHexColor(config.textColor);
  if (custom) return custom;
  if (config.preset === 'neomorph-amber') return '#170933';
  if (config.preset === 'neomorph-dark' || config.themeMode === 'dark') return '#f7f5ff';
  return '#1b2235';
}

/**
 * Return high-contrast ink (#170933 or #ffffff) for solid accent surfaces (WCAG AA+)
 */
export function getContrastInk(hex: string): '#170933' | '#ffffff' {
  return getRelativeLuminance(hex) > 0.30 ? '#170933' : '#ffffff';
}

/**
 * Convert Hex string (#rrggbb or #rgb) to HSL
 */
export function hexToHsl(hex: string): HSLColor {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

/**
 * Convert HSL (0-360, 0-100, 0-100) to Hex string (#rrggbb)
 */
export function hslToHex(h: number, s: number, l: number): string {
  const hNorm = (((h % 360) + 360) % 360) / 360;
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;

  if (sNorm === 0) {
    const val = Math.round(lNorm * 255);
    const hexVal = val.toString(16).padStart(2, '0');
    return `#${hexVal}${hexVal}${hexVal}`;
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tNorm = t;
    if (tNorm < 0) tNorm += 1;
    if (tNorm > 1) tNorm -= 1;
    if (tNorm < 1 / 6) return p + (q - p) * 6 * tNorm;
    if (tNorm < 1 / 2) return q;
    if (tNorm < 2 / 3) return p + (q - p) * (2 / 3 - tNorm) * 6;
    return p;
  };

  const q = lNorm < 0.5 ? lNorm * (1 + sNorm) : lNorm + sNorm - lNorm * sNorm;
  const p = 2 * lNorm - q;

  const r = Math.round(hue2rgb(p, q, hNorm + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, hNorm) * 255);
  const b = Math.round(hue2rgb(p, q, hNorm - 1 / 3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generate Tailwind-compatible color shades (50 to 950) based on base hex.
 * Ensures shade 600 remains WCAG AA readable on light porcelain surfaces and with white text,
 * while shade 500 preserves bright luminous hues (e.g. #f7931e Tangerine Amber).
 */
export function generateBrandPalette(baseHex: string): Record<string, string> {
  const { h, s, l } = hexToHsl(baseHex);
  const safeSaturation = Math.max(48, s);
  const isBrightAccent = l > 48;

  return {
    50: hslToHex(h, Math.min(95, safeSaturation * 0.9), 97),
    100: hslToHex(h, Math.min(95, safeSaturation * 0.92), 92),
    200: hslToHex(h, Math.min(95, safeSaturation * 0.95), 82),
    300: hslToHex(h, safeSaturation, 70),
    400: hslToHex(h, Math.min(100, safeSaturation), 61),
    500: isBrightAccent ? baseHex : hslToHex(h, safeSaturation, 54),
    600: isBrightAccent
      ? hslToHex(h, Math.min(100, safeSaturation * 1.04), 37)
      : baseHex,
    700: hslToHex(h, Math.min(100, safeSaturation * 1.05), 31),
    800: hslToHex(h, Math.min(100, safeSaturation * 1.08), 24),
    900: hslToHex(h, Math.min(100, safeSaturation * 1.1), 18),
    950: hslToHex(h, Math.min(100, safeSaturation * 1.15), 12),
  };
}

/**
 * Apply pure matte neomorphic appearance variables to the DOM (Strictly NO Gradients)
 */
export function applyAppearanceToDOM(config: AppearanceConfig): void {
  const root = document.documentElement;

  // 1. Compute and apply Brand Accent shades + contrast ink
  const palette = generateBrandPalette(config.accentColor);
  Object.entries(palette).forEach(([shade, hex]) => {
    root.style.setProperty(`--brand-${shade}`, hex);
  });
  root.style.setProperty('--brand-primary', config.accentColor);
  const rgb = hexToRgb(config.accentColor);
  root.style.setProperty('--brand-primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  root.style.setProperty('--brand-on-primary', getContrastInk(config.accentColor));

  const { h } = hexToHsl(config.accentColor);
  root.style.setProperty('--brand-hue', `${config.accentHue || h}`);

  // 2. Base Theme Presets (Porcelain Light, Midnight Indigo Dark, Tangerine Amber)
  const isAmberTheme = config.preset === 'neomorph-amber';
  const isDarkTheme =
    !isAmberTheme && (config.preset === 'neomorph-dark' || config.themeMode === 'dark');

  root.classList.remove(
    'dark',
    'theme-neomorph-porcelain',
    'theme-neomorph-dark',
    'theme-neomorph-amber',
    'theme-neomorph-blue',
    'theme-neomorph-cream'
  );

  const depthMultipliers = { soft: 0.7, medium: 1, deep: 1.25 }[config.shadowDepth];

  if (isDarkTheme) {
    root.classList.add('dark', 'theme-neomorph-dark');

    root.style.setProperty('--neo-bg', '#170933');
    root.style.setProperty('--neo-surface', '#1e0d42');
    root.style.setProperty('--neo-surface-subtle', '#13062b');
    root.style.setProperty('--neo-text-primary', '#f7f5ff');
    root.style.setProperty('--neo-text-secondary', '#a99bc9');

    const dBlur = Math.round(16 * depthMultipliers);
    const dOffset = Math.round(6 * depthMultipliers);

    root.style.setProperty(
      '--neo-shadow-extruded',
      `${dOffset}px ${dOffset}px ${dBlur}px rgba(6, 1, 16, 0.74), -${Math.max(2, dOffset - 2)}px -${Math.max(2, dOffset - 2)}px ${Math.max(8, dBlur - 4)}px rgba(102, 68, 174, 0.16)`
    );
    root.style.setProperty(
      '--neo-shadow-inset',
      `inset ${Math.max(2, dOffset - 3)}px ${Math.max(2, dOffset - 3)}px ${Math.max(5, dBlur - 7)}px rgba(5, 1, 14, 0.78), inset -${Math.max(2, dOffset - 3)}px -${Math.max(2, dOffset - 3)}px ${Math.max(4, dBlur - 8)}px rgba(102, 68, 174, 0.14)`
    );
    root.style.setProperty('--neo-border', '1px solid rgba(178, 158, 232, 0.10)');
  } else if (isAmberTheme) {
    root.classList.add('theme-neomorph-amber');

    root.style.setProperty('--neo-bg', '#f58c13');
    root.style.setProperty('--neo-surface', '#f7941d');
    root.style.setProperty('--neo-surface-subtle', '#df7b08');
    root.style.setProperty('--neo-text-primary', '#170933');
    root.style.setProperty('--neo-text-secondary', '#4a2300');

    const aBlur = Math.round(14 * depthMultipliers);
    const aOffset = Math.round(5 * depthMultipliers);

    root.style.setProperty(
      '--neo-shadow-extruded',
      `${aOffset}px ${aOffset}px ${aBlur}px rgba(168, 82, 0, 0.42), -${aOffset}px -${aOffset}px ${aBlur}px rgba(255, 190, 96, 0.56)`
    );
    root.style.setProperty(
      '--neo-shadow-inset',
      `inset ${Math.max(2, aOffset - 2)}px ${Math.max(2, aOffset - 2)}px ${Math.max(5, aBlur - 6)}px rgba(168, 82, 0, 0.44), inset -${Math.max(2, aOffset - 2)}px -${Math.max(2, aOffset - 2)}px ${Math.max(5, aBlur - 6)}px rgba(255, 190, 96, 0.46)`
    );
    root.style.setProperty('--neo-border', '1px solid rgba(255, 204, 132, 0.46)');
  } else {
    // Default: Porcelain Light (Center card in reference design)
    root.classList.add('theme-neomorph-porcelain');

    root.style.setProperty('--neo-bg', '#f4f6fa');
    root.style.setProperty('--neo-surface', '#f7f8fc');
    root.style.setProperty('--neo-surface-subtle', '#ebeff6');
    root.style.setProperty('--neo-text-primary', '#1b2235');
    root.style.setProperty('--neo-text-secondary', '#68738f');

    const pBlur = Math.round(14 * depthMultipliers);
    const pOffset = Math.round(6 * depthMultipliers);

    root.style.setProperty(
      '--neo-shadow-extruded',
      `${pOffset}px ${pOffset}px ${pBlur}px rgba(174, 184, 204, 0.36), -${pOffset}px -${pOffset}px ${pBlur}px rgba(255, 255, 255, 0.96)`
    );
    root.style.setProperty(
      '--neo-shadow-inset',
      `inset ${Math.max(2, pOffset - 3)}px ${Math.max(2, pOffset - 3)}px ${Math.max(5, pBlur - 6)}px rgba(174, 184, 204, 0.35), inset -${Math.max(2, pOffset - 3)}px -${Math.max(2, pOffset - 3)}px ${Math.max(5, pBlur - 6)}px rgba(255, 255, 255, 0.95)`
    );
    root.style.setProperty('--neo-border', '1px solid rgba(255, 255, 255, 0.92)');
  }

  // 3. Flat Matte Neomorphic Surface Behavior
  root.classList.remove('surface-neomorphic', 'surface-glassmorphic', 'surface-soft-glow');
  root.classList.add('surface-neomorphic');

  root.style.setProperty('--glass-blur', '0px');
  root.style.setProperty(
    '--glass-bg',
    isDarkTheme ? '#1e0d42' : isAmberTheme ? '#f7941d' : '#f7f8fc'
  );
  root.style.setProperty(
    '--glass-border',
    isDarkTheme ? 'rgba(178, 158, 232, 0.1)' : 'transparent'
  );

  // 4. Optional User Text Colour Override
  const customTextColor = normalizeHexColor(config.textColor);
  if (customTextColor) {
    const surfaceHex = getThemeSurfaceHex(config);
    root.classList.add('has-custom-text-color');
    root.style.setProperty('--neo-text-primary', customTextColor);
    root.style.setProperty(
      '--neo-text-secondary',
      deriveSecondaryTextColor(customTextColor, surfaceHex)
    );
  } else {
    root.classList.remove('has-custom-text-color');
  }
}
