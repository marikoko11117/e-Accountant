import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { firebaseAuth } from '../lib/firebase';
import {
  isDemoModeEnabled,
  ensureCleanDemoBootState,
  clearDemoMockDatabases,
} from '../config/demoMode';
import { setActivePreferenceContext } from '../utils/userPreferences';

// On-device screen-lock PIN (not part of the Firebase account). Same storage key the Settings
// page and the lock screen already use.
const MOBILE_PIN_KEY = 'e_accountant_mobile_pin';
const MOBILE_PIN_EVENT = 'e-accountant:mobile-pin-updated';

function hasSavedMobilePin(): boolean {
  try {
    return Boolean(localStorage.getItem(MOBILE_PIN_KEY));
  } catch {
    return false;
  }
}

function setSavedMobilePin(pin: string | null): void {
  try {
    if (pin && /^\d{4}$/.test(pin)) {
      localStorage.setItem(MOBILE_PIN_KEY, pin);
    } else {
      localStorage.removeItem(MOBILE_PIN_KEY);
    }
    window.dispatchEvent(new CustomEvent(MOBILE_PIN_EVENT));
  } catch {
    /* ignore */
  }
}


export type AuthProviderKind = 'firebase' | 'demo' | null;
export type PersistenceKind = 'device-local' | 'demo';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  provider?: AuthProviderKind;
  emailVerified?: boolean;
  hasPin?: boolean;
  isDemo?: boolean;
}

/** Kept so existing screens compile. Firebase accounts live in the cloud, not on the device. */
export interface LocalProfileSummary {
  uid: string;
  displayName: string;
  email: string;
  hasPin: boolean;
  createdAt: string;
  lastSignedInAt?: string;
}

interface CreateLocalAccountInput {
  displayName: string;
  email: string;
  password: string;
  pin?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isDemo: boolean;
  isLocalOnly: boolean;
  authProvider: AuthProviderKind;
  persistenceMode: PersistenceKind;
  localProfiles: LocalProfileSummary[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string, pin?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  /** Error from a Google redirect sign-in that failed while the app was reloading. */
  redirectError: unknown;
  clearRedirectError: () => void;
  createLocalAccount: (input: CreateLocalAccountInput) => Promise<void>;
  signInWithPin: (uid: string, pin: string) => Promise<void>;
  updateAccountPin: (pin: string | null) => Promise<void>;
  deleteLocalProfile: (uid: string) => void;
  signOut: () => Promise<void>;
  signInAsDemo: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEMO_STORAGE_KEY = 'e_accountant_demo_user';
const NO_LOCAL_PROFILES: LocalProfileSummary[] = [];

function createDemoTesterUser(): AuthUser {
  return {
    uid: 'demo-tester-01',
    email: 'demo.tester@e-accountant.app',
    displayName: 'Demo Tester',
    provider: 'demo',
    emailVerified: true,
    hasPin: false,
    isDemo: true,
  };
}

function normalizeDemoUser(raw: AuthUser): AuthUser {
  if (
    raw.uid === 'demo-practitioner-01' ||
    raw.email === 'carmencadenza@gmail.com' ||
    raw.displayName === 'Carmen Cadenza, CPA'
  ) {
    return createDemoTesterUser();
  }
  return {
    ...raw,
    provider: 'demo',
    emailVerified: true,
    hasPin: false,
    isDemo: true,
  };
}

function toAuthUser(fu: FirebaseUser): AuthUser {
  return {
    uid: fu.uid,
    email: fu.email,
    displayName: fu.displayName || fu.email?.split('@')[0] || null,
    photoURL: fu.photoURL,
    provider: 'firebase',
    emailVerified: fu.emailVerified,
    hasPin: hasSavedMobilePin(),
    isDemo: false,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [authProvider, setAuthProvider] = useState<AuthProviderKind>(null);
  const [persistenceMode, setPersistenceMode] = useState<PersistenceKind>('device-local');
  const [redirectError, setRedirectError] = useState<unknown>(null);

  const applyFirebaseUser = useCallback((fu: FirebaseUser) => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    setUser(toAuthUser(fu));
    setIsDemo(false);
    setAuthProvider('firebase');
    setPersistenceMode('device-local');
    setActivePreferenceContext(fu.uid);
  }, []);

  useEffect(() => {
    const demoModeActive = isDemoModeEnabled();
    if (demoModeActive) {
      ensureCleanDemoBootState();
    } else if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    }

    // 1) Finish a Google sign-in that started with signInWithRedirect (no-op on a normal page load).
    //    Errors are kept so the sign-in screen can show them.
    const redirectDone: Promise<void> = getRedirectResult(firebaseAuth)
      .then((result) => {
        if (result?.user) applyFirebaseUser(result.user);
      })
      .catch((err) => {
        console.error('Google redirect sign-in failed:', err);
        setRedirectError(err);
      });

    // 2) onAuthStateChanged is the single source of truth. `loading` stays true (so ProtectedRoute
    //    shows its spinner and no page queries Firestore) until the redirect result has been handled
    //    AND Firebase has reported whether someone is signed in.
    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      (fu) => {
        if (fu) {
          applyFirebaseUser(fu);
          setLoading(false);
          return;
        }

        void redirectDone.then(() => {
          // A redirect result may have signed the user in while we waited.
          if (firebaseAuth.currentUser) {
            applyFirebaseUser(firebaseAuth.currentUser);
            setLoading(false);
            return;
          }

          const savedDemo = demoModeActive ? localStorage.getItem(DEMO_STORAGE_KEY) : null;
          if (savedDemo) {
            try {
              const parsed = normalizeDemoUser(JSON.parse(savedDemo) as AuthUser);
              localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(parsed));
              setUser(parsed);
              setIsDemo(true);
              setAuthProvider('demo');
              setPersistenceMode('demo');
              setActivePreferenceContext(parsed.uid);
              setLoading(false);
              return;
            } catch {
              localStorage.removeItem(DEMO_STORAGE_KEY);
            }
          }

          setUser(null);
          setIsDemo(false);
          setAuthProvider(null);
          setPersistenceMode('device-local');
          setActivePreferenceContext(null);
          setLoading(false);
        });
      },
      (err) => {
        console.error('Firebase auth state error:', err);
        setUser(null);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [applyFirebaseUser]);

  const signUp = async (
    email: string,
    password: string,
    _displayName?: string,
    pin?: string
  ) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Enter a valid email address.');
    }
    if (!password || password.length < 10) {
      throw new Error('Password must be at least 10 characters.');
    }
    if (pin && !/^\d{4}$/.test(pin)) {
      throw new Error('Quick unlock PIN must be exactly 4 digits.');
    }

    const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
    if (pin) {
      setSavedMobilePin(pin);
    }
    applyFirebaseUser(cred.user);
  };

  const createLocalAccount = async ({ displayName, email, password, pin }: CreateLocalAccountInput) => {
    await signUp(email, password, displayName, pin);
  };

  const signIn = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    applyFirebaseUser(cred.user);
  };

  // "Continue with Google": full-page redirect. The page leaves and comes back, so there is nothing to
  // await here; the session is completed by getRedirectResult()/onAuthStateChanged in the effect above.
  const signInWithGoogle = async () => {
    setRedirectError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithRedirect(firebaseAuth, provider);
  };

  const clearRedirectError = useCallback(() => setRedirectError(null), []);

  // PIN sign-in without a password cannot create a Firebase session, so it is no longer offered.
  // The PIN still works as the on-device screen lock once you are signed in.
  const signInWithPin = async () => {
    throw new Error('Sign in with your email and password.');
  };

  const updateAccountPin = async (pin: string | null) => {
    if (!user || isDemo) return;
    if (pin !== null && !/^\d{4}$/.test(pin)) {
      throw new Error('PIN must be 4 numeric digits.');
    }
    setSavedMobilePin(pin);
    setUser((prev) => (prev ? { ...prev, hasPin: Boolean(pin) } : prev));
  };

  // Local-only profiles no longer exist. Clearing this device's local data is handled by the caller;
  // the Firebase account itself is not deleted here.
  const deleteLocalProfile = (_uid: string) => {
    void _uid;
  };

  const signOut = async () => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    if (isDemo && isDemoModeEnabled()) {
      clearDemoMockDatabases();
    }
    try {
      await firebaseSignOut(firebaseAuth);
    } catch (err) {
      console.error('Firebase sign-out failed:', err);
    }
    setActivePreferenceContext(null);
    setUser(null);
    setIsDemo(false);
    setAuthProvider(null);
    setPersistenceMode('device-local');
  };

  const signInAsDemo = () => {
    if (!isDemoModeEnabled()) return;
    clearDemoMockDatabases();
    const demoTester = createDemoTesterUser();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoTester));
    setActivePreferenceContext(demoTester.uid);
    setUser(demoTester);
    setIsDemo(true);
    setAuthProvider('demo');
    setPersistenceMode('demo');
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemo,
        // Accounts are in Firebase Auth; bookkeeping data itself is still stored on this device.
        isLocalOnly: true,
        authProvider,
        persistenceMode,
        localProfiles: NO_LOCAL_PROFILES,
        signIn,
        signUp,
        signInWithGoogle,
        redirectError,
        clearRedirectError,
        createLocalAccount,
        signInWithPin,
        updateAccountPin,
        deleteLocalProfile,
        signOut,
        signInAsDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
