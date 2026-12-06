import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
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
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { LegalModal, PolicyTab } from '../components/compliance/LegalModal';
import { CosmicNebula } from '../components/common/CosmicNebula';
import { isDemoModeEnabled } from '../config/demoMode';
import { formatAuthError } from '../utils/authErrors';
import { GoogleSignInButton } from '../components/auth/GoogleSignInButton';
import { IS_MOBILE_ONLY } from '../config/mobileMode';

function evaluatePasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  labelKey: 'auth.strengthWeak' | 'auth.strengthFair' | 'auth.strengthGood' | 'auth.strengthStrong';
  barColor: string;
} {
  let pts = 0;
  if (pw.length >= 10) pts += 1;
  if (pw.length >= 14) pts += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) pts += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) pts += 1;
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) pts += 0.5;

  if (pw.length < 10 || pts < 1.5) {
    return { score: 1, labelKey: 'auth.strengthWeak', barColor: 'bg-rose-500' };
  }
  if (pts < 2.5) {
    return { score: 2, labelKey: 'auth.strengthFair', barColor: 'bg-amber-500' };
  }
  if (pts < 3.5) {
    return { score: 3, labelKey: 'auth.strengthGood', barColor: 'bg-lime-500' };
  }
  return { score: 4, labelKey: 'auth.strengthStrong', barColor: 'bg-emerald-500' };
}

export const RegisterPage: React.FC = () => {
  const { user, loading, isDemo, signUp, signInAsDemo } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const demoAllowed = isDemoModeEnabled();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [quickPin, setQuickPin] = useState('');
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentAge, setConsentAge] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PolicyTab>('terms');

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  useEffect(() => {
    if (!loading && user && !isDemo) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, user, isDemo, navigate]);

  const openPolicy = (tab: PolicyTab) => {
    setActiveTab(tab);
    setLegalModalOpen(true);
  };

  const handleDemoTester = () => {
    if (!demoAllowed) return;
    signInAsDemo();
    navigate('/dashboard', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 10) {
      setError(t('auth.passwordTooShort'));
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
      setError('You must accept the Terms of Service and Privacy Policy to create an account.');
      return;
    }

    if (!consentAge) {
      setError('You must confirm you are at least 16 years old to use this software.');
      return;
    }

    try {
      setIsSubmitting(true);
      await signUp(
        email.trim(),
        password,
        displayName.trim() || email.split('@')[0] || 'User',
        quickPin || undefined
      );
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      setError(formatAuthError(err, t));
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
        {!IS_MOBILE_ONLY && (
          <div className="mb-4">
            <Link
              to="/"
              className="neo-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-brand-600 dark:text-brand-400"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('auth.backToHome')}</span>
            </Link>
          </div>
        )}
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
              {t('auth.signUpTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{t('auth.localVaultBadge')}</span>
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
              <label
                htmlFor="register-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t('auth.fullNameLabel')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="register-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  autoComplete="name"
                  className="w-full neo-inset pl-10 pr-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t('auth.email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="register-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full neo-inset pl-10 pr-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="register-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    minLength={10}
                    autoComplete="new-password"
                    className="w-full neo-inset pl-10 pr-11 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength Indicator */}
                {password.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= step
                              ? strength.barColor
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('auth.passwordStrengthLabel')}{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {t(strength.labelKey)}
                      </span>{' '}
                      {password.length < 10 ? `· ${t('auth.passwordMinHint')}` : ''}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {t('auth.passwordMinHint')}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t('auth.confirmPassword')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="register-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••"
                    minLength={10}
                    autoComplete="new-password"
                    className="w-full neo-inset pl-10 pr-11 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="register-pin"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                4-Digit Quick PIN (Optional)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="register-pin"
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
                  <span>{t('auth.createAccountBtn')}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!IS_MOBILE_ONLY && <GoogleSignInButton disabled={isSubmitting} onError={setError} />}

          {demoAllowed && (
            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleDemoTester}
                className="w-full min-h-[44px] flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl border border-dashed border-amber-400/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-semibold transition-all"
              >
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{t('auth.tryDemo')}</span>
              </button>
            </div>
          )}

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
