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
): Promise<void> {
  if (!canUseFirestore(userId)) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await setDoc(docRef, stripUndefined({ ...data, updatedAt: new Date().toISOString() }), { merge: true });
  } catch (err) {
    console.warn(`Failed to save Firestore document in ${collectionName}:`, err);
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
      // Skip snapshots that only reflect our own pending local writes to avoid loops.
      if (snap.metadata.hasPendingWrites) {
        return;
      }

      const docs = snap.docs.map((d) => {
        const data = d.data() as T;
        // Ensure id is present even if the stored document omitted it.
        if (data && typeof data === 'object' && !(data as any).id) {
          (data as any).id = d.id;
        }
        return data;
      });

      const added: T[] = [];
      const modified: T[] = [];
      const removed: string[] = [];

      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as T;
          if (data && !(data as any).id) (data as any).id = change.doc.id;
          added.push(data);
        } else if (change.type === 'modified') {
          const data = change.doc.data() as T;
          if (data && !(data as any).id) (data as any).id = change.doc.id;
          modified.push(data);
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
