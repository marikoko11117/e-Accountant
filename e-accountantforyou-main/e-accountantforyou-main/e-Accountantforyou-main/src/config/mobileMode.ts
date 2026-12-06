export const IS_MOBILE_ONLY = Boolean(
  import.meta.env && import.meta.env.VITE_MOBILE_ONLY === 'true'
);

export const ANDROID_PACKAGE_ID = 'com.eaccountant.app';

export function isAndroidAssetHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const protocol = window.location.protocol;
  return (
    host === 'appassets.androidplatform.net' ||
    protocol === 'capacitor:' ||
    protocol === 'ionic:' ||
    protocol === 'file:'
  );
}

/**
 * Resolves a backend API path (/api/...) to either the current origin (standard web/mobile browser)
 * or a configured remote origin (VITE_API_BASE_URL) when running inside an offline APK shell.
 */
export function resolveMobileApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const configuredBase = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configuredBase) {
    return `${configuredBase}${cleanPath}`;
  }
  if (isAndroidAssetHost()) {
    return '';
  }
  return cleanPath;
}

export function getConfiguredApkUrl(): string {
  const envUrl = (import.meta.env?.VITE_APK_URL || '').trim();
  if (envUrl) return envUrl;
  return '';
}

export function getApkDownloadUrl(): string {
  const configured = getConfiguredApkUrl();
  if (configured) return configured;
  return resolveMobileApiUrl('/api/mobile/export-apk');
}

export function shouldOpenDownloadExternal(url: string): boolean {
  if (!url || typeof window === 'undefined') return false;
  const isCrossOrigin =
    /^https?:\/\//i.test(url) && !url.startsWith(window.location.origin);
  return isCrossOrigin || isAndroidAssetHost();
}

/**
 * Triggers a file download cleanly across desktop browsers, mobile browsers,
 * standalone mobile builds, and Android WebView without buffering multi-MB blobs in RAM.
 */
export function triggerNativeOrBrowserDownload(url: string, filename?: string): void {
  if (!url || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = url;
  if (filename) {
    a.download = filename;
  }
  if (shouldOpenDownloadExternal(url)) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
  }, 100);
}
