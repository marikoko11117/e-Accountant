import { BookReceipt, ReceiptStatus } from '../types/receipt';
import { DEFAULT_BOOK_ID } from './bookService';
import { todayLocalISO } from '../utils/dates';
import {
  fetchFirestoreCollection,
  saveFirestoreDocument,
  deleteFirestoreDocument,
} from './firestoreService';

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
  _isDemo = false,
  bookId?: string
): Promise<BookReceipt[]> {
  const remote = await fetchFirestoreCollection<BookReceipt>(userId, 'receipts');
  let all: BookReceipt[];
  if (remote && remote.length > 0) {
    saveLocalReceipts(userId, remote);
    all = remote;
  } else {
    all = loadLocalReceipts(userId);
    if (remote !== null && all.length > 0) {
      for (const r of all) {
        if (r.id) void saveFirestoreDocument(userId, 'receipts', r.id, r as unknown as Record<string, unknown>);
      }
    }
  }
  const filtered = bookId
    ? all.filter((r) => (r.bookId || DEFAULT_BOOK_ID) === bookId)
    : all;
  return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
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
  _isDemo = false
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

  const existing = loadLocalReceipts(userId);
  saveLocalReceipts(userId, [receipt, ...existing]);
  void saveFirestoreDocument(userId, 'receipts', receipt.id, receipt as unknown as Record<string, unknown>);
  return receipt;
}

export async function updateReceipt(
  userId: string,
  receiptId: string,
  patch: Partial<Pick<BookReceipt, 'merchant' | 'description' | 'receiptDate' | 'amount' | 'status' | 'linkedEntryId'>>,
  _isDemo = false
): Promise<void> {
  const now = new Date().toISOString();
  const existing = loadLocalReceipts(userId);
  let target: BookReceipt | null = null;
  const updated = existing.map((r) => {
    if (r.id === receiptId) {
      target = { ...r, ...patch, updatedAt: now };
      return target;
    }
    return r;
  });
  saveLocalReceipts(userId, updated);
  if (target) void saveFirestoreDocument(userId, 'receipts', receiptId, target as unknown as Record<string, unknown>);
}

export async function deleteReceipt(
  userId: string,
  receiptId: string,
  _isDemo = false
): Promise<void> {
  const existing = loadLocalReceipts(userId);
  saveLocalReceipts(
    userId,
    existing.filter((r) => r.id !== receiptId)
  );
  void deleteFirestoreDocument(userId, 'receipts', receiptId);
}
