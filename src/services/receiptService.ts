import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, handleFirestoreError, OperationType } from '../config/firebase';
import { isLocalOnlyMode } from '../config/demoMode';
import { BookReceipt, ReceiptStatus } from '../types/receipt';
import { DEFAULT_BOOK_ID } from './bookService';
import { todayLocalISO } from '../utils/dates';

const RECEIPTS_STORAGE_PREFIX = 'e_accountant_receipts_';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function getLocalKey(userId: string): string {
  return `${RECEIPTS_STORAGE_PREFIX}${userId}`;
}

function loadLocalReceipts(userId: string): BookReceipt[] {
  try {
    const raw = localStorage.getItem(getLocalKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Failed loading local receipts:', err);
  }
  return [];
}

function saveLocalReceipts(userId: string, receipts: BookReceipt[]): void {
  try {
    localStorage.setItem(getLocalKey(userId), JSON.stringify(receipts));
  } catch (err) {
    console.error('Failed saving local receipts:', err);
  }
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    const maybeTs = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') return maybeTs.toDate().toISOString();
    if (typeof maybeTs.seconds === 'number') return new Date(maybeTs.seconds * 1000).toISOString();
  }
  return String(val);
}

function buildPdfPlaceholderPreview(fileName: string, byteSize: number): string {
  const safeName = fileName.replace(/[<>&"']/g, '').slice(0, 32);
  const sizeKb = Math.max(1, Math.round(byteSize / 1024));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
    <rect width="480" height="320" rx="16" fill="#f8fafc"/>
    <rect x="24" y="24" width="432" height="272" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="190" y="68" width="100" height="44" rx="8" fill="#eef2ff" stroke="#5c67e6" stroke-width="2"/>
    <text x="240" y="96" font-family="sans-serif" font-size="18" font-weight="700" fill="#4f46e5" text-anchor="middle">PDF</text>
    <text x="240" y="156" font-family="sans-serif" font-size="15" font-weight="600" fill="#1e293b" text-anchor="middle">${safeName}</text>
    <text x="240" y="184" font-family="monospace" font-size="12" fill="#64748b" text-anchor="middle">Receipt Document (${sizeKb} KB)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB."));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error("Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB."));
      img.onload = () => {
        const maxEdge = 1120;
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          if (width >= height) {
            height = Math.round((height * maxEdge) / width);
            width = maxEdge;
          } else {
            width = Math.round((width * maxEdge) / height);
            height = maxEdge;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl.slice(0, 700000));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (compressed.length > 620000) {
          compressed = canvas.toDataURL('image/jpeg', 0.56);
        }
        resolve(compressed);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function prepareReceiptFile(file: File): Promise<{
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
  merchant: string;
  description: string;
  receiptDate: string;
  amount: number;
}> {
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isImage && !isPdf) {
    throw new Error("Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB.");
  }

  let previewDataUrl = '';
  if (isImage) {
    previewDataUrl = await compressImageFile(file);
  } else if (file.size <= 450 * 1024) {
    previewDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Couldn't read that file."));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
    if (previewDataUrl.length > 680000) {
      previewDataUrl = buildPdfPlaceholderPreview(file.name, file.size);
    }
  } else {
    previewDataUrl = buildPdfPlaceholderPreview(file.name, file.size);
  }

  const baseTitle = file.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 120);

  return {
    fileName: file.name.slice(0, 180),
    mimeType: file.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
    previewDataUrl,
    merchant: baseTitle || 'Uploaded Receipt',
    description: baseTitle ? `Receipt: ${baseTitle}` : 'Uploaded receipt document',
    receiptDate: todayLocalISO(),
    amount: 0,
  };
}

export async function getReceipts(
  userId: string,
  isDemo = false,
  bookId?: string
): Promise<BookReceipt[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocalReceipts(userId);
    const filtered = bookId
      ? all.filter((r) => (r.bookId || DEFAULT_BOOK_ID) === bookId)
      : all;
    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  const path = `users/${userId}/receipts`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'receipts'));
    const list: BookReceipt[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      list.push({
        id: docSnap.id,
        bookId: data.bookId || DEFAULT_BOOK_ID,
        entityId: data.entityId || undefined,
        fileName: data.fileName || 'Receipt',
        mimeType: data.mimeType || 'image/jpeg',
        previewDataUrl: data.previewDataUrl || '',
        merchant: data.merchant || data.fileName || 'Uploaded Receipt',
        description: data.description || '',
        receiptDate: data.receiptDate || '',
        amount: typeof data.amount === 'number' ? data.amount : 0,
        status: (data.status as ReceiptStatus) || 'unmatched',
        linkedEntryId: data.linkedEntryId || null,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      });
    });
    const scoped = bookId
      ? list.filter((r) => (r.bookId || DEFAULT_BOOK_ID) === bookId)
      : list;
    return scoped.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function createReceipt(
  userId: string,
  payload: {
    bookId: string;
    entityId?: string;
    fileName: string;
    mimeType: string;
    previewDataUrl: string;
    merchant?: string;
    description?: string;
    receiptDate?: string;
    amount?: number;
    status?: ReceiptStatus;
    linkedEntryId?: string | null;
  },
  isDemo = false
): Promise<BookReceipt> {
  const now = new Date().toISOString();
  const id = `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const receipt: BookReceipt = {
    id,
    bookId: payload.bookId || DEFAULT_BOOK_ID,
    entityId: payload.entityId,
    fileName: payload.fileName.slice(0, 180),
    mimeType: (payload.mimeType || 'image/jpeg').slice(0, 80),
    previewDataUrl: payload.previewDataUrl.slice(0, 740000),
    merchant: (payload.merchant || payload.fileName).slice(0, 160),
    description: (payload.description || '').slice(0, 300),
    receiptDate: (payload.receiptDate || todayLocalISO()).slice(0, 20),
    amount: Math.max(0, Number(payload.amount) || 0),
    status: payload.status || 'unmatched',
    linkedEntryId: payload.linkedEntryId || null,
    createdAt: now,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const existing = loadLocalReceipts(userId);
    saveLocalReceipts(userId, [receipt, ...existing]);
    return receipt;
  }

  const path = `users/${userId}/receipts/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'receipts', id), {
      bookId: receipt.bookId,
      entityId: receipt.entityId || '',
      fileName: receipt.fileName,
      mimeType: receipt.mimeType,
      previewDataUrl: receipt.previewDataUrl,
      merchant: receipt.merchant,
      description: receipt.description,
      receiptDate: receipt.receiptDate,
      amount: receipt.amount,
      status: receipt.status,
      linkedEntryId: receipt.linkedEntryId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return receipt;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function updateReceipt(
  userId: string,
  receiptId: string,
  patch: Partial<Pick<BookReceipt, 'merchant' | 'description' | 'receiptDate' | 'amount' | 'status' | 'linkedEntryId'>>,
  isDemo = false
): Promise<void> {
  const now = new Date().toISOString();

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const existing = loadLocalReceipts(userId);
    const updated = existing.map((r) =>
      r.id === receiptId ? { ...r, ...patch, updatedAt: now } : r
    );
    saveLocalReceipts(userId, updated);
    return;
  }

  const path = `users/${userId}/receipts/${receiptId}`;
  try {
    const cleanPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.merchant !== undefined) cleanPatch.merchant = patch.merchant.slice(0, 160);
    if (patch.description !== undefined) cleanPatch.description = patch.description.slice(0, 300);
    if (patch.receiptDate !== undefined) cleanPatch.receiptDate = patch.receiptDate.slice(0, 20);
    if (patch.amount !== undefined) cleanPatch.amount = Math.max(0, Number(patch.amount) || 0);
    if (patch.status !== undefined) cleanPatch.status = patch.status;
    if (patch.linkedEntryId !== undefined) cleanPatch.linkedEntryId = patch.linkedEntryId;

    await updateDoc(doc(db, 'users', userId, 'receipts', receiptId), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteReceipt(
  userId: string,
  receiptId: string,
  isDemo = false
): Promise<void> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const existing = loadLocalReceipts(userId);
    saveLocalReceipts(
      userId,
      existing.filter((r) => r.id !== receiptId)
    );
    return;
  }

  const path = `users/${userId}/receipts/${receiptId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'receipts', receiptId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}
