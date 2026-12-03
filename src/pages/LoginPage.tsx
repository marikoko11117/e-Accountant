import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Calculator,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  CheckCircle2,
  Smartphone,
  KeyRound,
  UserCheck,
  Eye,
  EyeOff,
  ArrowLeft,
} from 'lucide-react';
import { useAuth, LocalProfileSummary } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useMobilePreview } from '../context/MobilePreviewContext';
import { CosmicNebula } from '../components/common/CosmicNebula';
import { NeomorphicPinPad } from '../components/common/NeomorphicPinPad';
import { LegalModal, PolicyTab } from '../components/compliance/LegalModal';
import { IS_MOBILE_ONLY } from '../config/mobileMode';
import { isDemoModeEnabled } from '../config/demoMode';
import { extractFirebaseAuthCode, formatAuthError } from '../utils/authErrors';

export const LoginPage: React.FC = () => {
  const {
    user,
    loading,
    isDemo,
    isLocalOnly,
    localProfiles,
    signIn,
    signInWithPin,
    sendPasswordReset,
    signInAsDemo,
  } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const { isEmbeddedMobile, enterMobilePreview } = useMobilePreview();
  const navigate = useNavigate();
  const location = useLocation();

  const demoAllowed = isDemoModeEnabled();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [selectedPinProfile, setSelectedPinProfile] = useState<LocalProfileSummary | null>(() => {
    const firstWithPin = localProfiles.find((p) => p.hasPin);
    return firstWithPin || null;
  });
  const [pinDigits, setPinDigits] = useState('');
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<PolicyTab>('privacy');

  const openPolicy = (tab: PolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/shelf';

  useEffect(() => {
    if (!loading && user && !isDemo) {
      navigate(from, { replace: true });
    }
  }, [loading, user, isDemo, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(t('auth.invalidCredentials'));
      return;
    }

    try {
      setIsSubmitting(true);
      await signIn(email, password);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(formatAuthError(err, t));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSent(false);
    const targetEmail = resetEmail.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError(t('auth.errInvalidEmail'));
      return;
    }

    try {
      setIsSubmitting(true);
      await sendPasswordReset(targetEmail);
      setResetSent(true);
    } catch (err: unknown) {
      const code = extractFirebaseAuthCode(err);
      // Never disclose whether an email address is registered
      if (code === 'auth/user-not-found') {
        setResetSent(true);
      } else {
        setError(formatAuthError(err, t));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePinDigit = async (digit: string) => {
    if (!selectedPinProfile || isSubmitting || pinDigits.length >= 4) return;
    const next = `${pinDigits}${digit}`;
    setPinDigits(next);
    setError(null);

    if (next.length === 4) {
      try {
        setIsSubmitting(true);
        await signInWithPin(selectedPinProfile.uid, next);
        navigate(from, { replace: true });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Incorrect 4-digit PIN.');
        setPinDigits('');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleDemoSignIn = () => {
    if (!demoAllowed) return;
    signInAsDemo();
    navigate(from, { replace: true });
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center p-4 py-12 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))] text-slate-900 dark:text-slate-100 transition-colors overflow-x-hidden">
      <CosmicNebula />

      {/* Top left Mobile Preview trigger (Web Studio only) */}
      {!IS_MOBILE_ONLY && !isEmbeddedMobile && (
        <div className="absolute top-4 left-4 z-20 hidden sm:flex items-center">
          <button
            type="button"
            onClick={() => enterMobilePreview('/login')}
            className="neo-btn px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Mobile Preview</span>
          </button>
        </div>
      )}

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
        {/* Brand Header */}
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

        {/* Card */}
        <div className="neo-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              {forgotMode ? t('auth.forgotPasswordTitle') : t('auth.signInTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{isLocalOnly ? t('auth.localVaultBadge') : t('auth.cloudSyncBadge')}</span>
            </p>
          </div>

          {demoAllowed && user && isDemo && (
            <div className="p-3 rounded-2xl neo-inset text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
              <span>
                Active sandbox: <strong className="text-brand-600 dark:text-brand-400">Demo Tester</strong>
              </span>
              <button
                type="button"
                onClick={() => navigate('/shelf')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline whitespace-nowrap"
              >
                Return to Books
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('auth.forgotPasswordDesc')}
              </p>

              {resetSent && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('auth.resetEmailSent')}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-email-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="reset-email-input"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full neo-inset pl-10 pr-4 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[46px] neo-btn-primary flex items-center justify-center space-x-2 py-2.5 px-4 text-sm font-semibold disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('auth.sendingResetLink')}</span>
                  </>
                ) : (
                  <span>{t('auth.sendResetLink')}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setError(null);
                  setResetSent(false);
                }}
                className="w-full min-h-[40px] neo-btn flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('auth.backToSignIn')}</span>
              </button>
            </form>
          ) : (
            <>
              {/* Saved On-Device Local Profiles (Mobile-only mode) */}
              {isLocalOnly && localProfiles.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Saved Profiles on This Device</span>
                    {selectedPinProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPinProfile(null);
                          setPinDigits('');
                        }}
                        className="text-brand-600 dark:text-brand-400 hover:underline normal-case font-semibold"
                      >
                        Use Password Form
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {localProfiles.map((profile) => {
                      const isActivePin = selectedPinProfile?.uid === profile.uid;
                      return (
                        <button
                          key={profile.uid}
                          type="button"
                          onClick={() => {
                            setError(null);
                            setPinDigits('');
                            if (profile.hasPin) {
                              setSelectedPinProfile(profile);
                            } else {
                              setSelectedPinProfile(null);
                              setEmail(profile.email);
                            }
                          }}
                          className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl text-left flex items-center justify-between gap-2 transition-all ${
                            isActivePin ? 'neo-inset ring-2 ring-brand-500/40' : 'neo-btn'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                              <UserCheck className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {profile.displayName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {profile.email}
                              </div>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg neo-inset text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                            <KeyRound className="w-3 h-3 text-brand-500" />
                            {profile.hasPin ? '4-Digit PIN' : 'Password'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick 4-Digit PIN Keypad for selected PIN-enabled profile */}
              {isLocalOnly && selectedPinProfile ? (
                <div className="p-5 rounded-[2rem] neo-inset">
                  <NeomorphicPinPad
                    compact
                    title={`Unlock ${selectedPinProfile.displayName}`}
                    subtitle="Enter your 4-digit on-device PIN"
                    value={pinDigits}
                    disabled={isSubmitting}
                    onDigit={(digit) => void handlePinDigit(digit)}
                    onBackspace={() => setPinDigits((prev) => prev.slice(0, -1))}
                    leftAction={{
                      label: 'Password',
                      onClick: () => {
                        setEmail(selectedPinProfile.email);
                        setSelectedPinProfile(null);
                        setPinDigits('');
                      },
                    }}
                  />
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t('auth.email')}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-email"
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

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {t('auth.password')}
                      </label>
                      {!isLocalOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMode(true);
                            setResetEmail(email);
                            setError(null);
                            setResetSent(false);
                          }}
                          className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          {t('auth.forgotPassword')}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••"
                        autoComplete="current-password"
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
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-h-[46px] neo-btn-primary flex items-center justify-center space-x-2 py-2.5 px-4 text-sm font-semibold disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('auth.signingIn')}</span>
                      </>
                    ) : (
                      <>
                        <span>{t('auth.signIn')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </>
          )}

          {/* Demo Mode Button (shown ONLY when VITE_ENABLE_DEMO_MODE === 'true') */}
          {demoAllowed && (
            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                {t('auth.demoNotice')}
              </p>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleDemoSignIn}
                className="w-full min-h-[44px] flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl border border-dashed border-amber-400/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-semibold transition-all disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{t('auth.tryDemo')}</span>
              </button>
            </div>
          )}

          {/* Footer link to sign up */}
          <div className="text-center text-xs text-slate-500 dark:text-slate-400">
            {t('auth.noAccount')}{' '}
            <Link
              to="/register"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              {t('auth.createAccountBtn')}
            </Link>
          </div>
        </div>

        {/* Privacy, Cookies & Terms Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => openPolicy('privacy')}
            className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
          >
            Privacy Policy
          </button>
          {!IS_MOBILE_ONLY && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => openPolicy('cookies')}
                className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
              >
                Cookie Policy
              </button>
            </>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openPolicy('terms')}
            className="hover:text-brand-600 dark:hover:text-brand-400 hover:underline font-medium"
          >
            Terms of Service
          </button>
        </div>
      </div>

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab={legalTab}
      />
    </div>
  );
};
