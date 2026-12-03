import React, { useState } from 'react';
import {
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Download,
  ShieldAlert,
  KeyRound,
} from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { BUSINESS_DETAILS } from '../../config/businessCompliance';
import { clearAllUserLocalData } from '../../config/demoMode';
import { functions, isFirebaseConfigured } from '../../config/firebase';
import { downloadWorkspaceBackup } from '../../services/backupService';
import { formatAuthError } from '../../utils/authErrors';

export const DataDeletionSection: React.FC = () => {
  const {
    user,
    isDemo,
    isLocalOnly,
    deleteLocalProfile,
    reauthenticateWithPassword,
    signOut,
  } = useAuth();
  const { t } = useLanguage();

  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [deletionSuccessMessage, setDeletionSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');

  const REQUIRED_PHRASE = 'DELETE ALL MY DATA';

  const handleDownloadBackupFirst = async () => {
    if (!user) return;
    setErrorMessage(null);
    setIsExporting(true);
    try {
      await downloadWorkspaceBackup(
        user.uid,
        user.displayName || user.email || 'Account User',
        isDemo
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setIsExporting(false);
    }
  };

  const executeCloudDeletion = async (): Promise<void> => {
    if (!functions) {
      throw new Error('Firebase Functions is not configured.');
    }
    const deleteFn = httpsCallable<undefined, { deleted: boolean; uid: string }>(
      functions,
      'deleteMyAccountData'
    );
    const result = await deleteFn();
    if (!result.data?.deleted) {
      throw new Error('Account deletion was not confirmed by the server.');
    }
  };

  const isRecentLoginError = (err: unknown): boolean => {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || '';
    return (
      rawMsg.includes('requires-recent-login') ||
      code.includes('failed-precondition') ||
      code.includes('requires-recent-login')
    );
  };

  const finishSuccessAndSignOut = (successText: string) => {
    setDeletionSuccessMessage(successText);
    setNeedsReauth(false);
    setReauthPassword('');
    setTimeout(() => {
      void signOut();
    }, 1200);
  };

  const handleDeleteData = async () => {
    if (!user || confirmPhrase !== REQUIRED_PHRASE) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const uid = user.uid;

      if (isDemo || isLocalOnly || !isFirebaseConfigured || !functions) {
        clearAllUserLocalData(uid, { includeDemoAndWizard: true });
        if (!isDemo) {
          deleteLocalProfile(uid);
        }
        finishSuccessAndSignOut(t('deletion.successLocal'));
        return;
      }

      // Live Firebase account: execute server-side recursiveDelete + auth deletion first
      await executeCloudDeletion();
      clearAllUserLocalData(uid, { includeDemoAndWizard: true });
      finishSuccessAndSignOut(t('deletion.successCloud'));
    } catch (err: unknown) {
      if (isRecentLoginError(err)) {
        setNeedsReauth(true);
        setErrorMessage(null);
      } else {
        setErrorMessage(formatAuthError(err, t));
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReauthAndDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reauthPassword) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      await reauthenticateWithPassword(reauthPassword);
      await executeCloudDeletion();
      clearAllUserLocalData(user.uid, { includeDemoAndWizard: true });
      finishSuccessAndSignOut(t('deletion.successCloud'));
    } catch (err: unknown) {
      setErrorMessage(formatAuthError(err, t));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 shadow-sm space-y-5">
      <div className="flex items-center space-x-2.5">
        <div className="p-2 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {t('deletion.title')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('deletion.subtitle')}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={() => void handleDownloadBackupFirst()}
          disabled={isExporting}
          className="inline-flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
        >
          {isExporting ? (
            <Loader2 className="w-4 h-4 animate-spin text-brand-600 dark:text-brand-400" />
          ) : (
            <Download className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          )}
          <span>{t('deletion.downloadBackupFirst')}</span>
        </button>

        {BUSINESS_DETAILS.dpoEmail && (
          <a
            href={`mailto:${BUSINESS_DETAILS.dpoEmail}?subject=Data%20Erasure%20Request&body=User%20UID:%20${encodeURIComponent(user?.uid || '')}%0AEmail:%20${encodeURIComponent(user?.email || '')}`}
            className="inline-flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span>Email Privacy Contact</span>
          </a>
        )}
      </div>

      {deletionSuccessMessage ? (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          <span>{deletionSuccessMessage}</span>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-red-50/50 dark:bg-red-950/20 border border-red-200/60 dark:border-red-900/40 space-y-3">
          <div className="flex items-start space-x-2 text-xs text-red-700 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>
              Deleting your account permanently erases all books, accounts, journal entries, receipts, and preferences. This action cannot be undone.
            </span>
          </div>

          {!needsReauth ? (
            <div>
              <label
                htmlFor="delete-confirm-phrase"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Type <span className="font-mono text-red-600 dark:text-red-400 font-bold">{REQUIRED_PHRASE}</span> below to confirm:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="delete-confirm-phrase"
                  type="text"
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  placeholder={REQUIRED_PHRASE}
                  className="flex-1 px-3.5 py-2 rounded-xl text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <button
                  type="button"
                  onClick={() => void handleDeleteData()}
                  disabled={confirmPhrase !== REQUIRED_PHRASE || isDeleting}
                  className="inline-flex items-center justify-center space-x-1.5 py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-sm"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('deletion.deletingBtn')}</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>{t('deletion.executeBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleReauthAndDelete} className="space-y-3 pt-1">
              <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">{t('deletion.reauthTitle')}</p>
                  <p className="mt-0.5">{t('deletion.reauthDesc')}</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder={t('deletion.reauthPasswordPlaceholder')}
                  autoComplete="current-password"
                  required
                  className="flex-1 px-3.5 py-2 rounded-xl text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <button
                  type="submit"
                  disabled={!reauthPassword || isDeleting}
                  className="inline-flex items-center justify-center space-x-1.5 py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('deletion.deletingBtn')}</span>
                    </>
                  ) : (
                    <span>{t('deletion.reauthConfirmBtn')}</span>
                  )}
                </button>
              </div>
            </form>
          )}

          {errorMessage && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-1.5">
              {errorMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
