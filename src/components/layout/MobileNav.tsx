import React, { useState, Suspense } from 'react';
import { NavLink } from 'react-router-dom';
import {
  X,
  Calculator,
  Compass,
  Palette,
  Monitor,
  Smartphone,
  Download,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOnboardingTour } from '../../context/OnboardingTourContext';
import { useTheme } from '../../context/ThemeContext';
import { useMobilePreview } from '../../context/MobilePreviewContext';
import { IS_MOBILE_ONLY } from '../../config/mobileMode';
import {
  NAV_GROUP_ORDER,
  NAV_ITEMS,
  SECONDARY_NAV_ITEMS,
  NavItemConfig,
} from '../../config/navConfig';

const APKExportModalLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('../mobile/APKExportModal').then((m) => ({ default: m.APKExportModal }))
    )
  : null;

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const { startTour } = useOnboardingTour();
  const { setIsAppearanceModalOpen } = useTheme();
  const { isEmbeddedMobile, enterMobilePreview, exitMobilePreview } = useMobilePreview();
  const [apkModalOpen, setApkModalOpen] = useState(false);

  if (!isOpen && !apkModalOpen) return null;

  const renderItem = (item: NavItemConfig) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.path}
        to={item.path}
        onClick={onClose}
        className={({ isActive }) =>
          `flex items-center space-x-3 px-3.5 py-2.5 min-h-[44px] rounded-xl font-medium text-sm transition-colors ${
            isActive
              ? 'neo-inset text-brand-600 dark:text-brand-400 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`
        }
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span>{t(item.labelKey)}</span>
      </NavLink>
    );
  };

  return (
    <>
      {isOpen && (
        <div className={`fixed inset-0 z-modal ${IS_MOBILE_ONLY ? '' : 'md:hidden '}flex`}>
          <div
            className="fixed inset-0 bg-black/60 transition-opacity duration-200"
            onClick={onClose}
          />

          <div className="relative w-72 bg-[var(--neo-surface)] border-r border-slate-200 dark:border-slate-800 h-full p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center space-x-2.5">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl neo-inset text-brand-600 dark:text-brand-400">
                  <Calculator className="w-4 h-4" />
                </div>
                <span className="font-display font-bold text-slate-900 dark:text-white text-base tracking-tight">
                  e-Accountant
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                aria-label={t('nav.closeMenu')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="mt-4 space-y-4 flex-1 overflow-y-auto">
              {NAV_GROUP_ORDER.map((group) => {
                const items = NAV_ITEMS.filter((item) => item.group === group.id);
                return (
                  <div key={group.id} className="space-y-1">
                    <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t(group.labelKey)}
                    </p>
                    {items.map(renderItem)}
                  </div>
                );
              })}

              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('nav.secondaryLinks')}
                </p>
                {SECONDARY_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center space-x-3 px-3.5 py-2 min-h-[44px] rounded-xl font-medium text-xs transition-colors ${
                          isActive
                            ? 'neo-inset text-brand-600 dark:text-brand-400 font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{t(item.labelKey)}</span>
                    </NavLink>
                  );
                })}
              </div>
            </nav>

            {/* Mobile Quick Controls */}
            <div className="pt-3 mt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    startTour(0);
                  }}
                  className="neo-btn min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5 text-brand-600" />
                  <span>{t('nav.tour')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setIsAppearanceModalOpen(true);
                  }}
                  className="neo-btn min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Palette className="w-3.5 h-3.5 text-brand-600" />
                  <span>{t('nav.theme')}</span>
                </button>
              </div>

              {!IS_MOBILE_ONLY && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setApkModalOpen(true);
                    }}
                    className="neo-btn w-full min-h-[44px] px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-2 text-brand-600 dark:text-brand-400"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Android APK</span>
                  </button>

                  {isEmbeddedMobile ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        exitMobilePreview();
                      }}
                      className="neo-btn-primary w-full min-h-[44px] px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-2"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Switch Back to Desktop UI</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        enterMobilePreview('/dashboard');
                      }}
                      className="neo-btn-primary w-full min-h-[44px] px-3 py-2 text-xs font-bold inline-flex items-center justify-center gap-2"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Mobile Preview Studio</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {!IS_MOBILE_ONLY && APKExportModalLazy && apkModalOpen && (
        <Suspense fallback={null}>
          <APKExportModalLazy isOpen={apkModalOpen} onClose={() => setApkModalOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
