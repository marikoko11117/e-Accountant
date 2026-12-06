export type BookType = 'general' | 'sales' | 'purchases' | 'cash' | 'adjusting';
export type BookStage = 'journal' | 'ledger' | 'trial-balance' | 'health';
export type RevisionStatus = 'Unadjusted' | 'Adjusted' | 'Closing' | 'Closed';

export interface EntityBook {
  id: string;
  name: string;
  legalType: 'Sole Proprietorship' | 'LLC' | 'Partnership' | 'Corporation' | 'Freelance Studio';
  industry: string;
  fiscalYearStart: string; // MM-DD e.g. '01-01'
  baseCurrency: string;
  spineColor: string; // Solid matte accent color hex (no gradients)
  createdAt: string;
  updatedAt: string;
}

export interface BookRevisionNote {
  revisionNumber: number;
  status: RevisionStatus;
  note: string;
  timestamp: string;
  author: string;
}

export interface CpaReviewComment {
  id: string;
  entryId?: string;
  entryNumber?: string;
  author: string;
  text: string;
  timestamp: string;
  resolved?: boolean;
}

export interface JournalBook {
  id: string;
  entityId: string;
  title: string;
  periodLabel: string; // e.g. "FY 2026 · General Journal"
  bookType: BookType;
  currentStage: BookStage;
  revisionNumber: number;
  revisionStatus: RevisionStatus;
  revisionHistory?: BookRevisionNote[];
  pagePrefix: string; // e.g. "J" -> J-01, J-02
  signedBy?: string;
  signedRole?: 'Owner / Proprietor' | 'Reviewing CPA';
  signedAt?: string;
  signatureNote?: string;
  signatureStampCode?: string;
  cpaReviewApproved?: boolean;
  cpaReviewerName?: string;
  cpaReviewedAt?: string;
  cpaComments?: CpaReviewComment[];
  createdAt: string;
  updatedAt: string;
}

export interface COARule {
  id: string;
  entityId: string;
  keyword: string;
  debitAccountId: string;
  debitAccountCode: string;
  debitAccountName: string;
  creditAccountId: string;
  creditAccountCode: string;
  creditAccountName: string;
  defaultMemo?: string;
  hitCount: number;
  createdAt: string;
}

export interface PageLayoutPage {
  pageNumber: number;
  pageCode: string; // e.g. J-01
  title: string;
  entryIds: string[];
}

export interface CustomPageLayout {
  id: string;
  bookId: string;
  title: string;
  paperSize: 'letter' | 'a4';
  includeReceipts: boolean;
  pages: PageLayoutPage[];
  updatedAt: string;
}

export interface AiScanExtraction {
  vendorName: string;
  documentType?: string;
  entryDate: string;
  referenceNumber?: string;
  currency?: string;
  paymentMethod?: string;
  subtotal?: number;
  totalAmount: number;
  description: string;
  suggestedRuleKeyword?: string;
  confidence: number;
  reasoning: string;
  lineItems?: Array<{
    name: string;
    quantity?: number;
    amount: number;
  }>;
  predictedLines: Array<{
    accountCode: string;
    accountName?: string;
    debit: number;
    credit: number;
    lineDescription?: string;
  }>;
}
