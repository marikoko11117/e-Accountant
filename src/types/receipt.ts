export type ReceiptStatus = 'unmatched' | 'draft' | 'needs_review' | 'recorded';

export interface BookReceipt {
  id: string;
  bookId: string;
  entityId?: string;
  fileName: string;
  mimeType: string;
  previewDataUrl: string;
  merchant: string;
  description: string;
  receiptDate: string; // YYYY-MM-DD
  amount: number;
  status: ReceiptStatus;
  linkedEntryId?: string | null;
  createdAt: string;
  updatedAt: string;
}
