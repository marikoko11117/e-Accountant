import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { TranslationKey } from '../locales/translations';

const TOUR_STORAGE_PREFIX = 'e_accountant_tour_done_v2_';

export interface TourStep {
  id: string;
  kickerKey: TranslationKey;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  actionButton?: { labelKey: TranslationKey; route: string };
  targetSelector?: string;
  preferredRoute?: string;
  placement?: 'bottom' | 'top' | 'right' | 'left' | 'center';
}

/**
 * Concise 3-screen introduction covering guided recording, account tagging, and entry-backed reports.
 * Avoids duplicating the Dashboard first-run checklist.
 */
export const ONBOARDING_TOUR_STEPS: TourStep[] = [
  {
    id: 'guided-recording',
    kickerKey: 'tour.step1Kicker',
    titleKey: 'tour.step1Title',
    descKey: 'tour.step1Desc',
    actionButton: { labelKey: 'tour.step1Btn', route: '/journal?new=1' },
    targetSelector: '[data-tour="nav-journal"]',
    preferredRoute: '/journal',
    placement: 'right',
  },
  {
    id: 'account-tagging',
    kickerKey: 'tour.step2Kicker',
    titleKey: 'tour.step2Title',
    descKey: 'tour.step2Desc',
    actionButton: { labelKey: 'tour.step2Btn', route: '/accounts' },
    targetSelector: '[data-tour="nav-accounts"]',
    preferredRoute: '/accounts',
    placement: 'right',
  },
  {
    id: 'live-reports',
    kickerKey: 'tour.step3Kicker',
    titleKey: 'tour.step3Title',
    descKey: 'tour.step3Desc',
    actionButton: { labelKey: 'tour.step3Btn', route: '/reports' },
    targetSelector: '[data-tour="nav-reports"]',
    preferredRoute: '/reports',
    placement: 'right',
  },
];

interface OnboardingTourContextValue {
  isOpen: boolean;
  currentStepIndex: number;
  currentStep: TourStep;
  totalSteps: number;
  hasCompletedTour: boolean;
  startTour: (stepIndex?: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  completeTour: () => void;
  skipTour: () => void;
  resetTour: () => void;
}

const OnboardingTourContext = createContext<OnboardingTourContextValue | undefined>(undefined);

export const OnboardingTourProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [hasCompletedTour, setHasCompletedTour] = useState(true);

  const getStorageKey = useCallback(() => {
    return `${TOUR_STORAGE_PREFIX}${user?.uid || 'guest'}`;
  }, [user?.uid]);

  // Auto-launch on first workspace visit when user has not completed or skipped the tour
  useEffect(() => {
    if (authLoading || !user) return;
    const isAuthRoute =
      location.pathname.startsWith('/login') || location.pathname.startsWith('/register');
    if (isAuthRoute) return;

    const storageKey = getStorageKey();
    const done = localStorage.getItem(storageKey) === 'true';
    const explicitlyRequested = sessionStorage.getItem('e_accountant_open_tour') === 'true';
    setHasCompletedTour(done);

    if (explicitlyRequested) {
      sessionStorage.removeItem('e_accountant_open_tour');
      setCurrentStepIndex(0);
      setIsOpen(true);
      return;
    }

    if (!done) {
      const timer = setTimeout(() => {
        setCurrentStepIndex(0);
        setIsOpen(true);
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [authLoading, user, location.pathname, getStorageKey]);

  // Navigate to step's preferredRoute when moving through steps if needed
  useEffect(() => {
    if (!isOpen) return;
    const step = ONBOARDING_TOUR_STEPS[currentStepIndex];
    if (step?.preferredRoute && location.pathname !== step.preferredRoute) {
      navigate(step.preferredRoute);
    }
  }, [isOpen, currentStepIndex, location.pathname, navigate]);

  const markFinished = useCallback(() => {
    localStorage.setItem(getStorageKey(), 'true');
    setHasCompletedTour(true);
    setIsOpen(false);
  }, [getStorageKey]);

  const startTour = useCallback(
    (stepIndex = 0) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, stepIndex));
      const targetStep = ONBOARDING_TOUR_STEPS[clamped];
      if (targetStep?.preferredRoute && location.pathname !== targetStep.preferredRoute) {
        navigate(targetStep.preferredRoute);
      }
      setCurrentStepIndex(clamped);
      setIsOpen(true);
    },
    [location.pathname, navigate]
  );

  const nextStep = useCallback(() => {
    setCurrentStepIndex((prev) => {
      if (prev >= ONBOARDING_TOUR_STEPS.length - 1) {
        markFinished();
        return prev;
      }
      return prev + 1;
    });
  }, [markFinished]);

  const prevStep = useCallback(() => {
    setCurrentStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goToStep = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, index));
    setCurrentStepIndex(clamped);
  }, []);

  const resetTour = useCallback(() => {
    localStorage.removeItem(getStorageKey());
    setHasCompletedTour(false);
    startTour(0);
  }, [getStorageKey, startTour]);

  return (
    <OnboardingTourContext.Provider
      value={{
        isOpen,
        currentStepIndex,
        currentStep: ONBOARDING_TOUR_STEPS[currentStepIndex] || ONBOARDING_TOUR_STEPS[0],
        totalSteps: ONBOARDING_TOUR_STEPS.length,
        hasCompletedTour,
        startTour,
        nextStep,
        prevStep,
        goToStep,
        completeTour: markFinished,
        skipTour: markFinished,
        resetTour,
      }}
    >
      {children}
    </OnboardingTourContext.Provider>
  );
};

export function useOnboardingTour(): OnboardingTourContextValue {
  const ctx = useContext(OnboardingTourContext);
  if (!ctx) {
    throw new Error('useOnboardingTour must be used within an OnboardingTourProvider');
  }
  return ctx;
}
