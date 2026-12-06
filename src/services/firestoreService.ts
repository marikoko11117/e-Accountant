import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  type Unsubscribe,
  type DocumentData,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db, firebaseAuth } from '../lib/firebase';

/**
 * Firestore rejects `undefined` anywhere in a document ("Unsupported field value: undefined").
 * Recursively drop undefined values (keys with undefined are omitted; array items become null).
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => (v === undefined ? null : stripUndefined(v))) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

/** Only talk to Firestore when the Firebase-authenticated user matches the requested user. */
function canUseFirestore(userId: string): boolean {
  return Boolean(db && userId && firebaseAuth.currentUser?.uid === userId);
}

export async function fetchFirestoreCollection<T>(userId: string, collectionName: string): Promise<T[] | null> {
  if (!canUseFirestore(userId)) return null;
  try {
    const colRef = collection(db, 'users', userId, collectionName);
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    console.warn(`Failed to fetch Firestore collection ${collectionName}:`, err);
    return null;
  }
}

export async function saveFirestoreDocument(
  userId: string,
  collectionName: string,
  docId: string,
  data: Record<string, any>
): Promise<boolean> {
  if (!canUseFirestore(userId)) {
    console.warn(`Firestore save skipped (auth mismatch) for ${collectionName}/${docId}`);
    return false;
  }
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    const payload = stripUndefined({ ...data, id: docId, updatedAt: new Date().toISOString() });
    await setDoc(docRef, payload, { merge: true });
    return true;
  } catch (err) {
    console.error(`Failed to save Firestore document in ${collectionName}/${docId}:`, err);
    return false;
  }
}

export async function deleteFirestoreDocument(
  userId: string,
  collectionName: string,
  docId: string
): Promise<void> {
  if (!canUseFirestore(userId)) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await deleteDoc(docRef);
  } catch (err) {
    console.warn(`Failed to delete Firestore document in ${collectionName}:`, err);
  }
}

/** All known user-scoped subcollections under users/{uid}/. */
const USER_DATA_COLLECTIONS = [
  'accounts',
  'books',
  'entities',
  'coaRules',
  'entries',
  'receipts',
  'recurring',
  'notes',
  'meta',
  'preferences',
  'journal',
  'journalEntries',
] as const;

/**
 * Permanently deletes every document in the user's Firestore data collections.
 * Does not delete the Firebase Auth account itself (caller may sign the user out after).
 */
export async function deleteAllUserFirestoreData(userId: string): Promise<void> {
  if (!canUseFirestore(userId) || !db) return;

  for (const collectionName of USER_DATA_COLLECTIONS) {
    try {
      const colRef = collection(db, 'users', userId, collectionName);
      const snap = await getDocs(colRef);
      if (snap.empty) continue;
      // Delete in parallel batches of reasonable size
      const docs = snap.docs;
      const batchSize = 40;
      for (let i = 0; i < docs.length; i += batchSize) {
        const slice = docs.slice(i, i + batchSize);
        await Promise.all(slice.map((d) => deleteDoc(d.ref)));
      }
    } catch (err) {
      console.warn(`Failed to clear Firestore collection ${collectionName}:`, err);
    }
  }

  // Best-effort: remove a top-level user profile doc if one exists
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch {
    // no top-level doc or permission — ignore
  }
}

export type CollectionChangeHandler<T> = (payload: {
  docs: T[];
  added: T[];
  modified: T[];
  removed: string[];
  fromCache: boolean;
  hasPendingWrites: boolean;
}) => void;

/**
 * Live listener for a user-scoped collection.
 * - Applies only real remote changes (skips hasPendingWrites from our own writes).
 * - Call the returned unsubscribe on logout / unmount.
 */
export function subscribeToCollection<T extends { id?: string }>(
  userId: string,
  collectionName: string,
  onChange: CollectionChangeHandler<T>
): Unsubscribe | null {
  if (!canUseFirestore(userId)) return null;

  const colRef = collection(db, 'users', userId, collectionName);

  return onSnapshot(
    colRef,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot<DocumentData>) => {
      const docs = snap.docs.map((d) => {
        const data = { ...(d.data() as object), id: d.id } as T;
        return data;
      });

      // Still notify callers about pending local writes (so UI can show "Syncing…"),
      // but only apply full server-confirmed docs when hasPendingWrites is false.
      if (snap.metadata.hasPendingWrites) {
        onChange({
          docs,
          added: [],
          modified: [],
          removed: [],
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: true,
        });
        return;
      }

      const added: T[] = [];
      const modified: T[] = [];
      const removed: string[] = [];

      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          added.push({ ...(change.doc.data() as object), id: change.doc.id } as T);
        } else if (change.type === 'modified') {
          modified.push({ ...(change.doc.data() as object), id: change.doc.id } as T);
        } else if (change.type === 'removed') {
          removed.push(change.doc.id);
        }
      });

      onChange({
        docs,
        added,
        modified,
        removed,
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (err) => {
      console.warn(`Firestore listener error on ${collectionName}:`, err);
    }
  );
}
