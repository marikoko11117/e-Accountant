import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  Camera,
  CheckCircle2,
  Download,
  HardDrive,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  LANDING_CONTENT,
  detectVisitorPlatform,
  getLandingDownloadLinks,
} from '../config/landingContent';
import { ComplianceFooter } from '../components/compliance/ComplianceFooter';

const LandingLowerSectionsLazy = React.lazy(
  () => import('../components/landing/LandingLowerSections')
);

const TRUST_ICONS = {
  'wifi-off': WifiOff,
  'hard-drive': HardDrive,
  camera: Camera,
  'shield-check': ShieldCheck,
} as const;

export const LandingPage: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const { isDark, toggleTheme, prefersReducedMotion } = useTheme();

  const content = LANDING_CONTENT[language] || LANDING_CONTENT.en;
  const links = useMemo(() => getLandingDownloadLinks(), []);
  const platform = useMemo(() => detectVisitorPlatform(), []);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeBubbleId, setActiveBubbleId] = useState<string | null>(null);
  const [downloadInView, setDownloadInView] = useState(false);
  const [downloadNode, setDownloadNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!downloadNode || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setDownloadInView(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.08 }
    );
    observer.observe(downloadNode);
    return () => observer.disconnect();
  }, [downloadNode]);

  // Keep canonical link accurate on client route
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `${window.location.origin}${window.location.pathname}`);
    }
  }, []);

  const scrollToDownload = () => {
    setMobileMenuOpen(false);
    const target = document.getElementById('download');
    if (target) {
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  // Section links must NOT use plain href="#id": the app uses hash routing, so "#features"
  // would be read as the route /features and show the 404 page. Scroll instead.
  const goToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  const isExternalWebUrl =
    links.webAppUrl.startsWith('http://') || links.webAppUrl.startsWith('https://');

  const activeBubble =
    content.hero.bubbles.find((b) => b.id === activeBubbleId) || content.hero.bubbles[0];

  const renderWebAppCta = (label: string, className: string) =>
    isExternalWebUrl ? (
      <a href={links.webAppUrl} className={className} onClick={() => setMobileMenuOpen(false)}>
        <span>{label}</span>
        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
      </a>
    ) : (
      <Link to={links.webAppUrl} className={className} onClick={() => setMobileMenuOpen(false)}>
        <span>{label}</span>
        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
      </Link>
    );

  return (
    <div className="landing-shell min-h-screen text-base leading-relaxed">
      {/* Skip link */}
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
          document.getElementById('main-content')?.scrollIntoView();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] landing-btn-primary px-4 py-2.5 rounded-xl text-sm font-bold"
      >
        {content.skipToContent}
      </a>

      {/* 1. Header */}
      <header className="sticky top-0 z-nav bg-[var(--landing-bg)]/95 border-b border-slate-300/60 dark:border-slate-700/60">
        <div className="max-w-[1100px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 text-base sm:text-lg font-display font-bold tracking-tight text-[var(--landing-text)] min-h-[44px] shrink-0"
          >
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#f7931e] text-[#170933] flex items-center justify-center shadow-sm shrink-0">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </span>
            <span>{content.brandName}</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-[var(--landing-muted)]"
          >
            <a
              href="#features"
              onClick={(e) => goToSection(e, 'features')}
              className="hover:text-[var(--landing-accent-text)] hover:underline underline-offset-4 py-2 whitespace-nowrap"
            >
              {content.nav.features}
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => goToSection(e, 'how-it-works')}
              className="hover:text-[var(--landing-accent-text)] hover:underline underline-offset-4 py-2 whitespace-nowrap"
            >
              {content.nav.howItWorks}
            </a>
            <a
              href="#download"
              onClick={(e) => goToSection(e, 'download')}
              className="hover:text-[var(--landing-accent-text)] hover:underline underline-offset-4 py-2 whitespace-nowrap"
            >
              {content.nav.download}
            </a>
            <a
              href="#faq"
              onClick={(e) => goToSection(e, 'faq')}
              className="hover:text-[var(--landing-accent-text)] hover:underline underline-offset-4 py-2 whitespace-nowrap"
            >
              {content.nav.faq}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Toggle */}
            <div
              role="group"
              aria-label={content.nav.languageToggleLabel}
              className="landing-inset rounded-xl p-1 flex items-center gap-0.5"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[36px] min-w-[36px] px-2 rounded-lg text-xs font-bold ${
                  language === 'en'
                    ? 'landing-btn-primary'
                    : 'text-[var(--landing-muted)] hover:text-[var(--landing-text)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('zh')}
                aria-pressed={language === 'zh'}
                className={`min-h-[36px] min-w-[36px] px-2 rounded-lg text-xs font-bold ${
                  language === 'zh'
                    ? 'landing-btn-primary'
                    : 'text-[var(--landing-muted)] hover:text-[var(--landing-text)]'
                }`}
              >
                中文
              </button>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? content.nav.themeToggleToLight : content.nav.themeToggleToDark}
              className="landing-btn-soft w-11 h-11 rounded-xl inline-flex items-center justify-center shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--landing-accent-text)]" aria-hidden="true" />
              )}
            </button>

            {renderWebAppCta(
              content.nav.openWebApp,
              'hidden md:inline-flex items-center gap-1.5 landing-btn-primary px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-bold whitespace-nowrap'
            )}

            {/* Mobile Hamburger Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-landing-menu"
              aria-label={
                mobileMenuOpen ? content.nav.closeMenuLabel : content.nav.openMenuLabel
              }
              className="md:hidden landing-btn-soft w-11 h-11 rounded-xl inline-flex items-center justify-center shrink-0"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Collapsible Menu */}
        {mobileMenuOpen && (
          <nav
            id="mobile-landing-menu"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-slate-300/60 dark:border-slate-700/60 px-4 py-4 space-y-2 bg-[var(--landing-bg)]"
          >
            <a
              href="#features"
              onClick={(e) => goToSection(e, 'features')}
              className="block py-2.5 px-3 min-h-[44px] rounded-xl text-base font-semibold text-[var(--landing-text)] hover:bg-[var(--landing-surface)]"
            >
              {content.nav.features}
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => goToSection(e, 'how-it-works')}
              className="block py-2.5 px-3 min-h-[44px] rounded-xl text-base font-semibold text-[var(--landing-text)] hover:bg-[var(--landing-surface)]"
            >
              {content.nav.howItWorks}
            </a>
            <a
              href="#download"
              onClick={(e) => goToSection(e, 'download')}
              className="block py-2.5 px-3 min-h-[44px] rounded-xl text-base font-semibold text-[var(--landing-text)] hover:bg-[var(--landing-surface)]"
            >
              {content.nav.download}
            </a>
            <a
              href="#faq"
              onClick={(e) => goToSection(e, 'faq')}
              className="block py-2.5 px-3 min-h-[44px] rounded-xl text-base font-semibold text-[var(--landing-text)] hover:bg-[var(--landing-surface)]"
            >
              {content.nav.faq}
            </a>
            <div className="pt-2">
              {renderWebAppCta(
                content.nav.openWebApp,
                'w-full inline-flex items-center justify-center gap-2 landing-btn-primary px-4 py-3 min-h-[44px] rounded-xl text-sm font-bold'
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* 2. Hero */}
        <section aria-labelledby="hero-headline" className="py-10 sm:py-16 lg:py-20">
          <div className="max-w-[1100px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1
                id="hero-headline"
                className="text-3xl sm:text-4xl lg:text-[2.85rem] font-display font-bold tracking-tight text-[var(--landing-text)] leading-[1.12] text-balance"
              >
                {content.hero.headline}
              </h1>

              <p className="text-base sm:text-lg text-[var(--landing-muted)] leading-relaxed max-w-xl">
                {content.hero.subhead}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#download"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToDownload();
                  }}
                  className="landing-btn-primary px-6 py-3.5 min-h-[48px] rounded-2xl text-sm sm:text-base font-bold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{content.hero.primaryCta}</span>
                </a>

                {renderWebAppCta(
                  content.hero.secondaryCta,
                  'landing-btn-soft px-5 py-3.5 min-h-[48px] rounded-2xl text-sm sm:text-base font-bold inline-flex items-center gap-2 whitespace-nowrap'
                )}
              </div>
            </div>

            {/* HTML/CSS/React Phone Mockup + Floating Interactive Category Bubbles */}
            <div className="lg:col-span-6 relative flex flex-col items-center">
              <div className="relative w-full max-w-[380px] sm:max-w-[430px] flex justify-center">
                {/* Phone frame */}
                <div className="w-full max-w-[320px] sm:max-w-[330px] landing-raised rounded-[2.25rem] p-3.5 relative z-10">
                  <div className="landing-inset rounded-[1.75rem] p-4 space-y-3.5">
                    <div className="flex items-center justify-between border-b border-slate-300/60 dark:border-slate-700/60 pb-2.5">
                      <div>
                        <p className="text-sm font-display font-bold text-[var(--landing-text)]">
                          {content.hero.phoneTitle}
                        </p>
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{content.hero.phoneSubtitle}</span>
                        </p>
                      </div>
                      <div className="w-10 h-1.5 rounded-full bg-slate-400/40" aria-hidden="true" />
                    </div>

                    {/* Cash total card */}
                    <div className="landing-raised rounded-2xl p-3.5 space-y-1">
                      <p className="text-xs text-[var(--landing-muted)]">{content.hero.cashLabel}</p>
                      <p className="text-2xl font-mono font-bold tabular-nums text-[var(--landing-text)]">
                        {content.hero.cashAmount}
                      </p>
                      <p className="text-xs font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                        {content.hero.netLabel}: {content.hero.netAmount}
                      </p>
                    </div>

                    {/* Money-health chips (icon + text, never color alone) */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="landing-raised rounded-2xl p-3 space-y-1">
                        <p className="text-[11px] text-[var(--landing-muted)]">
                          {content.hero.liquidityLabel}
                        </p>
                        <p className="text-base font-mono font-bold tabular-nums text-[var(--landing-text)]">
                          {content.hero.liquidityValue}
                        </p>
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{content.hero.liquidityStatus}</span>
                        </p>
                      </div>

                      <div className="landing-raised rounded-2xl p-3 space-y-1">
                        <p className="text-[11px] text-[var(--landing-muted)]">
                          {content.hero.marginLabel}
                        </p>
                        <p className="text-base font-mono font-bold tabular-nums text-[var(--landing-text)]">
                          {content.hero.marginValue}
                        </p>
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{content.hero.marginStatus}</span>
                        </p>
                      </div>
                    </div>

                    {/* Live bubble selection readout inside phone */}
                    <div className="landing-raised rounded-2xl p-3 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--landing-text)] truncate">
                          {activeBubble.label}
                        </p>
                        <p className="text-[var(--landing-muted)] truncate">
                          {activeBubble.accountHint}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-[var(--landing-accent-text)] shrink-0">
                        {activeBubble.amount}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Soft floating interactive category bubbles (desktop positioned around frame; wrapped neatly on mobile) */}
                <div
                  role="group"
                  aria-label={content.hero.bubblesAriaLabel}
                  className="hidden sm:block"
                >
                  {content.hero.bubbles.map((bubble, idx) => {
                    const posClasses = [
                      'top-6 -left-10',
                      'bottom-24 -left-12 landing-bubble-delay-1',
                      'top-12 -right-10 landing-bubble-delay-2',
                      'bottom-10 -right-8 landing-bubble-delay-3',
                    ][idx];
                    const isSelected = activeBubble.id === bubble.id;
                    return (
                      <button
                        key={bubble.id}
                        type="button"
                        onMouseEnter={() => setActiveBubbleId(bubble.id)}
                        onClick={() => setActiveBubbleId(bubble.id)}
                        aria-pressed={isSelected}
                        className={`landing-bubble landing-raised ${posClasses} ${
                          isSelected ? 'is-active ring-2 ring-[#f7931e]' : ''
                        } absolute z-20 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-left`}
                      >
                        <span className="block text-xs font-bold text-[var(--landing-text)]">
                          {bubble.label}
                        </span>
                        <span className="block font-mono text-xs font-semibold tabular-nums text-[var(--landing-accent-text)]">
                          {bubble.amount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile-safe 2x2 bubble strip directly under mockup (zero overflow at 360px) */}
              <div
                role="group"
                aria-label={content.hero.bubblesAriaLabel}
                className="sm:hidden grid grid-cols-2 gap-2.5 w-full max-w-[320px] mt-4"
              >
                {content.hero.bubbles.map((bubble, idx) => {
                  const isSelected = activeBubble.id === bubble.id;
                  return (
                    <button
                      key={bubble.id}
                      type="button"
                      onClick={() => setActiveBubbleId(bubble.id)}
                      aria-pressed={isSelected}
                      className={`landing-bubble landing-raised landing-bubble-delay-${idx} ${
                        isSelected ? 'is-active ring-2 ring-[#f7931e]' : ''
                      } px-3.5 py-2.5 min-h-[44px] rounded-2xl flex items-center justify-between gap-2`}
                    >
                      <span className="text-xs font-bold text-[var(--landing-text)] truncate">
                        {bubble.label}
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--landing-accent-text)] shrink-0">
                        {bubble.amount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Trust Strip */}
        <section
          aria-label={content.trustStrip.ariaLabel}
          className="border-y border-slate-300/60 dark:border-slate-700/60 bg-[var(--landing-bg)] py-8"
        >
          <div className="max-w-[1100px] mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {content.trustStrip.items.map((item) => {
              const Icon = TRUST_ICONS[item.icon];
              return (
                <div key={item.id} className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)] shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-display font-bold text-[var(--landing-text)]">
                      {item.title}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--landing-muted)] leading-snug mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Lazy-rendered below-the-fold Sections 4-9 (reserved min-height prevents layout shift) */}
        <Suspense fallback={<div className="min-h-[640px]" aria-hidden="true" />}>
          <LandingLowerSectionsLazy
            content={content}
            links={links}
            platform={platform}
            prefersReducedMotion={prefersReducedMotion}
            onDownloadSectionRef={setDownloadNode}
          />
        </Suspense>
      </main>

      {/* 10. Footer (reuses ComplianceFooter + LegalModal + CookieConsentBanner) */}
      <div
        className={`bg-[var(--landing-bg-alt)] ${
          !downloadInView ? 'pb-24 md:pb-8' : 'pb-8'
        }`}
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 pt-2">
          <ComplianceFooter />
        </div>
      </div>

      {/* Mobile sticky bottom Download bar (hides automatically when #download is in view) */}
      {!downloadInView && (
        <div
          aria-label="Quick download bar"
          className="md:hidden fixed bottom-3 inset-x-3 z-nav pointer-events-none"
        >
          <div className="pointer-events-auto landing-raised rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-display font-bold text-[var(--landing-text)] truncate">
                {content.download.stickyBar.label}
              </p>
              <p className="text-xs text-[var(--landing-muted)] truncate">
                {content.download.stickyBar.sublabel}
              </p>
            </div>
            <button
              type="button"
              onClick={scrollToDownload}
              className="landing-btn-primary px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{content.download.stickyBar.cta}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;
