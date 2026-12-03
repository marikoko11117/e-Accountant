import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calculator,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Sun,
  Moon,
  User,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { LegalModal, PolicyTab } from '../components/compliance/LegalModal';
import { CosmicNebula } from '../components/common/CosmicNebula';

export const RegisterPage: React.FC = () => {
  const { user, loading, isDemo, createLocalAccount, signInAsDemo } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [quickPin, setQuickPin] = useState('');
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentAge, setConsentAge] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PolicyTab>('terms');

  useEffect(() => {
    if (!loading && user && !isDemo) {
      navigate('/shelf', { replace: true });
    }
  }, [loading, user, isDemo, navigate]);

  const openPolicy = (tab: PolicyTab) => {
    setActiveTab(tab);
    setLegalModalOpen(true);
  };

  const handleDemoTester = () => {
    signInAsDemo();
    navigate('/shelf', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 4) {
      setError('Passcode must be at least 4 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }

    if (quickPin && !/^\d{4}$/.test(quickPin)) {
      setError('Quick unlock PIN must be exactly 4 numeric digits.');
      return;
    }

    if (!consentTerms) {
      setError('You must accept the Terms of Service and Privacy Policy to create a local account.');
      return;
    }

    if (!consentAge) {
      setError('You must confirm you are at least 16 years old to use this software.');
      return;
    }

    try {
      setIsSubmitting(true);
      await createLocalAccount({
        displayName: displayName.trim() || email.split('@')[0] || 'Practitioner',
        email,
        password,
        pin: quickPin || undefined,
      });
      navigate('/shelf', { replace: true });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Account creation failed';
      setError(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center p-4 py-12 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] text-slate-900 dark:text-slate-100 transition-colors overflow-x-hidden">
      <CosmicNebula />

      {/* Top right language / theme switch */}
      <div className="absolute top-4 right-4 z-20 flex items-center space-x-2">
        <div className="flex items-center neo-inset p-1 rounded-xl text-xs font-medium">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-2 py-1 rounded-lg press-bounce ${language === 'en' ? 'bg-brand-500/20 text-brand-600 dark:text-brand-300 font-bold' : 'text-slate-500'}`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('zh')}
            className={`px-2 py-1 rounded-lg press-bounce ${language === 'zh' ? 'bg-brand-500/20 text-brand-600 dark:text-brand-300 font-bold' : 'text-slate-500'}`}
          >
            中文
          </button>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="p-2 rounded-xl neo-btn text-slate-600 dark:text-slate-300 press-bounce"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-500 text-[var(--brand-on-primary,#170933)] shadow-lg mb-4">
            <Calculator className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            {t('appName')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('appTagline')}
          </p>
        </div>

        <div className="neo-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Create On-Device Account
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Saved strictly on this device — zero cloud sync</span>
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name or Firm
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera Bookkeeping"
                  className="w-full neo-inset pl-10 pr-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@firm.com"
                  className="w-full neo-inset pl-10 pr-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Passcode
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••"
                    className="w-full neo-inset pl-10 pr-3 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('auth.confirmPassword')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••"
                    className="w-full neo-inset pl-10 pr-3 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                    required
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                4-Digit Quick PIN (Optional)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={quickPin}
                  onChange={(e) => setQuickPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="e.g. 2580"
                  className="w-full neo-inset pl-10 pr-4 py-2.5 font-mono tracking-widest text-slate-900 dark:text-white text-sm focus:outline-none"
                />
              </div>
            </div>

            {/* Consent checkboxes */}
            <div className="space-y-2 p-3 rounded-2xl neo-inset">
              <label className="flex items-start space-x-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentTerms}
                  onChange={(e) => setConsentTerms(e.target.checked)}
                  className="mt-0.5 rounded text-brand-600 focus:ring-brand-500"
                />
                <span>
                  I have read and accept the{' '}
                  <button
                    type="button"
                    onClick={() => openPolicy('terms')}
                    className="text-brand-600 dark:text-brand-400 font-semibold underline"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => openPolicy('privacy')}
                    className="text-brand-600 dark:text-brand-400 font-semibold underline"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>

              <label className="flex items-start space-x-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAge}
                  onChange={(e) => setConsentAge(e.target.checked)}
                  className="mt-0.5 rounded text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <strong>Age Verification:</strong> I confirm I am 16 years of age or older.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[46px] neo-btn-primary flex items-center justify-center space-x-2 py-2.5 px-4 text-sm font-semibold disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('auth.creatingAccount')}</span>
                </>
              ) : (
                <>
                  <span>Create Local Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleDemoTester}
              className="w-full min-h-[44px] flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl border border-dashed border-amber-400/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-semibold transition-all"
            >
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{t('auth.demoLogin')}</span>
            </button>
          </div>

          <div className="text-center text-xs text-slate-500 dark:text-slate-400">
            {t('auth.hasAccount')}{' '}
            <Link
              to="/login"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              {t('auth.signIn')}
            </Link>
          </div>
        </div>
      </div>

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={activeTab}
      />
    </div>
  );
};

