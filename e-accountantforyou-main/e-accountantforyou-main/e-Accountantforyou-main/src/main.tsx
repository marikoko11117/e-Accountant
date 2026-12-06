import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { IS_MOBILE_ONLY } from './config/mobileMode';

if (
  !IS_MOBILE_ONLY &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol !== 'file:' &&
  window.location.hostname !== 'appassets.androidplatform.net'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker registration notice:', err);
    });
  });
}

// Legacy deep links (/shelf, /books/x?y) from the old path-based router -> hash routes (/#/shelf).
if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  const { pathname, search, hash } = window.location;
  if (pathname !== '/' && pathname !== '/index.html' && !hash) {
    window.history.replaceState(null, '', `/#${pathname}${search}`);
  }
}

// After a new deploy, an already-open tab may reference JS chunks that no longer exist
// ("Failed to fetch dynamically imported module"). Reload once to pick up the fresh build.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      if (sessionStorage.getItem('e_accountant_chunk_reload') !== '1') {
        sessionStorage.setItem('e_accountant_chunk_reload', '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
  window.addEventListener('load', () => {
    window.setTimeout(() => {
      try {
        sessionStorage.removeItem('e_accountant_chunk_reload');
      } catch {
        /* ignore */
      }
    }, 5000);
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
