import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';

export async function fetchFirestoreCollection<T>(userId: string, collectionName: string): Promise<T[] | null> {
  if (!db || !userId) return null;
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
  if (!db || !userId) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await setDoc(docRef, { ...data, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (err) {
    console.warn(`Failed to save Firestore document in ${collectionName}:`, err);
  }
}

export async function deleteFirestoreDocument(userId: string, collectionName: string, docId: string): Promise<void> {
  if (!db || !userId) return;
  try {
    const docRef = doc(db, 'users', userId, collectionName, docId);
    await deleteDoc(docRef);
  } catch (err) {
    console.warn(`Failed to delete Firestore document in ${collectionName}:`, err);
  }
}
