import React, { useEffect, Suspense } from 'react';
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { LayoutProvider } from './context/LayoutContext';
import { MobilePreviewProvider, useMobilePreview } from './context/MobilePreviewContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { Shell } from './components/layout/Shell';
import { OnboardingTourProvider } from './context/OnboardingTourContext';
import { OnboardingTour } from './components/onboarding/OnboardingTour';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { BooksDataProvider } from './hooks/useBooksData';
import { IS_MOBILE_ONLY } from './config/mobileMode';

import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountsPage } from './pages/AccountsPage';
import { JournalPage } from './pages/JournalPage';
import { LedgerPage } from './pages/LedgerPage';
import { ReportsPage } from './pages/ReportsPage';
import { RecurringPage } from './pages/RecurringPage';
import { SettingsPage } from './pages/SettingsPage';
import { BookshelfPage } from './pages/BookshelfPage';
import { BookWorkspacePage } from './pages/BookWorkspacePage';
import { NotFoundPage } from './pages/NotFoundPage';

const CookieConsentBannerLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./components/compliance/CookieConsentBanner').then((m) => ({
        default: m.CookieConsentBanner,
      }))
    )
  : null;

const MobileShowcaseFrameLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./components/mobile/MobileShowcaseFrame').then((m) => ({
        default: m.MobileShowcaseFrame,
      }))
    )
  : null;

const LandingPageLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./pages/LandingPage').then((m) => ({
        default: m.LandingPage,
      }))
    )
  : null;

const RootEntryRoute: React.FC = () => {
  const { user, loading } = useAuth();
  const { isEmbeddedMobile } = useMobilePreview();

  // Mobile preview frame loads "/?embeddedMobile=1&to=<route>"; honour the requested route.
  if (isEmbeddedMobile && typeof window !== 'undefined') {
    const to = new URLSearchParams(window.location.search).get('to');
    if (to && to.startsWith('/') && !to.startsWith('//')) {
      return <Navigate to={to} replace />;
    }
  }

  if (IS_MOBILE_ONLY || !LandingPageLazy) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6fa] dark:bg-[#170933]" />}>
      <LandingPageLazy />
    </Suspense>
  );
};

const EmbeddedMobileBridge: React.FC = () => {
  const { isEmbeddedMobile } = useMobilePreview();
  const location = useLocation();
  const navigate = useNavigate();

  // The preview frame loads "/" with ?to=<route>; jump to that route once on mount.
  useEffect(() => {
    if (!isEmbeddedMobile) return;
    const to = new URLSearchParams(window.location.search).get('to');
    if (to && to.startsWith('/') && !to.startsWith('//')) {
      navigate(to, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Notify parent showcase frame whenever route changes inside embedded mobile iframe
  useEffect(() => {
    if (!isEmbeddedMobile || typeof window === 'undefined' || window.parent === window) return;
    window.parent.postMessage(
      { type: 'E_ACCOUNTANT_ROUTE_CHANGE', route: `${location.pathname}${location.search}` },
      window.location.origin
    );
  }, [isEmbeddedMobile, location.pathname, location.search]);

  // Listen for quick-jump navigation commands from parent showcase bar
  useEffect(() => {
    if (!isEmbeddedMobile) return;
    const handleMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; path?: string } | null;
      if (data?.type === 'E_ACCOUNTANT_NAVIGATE' && data.path) {
        navigate(data.path);
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, [isEmbeddedMobile, navigate]);

  return null;
};

const AppRoutes: React.FC = () => {
  const { isMobilePreview, isEmbeddedMobile } = useMobilePreview();
  const navigate = useNavigate();

  if (!IS_MOBILE_ONLY && isMobilePreview && !isEmbeddedMobile && MobileShowcaseFrameLazy) {
    return (
      <Suspense fallback={null}>
        <MobileShowcaseFrameLazy
          onExitToPath={(path) => {
            if (path && path.startsWith('/')) {
              navigate(path);
            }
          }}
        />
      </Suspense>
    );
  }

  return (
    <>
      {!IS_MOBILE_ONLY && <EmbeddedMobileBridge />}
      <OnboardingTour />
      {!IS_MOBILE_ONLY && CookieConsentBannerLazy && (
        <Suspense fallback={null}>
          <CookieConsentBannerLazy />
        </Suspense>
      )}
      <Routes>
        {/* Root Route: Public Marketing Landing Page for signed-out visitors, /shelf when signed in */}
        <Route path="/" element={<RootEntryRoute />} />

        {/* Public Auth & Legacy Welcome Alias */}
        {!IS_MOBILE_ONLY && LandingPageLazy && (
          <Route
            path="/welcome"
            element={
              <Suspense fallback={null}>
                <LandingPageLazy />
              </Suspense>
            }
          />
        )}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected Accounting Workspace Routes */}
        <Route
          element={
            <ProtectedRoute>
              <BooksDataProvider>
                <Shell />
              </BooksDataProvider>
            </ProtectedRoute>
          }
        >
          <Route path="/shelf" element={<BookshelfPage />} />
          <Route path="/books/:bookId" element={<BookWorkspacePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/recurring" element={<RecurringPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
};

export const App: React.FC = () => {
  // Hash routing (/#/shelf) works on every host, including static hosts with no SPA fallback,
  // so refreshing or opening a direct link never returns a server-side 404.
  const Router = HashRouter;

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LayoutProvider>
          <LanguageProvider>
            <AuthProvider>
              <MobilePreviewProvider>
                <Router>
                  <ErrorBoundary>
                    <OnboardingTourProvider>
                      <AppRoutes />
                    </OnboardingTourProvider>
                  </ErrorBoundary>
                </Router>
              </MobilePreviewProvider>
            </AuthProvider>
          </LanguageProvider>
        </LayoutProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
