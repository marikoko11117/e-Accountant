import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Calculator } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useLayout } from '../../context/LayoutContext';
import { IS_MOBILE_ONLY } from '../../config/mobileMode';
import { NAV_GROUP_ORDER, NAV_ITEMS, NavItemConfig } from '../../config/navConfig';

export const Sidebar: React.FC = () => {
  const { t } = useLanguage();
  const { sidebarCollapsed: collapsed, toggleSidebar } = useLayout();
  const location = useLocation();

  const renderNavLink = (item: NavItemConfig) => {
    const Icon = item.icon;
    // Books stays highlighted while inside a specific book workspace (/books/:id)
    const inBookWorkspace = item.path === '/shelf' && location.pathname.startsWith('/books/');
    const isCurrent = location.pathname.startsWith(item.path) || inBookWorkspace;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        data-tour={item.tourId}
        title={collapsed ? t(item.labelKey) : undefined}
        className={({ isActive }) =>
          `group flex items-center space-x-3 px-3 py-2.5 min-h-[44px] rounded-xl font-medium text-sm transition-colors select-none ${
            isActive || inBookWorkspace
              ? 'neo-inset text-brand-600 dark:text-brand-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
          } ${collapsed ? 'justify-center px-2' : ''}`
        }
      >
        <Icon
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            isCurrent ? 'text-brand-600 dark:text-brand-400' : 'group-hover:scale-105'
          }`}
        />
        {!collapsed && <span className="truncate tracking-tight">{t(item.labelKey)}</span>}
      </NavLink>
    );
  };

  return (
    <aside
      className={`fixed top-0 left-0 z-nav h-screen transition-all duration-300
        bg-[var(--neo-surface)] border-r border-slate-200/70 dark:border-slate-800/80 flex flex-col justify-between
        ${collapsed ? 'w-20' : 'w-60'}`}
    >
      <div>
        <div
          className={`relative flex items-center h-16 border-b border-slate-200/60 dark:border-slate-800/80 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            to={IS_MOBILE_ONLY ? '/shelf' : '/welcome'}
            title={t('nav.homePage')}
            aria-label={t('nav.homePage')}
            className="flex items-center space-x-2.5 overflow-hidden shrink-0"
          >
            <div className="flex items-center justify-center w-9 h-9 rounded-xl neo-inset text-brand-600 dark:text-brand-400 shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            {!collapsed && (
              <h1 className="font-display font-bold text-slate-900 dark:text-white text-base tracking-tight truncate">
                e-Accountant
              </h1>
            )}
          </Link>

          {/* Expanded: inline chevron. Collapsed: the sidebar is only 80px wide, so the chevron sits on the
              sidebar's edge instead of squeezing the logo. */}
          <button
            type="button"
            onClick={toggleSidebar}
            title={collapsed ? t('nav.expand') : t('nav.collapse')}
            aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
            className={
              collapsed
                ? "absolute -right-3.5 top-1/2 -translate-y-1/2 z-10 h-7 w-7 flex items-center justify-center rounded-full bg-[var(--neo-surface)] border border-slate-200/80 dark:border-slate-700/80 shadow-md text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors after:content-[''] after:absolute after:-inset-2"
                : 'min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors'
            }
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="p-3 space-y-4" aria-label={t('nav.dashboard')}>
          {NAV_GROUP_ORDER.map((group, groupIdx) => {
            const items = NAV_ITEMS.filter((item) => item.group === group.id);
            return (
              <div key={group.id} className="space-y-1">
                {!collapsed ? (
                  <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t(group.labelKey)}
                  </p>
                ) : (
                  groupIdx > 0 && (
                    <div className="my-2 border-t border-slate-200/70 dark:border-slate-800/80" />
                  )
                )}
                {items.map(renderNavLink)}
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};
