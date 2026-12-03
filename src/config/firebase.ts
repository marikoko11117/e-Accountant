import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import type { Functions } from 'firebase/functions';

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

// Local-only mode: zero Firebase API keys or cloud project secrets are embedded in client bundles.
export const FIREBASE_RUNTIME_SUMMARY = {
  projectId: 'local-on-device',
  firestoreDatabaseId: 'device-local-vault',
  authDomain: 'local-device',
  webAppId: 'local-only',
  androidPackageId: 'com.eaccountant.app',
};

export const isFirebaseConfigured = false;

const app: FirebaseApp | null = null;
const auth: Auth | null = null;
const db: Firestore | null = null;
const storage: FirebaseStorage | null = null;
const functions: Functions | null = null;
const offlinePersistenceEnabled = false;
const authPersistenceMode: 'indexedDB' | 'localStorage' | 'memory' = 'localStorage';

export async function ensureAuthPersistence(): Promise<'indexedDB' | 'localStorage' | 'memory'> {
  return authPersistenceMode;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  return false;
}

export { app, auth, db, storage, functions, offlinePersistenceEnabled, authPersistenceMode };
