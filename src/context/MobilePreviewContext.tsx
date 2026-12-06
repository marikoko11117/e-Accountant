import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { IS_MOBILE_ONLY } from '../config/mobileMode';

export type MobileDevicePreset = 'android' | 'compact';

interface MobilePreviewContextType {
  isMobilePreview: boolean;
  isEmbeddedMobile: boolean;
  devicePreset: MobileDevicePreset;
  previewPath: string;
  setDevicePreset: (preset: MobileDevicePreset) => void;
  setPreviewPath: (path: string) => void;
  enterMobilePreview: (initialPath?: string) => void;
  exitMobilePreview: () => void;
  toggleMobilePreview: (initialPath?: string) => void;
}

const MobilePreviewContext = createContext<MobilePreviewContextType | undefined>(undefined);

/** Current in-app route, e.g. "/shelf" (hash routing keeps it after the "#"). */
function currentRoute(): string {
  if (typeof window === 'undefined') return '/shelf';
  const { hash, pathname, search } = window.location;
  if (hash.startsWith('#/')) return hash.slice(1);
  return `${pathname}${search}`;
}

const EMBEDDED_IFRAME_NAME = 'e-accountant-mobile-preview';

function detectEmbeddedMobile(): boolean {
  if (IS_MOBILE_ONLY || typeof window === 'undefined') return false;
  if (window.name === EMBEDDED_IFRAME_NAME) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('embeddedMobile') === '1';
  } catch {
    return false;
  }
}

export const MobilePreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isEmbeddedMobile] = useState<boolean>(() => detectEmbeddedMobile());
  const [isMobilePreview, setIsMobilePreview] = useState<boolean>(false);
  const [devicePreset, setDevicePreset] = useState<MobileDevicePreset>('android');
  const [previewPath, setPreviewPath] = useState<string>('/shelf');

  const enterMobilePreview = useCallback(
    (initialPath?: string) => {
      if (IS_MOBILE_ONLY || isEmbeddedMobile) return;
      const target =
        initialPath ||
        currentRoute();
      setPreviewPath(target.startsWith('/') ? target : '/shelf');
      setIsMobilePreview(true);
    },
    [isEmbeddedMobile]
  );

  const exitMobilePreview = useCallback(() => {
    if (IS_MOBILE_ONLY) return;
    if (isEmbeddedMobile && typeof window !== 'undefined' && window.parent !== window) {
      window.parent.postMessage(
        { type: 'E_ACCOUNTANT_EXIT_MOBILE_PREVIEW', route: currentRoute() },
        window.location.origin
      );
      return;
    }
    setIsMobilePreview(false);
  }, [isEmbeddedMobile]);

  const toggleMobilePreview = useCallback(
    (initialPath?: string) => {
      if (isEmbeddedMobile) {
        exitMobilePreview();
        return;
      }
      if (isMobilePreview) {
        setIsMobilePreview(false);
      } else {
        enterMobilePreview(initialPath);
      }
    },
    [isEmbeddedMobile, isMobilePreview, enterMobilePreview, exitMobilePreview]
  );

  // Listen for route updates and exit signals from embedded mobile iframe
  useEffect(() => {
    if (isEmbeddedMobile) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; route?: string } | null;
      if (!data?.type) return;

      if (data.type === 'E_ACCOUNTANT_EXIT_MOBILE_PREVIEW') {
        if (data.route && typeof window !== 'undefined') {
          const cleanRoute = data.route.replace(/([?&])embeddedMobile=1(&|$)/, (_, p1, p2) =>
            p2 ? p1 : ''
          ).replace(/\?$/, '');
          setPreviewPath(cleanRoute || '/shelf');
        }
        setIsMobilePreview(false);
      } else if (data.type === 'E_ACCOUNTANT_ROUTE_CHANGE' && data.route) {
        setPreviewPath(data.route);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isEmbeddedMobile]);

  return (
    <MobilePreviewContext.Provider
      value={{
        isMobilePreview,
        isEmbeddedMobile,
        devicePreset,
        previewPath,
        setDevicePreset,
        setPreviewPath,
        enterMobilePreview,
        exitMobilePreview,
        toggleMobilePreview,
      }}
    >
      {children}
    </MobilePreviewContext.Provider>
  );
};

export const useMobilePreview = () => {
  const ctx = useContext(MobilePreviewContext);
  if (!ctx) {
    throw new Error('useMobilePreview must be used within a MobilePreviewProvider');
  }
  return ctx;
};
