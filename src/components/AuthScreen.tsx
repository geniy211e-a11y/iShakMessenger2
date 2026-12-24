import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { SavedAccountEntry } from '../services/multiAccount';
import { MAX_DISPLAY_NAME_LENGTH, ThemeMode } from '../types';
import { LogoMark } from './LogoMark';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { UserAvatar } from './UserAvatar';
import { UserNameWithBadge } from './UserIdentity';
import { tr, useI18n } from '../i18n';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (displayName: string, email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<boolean>;
  pendingVerificationEmail?: string | null;
  pendingRetryEmail?: string | null;
  onRetryProfileLoad?: () => Promise<void>;
  onCheckVerification?: () => Promise<void>;
  onResendVerification?: () => Promise<void>;
  onCancelVerification?: () => Promise<void>;
  loading: boolean;
  error: string;
  notice?: string;
  onClearAlerts?: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  canReturnToAccount?: boolean;
  onReturnToAccount?: () => void;
  savedAccounts?: SavedAccountEntry[];
  onSwitchSavedAccount?: (account: SavedAccountEntry) => void;
  onRemoveSavedAccount?: (account: SavedAccountEntry) => void;
}

function getMailProviderLink(email: string): { label: string; url: string } | null {
  const domain = email.trim().toLowerCase().split('@')[1] || '';
  if (!domain) return null;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { label: tr('Открыть Gmail'), url: 'https://mail.google.com' };
  }
  if (
    domain === 'yandex.ru' ||
    domain === 'ya.ru' ||
    domain === 'yandex.com' ||
    domain === 'yandex.kz' ||
    domain === 'yandex.by'
  ) {
    return { label: tr('Открыть Яндекс Почту'), url: 'https://mail.yandex.ru' };
  }
  if (
    domain === 'mail.ru' ||
    domain === 'bk.ru' ||
    domain === 'inbox.ru' ||
    domain === 'list.ru'
  ) {
    return { label: tr('Открыть Mail.ru'), url: 'https://e.mail.ru' };
  }
  if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') {
    return { label: tr('Открыть Outlook'), url: 'https://outlook.live.com' };
  }
  if (domain === 'icloud.com' || domain === 'me.com') {
    return { label: tr('Открыть iCloud Mail'), url: 'https://www.icloud.com/mail' };
  }
  return null;
}

function StepRow({ index, title, hint }: { index: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
        {index}
      </span>
      <div className="min-w-0">
        <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 leading-snug">
          {title}
        </div>
        {hint && (
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
            {hint}
          </div>
        )}
      </div>
    </div>
  );
}

export function AuthScreen({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  pendingVerificationEmail,
  pendingRetryEmail,
  onRetryProfileLoad,
  onCheckVerification,
  onResendVerification,
  onCancelVerification,
  loading,
  error,
  notice,
  onClearAlerts,
  theme,
  onToggleTheme,
  canReturnToAccount = false,
  onReturnToAccount,
  savedAccounts = [],
  onSwitchSavedAccount,
  onRemoveSavedAccount,
}: AuthScreenProps) {
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const t = window.setInterval(() => {
      setVerifyCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [verifyCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResetCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resetCooldown]);

  useEffect(() => {
    if (pendingVerificationEmail) {
      setVerifyCooldown((prev) => (prev > 0 ? prev : 60));
    } else {
      setVerifyCooldown(0);
    }
  }, [pendingVerificationEmail]);

  const verifyMailLink = useMemo(
    () => (pendingVerificationEmail ? getMailProviderLink(pendingVerificationEmail) : null),
    [pendingVerificationEmail, lang],
  );
  const resetMailLink = useMemo(
    () => (resetSentEmail ? getMailProviderLink(resetSentEmail) : null),
    [resetSentEmail, lang],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    if (mode === 'reset') {
      const ok = await onResetPassword(cleanEmail);
      if (ok) {
        setResetSentEmail(cleanEmail);
        setResetCooldown(60);
      }
      return;
    }

    if (mode === 'register') {
      await onEmailSignUp(displayName.trim(), cleanEmail, password);
      return;
    }

    await onEmailSignIn(cleanEmail, password);
  };

  const handleResendVerifyClick = async () => {
    if (verifyCooldown > 0 || loading) return;
    await onResendVerification?.();
    setVerifyCooldown(60);
  };

  const handleResendResetClick = async () => {
    if (!resetSentEmail || resetCooldown > 0 || loading) return;
    const ok = await onResetPassword(resetSentEmail);
    if (ok) setResetCooldown(60);
  };

  return (
    <div className="min-h-[var(--app-vh,100dvh)] md:min-h-dvh w-full overflow-y-auto flex flex-col justify-between bg-white dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:py-6">
      <div className="flex items-center justify-between gap-2">
        {canReturnToAccount && onReturnToAccount ? (
          <button
            type="button"
            onClick={onReturnToAccount}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('Вернуться')}</span>
          </button>
        ) : (
          <div />
        )}
        <div className="flex items-center gap-2 ml-auto">
          <LanguageSwitcher variant="compact" />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t('Светлая тема') : t('Тёмная тема')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-all cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center py-6">
        <div className="w-full max-w-[392px] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7 bg-white dark:bg-[#121215] animate-modal-pop">
          <div className="mb-6">
            <LogoMark size="lg" />
          </div>

          {pendingRetryEmail ? (
            <div className="animate-fade-in">
              <h1 className="text-lg font-semibold tracking-tight mb-1.5 text-neutral-950 dark:text-neutral-50">
                {t('Ошибка подключения')}
              </h1>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed mb-5">
                {t('Аккаунт')}{' '}
                <span className="text-neutral-900 dark:text-neutral-200 font-medium break-all">
                  {pendingRetryEmail}
                </span>{' '}
                {t('подтверждён, но не удалось загрузить чаты.')}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-red-600 dark:text-red-400"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onRetryProfileLoad?.()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? t('Подключаемся...') : t('Повторить')}</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onCancelVerification?.()}
                  className="w-full py-2 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                >
                  {t('Выйти из аккаунта')}
                </button>
              </div>
            </div>
          ) : pendingVerificationEmail ? (
            <div className="animate-fade-in">
              <div className="w-11 h-11 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#18181B] flex items-center justify-center mb-4">
                <MailCheck className="w-5 h-5 text-neutral-900 dark:text-neutral-100" />
              </div>

              <h1 className="text-lg font-semibold tracking-tight mb-1 text-neutral-950 dark:text-neutral-50">
                {t('Остался один шаг')}
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
                {t('Мы отправили письмо для подтверждения на почту:')}
              </p>

              <div className="px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#18181B] text-sm font-medium text-neutral-950 dark:text-neutral-100 break-all mb-4">
                {pendingVerificationEmail}
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#161619] p-3.5 space-y-3 mb-4">
                <StepRow
                  index={1}
                  title={t('Откройте эту почту')}
                  hint={t('Если письма нет во «Входящих», обязательно проверьте «Спам» и «Промоакции».')}
                />
                <StepRow
                  index={2}
                  title={t('Нажмите на ссылку в письме')}
                  hint={t('Почта сразу отметится как подтверждённая.')}
                />
                <StepRow
                  index={3}
                  title={t('Вернитесь сюда и нажмите кнопку ниже')}
                  hint={t('Мы проверим подтверждение и сразу откроем ваши чаты.')}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-3 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-red-600 dark:text-red-400"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div className="mb-3 px-3 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onCheckVerification?.()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? t('Проверяем...') : t('Я подтвердил — войти')}</span>
                </button>

                {verifyMailLink && (
                  <a
                    href={verifyMailLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                  >
                    <span>{verifyMailLink.label}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </a>
                )}

                <button
                  type="button"
                  disabled={loading || verifyCooldown > 0}
                  onClick={() => void handleResendVerifyClick()}
                  className="w-full px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {verifyCooldown > 0
                    ? t('Отправить ещё раз через {sec} сек', { sec: verifyCooldown })
                    : t('Отправить письмо ещё раз')}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void onCancelVerification?.()}
                  className="w-full py-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                >
                  {t('Ошиблись с почтой? Выйти и войти заново')}
                </button>
              </div>
            </div>
          ) : mode === 'reset' && resetSentEmail ? (
            <div className="animate-fade-in">
              <div className="w-11 h-11 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#18181B] flex items-center justify-center mb-4">
                <KeyRound className="w-5 h-5 text-neutral-900 dark:text-neutral-100" />
              </div>

              <h1 className="text-lg font-semibold tracking-tight mb-1 text-neutral-950 dark:text-neutral-50">
                {t('Письмо отправлено')}
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
                {t('Ссылка для смены пароля отправлена на:')}
              </p>

              <div className="px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#18181B] text-sm font-medium text-neutral-950 dark:text-neutral-100 break-all mb-4">
                {resetSentEmail}
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#161619] p-3.5 space-y-3 mb-4">
                <StepRow
                  index={1}
                  title={t('Откройте письмо на этой почте')}
                  hint={t('Если не видите его, загляните в «Спам» или «Промоакции».')}
                />
                <StepRow
                  index={2}
                  title={t('Перейдите по ссылке и придумайте новый пароль')}
                  hint={t('Минимум 6 символов.')}
                />
                <StepRow
                  index={3}
                  title={t('Вернитесь и войдите с новым паролем')}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-3 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-red-600 dark:text-red-400"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAlerts?.();
                    setResetSentEmail(null);
                    setMode('login');
                  }}
                  className="w-full px-4 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {t('Вернуться ко входу')}
                </button>

                {resetMailLink && (
                  <a
                    href={resetMailLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                  >
                    <span>{resetMailLink.label}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </a>
                )}

                <button
                  type="button"
                  disabled={loading || resetCooldown > 0}
                  onClick={() => void handleResendResetClick()}
                  className="w-full px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {resetCooldown > 0
                    ? t('Отправить ещё раз через {sec} сек', { sec: resetCooldown })
                    : t('Отправить письмо ещё раз')}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClearAlerts?.();
                    setResetSentEmail(null);
                  }}
                  className="w-full py-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                >
                  {t('Указать другую почту')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 dark:bg-[#18181B] rounded-xl mb-5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAlerts?.();
                    setResetSentEmail(null);
                    setMode('login');
                  }}
                  className={`py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                    mode === 'login' || mode === 'reset'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  {t('Вход')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAlerts?.();
                    setResetSentEmail(null);
                    setMode('register');
                  }}
                  className={`py-2 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  {t('Регистрация')}
                </button>
              </div>

              {mode === 'reset' && (
                <div className="mb-4 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#161619] space-y-1 animate-fade-in">
                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    {t('Восстановление пароля')}
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {t('Введите почту, на которую зарегистрирован аккаунт. Мы пришлём ссылку для создания нового пароля.')}
                  </p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-xs text-red-600 dark:text-red-400"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div className="mb-4 px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-700 dark:text-neutral-300">
                  {notice}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                    >
                      {t('Имя')}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      maxLength={MAX_DISPLAY_NAME_LENGTH}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t('Как вас называть')}
                      autoComplete="off"
                      data-lpignore="true"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                      >
                        {t('Пароль')}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearAlerts?.();
                            setResetSentEmail(null);
                            setMode('reset');
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-950 dark:hover:text-neutral-200 cursor-pointer"
                        >
                          {t('Забыли пароль?')}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t('Минимум 6 символов')}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? t('Скрыть пароль') : t('Показать пароль')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2.5 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-sm font-medium hover:opacity-90 active:scale-[0.985] disabled:opacity-50 transition-all cursor-pointer"
                >
                  {loading
                    ? t('Подождите...')
                    : mode === 'register'
                      ? t('Создать аккаунт')
                      : mode === 'reset'
                        ? t('Отправить ссылку на почту')
                        : t('Войти')}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearAlerts?.();
                      setMode('login');
                    }}
                    className="w-full py-1.5 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    {t('Вернуться ко входу')}
                  </button>
                )}
              </form>

              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                <span className="text-[11px] text-neutral-400">{t('или')}</span>
                <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
              </div>

              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-[0.985] disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81"
                  />
                </svg>
                <span>{t('Продолжить через Google')}</span>
              </button>
            </>
          )}

          {savedAccounts.length > 0 && onSwitchSavedAccount && (
            <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                {t('Сохранённые аккаунты')}
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {savedAccounts.map((acc) => (
                  <div
                    key={acc.uid}
                    className="group flex items-center gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSwitchSavedAccount(acc)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <UserAvatar
                        name={acc.displayName}
                        src={acc.photoURL}
                        color={acc.avatarColor}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100 truncate">
                          <UserNameWithBadge
                            name={acc.displayName}
                            nameColor={acc.nameColor}
                            nameFont={acc.nameFont}
                            badgeEmoji={acc.badgeEmoji}
                            isVerified={acc.isVerified}
                            staffRole={acc.staffRole}
                            badgeSize={13}
                          />
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-tabular truncate">
                          @{acc.handle}
                        </div>
                      </div>
                    </button>
                    {onRemoveSavedAccount && (
                      <button
                        type="button"
                        onClick={() => onRemoveSavedAccount(acc)}
                        aria-label={t('Удалить {name} из списка', { name: acc.displayName })}
                        title={t('Убрать из списка')}
                        className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-200/70 dark:hover:bg-neutral-700/60 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center gap-2.5">
        <PWAInstallButton variant="subtle" />
        <div className="text-center text-xs text-neutral-400 dark:text-neutral-600">
          iShak Messenger
        </div>
      </div>
    </div>
  );
}
