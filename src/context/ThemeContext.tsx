import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { ThemeMode } from '../types/user';
import {
  AppearanceConfig,
  ThemePreset,
  SurfaceStyle,
  ShadowDepth,
  DEFAULT_APPEARANCE_CONFIG,
} from '../types/theme';
import {
  applyAppearanceToDOM,
  hslToHex,
  hexToHsl,
  normalizeHexColor,
} from '../utils/colorUtils';

interface ThemeContextType {
  theme: ThemeMode;
  isDark: boolean;
  prefersReducedMotion: boolean;
  effectsActive: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  appearance: AppearanceConfig;
  updateAppearance: (partial: Partial<AppearanceConfig>) => void;
  setBackgroundEffectsEnabled: (enabled: boolean) => void;
  setThemePreset: (preset: ThemePreset) => void;
  setSurfaceStyle: (style: SurfaceStyle) => void;
  setAccentColor: (hex: string) => void;
  setAccentHue: (hue: number) => void;
  setTextColor: (hex: string | null) => void;
  setShadowDepth: (depth: ShadowDepth) => void;
  resetToDefaults: () => void;
  isAppearanceModalOpen: boolean;
  setIsAppearanceModalOpen: (open: boolean) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'e_accountant_appearance_v3';

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizePreset(preset?: ThemePreset): ThemePreset {
  if (preset === 'neomorph-blue' || preset === 'neomorph-cream') {
    return 'neomorph-porcelain';
  }
  if (
    preset === 'neomorph-porcelain' ||
    preset === 'neomorph-dark' ||
    preset === 'neomorph-amber'
  ) {
    return preset;
  }
  return DEFAULT_APPEARANCE_CONFIG.preset;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    getSystemReducedMotion()
  );

  const [appearance, setAppearance] = useState<AppearanceConfig>(() => {
    const reduced = getSystemReducedMotion();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AppearanceConfig>;
        return {
          ...DEFAULT_APPEARANCE_CONFIG,
          ...parsed,
          textColor: normalizeHexColor(parsed.textColor),
          backgroundEffectsEnabled:
            typeof parsed.backgroundEffectsEnabled === 'boolean'
              ? parsed.backgroundEffectsEnabled
              : !reduced,
          preset: normalizePreset(parsed.preset),
        };
      }
    } catch (e) {
      console.warn('Failed to parse appearance settings:', e);
    }
    return {
      ...DEFAULT_APPEARANCE_CONFIG,
      backgroundEffectsEnabled: !reduced,
    };
  });

  const [isAppearanceModalOpen, setIsAppearanceModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Derive isDark from appearance configuration (Midnight Indigo)
  const isDark =
    appearance.preset !== 'neomorph-amber' &&
    (appearance.preset === 'neomorph-dark' || appearance.themeMode === 'dark');

  const effectsActive = appearance.backgroundEffectsEnabled !== false && !prefersReducedMotion;

  useEffect(() => {
    applyAppearanceToDOM(appearance);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
      localStorage.setItem('e_accountant_theme', appearance.themeMode);
    } catch (e) {
      console.error('Failed to save appearance to localStorage', e);
    }
  }, [appearance]);

  // Sync theme changes across mobile showcase iframe and main window
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as Partial<AppearanceConfig>;
          setAppearance((prev) => ({
            ...prev,
            ...parsed,
            textColor: normalizeHexColor(parsed.textColor),
            preset: normalizePreset(parsed.preset),
          }));
        } catch {
          // ignore malformed storage value
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const updateAppearance = useCallback((partial: Partial<AppearanceConfig>) => {
    setAppearance((prev) => ({ ...prev, ...partial }));
  }, []);

  const setBackgroundEffectsEnabled = useCallback((enabled: boolean) => {
    setAppearance((prev) => ({ ...prev, backgroundEffectsEnabled: enabled }));
  }, []);

  const setThemePreset = useCallback((preset: ThemePreset) => {
    const normalized = normalizePreset(preset);
    setAppearance((prev) => ({
      ...prev,
      preset: normalized,
      themeMode: normalized === 'neomorph-dark' ? 'dark' : 'light',
      accentColor: prev.accentColor || DEFAULT_APPEARANCE_CONFIG.accentColor,
    }));
  }, []);

  const setSurfaceStyle = useCallback((surfaceStyle: SurfaceStyle) => {
    setAppearance((prev) => ({ ...prev, surfaceStyle }));
  }, []);

  const setAccentColor = useCallback((hex: string) => {
    const { h } = hexToHsl(hex);
    setAppearance((prev) => ({
      ...prev,
      accentColor: hex,
      accentHue: h,
    }));
  }, []);

  const setAccentHue = useCallback((hue: number) => {
    const generatedHex = hslToHex(hue, 92, 54);
    setAppearance((prev) => ({
      ...prev,
      accentHue: hue,
      accentColor: generatedHex,
    }));
  }, []);

  const setTextColor = useCallback((hex: string | null) => {
    setAppearance((prev) => ({
      ...prev,
      textColor: normalizeHexColor(hex),
    }));
  }, []);

  const setShadowDepth = useCallback((shadowDepth: ShadowDepth) => {
    setAppearance((prev) => ({ ...prev, shadowDepth }));
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setAppearance((prev) => {
      const isDarkTarget =
        mode === 'dark' ||
        (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      return {
        ...prev,
        themeMode: mode,
        preset: isDarkTarget
          ? 'neomorph-dark'
          : prev.preset === 'neomorph-dark'
          ? 'neomorph-porcelain'
          : normalizePreset(prev.preset),
      };
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setAppearance((prev) => {
      const currentDark =
        prev.preset !== 'neomorph-amber' &&
        (prev.preset === 'neomorph-dark' || prev.themeMode === 'dark');
      const nextDark = !currentDark;
      return {
        ...prev,
        themeMode: nextDark ? 'dark' : 'light',
        preset: nextDark ? 'neomorph-dark' : 'neomorph-porcelain',
      };
    });
  }, []);

  const resetToDefaults = useCallback(() => {
    setAppearance({
      ...DEFAULT_APPEARANCE_CONFIG,
      backgroundEffectsEnabled: !getSystemReducedMotion(),
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: appearance.themeMode,
        isDark,
        prefersReducedMotion,
        effectsActive,
        setTheme,
        toggleTheme,
        appearance,
        updateAppearance,
        setBackgroundEffectsEnabled,
        setThemePreset,
        setSurfaceStyle,
        setAccentColor,
        setAccentHue,
        setTextColor,
        setShadowDepth,
        resetToDefaults,
        isAppearanceModalOpen,
        setIsAppearanceModalOpen,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
