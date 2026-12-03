import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getFunctions, type Functions } from 'firebase/functions';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { IS_MOBILE_ONLY } from './mobileMode';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function nonPlaceholderEnv(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.startsWith('your_') ||
    trimmed.includes('your-project-id') ||
    trimmed === 'remixed-project-id'
  ) {
    return '';
  }
  return trimmed;
}

const resolvedConfig = {
  apiKey:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_API_KEY) ||
    firebaseAppletConfig.apiKey ||
    '',
  authDomain:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
    firebaseAppletConfig.authDomain ||
    '',
  projectId:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_PROJECT_ID) ||
    firebaseAppletConfig.projectId ||
    '',
  storageBucket:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
    firebaseAppletConfig.storageBucket ||
    '',
  messagingSenderId:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
    firebaseAppletConfig.messagingSenderId ||
    '',
  appId:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_APP_ID) ||
    firebaseAppletConfig.appId ||
    '',
  measurementId:
    nonPlaceholderEnv(import.meta.env && import.meta.env.VITE_FIREBASE_MEASUREMENT_ID) ||
    firebaseAppletConfig.measurementId ||
    '',
  firestoreDatabaseId: firebaseAppletConfig.firestoreDatabaseId || '(default)',
};

export const isFirebaseConfigured =
  !IS_MOBILE_ONLY &&
  Boolean(resolvedConfig.apiKey && resolvedConfig.projectId && resolvedConfig.appId);

export const FIREBASE_RUNTIME_SUMMARY = {
  projectId: isFirebaseConfigured ? resolvedConfig.projectId : 'local-on-device',
  firestoreDatabaseId: isFirebaseConfigured
    ? resolvedConfig.firestoreDatabaseId
    : 'device-local-vault',
  authDomain: isFirebaseConfigured ? resolvedConfig.authDomain : 'local-device',
  webAppId: isFirebaseConfigured ? resolvedConfig.appId : 'local-only',
  androidPackageId: 'com.eaccountant.app',
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let functions: Functions | null = null;
let offlinePersistenceEnabled = false;
let authPersistenceMode: 'indexedDB' | 'localStorage' | 'memory' = 'localStorage';

if (isFirebaseConfigured) {
  try {
    const firebaseWebConfig = {
      apiKey: resolvedConfig.apiKey,
      authDomain: resolvedConfig.authDomain,
      projectId: resolvedConfig.projectId,
      storageBucket: resolvedConfig.storageBucket,
      messagingSenderId: resolvedConfig.messagingSenderId,
      appId: resolvedConfig.appId,
      ...(resolvedConfig.measurementId ? { measurementId: resolvedConfig.measurementId } : {}),
    };

    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseWebConfig);
    auth = getAuth(app);

    try {
      db = initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        resolvedConfig.firestoreDatabaseId
      );
      offlinePersistenceEnabled = true;
    } catch {
      db = getFirestore(app, resolvedConfig.firestoreDatabaseId);
      offlinePersistenceEnabled = false;
    }

    storage = getStorage(app);
    functions = getFunctions(app);
  } catch (err) {
    console.error('Failed to initialize Firebase SDK:', err);
  }
}

export async function ensureAuthPersistence(): Promise<'indexedDB' | 'localStorage' | 'memory'> {
  if (!auth) {
    authPersistenceMode = 'localStorage';
    return authPersistenceMode;
  }

  try {
    await setPersistence(auth, browserLocalPersistence);
    authPersistenceMode = 'indexedDB';
    return authPersistenceMode;
  } catch {
    try {
      await setPersistence(auth, browserSessionPersistence);
      authPersistenceMode = 'localStorage';
      return authPersistenceMode;
    } catch {
      await setPersistence(auth, inMemoryPersistence);
      authPersistenceMode = 'memory';
      return authPersistenceMode;
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', errInfo);
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration. Firestore client is offline.');
    }
    return false;
  }
}

export { app, auth, db, storage, functions, offlinePersistenceEnabled, authPersistenceMode };
