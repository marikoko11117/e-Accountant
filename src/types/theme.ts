export type ThemePreset =
  | 'neomorph-porcelain'
  | 'neomorph-dark'
  | 'neomorph-amber'
  | 'neomorph-blue'
  | 'neomorph-cream';

export type SurfaceStyle = 'neomorphic' | 'glassmorphic' | 'soft-glow';

export type ShadowDepth = 'soft' | 'medium' | 'deep';

export interface AppearanceConfig {
  preset: ThemePreset;
  surfaceStyle: SurfaceStyle;
  accentColor: string; // e.g. '#f7931e' (Default: Tangerine Amber)
  accentHue: number; // 0 - 360
  textColor?: string | null; // null = Theme Default (Auto)
  shadowDepth: ShadowDepth;
  glassBlur: number; // in px
  enableBackgroundRibbons: boolean;
  backgroundEffectsEnabled: boolean;
  themeMode: 'light' | 'dark' | 'system';
}

export interface PresetColorOption {
  id: ThemePreset;
  name: string;
  description: string;
  backgroundHex: string;
  surfaceHex: string;
  defaultAccent: string;
  solidPreview: string;
}

export const MAIN_THEME_PRESETS: PresetColorOption[] = [
  {
    id: 'neomorph-porcelain',
    name: 'Porcelain Light',
    description:
      'Crisp porcelain-white matte surface with soft sculpted elevation and luminous tangerine-amber controls.',
    backgroundHex: '#f4f6fa',
    surfaceHex: '#f7f8fc',
    defaultAccent: '#f7931e',
    solidPreview: '#f7f8fc',
  },
  {
    id: 'neomorph-dark',
    name: 'Midnight Indigo',
    description:
      'Deep aubergine-indigo matte canvas with sculpted dark-violet elevation and warm tangerine-amber highlights.',
    backgroundHex: '#170933',
    surfaceHex: '#1e0d42',
    defaultAccent: '#f7931e',
    solidPreview: '#1e0d42',
  },
  {
    id: 'neomorph-amber',
    name: 'Tangerine Amber',
    description:
      'Warm monochrome amber neomorphic surface with crisp tactile relief and high-contrast midnight typography.',
    backgroundHex: '#f58c13',
    surfaceHex: '#f7941d',
    defaultAccent: '#f7931e',
    solidPreview: '#f7941d',
  },
];

export interface AccentPresetSwatch {
  name: string;
  hex: string;
  hue: number;
}

export const ACCENT_PRESETS: AccentPresetSwatch[] = [
  { name: 'Tangerine Amber', hex: '#f7931e', hue: 32 },
  { name: 'Midnight Indigo', hex: '#43258c', hue: 258 },
  { name: 'Burnt Copper', hex: '#d97706', hue: 38 },
  { name: 'Cobalt Blue', hex: '#2563eb', hue: 221 },
  { name: 'Royal Violet', hex: '#6d28d9', hue: 263 },
  { name: 'Emerald', hex: '#059669', hue: 160 },
  { name: 'Crimson Rose', hex: '#e11d48', hue: 347 },
];

export interface TextColorPresetSwatch {
  name: string;
  hex: string;
}

export const TEXT_COLOR_PRESETS: TextColorPresetSwatch[] = [
  { name: 'Slate Ink', hex: '#1b2235' },
  { name: 'Pure Black', hex: '#0f172a' },
  { name: 'Midnight Navy', hex: '#1e3a8a' },
  { name: 'Forest Ink', hex: '#14532d' },
  { name: 'Warm Espresso', hex: '#451a03' },
  { name: 'Crisp Ivory', hex: '#f8fafc' },
  { name: 'Soft Lavender', hex: '#e9d5ff' },
  { name: 'Warm Cream', hex: '#fef3c7' },
];

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  preset: 'neomorph-porcelain',
  surfaceStyle: 'neomorphic',
  accentColor: '#f7931e',
  accentHue: 32,
  textColor: null,
  shadowDepth: 'medium',
  glassBlur: 0,
  enableBackgroundRibbons: false,
  backgroundEffectsEnabled: true,
  themeMode: 'light',
};
