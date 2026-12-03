import React, { useState, useRef } from 'react';
import { Upload, Camera, FileImage, Loader2, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { prepareReceiptFile } from '../../services/receiptService';
import { BookReceipt } from '../../types/receipt';
import { ReceiptCameraCaptureModal } from '../journal/ReceiptCameraCaptureModal';
import { Modal } from '../common/Modal';
import { todayLocalISO } from '../../utils/dates';

interface ReceiptUploadModalProps {
  isOpen: boolean;
  bookTitle: string;
  onClose: () => void;
  onUploadReceipts: (
    preparedFiles: Array<{
      fileName: string;
      mimeType: string;
      previewDataUrl: string;
      merchant: string;
      description: string;
      receiptDate: string;
      amount: number;
    }>
  ) => Promise<BookReceipt[]>;
}

export const ReceiptUploadModal: React.FC<ReceiptUploadModalProps> = ({
  isOpen,
  bookTitle,
  onClose,
  onUploadReceipts,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [showCamera, setShowCamera] = useState(false);

  const processFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (fileArr.length === 0) return;

    setProcessing(true);
    setError(null);
    try {
      const prepared = [];
      for (const file of fileArr.slice(0, 8)) {
        prepared.push(await prepareReceiptFile(file));
      }
      const created = await onUploadReceipts(prepared);
      setUploadedCount((c) => c + created.length);
      if (created.length > 0) {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB."
      );
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        titleId="receipt-upload-modal-title"
        backdropClassName="bg-slate-950/60"
        panelClassName="w-full max-w-lg"
      >
        <div className="neo-card w-full p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="receipt-upload-modal-title"
                className="text-lg font-display font-bold text-slate-900 dark:text-white"
              >
                Add receipts to {bookTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Upload supporting receipts now, or skip and create a transaction right away.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Add receipts modal"
              className="neo-btn p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => {
              if (e.target.files) void processFiles(e.target.files);
            }}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDraggingOver(true);
            }}
            onDragLeave={() => setDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDraggingOver(false);
              if (e.dataTransfer.files?.length) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => !processing && inputRef.current?.click()}
            className={`neo-inset p-8 text-center cursor-pointer transition-colors border-2 border-dashed ${
              draggingOver
                ? 'border-brand-500 bg-brand-500/10'
                : 'border-slate-300 dark:border-slate-700 hover:border-brand-500'
            }`}
          >
            {processing ? (
              <div className="flex flex-col items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="w-7 h-7 animate-spin text-brand-600" />
                <span className="font-semibold">Preparing receipts…</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="w-11 h-11 rounded-xl neo-btn flex items-center justify-center text-brand-600">
                  <FileImage className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Drop JPG, PNG, or PDF receipts here
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click anywhere in this box to select up to 8 files (max 10 MB each)
                  </p>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {uploadedCount > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{uploadedCount} receipt(s) added to your Receipt Tray.</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCamera(true)}
                disabled={processing}
                className="neo-btn min-h-[42px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-brand-600" />
                <span>Use Camera</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={processing}
                className="neo-btn min-h-[42px] px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                Skip for now
              </button>
            </div>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={processing}
              className="neo-btn-primary min-h-[42px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Choose Files</span>
            </button>
          </div>
        </div>
      </Modal>

      <ReceiptCameraCaptureModal
        isOpen={showCamera}
        onClose={() => setShowCamera(false)}
        onCapture={async (dataUrl, fileName) => {
          setProcessing(true);
          setError(null);
          try {
            const baseTitle = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
            const created = await onUploadReceipts([
              {
                fileName,
                mimeType: 'image/jpeg',
                previewDataUrl: dataUrl,
                merchant: baseTitle || 'Camera Receipt',
                description: 'Captured receipt photo',
                receiptDate: todayLocalISO(),
                amount: 0,
              },
            ]);
            if (created.length > 0) {
              setUploadedCount((c) => c + created.length);
              onClose();
            }
          } finally {
            setProcessing(false);
          }
        }}
      />
    </>
  );
};
