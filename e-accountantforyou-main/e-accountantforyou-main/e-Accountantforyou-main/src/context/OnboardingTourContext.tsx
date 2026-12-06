import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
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

  const isAuthRoute =
    location.pathname.startsWith('/login') || location.pathname.startsWith('/register');

  // Always read the live pathname from a ref so effects below do not re-run on every route change.
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  // Launch at most once per signed-in user. Previously this effect depended on location.pathname,
  // so each step's own navigation (e.g. -> /accounts) re-triggered it and reset the tour to step 1.
  const autoLaunchedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (authLoading || !user || isAuthRoute) return;

    const storageKey = getStorageKey();
    const done = localStorage.getItem(storageKey) === 'true';
    const explicitlyRequested = sessionStorage.getItem('e_accountant_open_tour') === 'true';
    setHasCompletedTour(done);

    if (explicitlyRequested) {
      sessionStorage.removeItem('e_accountant_open_tour');
      autoLaunchedForRef.current = user.uid;
      setCurrentStepIndex(0);
      setIsOpen(true);
      return;
    }

    if (done || autoLaunchedForRef.current === user.uid) return;

    const timer = setTimeout(() => {
      autoLaunchedForRef.current = user.uid;
      setCurrentStepIndex(0);
      setIsOpen(true);
    }, 450);
    return () => clearTimeout(timer);
  }, [authLoading, user, isAuthRoute, getStorageKey]);

  // Navigate to a step's preferredRoute ONLY when the user moves to a different step.
  // - not on first open (the tour overlays whatever screen the user is on, no hijacking)
  // - not on unrelated route changes (react-router's `navigate` identity changes with every route,
  //   so it must not be an effect dependency; we read it through a ref instead)
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const prevStepIndexRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      prevStepIndexRef.current = null;
      return;
    }
    const prev = prevStepIndexRef.current;
    prevStepIndexRef.current = currentStepIndex;
    if (prev === null || prev === currentStepIndex) return;

    const step = ONBOARDING_TOUR_STEPS[currentStepIndex];
    if (step?.preferredRoute && pathnameRef.current !== step.preferredRoute) {
      navigateRef.current(step.preferredRoute);
    }
  }, [isOpen, currentStepIndex]);

  const markFinished = useCallback(() => {
    localStorage.setItem(getStorageKey(), 'true');
    setHasCompletedTour(true);
    setIsOpen(false);
  }, [getStorageKey]);

  const startTour = useCallback(
    (stepIndex = 0) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, stepIndex));
      setCurrentStepIndex(clamped);
      setIsOpen(true); // the step-change effect handles navigation to the step's route
    },
    []
  );

  const nextStep = useCallback(() => {
    if (currentStepIndex >= ONBOARDING_TOUR_STEPS.length - 1) {
      markFinished();
      return;
    }
    setCurrentStepIndex(currentStepIndex + 1);
  }, [currentStepIndex, markFinished]);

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
