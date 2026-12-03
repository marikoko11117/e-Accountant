import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle2, X, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ONBOARDING_TOUR_STEPS, useOnboardingTour } from '../../context/OnboardingTourContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SPOTLIGHT_PADDING = 10;
const CARD_WIDTH = 420;
const VIEWPORT_MARGIN = 16;

export const OnboardingTour: React.FC = () => {
  const {
    isOpen,
    currentStepIndex,
    currentStep,
    totalSteps,
    nextStep,
    prevStep,
    goToStep,
    completeTour,
    skipTour,
  } = useOnboardingTour();
  const { t } = useLanguage();
  const { prefersReducedMotion } = useTheme();
  const navigate = useNavigate();

  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(280);

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep?.targetSelector) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: Math.max(8, rect.top - SPOTLIGHT_PADDING),
      left: Math.max(8, rect.left - SPOTLIGHT_PADDING),
      width: rect.width + SPOTLIGHT_PADDING * 2,
      height: rect.height + SPOTLIGHT_PADDING * 2,
    });
  }, [isOpen, currentStep]);

  useEffect(() => {
    if (!isOpen) return;

    const selector = currentStep?.targetSelector;
    let rafId: number | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const findAndMeasure = () => {
      if (selector) {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (el && el.offsetParent !== null) {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        }
      }
      measureTarget();
      settleTimer = setTimeout(measureTarget, 220);
    };

    rafId = requestAnimationFrame(findAndMeasure);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (settleTimer !== null) clearTimeout(settleTimer);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [isOpen, currentStepIndex, currentStep, measureTarget, prefersReducedMotion]);

  useEffect(() => {
    if (!isOpen || !cardRef.current) return;
    setCardHeight(cardRef.current.offsetHeight || 280);
  }, [isOpen, currentStepIndex, targetRect]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skipTour();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextStep();
      } else if (e.key === 'ArrowLeft' && currentStepIndex > 0) {
        e.preventDefault();
        prevStep();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentStepIndex, nextStep, prevStep, skipTour]);

  if (!isOpen) return null;

  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === totalSteps - 1;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const effectiveCardWidth = Math.min(CARD_WIDTH, vw - VIEWPORT_MARGIN * 2);

  const computeCardPosition = (): React.CSSProperties => {
    if (!targetRect || currentStep.placement === 'center' || vw < 640) {
      return {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: effectiveCardWidth,
        maxHeight: 'calc(100vh - 32px)',
      };
    }

    const gap = 16;
    const placement = currentStep.placement || 'right';

    let top = targetRect.top + targetRect.height + gap;
    let left = targetRect.left + targetRect.width / 2 - effectiveCardWidth / 2;

    if (placement === 'right') {
      const rightSpace = vw - (targetRect.left + targetRect.width + gap);
      if (rightSpace >= effectiveCardWidth + VIEWPORT_MARGIN) {
        left = targetRect.left + targetRect.width + gap;
        top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
      }
    } else if (placement === 'left') {
      const leftSpace = targetRect.left - gap;
      if (leftSpace >= effectiveCardWidth + VIEWPORT_MARGIN) {
        left = targetRect.left - effectiveCardWidth - gap;
        top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
      }
    } else if (placement === 'top') {
      top = targetRect.top - cardHeight - gap;
    }

    if (top + cardHeight > vh - VIEWPORT_MARGIN) {
      const aboveTop = targetRect.top - cardHeight - gap;
      top = aboveTop >= VIEWPORT_MARGIN ? aboveTop : vh - cardHeight - VIEWPORT_MARGIN;
    }

    top = Math.max(VIEWPORT_MARGIN, Math.min(vh - cardHeight - VIEWPORT_MARGIN, top));
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - effectiveCardWidth - VIEWPORT_MARGIN, left));

    return {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: effectiveCardWidth,
      maxHeight: 'calc(100vh - 32px)',
    };
  };

  const handleActionRoute = (route: string) => {
    completeTour();
    navigate(route);
  };

  return (
    <div
      className="fixed inset-0 z-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={skipTour}
        aria-hidden="true"
      >
        <defs>
          <mask id="onboarding-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="16"
                ry="16"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.56)"
          mask="url(#onboarding-spotlight-mask)"
        />
      </svg>

      {targetRect && (
        <div
          className="fixed pointer-events-none rounded-2xl border-2 border-brand-500 transition-all duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      )}

      <div
        ref={cardRef}
        style={computeCardPosition()}
        onClick={(e) => e.stopPropagation()}
        className="fixed neo-card p-5 sm:p-6 space-y-4 z-modal transition-all duration-200 overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-mono font-semibold text-brand-600 dark:text-brand-400">
            {t(currentStep.kickerKey)}
          </span>

          <button
            type="button"
            onClick={skipTour}
            className="neo-btn min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center space-x-1 whitespace-nowrap"
            aria-label={t('tour.skip')}
          >
            <span>{t('tour.skip')}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2">
          <h2
            id="onboarding-tour-title"
            className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white tracking-tight text-balance"
          >
            {t(currentStep.titleKey)}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t(currentStep.descKey)}
          </p>
        </div>

        <div
          className="flex items-center gap-2 pt-1"
          role="tablist"
          aria-label={t('tour.progressAria')}
        >
          {ONBOARDING_TOUR_STEPS.map((s, index) => {
            const active = index === currentStepIndex;
            const visited = index < currentStepIndex;
            const stepAria = t('tour.stepAria')
              .replace('{step}', String(index + 1))
              .replace('{title}', t(s.titleKey));

            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={stepAria}
                onClick={() => goToStep(index)}
                className={`h-2.5 rounded-full transition-all ${
                  active
                    ? 'flex-1 bg-brand-600'
                    : visited
                      ? 'w-6 bg-brand-500/45'
                      : 'w-5 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            onClick={prevStep}
            disabled={isFirst}
            className="neo-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold inline-flex items-center space-x-1 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{t('tour.back')}</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {currentStep.actionButton && (
              <button
                type="button"
                onClick={() => handleActionRoute(currentStep.actionButton!.route)}
                className="neo-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold text-brand-600 dark:text-brand-400 inline-flex items-center space-x-1.5 whitespace-nowrap"
              >
                <span>{t(currentStep.actionButton.labelKey)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={completeTour}
                className="neo-btn-primary min-h-[44px] px-5 py-2 text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t('tour.done')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={nextStep}
                className="neo-btn-primary min-h-[44px] px-5 py-2 text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap"
              >
                <span>{t('tour.next')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingTour;
