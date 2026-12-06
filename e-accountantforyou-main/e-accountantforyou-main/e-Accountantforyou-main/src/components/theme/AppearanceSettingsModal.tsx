import React, { useState } from 'react';
import {
  Palette,
  Sliders,
  Check,
  RotateCcw,
  X,
  Layers,
  Droplet,
  Eye,
  Search,
  Lock,
  Home,
  Settings,
  Star,
  Type,
  AlertTriangle,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  MAIN_THEME_PRESETS,
  ACCENT_PRESETS,
  TEXT_COLOR_PRESETS,
  ShadowDepth,
} from '../../types/theme';
import {
  getContrastRatio,
  getEffectiveTextColor,
  getThemeSurfaceHex,
  normalizeHexColor,
} from '../../utils/colorUtils';
import { Modal } from '../common/Modal';
import { NeomorphicPinPad } from '../common/NeomorphicPinPad';

interface AppearanceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AppearanceSettingsModal: React.FC<AppearanceSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    appearance,
    setThemePreset,
    setAccentColor,
    setAccentHue,
    setTextColor,
    setShadowDepth,
    resetToDefaults,
  } = useTheme();
  const { t } = useLanguage();

  const [previewSearch, setPreviewSearch] = useState('');
  const [sliderVal, setSliderVal] = useState(65);
  const [previewPin, setPreviewPin] = useState('42');

  const isAmberTheme = appearance.preset === 'neomorph-amber';
  const activeCustomTextColor = normalizeHexColor(appearance.textColor);
  const effectiveTextColor = getEffectiveTextColor(appearance);
  const surfaceHex = getThemeSurfaceHex(appearance);
  const textContrastRatio = getContrastRatio(effectiveTextColor, surfaceHex);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="appearance-modal-title"
      backdropClassName="bg-black/50 backdrop-blur-sm"
      panelClassName="w-full max-w-2xl"
    >
      <div className="w-full bg-[var(--neo-surface,#f7f8fc)] rounded-3xl neo-card shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-[var(--neo-text-primary)]">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-black/5 dark:border-white/10 flex items-center justify-between shrink-0 bg-[var(--neo-surface)]">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl neo-card flex items-center justify-center text-brand-600 dark:text-brand-400 bg-[var(--neo-surface)] shadow-md">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 id="appearance-modal-title" className="text-base sm:text-lg font-bold flex items-center gap-2">
                <span>Theme &amp; Appearance</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full neo-inset text-brand-600 dark:text-brand-400 font-bold">
                  Matte Neomorphic
                </span>
              </h2>
              <p className="text-xs text-[var(--neo-text-secondary)]">
                Switch between Porcelain Light, Midnight Indigo Dark, and Tangerine Amber themes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Theme & Appearance settings"
            className="p-2 rounded-xl neo-btn text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* 1. Main Look Presets (Porcelain Light, Midnight Indigo, Tangerine Amber) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--neo-text-primary)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-brand-500" />
                <span>1. Surface Theme Presets (3 Signature Looks)</span>
              </label>
              <span className="text-[11px] text-[var(--neo-text-secondary)]">
                Active:{' '}
                <strong className="text-brand-600 dark:text-brand-400 capitalize">
                  {appearance.preset.replace('neomorph-', '')}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MAIN_THEME_PRESETS.map((preset) => {
                const isSelected = appearance.preset === preset.id;
                const cardTitleColor =
                  preset.id === 'neomorph-dark'
                    ? '#f7f5ff'
                    : preset.id === 'neomorph-amber'
                    ? '#ffffff'
                    : '#1b2235';
                const cardDescColor =
                  preset.id === 'neomorph-dark'
                    ? '#a99bc9'
                    : preset.id === 'neomorph-amber'
                    ? 'rgba(255, 255, 255, 0.88)'
                    : '#68738f';

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setThemePreset(preset.id)}
                    data-preserve-text-color="true"
                    className={`p-3.5 rounded-2xl text-left transition-all relative overflow-hidden flex flex-col justify-between ${
                      isSelected
                        ? 'ring-2 ring-brand-500 shadow-md scale-[1.02]'
                        : 'hover:translate-y-[-2px] opacity-95 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: preset.surfaceHex,
                      boxShadow: 'var(--neo-shadow-extruded)',
                      border: 'var(--neo-border)',
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center shadow-sm border border-black/5"
                          style={{ background: preset.solidPreview }}
                        >
                          <div
                            className="w-3.5 h-3.5 rounded-full shadow-sm"
                            style={{
                              background:
                                preset.id === 'neomorph-amber' ? '#ffffff' : preset.defaultAccent,
                            }}
                          />
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center shadow-sm">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="font-bold text-xs" style={{ color: cardTitleColor }}>
                          {preset.name}
                        </h4>
                        <p
                          className="text-[10px] mt-0.5 line-clamp-2 leading-relaxed"
                          style={{ color: cardDescColor }}
                        >
                          {preset.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-black/10 flex items-center justify-between text-[10px]">
                      <span className="font-mono font-semibold" style={{ color: cardDescColor }}>
                        {preset.backgroundHex}
                      </span>
                      <span
                        className="font-bold"
                        style={{
                          color:
                            preset.id === 'neomorph-amber'
                              ? '#ffffff'
                              : preset.id === 'neomorph-dark'
                              ? '#ffaa44'
                              : '#b65e07',
                        }}
                      >
                        {preset.id === 'neomorph-porcelain' ? 'Default' : 'Select'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Accent Color: Slider & Presets & Custom Chooser */}
          <div className="space-y-4 p-4 rounded-2xl neo-inset">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--neo-text-primary)] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-brand-500" />
                  <span>2. Accent Color Slider &amp; Swatches</span>
                </label>
                <p className="text-[11px] text-[var(--neo-text-secondary)] mt-0.5">
                  Drag the hue slider or choose a swatch (default is luminous Tangerine Amber).
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <div
                  className="w-6 h-6 rounded-full shadow-md border-2 border-white dark:border-[#2c1957]"
                  style={{ background: appearance.accentColor }}
                />
                <span className="font-mono text-xs font-bold text-[var(--neo-text-primary)]">
                  {appearance.accentColor}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[var(--neo-text-secondary)] font-mono">
                <span>Accent Hue Slider (0° - 360°)</span>
                <span className="font-bold text-brand-600 dark:text-brand-400">
                  {appearance.accentHue || 32}°
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="360"
                value={appearance.accentHue || 32}
                onChange={(e) => setAccentHue(Number(e.target.value))}
                className="w-full neo-slider h-3"
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold text-[var(--neo-text-secondary)] block">
                Solid Preset Accents:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map((swatch) => {
                  const isSelected =
                    appearance.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() => setAccentColor(swatch.hex)}
                      className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                        isSelected
                          ? 'ring-2 ring-brand-500 shadow-sm font-bold scale-105 bg-[var(--neo-surface)] text-[var(--neo-text-primary)]'
                          : 'neo-card text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                        style={{ background: swatch.hex }}
                      />
                      <span>{swatch.name}</span>
                      {isSelected && <Check className="w-3 h-3 text-brand-600 stroke-[3]" />}
                    </button>
                  );
                })}

                <div className="relative inline-flex items-center ml-auto">
                  <label
                    htmlFor="custom-color-picker"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl neo-card text-xs font-semibold cursor-pointer"
                    title="Choose custom hex color"
                  >
                    <Droplet className="w-3.5 h-3.5 text-brand-500" />
                    <span>Custom Picker</span>
                    <input
                      id="custom-color-picker"
                      type="color"
                      value={appearance.accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="opacity-0 w-0 h-0 absolute pointer-events-none"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* 2B. Text Colour (Theme Default or Custom) */}
          <div className="space-y-3 p-4 rounded-2xl neo-inset">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--neo-text-primary)] flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-brand-500" />
                  <span>{t('settings.textColor')}</span>
                </label>
                <p className="text-[11px] text-[var(--neo-text-secondary)] mt-0.5">
                  {t('settings.textColorDesc')}
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <div
                  className="w-6 h-6 rounded-full shadow-md border-2 border-white dark:border-[#2c1957]"
                  style={{ background: effectiveTextColor }}
                />
                <span className="font-mono text-xs font-bold text-[var(--neo-text-primary)]">
                  {activeCustomTextColor ?? t('settings.textColorAuto')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTextColor(null)}
                className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  !activeCustomTextColor
                    ? 'neo-btn-primary'
                    : 'neo-card text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)]'
                }`}
              >
                {!activeCustomTextColor && <Check className="w-3 h-3 stroke-[3]" />}
                <span>{t('settings.textColorAuto')}</span>
              </button>

              {TEXT_COLOR_PRESETS.map((swatch) => {
                const isSelected = activeCustomTextColor === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.name}
                    type="button"
                    onClick={() => setTextColor(swatch.hex)}
                    className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                      isSelected
                        ? 'ring-2 ring-brand-500 shadow-sm font-bold scale-105 bg-[var(--neo-surface)] text-[var(--neo-text-primary)]'
                        : 'neo-card text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15 shadow-sm"
                      style={{ background: swatch.hex }}
                    />
                    <span>{swatch.name}</span>
                    {isSelected && <Check className="w-3 h-3 text-brand-600 stroke-[3]" />}
                  </button>
                );
              })}

              <div className="relative inline-flex items-center ml-auto">
                <label
                  htmlFor="custom-text-color-picker"
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl neo-card text-xs font-semibold cursor-pointer"
                  title={t('settings.textColorCustom')}
                >
                  <Droplet className="w-3.5 h-3.5 text-brand-500" />
                  <span>{t('settings.textColorCustom')}</span>
                  <input
                    id="custom-text-color-picker"
                    type="color"
                    value={effectiveTextColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="opacity-0 w-0 h-0 absolute pointer-events-none"
                  />
                </label>
              </div>
            </div>

            {activeCustomTextColor && textContrastRatio < 4.5 && (
              <div className="flex items-start space-x-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {t('settings.textColorLowContrast').replace(
                    '{ratio}',
                    textContrastRatio.toFixed(1)
                  )}
                </span>
              </div>
            )}

            <div
              className="px-3.5 py-2.5 rounded-xl border border-black/10 dark:border-white/10 flex items-center justify-between text-xs"
              style={{ backgroundColor: surfaceHex }}
              data-preserve-text-color="true"
            >
              <span className="font-semibold" style={{ color: effectiveTextColor }}>
                Aa · {t('settings.textColorSample')}
              </span>
              <span className="font-mono text-[11px]" style={{ color: effectiveTextColor }}>
                {textContrastRatio.toFixed(1)}:1
              </span>
            </div>
          </div>

          {/* 3. Tactile Shadow Depth */}
          <div className="space-y-2 p-4 rounded-2xl neo-card">
            <label className="text-xs font-bold text-[var(--neo-text-primary)] block">
              Neomorphic Shadow Depth &amp; Extrusion
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['soft', 'medium', 'deep'] as ShadowDepth[]).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  onClick={() => setShadowDepth(depth)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold capitalize transition-all ${
                    appearance.shadowDepth === depth
                      ? 'neo-btn-primary'
                      : 'neo-inset text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)]'
                  }`}
                >
                  {depth}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Live Interactive Neomorphic Keypad & Controls Preview */}
          <div className="space-y-3 pt-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--neo-text-primary)] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-brand-500" />
              <span>Live Neomorphic Surface Preview</span>
            </label>

            <div className="p-5 rounded-3xl neo-card grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <div className="p-4 rounded-3xl neo-inset">
                <NeomorphicPinPad
                  compact
                  title="Reset PIN"
                  subtitle="Enter your current PIN"
                  value={previewPin}
                  onDigit={(d) =>
                    setPreviewPin((prev) => (prev.length >= 4 ? d : `${prev}${d}`))
                  }
                  onBackspace={() => setPreviewPin((prev) => prev.slice(0, -1))}
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center px-4 py-2 rounded-full neo-pill-inset space-x-2">
                  <Search className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Search ledger..."
                    className="bg-transparent text-xs outline-none w-full text-[var(--neo-text-primary)] placeholder:text-[var(--neo-text-secondary)]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  {[Home, Lock, Settings, Star].map((Icon, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`neo-circle w-10 h-10 ${
                        isAmberTheme
                          ? 'text-white'
                          : 'text-brand-600 dark:text-brand-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-[var(--neo-text-secondary)]">
                    <span>Ledger Sync Depth</span>
                    <span className="font-mono text-brand-600 dark:text-brand-400 font-bold">
                      {sliderVal}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sliderVal}
                    onChange={(e) => setSliderVal(Number(e.target.value))}
                    className="w-full neo-slider"
                  />
                </div>

                <div className="flex items-center justify-end space-x-2 pt-1">
                  <button type="button" className="px-4 py-2 rounded-xl neo-btn text-xs font-bold">
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="px-5 py-2 rounded-xl neo-btn-primary text-xs font-bold"
                  >
                    Save Entry
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-black/5 dark:border-white/10 flex items-center justify-between shrink-0 bg-[var(--neo-surface)]">
          <button
            type="button"
            onClick={resetToDefaults}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl neo-btn text-xs font-semibold text-[var(--neo-text-secondary)] hover:text-[var(--neo-text-primary)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default (Porcelain &amp; Amber)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center space-x-2 px-6 py-2.5 rounded-xl neo-btn-primary text-xs font-bold shadow-lg"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Apply &amp; Done</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
