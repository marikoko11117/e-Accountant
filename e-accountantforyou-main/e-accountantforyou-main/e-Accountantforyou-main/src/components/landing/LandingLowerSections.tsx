import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Lock,
  Repeat,
  Scale,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  FeatureIconId,
  LandingContent,
  LandingEnvConfig,
  VisitorPlatform,
} from '../../config/landingContent';
import { usePWAInstall } from '../../hooks/usePWAInstall';

type DemoTabId = 'home' | 'add' | 'activity' | 'reports';

interface LandingLowerSectionsProps {
  content: LandingContent;
  links: LandingEnvConfig;
  platform: VisitorPlatform;
  prefersReducedMotion: boolean;
  onDownloadSectionRef: (node: HTMLElement | null) => void;
}

const FEATURE_ICON_MAP: Record<FeatureIconId, React.ComponentType<{ className?: string }>> = {
  sparkles: Sparkles,
  camera: Camera,
  scale: Scale,
  'book-open': BookOpen,
  activity: Activity,
  repeat: Repeat,
  lock: Lock,
  download: Download,
};

function RevealBlock({
  children,
  className = '',
  prefersReducedMotion,
}: {
  children: React.ReactNode;
  className?: string;
  prefersReducedMotion: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion || visible) {
      setVisible(true);
      return;
    }
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion, visible]);

  return (
    <div
      ref={ref}
      className={`landing-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export const LandingLowerSections: React.FC<LandingLowerSectionsProps> = ({
  content,
  links,
  platform,
  prefersReducedMotion,
  onDownloadSectionRef,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Section 5: Interactive phone demo state
  const [activeTab, setActiveTab] = useState<DemoTabId>('home');
  const [tabAnimating, setTabAnimating] = useState(false);
  const [addMode, setAddMode] = useState<'in' | 'out'>('in');
  const [addAmount, setAddAmount] = useState<number>(content.demo.addView.presetAmounts[1] || 180);
  const tabRefs = useRef<Record<DemoTabId, HTMLButtonElement | null>>({
    home: null,
    add: null,
    activity: null,
    reports: null,
  });

  // Section 8: Download interaction feedback
  const [copiedSha, setCopiedSha] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [pwaNotice, setPwaNotice] = useState<string | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  const demoTabs: DemoTabId[] = ['home', 'add', 'activity', 'reports'];

  const handleSelectTab = (next: DemoTabId) => {
    if (next === activeTab) return;
    if (prefersReducedMotion) {
      setActiveTab(next);
      return;
    }
    setTabAnimating(true);
    window.setTimeout(() => {
      setActiveTab(next);
      setTabAnimating(false);
    }, 100);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % demoTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + demoTabs.length) % demoTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = demoTabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = demoTabs[nextIdx];
      handleSelectTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    }
  };

  const copyText = async (value: string, onDone: () => void) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onDone();
    } catch {
      // Ignore clipboard rejection silently
    }
  };

  const resolvedAbsoluteApkUrl =
    links.apkUrl && typeof window !== 'undefined'
      ? new URL(links.apkUrl, window.location.origin).toString()
      : '';

  const handleShareApk = async () => {
    if (!resolvedAbsoluteApkUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: content.brandName,
          text: content.download.androidCard.subtitle,
          url: resolvedAbsoluteApkUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await copyText(resolvedAbsoluteApkUrl, () => {
      setShareFeedback(content.download.copiedText);
      window.setTimeout(() => setShareFeedback(null), 2000);
    });
  };

  const handleInstallPwa = async () => {
    setPwaNotice(null);
    const accepted = await install();
    if (!accepted) {
      setPwaNotice(content.download.pwaCard.browserHint);
    }
  };

  const isExternalWebUrl =
    links.webAppUrl.startsWith('http://') || links.webAppUrl.startsWith('https://');

  const apkAvailable = Boolean(links.apkUrl);
  const playAvailable = Boolean(links.playUrl);
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Order cards so the visitor's platform card is highlighted first while all 4 stay visible
  const cardOrder: Array<'android' | 'pwa' | 'browser' | 'play'> =
    platform === 'ios'
      ? ['pwa', 'browser', 'android', 'play']
      : platform === 'android'
        ? ['android', 'pwa', 'play', 'browser']
        : ['browser', 'android', 'pwa', 'play'];

  const renderAndroidCard = (isHighlighted: boolean) => {
    const c = content.download.androidCard;
    return (
      <article
        key="android"
        aria-labelledby="download-android-title"
        className={`landing-raised rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 ${
          isHighlighted ? 'ring-2 ring-[#f7931e]' : ''
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)] shrink-0">
                <Smartphone className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                {isHighlighted && (
                  <p className="text-xs font-semibold text-[var(--landing-accent-text)] inline-flex items-center gap-1 mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{content.download.recommendedBadge}</span>
                  </p>
                )}
                <h3
                  id="download-android-title"
                  className="text-lg font-display font-bold text-[var(--landing-text)]"
                >
                  {c.title}
                </h3>
                <p className="text-sm text-[var(--landing-muted)] mt-1 leading-relaxed">
                  {c.subtitle}
                </p>
              </div>
            </div>
            {!apkAvailable && (
              <span className="text-xs font-semibold text-[var(--landing-muted)] shrink-0 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{content.download.comingSoonBadge}</span>
              </span>
            )}
          </div>

          {apkAvailable ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={links.apkUrl}
                  download="e-accountant.apk"
                  className="landing-btn-primary px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{c.downloadBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={() =>
                    void copyText(resolvedAbsoluteApkUrl, () => {
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    })
                  }
                  className="landing-btn-soft px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  {copiedLink ? (
                    <Check className="w-4 h-4 text-emerald-800 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? content.download.copiedText : c.copyLinkBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareApk()}
                  aria-label={canWebShare ? c.shareBtn : `${c.shareBtn} (${c.copyLinkBtn})`}
                  className="landing-btn-soft px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{shareFeedback || c.shareBtn}</span>
                </button>
              </div>

              <dl className="landing-inset rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-[var(--landing-muted)]">{c.versionLabel}</dt>
                  <dd className="font-mono font-semibold text-[var(--landing-text)] mt-0.5">
                    {links.apkVersion || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--landing-muted)]">{c.sizeLabel}</dt>
                  <dd className="font-mono font-semibold text-[var(--landing-text)] mt-0.5">
                    {links.apkSize || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--landing-muted)]">{c.minAndroidLabel}</dt>
                  <dd className="font-semibold text-[var(--landing-text)] mt-0.5">
                    {c.minAndroidValue}
                  </dd>
                </div>
              </dl>

              {links.apkSha256 && (
                <div className="landing-inset rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--landing-muted)]">
                      {c.shaLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(links.apkSha256, () => {
                          setCopiedSha(true);
                          window.setTimeout(() => setCopiedSha(false), 2000);
                        })
                      }
                      className="landing-btn-soft px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedSha ? (
                        <Check className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedSha ? content.download.copiedText : c.copyShaBtn}</span>
                    </button>
                  </div>
                  <p className="font-mono text-xs text-[var(--landing-text)] break-all select-all">
                    {links.apkSha256}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="landing-inset px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold text-[var(--landing-muted)] cursor-not-allowed inline-flex items-center gap-2 opacity-80"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{c.comingSoonBtn}</span>
              </button>
              <p className="text-sm text-[var(--landing-muted)] leading-relaxed">
                {c.comingSoonNote}
              </p>
              <p className="text-xs text-[var(--landing-muted)]">
                {c.minAndroidLabel}: {c.minAndroidValue}
              </p>
            </div>
          )}

          {/* Expandable 4-step APK install guide */}
          <div className="border-t border-slate-300/60 dark:border-slate-700/60 pt-4">
            <button
              type="button"
              aria-expanded={installGuideOpen}
              aria-controls="apk-install-steps"
              onClick={() => setInstallGuideOpen((prev) => !prev)}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left text-sm font-semibold text-[var(--landing-accent-text)] hover:underline"
            >
              <span>{c.installGuideToggle}</span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  installGuideOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {installGuideOpen && (
              <div id="apk-install-steps" className="mt-3 space-y-3 text-sm">
                <ol className="list-decimal pl-5 space-y-1.5 text-[var(--landing-text)] leading-relaxed">
                  {c.installSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>

                <div className="landing-inset rounded-2xl p-3.5 space-y-1.5 text-xs text-[var(--landing-muted)] leading-relaxed">
                  <p className="font-semibold text-[var(--landing-text)] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{c.warningTitle}</span>
                  </p>
                  <p>{c.warningNote}</p>
                </div>

                <p className="text-xs font-medium text-[var(--landing-text)] leading-relaxed">
                  {c.backupReminder}
                </p>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const renderPwaCard = (isHighlighted: boolean) => {
    const c = content.download.pwaCard;
    return (
      <article
        key="pwa"
        aria-labelledby="download-pwa-title"
        className={`landing-raised rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 ${
          isHighlighted ? 'ring-2 ring-[#f7931e]' : ''
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)] shrink-0">
              <HardDrive className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              {isHighlighted && (
                <p className="text-xs font-semibold text-[var(--landing-accent-text)] inline-flex items-center gap-1 mb-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{content.download.recommendedBadge}</span>
                </p>
              )}
              <h3
                id="download-pwa-title"
                className="text-lg font-display font-bold text-[var(--landing-text)]"
              >
                {c.title}
              </h3>
              <p className="text-sm text-[var(--landing-muted)] mt-1 leading-relaxed">
                {c.subtitle}
              </p>
            </div>
          </div>

          {isInstalled ? (
            <div className="landing-inset rounded-2xl p-3.5 flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{c.installedText}</span>
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="landing-btn-primary px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{c.installBtn}</span>
            </button>
          ) : (
            <p className="text-sm text-[var(--landing-muted)] leading-relaxed">{c.browserHint}</p>
          )}

          {pwaNotice && (
            <p className="text-xs text-[var(--landing-muted)]">{pwaNotice}</p>
          )}

          {/* Clear iOS / iPadOS instructions */}
          <div
            className={`landing-inset rounded-2xl p-4 space-y-2 ${
              platform === 'ios' ? 'ring-1 ring-[#f7931e]/50' : ''
            }`}
          >
            <h4 className="text-sm font-bold text-[var(--landing-text)]">{c.iosHeading}</h4>
            <p className="text-xs font-medium text-[var(--landing-muted)] leading-relaxed">
              {c.iosNoApkNote}
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-xs text-[var(--landing-text)] leading-relaxed">
              {c.iosSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </article>
    );
  };

  const renderBrowserCard = (isHighlighted: boolean) => {
    const c = content.download.browserCard;
    return (
      <article
        key="browser"
        aria-labelledby="download-browser-title"
        className={`landing-raised rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 ${
          isHighlighted ? 'ring-2 ring-[#f7931e]' : ''
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)] shrink-0">
              <Globe className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              {isHighlighted && (
                <p className="text-xs font-semibold text-[var(--landing-accent-text)] inline-flex items-center gap-1 mb-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{content.download.recommendedBadge}</span>
                </p>
              )}
              <h3
                id="download-browser-title"
                className="text-lg font-display font-bold text-[var(--landing-text)]"
              >
                {c.title}
              </h3>
              <p className="text-sm text-[var(--landing-muted)] mt-1 leading-relaxed">
                {c.subtitle}
              </p>
            </div>
          </div>
          <p className="text-xs text-[var(--landing-muted)] leading-relaxed">{c.note}</p>
        </div>

        <div>
          {isExternalWebUrl ? (
            <a
              href={links.webAppUrl}
              className="landing-btn-primary px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <span>{c.openBtn}</span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <Link
              to={links.webAppUrl}
              className="landing-btn-primary px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <span>{c.openBtn}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>
      </article>
    );
  };

  const renderPlayCard = (isHighlighted: boolean) => {
    const c = content.download.playCard;
    return (
      <article
        key="play"
        aria-labelledby="download-play-title"
        className={`landing-raised rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 ${
          isHighlighted ? 'ring-2 ring-[#f7931e]' : ''
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)] shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="download-play-title"
                  className="text-lg font-display font-bold text-[var(--landing-text)]"
                >
                  {c.title}
                </h3>
                <p className="text-sm text-[var(--landing-muted)] mt-1 leading-relaxed">
                  {c.subtitle}
                </p>
              </div>
            </div>
            {!playAvailable && (
              <span className="text-xs font-semibold text-[var(--landing-muted)] shrink-0 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{content.download.comingSoonBadge}</span>
              </span>
            )}
          </div>

          {!playAvailable && (
            <p className="text-sm text-[var(--landing-muted)] leading-relaxed">
              {c.comingSoonNote}
            </p>
          )}
        </div>

        <div>
          {playAvailable ? (
            <a
              href={links.playUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="landing-btn-soft px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center gap-2"
            >
              <span>{c.openBtn}</span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="landing-inset px-5 py-3 min-h-[44px] rounded-xl text-sm font-bold text-[var(--landing-muted)] cursor-not-allowed inline-flex items-center gap-2 opacity-80"
            >
              <span>{content.download.comingSoonBadge}</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  const cardRenderers: Record<'android' | 'pwa' | 'browser' | 'play', (hl: boolean) => React.ReactNode> = {
    android: renderAndroidCard,
    pwa: renderPwaCard,
    browser: renderBrowserCard,
    play: renderPlayCard,
  };

  return (
    <>
      {/* 4. Features Grid (alternating background) */}
      <section
        id="features"
        aria-labelledby="features-heading"
        className="scroll-mt-20 py-14 sm:py-20 bg-[var(--landing-bg-alt)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 space-y-10">
          <RevealBlock prefersReducedMotion={prefersReducedMotion} className="max-w-2xl space-y-3">
            <h2
              id="features-heading"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
            >
              {content.features.heading}
            </h2>
            <p className="text-base text-[var(--landing-muted)] leading-relaxed">
              {content.features.subheading}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {content.features.items.map((item) => {
              const Icon = FEATURE_ICON_MAP[item.icon];
              return (
                <RevealBlock key={item.id} prefersReducedMotion={prefersReducedMotion}>
                  <article className="landing-raised rounded-2xl p-5 h-full space-y-3">
                    <div className="w-10 h-10 rounded-xl landing-inset flex items-center justify-center text-[var(--landing-accent-text)]">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-display font-bold text-[var(--landing-text)]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--landing-muted)] leading-relaxed">
                      {item.description}
                    </p>
                  </article>
                </RevealBlock>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Interactive Phone Demo */}
      <section
        id="interactive-demo"
        aria-labelledby="demo-heading"
        className="scroll-mt-20 py-14 sm:py-20 bg-[var(--landing-bg)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <RevealBlock
              prefersReducedMotion={prefersReducedMotion}
              className="lg:col-span-5 space-y-5"
            >
              <h2
                id="demo-heading"
                className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
              >
                {content.demo.heading}
              </h2>
              <p className="text-base text-[var(--landing-muted)] leading-relaxed">
                {content.demo.subheading}
              </p>

              {/* Tab selector buttons */}
              <div
                role="tablist"
                aria-label={content.demo.tablistLabel}
                className="landing-inset rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5"
              >
                {demoTabs.map((tabId, idx) => {
                  const selected = activeTab === tabId;
                  return (
                    <button
                      key={tabId}
                      ref={(el) => {
                        tabRefs.current[tabId] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`demo-tab-${tabId}`}
                      aria-selected={selected}
                      aria-controls={`demo-panel-${tabId}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => handleSelectTab(tabId)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                        selected
                          ? 'landing-btn-primary'
                          : 'text-[var(--landing-muted)] hover:text-[var(--landing-text)]'
                      }`}
                    >
                      {content.demo.tabs[tabId]}
                    </button>
                  );
                })}
              </div>
            </RevealBlock>

            {/* Phone Mockup Shell */}
            <div className="lg:col-span-7 flex justify-center">
              <div className="w-full max-w-[390px] landing-raised rounded-[2.25rem] p-3.5 sm:p-4">
                <div className="landing-inset rounded-[1.75rem] p-4 sm:p-5 space-y-4">
                  {/* Top speaker notch & title */}
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-300/60 dark:border-slate-700/60">
                    <span className="font-display font-bold text-sm text-[var(--landing-text)]">
                      {content.brandName} · {content.demo.tabs[activeTab]}
                    </span>
                    <div className="w-12 h-1.5 rounded-full bg-slate-400/40" aria-hidden="true" />
                  </div>

                  {/* Active tab panel (200ms transition) */}
                  <div
                    role="tabpanel"
                    id={`demo-panel-${activeTab}`}
                    aria-labelledby={`demo-tab-${activeTab}`}
                    className={`min-h-[340px] transition-all duration-200 ease-out ${
                      tabAnimating && !prefersReducedMotion
                        ? 'opacity-0 translate-y-1'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    {activeTab === 'home' && (
                      <div className="space-y-4">
                        <p className="text-xs font-semibold text-[var(--landing-muted)]">
                          {content.demo.homeView.periodLabel}
                        </p>
                        <div className="landing-raised rounded-2xl p-4 space-y-1">
                          <p className="text-xs text-[var(--landing-muted)]">
                            {content.demo.homeView.cashTitle}
                          </p>
                          <p className="text-2xl font-mono font-bold tabular-nums text-[var(--landing-text)]">
                            {content.demo.homeView.cashValue}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="landing-raised rounded-2xl p-3.5 space-y-1">
                            <p className="text-xs text-[var(--landing-muted)]">
                              {content.demo.homeView.owedToYouTitle}
                            </p>
                            <p className="text-base font-mono font-bold tabular-nums text-[var(--landing-text)]">
                              {content.demo.homeView.owedToYouValue}
                            </p>
                          </div>
                          <div className="landing-raised rounded-2xl p-3.5 space-y-1">
                            <p className="text-xs text-[var(--landing-muted)]">
                              {content.demo.homeView.youOweTitle}
                            </p>
                            <p className="text-base font-mono font-bold tabular-nums text-[var(--landing-text)]">
                              {content.demo.homeView.youOweValue}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{content.demo.homeView.booksCheckOk}</span>
                        </div>

                        <div className="space-y-2 pt-1">
                          <p className="text-xs font-semibold text-[var(--landing-muted)]">
                            {content.demo.homeView.healthHeading}
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {content.demo.homeView.healthMetrics.map((m) => (
                              <div key={m.label} className="landing-raised rounded-xl p-2.5">
                                <p className="text-[11px] text-[var(--landing-muted)] truncate">
                                  {m.label}
                                </p>
                                <p className="text-sm font-mono font-bold tabular-nums text-[var(--landing-text)]">
                                  {m.value}
                                </p>
                                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{m.statusText}</span>
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'add' && (
                      <div className="space-y-3.5">
                        {/* Money in / Money out toggle */}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setAddMode('in')}
                            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                              addMode === 'in' ? 'landing-btn-primary' : 'landing-btn-soft'
                            }`}
                          >
                            <ArrowDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{content.demo.addView.modeMoneyIn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddMode('out')}
                            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                              addMode === 'out' ? 'landing-btn-primary' : 'landing-btn-soft'
                            }`}
                          >
                            <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{content.demo.addView.modeMoneyOut}</span>
                          </button>
                        </div>

                        {/* Sample amount presets */}
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-[var(--landing-muted)]">
                            {content.demo.addView.amountLabel}
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {content.demo.addView.presetAmounts.map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setAddAmount(amt)}
                                className={`min-h-[40px] rounded-xl font-mono text-xs font-bold tabular-nums ${
                                  addAmount === amt ? 'landing-btn-primary' : 'landing-btn-soft'
                                }`}
                              >
                                ${amt.toFixed(0)}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* "What will change" plain-English debit/credit preview */}
                        <div className="landing-raised rounded-2xl p-3.5 space-y-2.5">
                          <p className="text-xs font-bold text-[var(--landing-accent-text)]">
                            {content.demo.addView.previewHeading}
                          </p>

                          <div className="space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-[var(--landing-text)]">
                                  {addMode === 'in'
                                    ? content.demo.addView.moneyInFrom
                                    : content.demo.addView.moneyOutFrom}
                                </p>
                                <p className="text-[var(--landing-muted)]">
                                  {content.demo.addView.upLabel} · {content.demo.addView.debitWord}
                                </p>
                              </div>
                              <span className="font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                                +${addAmount.toFixed(2)}
                              </span>
                            </div>

                            <div className="border-t border-slate-300/50 dark:border-slate-700/50 pt-2 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-[var(--landing-text)]">
                                  {addMode === 'in'
                                    ? content.demo.addView.moneyInTo
                                    : content.demo.addView.moneyOutTo}
                                </p>
                                <p className="text-[var(--landing-muted)]">
                                  {addMode === 'in'
                                    ? content.demo.addView.upLabel
                                    : content.demo.addView.downLabel}{' '}
                                  · {content.demo.addView.creditWord}
                                </p>
                              </div>
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  addMode === 'in'
                                    ? 'text-emerald-800 dark:text-emerald-300'
                                    : 'text-rose-800 dark:text-rose-300'
                                }`}
                              >
                                {addMode === 'in' ? '+' : '-'}${addAmount.toFixed(2)}
                              </span>
                            </div>
                          </div>

                          <p className="text-[11px] text-[var(--landing-muted)] pt-1 leading-relaxed">
                            {content.demo.addView.balanceRuleNote}
                          </p>
                        </div>
                      </div>
                    )}

                    {activeTab === 'activity' && (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-[var(--landing-muted)]">
                          {content.demo.activityView.heading}
                        </p>
                        <ul className="space-y-2.5">
                          {content.demo.activityView.entries.map((entry) => (
                            <li
                              key={entry.id}
                              className="landing-raised rounded-2xl p-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[var(--landing-text)] truncate">
                                  {entry.title}
                                </p>
                                <p className="text-xs text-[var(--landing-muted)]">
                                  {entry.date} · {entry.category} · {entry.status}
                                </p>
                              </div>
                              <span
                                className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                                  entry.direction === 'in'
                                    ? 'text-emerald-800 dark:text-emerald-300'
                                    : 'text-[var(--landing-text)]'
                                }`}
                              >
                                {entry.amount}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeTab === 'reports' && (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-[var(--landing-muted)]">
                          {content.demo.reportsView.heading}
                        </p>

                        <div className="landing-raised rounded-2xl p-3.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[var(--landing-text)]">
                              {content.demo.reportsView.trialBalanceTitle}
                            </span>
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{content.demo.reportsView.trialBalanceStatus}</span>
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums">
                            <div>
                              <span className="text-[var(--landing-muted)] block font-sans">
                                {content.demo.reportsView.debitsLabel}
                              </span>
                              <span className="font-bold text-[var(--landing-text)]">
                                {content.demo.reportsView.debitsValue}
                              </span>
                            </div>
                            <div>
                              <span className="text-[var(--landing-muted)] block font-sans">
                                {content.demo.reportsView.creditsLabel}
                              </span>
                              <span className="font-bold text-[var(--landing-text)]">
                                {content.demo.reportsView.creditsValue}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="landing-raised rounded-2xl p-3.5 space-y-2 text-xs">
                          <p className="font-bold text-[var(--landing-text)]">
                            {content.demo.reportsView.incomeStatementTitle}
                          </p>
                          <div className="flex justify-between">
                            <span className="text-[var(--landing-muted)]">
                              {content.demo.reportsView.revenueLabel}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[var(--landing-text)]">
                              {content.demo.reportsView.revenueValue}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[var(--landing-muted)]">
                              {content.demo.reportsView.expensesLabel}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[var(--landing-text)]">
                              {content.demo.reportsView.expensesValue}
                            </span>
                          </div>
                          <div className="border-t border-slate-300/60 dark:border-slate-700/60 pt-2 flex justify-between font-bold">
                            <span className="text-[var(--landing-text)]">
                              {content.demo.reportsView.netIncomeLabel}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--landing-accent-text)]">
                              {content.demo.reportsView.netIncomeValue}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-[var(--landing-muted)]">
                          {content.demo.reportsView.exportHint}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Decorative bottom tap bar inside phone mockup */}
                  <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-300/60 dark:border-slate-700/60">
                    {demoTabs.map((tabId) => {
                      const isActive = activeTab === tabId;
                      return (
                        <button
                          key={tabId}
                          type="button"
                          tabIndex={-1}
                          aria-hidden="true"
                          onClick={() => handleSelectTab(tabId)}
                          className={`min-h-[38px] rounded-xl text-[11px] font-bold transition-colors ${
                            isActive
                              ? 'text-[var(--landing-accent-text)] landing-raised'
                              : 'text-[var(--landing-muted)] hover:text-[var(--landing-text)]'
                          }`}
                        >
                          {content.demo.tabs[tabId]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. How It Works (3 steps) */}
      <section
        id="how-it-works"
        aria-labelledby="how-heading"
        className="scroll-mt-20 py-14 sm:py-20 bg-[var(--landing-bg-alt)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 space-y-10">
          <RevealBlock prefersReducedMotion={prefersReducedMotion} className="max-w-2xl space-y-3">
            <h2
              id="how-heading"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
            >
              {content.howItWorks.heading}
            </h2>
            <p className="text-base text-[var(--landing-muted)] leading-relaxed">
              {content.howItWorks.subheading}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {content.howItWorks.steps.map((step) => (
              <RevealBlock key={step.number} prefersReducedMotion={prefersReducedMotion}>
                <article className="landing-raised rounded-3xl p-6 h-full flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <span className="font-mono text-sm font-bold text-[var(--landing-accent-text)]">
                      {step.number}. {step.title}
                    </span>
                    <p className="text-sm text-[var(--landing-muted)] leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  {/* Pure HTML/CSS mini visual */}
                  <div className="landing-inset rounded-2xl p-4 space-y-1">
                    <p className="text-sm font-mono font-bold text-[var(--landing-text)]">
                      {step.visualLabel}
                    </p>
                    <p className="text-xs text-[var(--landing-muted)]">{step.visualDetail}</p>
                  </div>
                </article>
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* 7. No Jargon Band */}
      <section
        aria-labelledby="no-jargon-heading"
        className="py-14 sm:py-20 bg-[var(--landing-bg)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 space-y-10">
          <RevealBlock prefersReducedMotion={prefersReducedMotion} className="max-w-2xl space-y-3">
            <h2
              id="no-jargon-heading"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
            >
              {content.noJargon.heading}
            </h2>
            <p className="text-base text-[var(--landing-muted)] leading-relaxed">
              {content.noJargon.subheading}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {content.noJargon.pairs.map((pair) => (
              <RevealBlock key={pair.plain} prefersReducedMotion={prefersReducedMotion}>
                <div className="landing-raised rounded-2xl p-5 space-y-2 h-full">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-lg font-display font-bold text-[var(--landing-text)]">
                      {pair.plain}
                    </span>
                    <span className="text-sm font-mono font-semibold text-[var(--landing-accent-text)]">
                      = {pair.accountingTerm}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--landing-muted)] leading-relaxed">
                    {pair.explanation}
                  </p>
                </div>
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* 8. DOWNLOAD SECTION */}
      <section
        id="download"
        ref={onDownloadSectionRef}
        aria-labelledby="download-heading"
        className="scroll-mt-20 py-14 sm:py-20 bg-[var(--landing-bg-alt)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 space-y-10">
          <RevealBlock prefersReducedMotion={prefersReducedMotion} className="max-w-2xl space-y-3">
            <h2
              id="download-heading"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
            >
              {content.download.heading}
            </h2>
            <p className="text-base text-[var(--landing-muted)] leading-relaxed">
              {content.download.subheading}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {cardOrder.map((cardKey, index) => cardRenderers[cardKey](index === 0))}
          </div>
        </div>
      </section>

      {/* 9. FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="scroll-mt-20 py-14 sm:py-20 bg-[var(--landing-bg)]"
      >
        <div className="max-w-[1100px] mx-auto px-4 sm:px-6 space-y-8">
          <RevealBlock prefersReducedMotion={prefersReducedMotion} className="max-w-2xl space-y-3">
            <h2
              id="faq-heading"
              className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-[var(--landing-text)] text-balance"
            >
              {content.faq.heading}
            </h2>
            <p className="text-base text-[var(--landing-muted)] leading-relaxed">
              {content.faq.subheading}
            </p>
          </RevealBlock>

          <div className="space-y-3">
            {content.faq.items.map((item) => (
              <details
                key={item.id}
                className="landing-raised rounded-2xl p-4 sm:p-5 group"
              >
                <summary className="list-none cursor-pointer min-h-[44px] flex items-center justify-between gap-4 text-base font-display font-bold text-[var(--landing-text)]">
                  <span>{item.question}</span>
                  <ChevronDown
                    className="w-5 h-5 text-[var(--landing-accent-text)] shrink-0 transition-transform duration-200 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 pt-3 border-t border-slate-300/50 dark:border-slate-700/50 text-sm sm:text-base text-[var(--landing-muted)] leading-relaxed">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
};

export default LandingLowerSections;
