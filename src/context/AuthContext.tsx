import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  isDemoModeEnabled,
  ensureCleanDemoBootState,
  clearDemoMockDatabases,
} from '../config/demoMode';
import { setActivePreferenceContext } from '../utils/userPreferences';

export type AuthProviderKind = 'local-pin' | 'local-password' | 'demo' | null;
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

export interface LocalProfileSummary {
  uid: string;
  displayName: string;
  email: string;
  hasPin: boolean;
  createdAt: string;
  lastSignedInAt?: string;
}

interface StoredLocalAccount extends LocalProfileSummary {
  passwordHash: string;
  pinHash?: string;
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
  createLocalAccount: (input: CreateLocalAccountInput) => Promise<void>;
  signInWithPin: (uid: string, pin: string) => Promise<void>;
  updateAccountPin: (pin: string | null) => Promise<void>;
  deleteLocalProfile: (uid: string) => void;
  signOut: () => Promise<void>;
  signInAsDemo: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_PROFILES_KEY = 'e_accountant_local_accounts_v1';
const ACTIVE_LOCAL_SESSION_KEY = 'e_accountant_active_local_session_v1';
const DEMO_STORAGE_KEY = 'e_accountant_demo_user';
const EXPLICIT_SIGNOUT_KEY = 'e_accountant_explicit_signout';
const PIN_LOCK_STORAGE_KEY = 'e_accountant_mobile_pin_v1';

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

async function hashSecret(secret: string): Promise<string> {
  const normalized = `eacc_v1:${secret}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(normalized);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

function readStoredProfiles(): StoredLocalAccount[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredProfiles(profiles: StoredLocalAccount[]): void {
  try {
    localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(profiles));
  } catch (err) {
    console.error('Failed saving local accounts:', err);
  }
}

function toProfileSummary(acc: StoredLocalAccount): LocalProfileSummary {
  return {
    uid: acc.uid,
    displayName: acc.displayName,
    email: acc.email,
    hasPin: Boolean(acc.pinHash),
    createdAt: acc.createdAt,
    lastSignedInAt: acc.lastSignedInAt,
  };
}

function toAuthUser(acc: StoredLocalAccount, provider: 'local-pin' | 'local-password'): AuthUser {
  return {
    uid: acc.uid,
    email: acc.email,
    displayName: acc.displayName,
    provider,
    emailVerified: true,
    hasPin: Boolean(acc.pinHash),
    isDemo: false,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [localProfiles, setLocalProfiles] = useState<LocalProfileSummary[]>(() =>
    readStoredProfiles().map(toProfileSummary)
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [authProvider, setAuthProvider] = useState<AuthProviderKind>(null);
  const [persistenceMode, setPersistenceMode] = useState<PersistenceKind>('device-local');

  useEffect(() => {
    const demoModeActive = isDemoModeEnabled();
    if (demoModeActive) {
      ensureCleanDemoBootState();
    } else if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    }

    const profiles = readStoredProfiles();
    setLocalProfiles(profiles.map(toProfileSummary));

    const explicitSignedOut = localStorage.getItem(EXPLICIT_SIGNOUT_KEY) === 'true';
    if (explicitSignedOut) {
      setUser(null);
      setIsDemo(false);
      setAuthProvider(null);
      setPersistenceMode('device-local');
      setActivePreferenceContext(null);
      setLoading(false);
      return;
    }

    const rawSession = localStorage.getItem(ACTIVE_LOCAL_SESSION_KEY);
    if (rawSession) {
      try {
        const session = JSON.parse(rawSession) as {
          uid?: string;
          provider?: 'local-pin' | 'local-password';
        };
        const matched = profiles.find((p) => p.uid === session.uid);
        if (matched) {
          const kind = session.provider || (matched.pinHash ? 'local-pin' : 'local-password');
          setUser(toAuthUser(matched, kind));
          setIsDemo(false);
          setAuthProvider(kind);
          setPersistenceMode('device-local');
          setActivePreferenceContext(matched.uid);
          setLoading(false);
          return;
        }
      } catch {
        localStorage.removeItem(ACTIVE_LOCAL_SESSION_KEY);
      }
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
  }, []);

  const persistSessionForAccount = (
    acc: StoredLocalAccount,
    provider: 'local-pin' | 'local-password'
  ) => {
    localStorage.removeItem(EXPLICIT_SIGNOUT_KEY);
    localStorage.removeItem(DEMO_STORAGE_KEY);
    localStorage.setItem(
      ACTIVE_LOCAL_SESSION_KEY,
      JSON.stringify({ uid: acc.uid, provider })
    );
    setUser(toAuthUser(acc, provider));
    setIsDemo(false);
    setAuthProvider(provider);
    setPersistenceMode('device-local');
    setActivePreferenceContext(acc.uid);
  };

  const createLocalAccount = async ({
    displayName,
    email,
    password,
    pin,
  }: CreateLocalAccountInput) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim() || cleanEmail.split('@')[0] || 'User';
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Enter a valid email address.');
    }
    if (!password || password.length < 10) {
      throw new Error('Password must be at least 10 characters.');
    }
    if (pin && !/^\d{4}$/.test(pin)) {
      throw new Error('Quick unlock PIN must be exactly 4 digits.');
    }

    const profiles = readStoredProfiles();
    if (profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error('An account with this email already exists on this device. Sign in instead.');
    }

    const passwordHash = await hashSecret(password);
    const pinHash = pin ? await hashSecret(pin) : undefined;
    const slug = cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'user';
    const uid = `local_${slug}_${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    const record: StoredLocalAccount = {
      uid,
      displayName: cleanName,
      email: cleanEmail,
      passwordHash,
      pinHash,
      hasPin: Boolean(pinHash),
      createdAt: now,
      lastSignedInAt: now,
    };

    const nextProfiles = [record, ...profiles];
    writeStoredProfiles(nextProfiles);
    setLocalProfiles(nextProfiles.map(toProfileSummary));

    if (pin) {
      localStorage.setItem(PIN_LOCK_STORAGE_KEY, pin);
    }

    persistSessionForAccount(record, pin ? 'local-pin' : 'local-password');
  };

  const signUp = async (
    email: string,
    password: string,
    displayName?: string,
    pin?: string
  ) => {
    const cleanEmail = email.trim();
    const cleanName = (displayName || cleanEmail.split('@')[0] || 'User').trim();
    await createLocalAccount({
      displayName: cleanName,
      email: cleanEmail,
      password,
      pin,
    });
  };

  const signIn = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const profiles = readStoredProfiles();
    const matched = profiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!matched) {
      throw new Error('No account matches that email on this device.');
    }
    const candidateHash = await hashSecret(password);
    if (candidateHash !== matched.passwordHash) {
      throw new Error('Incorrect password for this account.');
    }

    const updatedProfiles = profiles.map((p) =>
      p.uid === matched.uid ? { ...p, lastSignedInAt: new Date().toISOString() } : p
    );
    writeStoredProfiles(updatedProfiles);
    setLocalProfiles(updatedProfiles.map(toProfileSummary));

    persistSessionForAccount(matched, 'local-password');
  };

  const signInWithPin = async (uid: string, pin: string) => {
    if (!/^\d{4}$/.test(pin)) {
      throw new Error('Enter your 4-digit numeric PIN.');
    }
    const profiles = readStoredProfiles();
    const matched = profiles.find((p) => p.uid === uid);
    if (!matched) {
      throw new Error('Selected local profile was not found on this device.');
    }
    if (!matched.pinHash) {
      throw new Error('This profile does not have a 4-digit PIN set yet. Sign in with password.');
    }
    const candidatePinHash = await hashSecret(pin);
    if (candidatePinHash !== matched.pinHash) {
      throw new Error('Incorrect 4-digit PIN. Please try again.');
    }

    const updatedProfiles = profiles.map((p) =>
      p.uid === matched.uid ? { ...p, lastSignedInAt: new Date().toISOString() } : p
    );
    writeStoredProfiles(updatedProfiles);
    setLocalProfiles(updatedProfiles.map(toProfileSummary));

    persistSessionForAccount(matched, 'local-pin');
  };

  const updateAccountPin = async (pin: string | null) => {
    if (!user || isDemo) return;
    if (pin !== null && !/^\d{4}$/.test(pin)) {
      throw new Error('PIN must be 4 numeric digits.');
    }

    const pinHash = pin ? await hashSecret(pin) : undefined;
    const profiles = readStoredProfiles();
    const updated = profiles.map((p) =>
      p.uid === user.uid ? { ...p, pinHash, hasPin: Boolean(pinHash) } : p
    );
    writeStoredProfiles(updated);
    setLocalProfiles(updated.map(toProfileSummary));

    if (pin) {
      localStorage.setItem(PIN_LOCK_STORAGE_KEY, pin);
    } else {
      localStorage.removeItem(PIN_LOCK_STORAGE_KEY);
    }

    setUser((prev) => (prev ? { ...prev, hasPin: Boolean(pin) } : prev));
  };

  const deleteLocalProfile = (uid: string) => {
    const profiles = readStoredProfiles();
    const filtered = profiles.filter((p) => p.uid !== uid);
    writeStoredProfiles(filtered);
    setLocalProfiles(filtered.map(toProfileSummary));
    if (user?.uid === uid) {
      localStorage.removeItem(ACTIVE_LOCAL_SESSION_KEY);
      localStorage.setItem(EXPLICIT_SIGNOUT_KEY, 'true');
      setUser(null);
      setAuthProvider(null);
    }
  };

  const signOut = async () => {
    localStorage.setItem(EXPLICIT_SIGNOUT_KEY, 'true');
    localStorage.removeItem(ACTIVE_LOCAL_SESSION_KEY);
    localStorage.removeItem(DEMO_STORAGE_KEY);
    if (isDemo && isDemoModeEnabled()) {
      clearDemoMockDatabases();
    }
    setActivePreferenceContext(null);
    setUser(null);
    setIsDemo(false);
    setAuthProvider(null);
    setPersistenceMode('device-local');
  };

  const signInAsDemo = () => {
    if (!isDemoModeEnabled()) return;
    localStorage.removeItem(EXPLICIT_SIGNOUT_KEY);
    localStorage.removeItem(ACTIVE_LOCAL_SESSION_KEY);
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
        isLocalOnly: true,
        authProvider,
        persistenceMode,
        localProfiles,
        signIn,
        signUp,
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
