import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { IS_MOBILE_ONLY } from '../config/mobileMode';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'e_accountant_sidebar_collapsed';

interface LayoutContextValue {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

const LayoutContext = createContext<LayoutContextValue | undefined>(undefined);

function readInitialSidebarCollapsed(): boolean {
  if (IS_MOBILE_ONLY) return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const LayoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(readInitialSidebarCollapsed);

  useEffect(() => {
    if (IS_MOBILE_ONLY) return;
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    if (IS_MOBILE_ONLY) return;
    setSidebarCollapsedState(collapsed);
  }, []);

  const toggleSidebar = useCallback(() => {
    if (IS_MOBILE_ONLY) return;
    setSidebarCollapsedState((prev) => !prev);
  }, []);

  return (
    <LayoutContext.Provider value={{ sidebarCollapsed, toggleSidebar, setSidebarCollapsed }}>
      {children}
    </LayoutContext.Provider>
  );
};

export function useLayout(): LayoutContextValue {
  const ctx = useContext(LayoutContext);
  if (!ctx) {
    throw new Error('useLayout must be used within a LayoutProvider');
  }
  return ctx;
}
