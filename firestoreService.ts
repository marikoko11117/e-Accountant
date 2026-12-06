import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc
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

export async function saveFirestoreDocument(userId: string, collectionName: string, docId: string, data: Record<string, any>): Promise<void> {
  if (!canUseFirestore(userId)) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await setDoc(docRef, stripUndefined({ ...data, updatedAt: new Date().toISOString() }), { merge: true });
  } catch (err) {
    console.warn(`Failed to save Firestore document in ${collectionName}:`, err);
  }
}

export async function deleteFirestoreDocument(userId: string, collectionName: string, docId: string): Promise<void> {
  if (!canUseFirestore(userId)) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await deleteDoc(docRef);
  } catch (err) {
    console.warn(`Failed to delete Firestore document in ${collectionName}:`, err);
  }
}
