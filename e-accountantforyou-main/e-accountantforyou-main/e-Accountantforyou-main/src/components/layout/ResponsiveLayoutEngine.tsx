import React, { useState, useEffect } from 'react';
import { Layers, Square } from 'lucide-react';

/**
 * Media-query hook powered by native window.matchMedia.
 * Automatically updates when browser width, orientation, or mobile preview frame changes.
 */
export function useMediaQuery(query: string): boolean {
  const getMatches = (q: string): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(q).matches;
  };

  const [matches, setMatches] = useState<boolean>(() => getMatches(query));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQueryList = window.matchMedia(query);
    const updateMatch = () => setMatches(mediaQueryList.matches);
    updateMatch();

    if (typeof mediaQueryList.addEventListener === 'function') {
      mediaQueryList.addEventListener('change', updateMatch);
      return () => mediaQueryList.removeEventListener('change', updateMatch);
    }
    mediaQueryList.addListener(updateMatch);
    return () => mediaQueryList.removeListener(updateMatch);
  }, [query]);

  return matches;
}

export function useResponsiveLayout() {
  const isPhone = useMediaQuery('(max-width: 639px)');
  const isMobileTouch = useMediaQuery('(max-width: 767px)');
  const isCompactDualPane = useMediaQuery('(max-width: 1023px)');
  const isDesktopWide = useMediaQuery('(min-width: 1280px)');

  return {
    isPhone,
    isMobileTouch,
    isCompactDualPane,
    isDesktopWide,
  };
}

export interface ResponsivePaneConfig {
  id: 'left' | 'right';
  label: string;
  shortLabel?: string;
  badge?: string | number;
  icon?: React.ReactNode;
  spanClass?: string;
  content: React.ReactNode;
}

interface ResponsiveDualPaneProps {
  leftPane: Omit<ResponsivePaneConfig, 'id'>;
  rightPane: Omit<ResponsivePaneConfig, 'id'>;
  /** Tailwind grid breakpoint at which side-by-side desktop dual-pane activates */
  breakpoint?: 'lg' | 'xl';
  /** Desktop layout preference when viewport meets breakpoint */
  desktopMode?: 'split' | 'left-only' | 'right-only';
  /** Default tab on compact/mobile viewports */
  defaultMobileTab?: 'left' | 'right';
  /** Optional controlled active mobile tab */
  activeMobileTab?: 'left' | 'right';
  onMobileTabChange?: (tab: 'left' | 'right') => void;
  /** Optional callback notified whenever viewport switches between mobile/compact and desktop split */
  onMobileStackedChange?: (isStacked: boolean) => void;
  /** Allow touch users to stack both panes vertically instead of tabbed single pane */
  allowStackToggle?: boolean;
  /** Stick mobile tab bar cleanly below header on compact screens */
  stickyMobileTabs?: boolean;
  className?: string;
}

export const ResponsiveDualPane: React.FC<ResponsiveDualPaneProps> = ({
  leftPane,
  rightPane,
  breakpoint = 'lg',
  desktopMode = 'split',
  defaultMobileTab = 'left',
  activeMobileTab,
  onMobileTabChange,
  onMobileStackedChange,
  allowStackToggle = true,
  stickyMobileTabs = false,
  className = '',
}) => {
  const isDesktopSplitViewport = useMediaQuery(
    breakpoint === 'xl' ? '(min-width: 1280px)' : '(min-width: 1024px)'
  );

  const [internalTab, setInternalTab] = useState<'left' | 'right'>(defaultMobileTab);
  const [isMobileStacked, setIsMobileStacked] = useState<boolean>(false);

  const currentTab = activeMobileTab ?? internalTab;

  const selectTab = (tab: 'left' | 'right') => {
    setInternalTab(tab);
    onMobileTabChange?.(tab);
    if (isMobileStacked) {
      setIsMobileStacked(false);
      onMobileStackedChange?.(false);
    }
  };

  const toggleStackMode = () => {
    const next = !isMobileStacked;
    setIsMobileStacked(next);
    onMobileStackedChange?.(next);
  };

  // Desktop dual-pane or single-pane layout
  if (isDesktopSplitViewport) {
    if (desktopMode === 'left-only') {
      return <div className={className}>{leftPane.content}</div>;
    }
    if (desktopMode === 'right-only') {
      return <div className={className}>{rightPane.content}</div>;
    }

    const gridCols =
      breakpoint === 'xl'
        ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
        : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start';

    const defaultLeftSpan = breakpoint === 'xl' ? 'xl:col-span-6' : 'lg:col-span-6';
    const defaultRightSpan = breakpoint === 'xl' ? 'xl:col-span-6' : 'lg:col-span-6';

    return (
      <div className={`${gridCols} ${className}`}>
        <div className={`${leftPane.spanClass || defaultLeftSpan} min-w-0`}>
          {leftPane.content}
        </div>
        <div className={`${rightPane.spanClass || defaultRightSpan} min-w-0`}>
          {rightPane.content}
        </div>
      </div>
    );
  }

  // Mobile / Touchscreen Stackable & Tabbed Navigation Pattern
  const showLeft = isMobileStacked || currentTab === 'left';
  const showRight = isMobileStacked || currentTab === 'right';

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Touch-Friendly Mobile Tab / Stack Bar */}
      <div
        className={`${
          stickyMobileTabs ? 'sticky top-16 z-10 py-1 bg-[var(--neo-bg)]' : ''
        }`}
      >
        <div
          role="tablist"
          aria-label="Mobile workspace view switcher"
          className="neo-inset p-1 flex items-center gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isMobileStacked && currentTab === 'left'}
            onClick={() => selectTab('left')}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              !isMobileStacked && currentTab === 'left'
                ? 'neo-btn-primary text-white'
                : isMobileStacked
                ? 'neo-btn text-slate-700 dark:text-slate-200'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {leftPane.icon}
            <span className="truncate">{leftPane.shortLabel || leftPane.label}</span>
            {leftPane.badge !== undefined && (
              <span className="font-mono text-[10px] opacity-85 tabular-nums">
                ({leftPane.badge})
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!isMobileStacked && currentTab === 'right'}
            onClick={() => selectTab('right')}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              !isMobileStacked && currentTab === 'right'
                ? 'neo-btn-primary text-white'
                : isMobileStacked
                ? 'neo-btn text-slate-700 dark:text-slate-200'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {rightPane.icon}
            <span className="truncate">{rightPane.shortLabel || rightPane.label}</span>
            {rightPane.badge !== undefined && (
              <span className="font-mono text-[10px] opacity-85 tabular-nums">
                ({rightPane.badge})
              </span>
            )}
          </button>

          {allowStackToggle && (
            <button
              type="button"
              onClick={toggleStackMode}
              aria-pressed={isMobileStacked}
              title={isMobileStacked ? 'Switch to single tabbed view' : 'Stack both panes vertically'}
              className={`min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                isMobileStacked
                  ? 'neo-btn-primary text-white'
                  : 'neo-btn text-slate-600 dark:text-slate-300'
              }`}
            >
              {isMobileStacked ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>Tabs</span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5" />
                  <span>Stack</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Preserved DOM Panes (state stays intact across mobile tab switches) */}
      <div className={isMobileStacked ? 'space-y-6' : ''}>
        <section
          aria-label={leftPane.label}
          className={showLeft ? 'block min-w-0' : 'hidden'}
        >
          {isMobileStacked && (
            <div className="mb-2 flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>1 · {leftPane.label}</span>
            </div>
          )}
          {leftPane.content}
        </section>

        <section
          aria-label={rightPane.label}
          className={showRight ? 'block min-w-0' : 'hidden'}
        >
          {isMobileStacked && (
            <div className="mb-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>2 · {rightPane.label}</span>
            </div>
          )}
          {rightPane.content}
        </section>
      </div>
    </div>
  );
};
