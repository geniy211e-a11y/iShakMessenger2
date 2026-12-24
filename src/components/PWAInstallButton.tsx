import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n';

interface PWAInstallButtonProps {
  variant?: 'icon' | 'settings-row' | 'subtle';
}

export function PWAInstallButton({ variant = 'icon' }: PWAInstallButtonProps) {
  const { t } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    if (isInstalled) return;
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  if (variant !== 'settings-row' && isInstalled) {
    return null;
  }

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
            className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-guide-title"
              className="w-full max-w-[380px] rounded-2xl bg-white dark:bg-[#121215] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-5 animate-modal-pop"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="pwa-install-guide-title"
                      className="text-base font-semibold text-neutral-950 dark:text-neutral-50 leading-tight"
                    >
                      {t('Установить iShak')}
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {isIOS ? t('Инструкция для iPhone и iPad') : t('Инструкция для Android и ПК')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={t('Закрыть')}
                  onClick={() => setShowGuide(false)}
                  className="p-1 -m-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-sm text-neutral-700 dark:text-neutral-200">
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>{t('Откройте iShak в браузере Safari.')}</span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      {t('Нажмите')}{' '}
                      <Share className="inline w-3.5 h-3.5 align-[-2px] mx-0.5" />{' '}
                      {t('«Поделиться» в нижней панели экрана.')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>{t('Выберите «На экран «Домой»» и нажмите «Добавить».')}</span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-sm text-neutral-700 dark:text-neutral-200">
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>{t('Откройте iShak в Chrome, Edge или другом браузере с поддержкой приложений.')}</span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      {t('Нажмите меню браузера (⋮) или значок установки в адресной строке.')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <span className="w-5 h-5 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>{t('Выберите «Установить приложение» или «На главный экран».')}</span>
                  </li>
                </ol>
              )}

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
                >
                  {t('Понятно')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  if (variant === 'settings-row') {
    return (
      <>
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
          <div className="min-w-0">
            <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
              {t('Приложение iShak')}
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {isInstalled
                ? t('Установлено на этом устройстве')
                : isIOS
                  ? t('Добавьте на экран «Домой» на iPhone или iPad')
                  : t('Установите как отдельное приложение на Android или ПК')}
            </div>
          </div>
          {isInstalled ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 shrink-0">
              <Check className="w-3.5 h-3.5" />
              <span>{t('Установлено')}</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleClick()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 shrink-0 cursor-pointer transition-opacity"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('Установить')}</span>
            </button>
          )}
        </div>
        {guideModal}
      </>
    );
  }

  if (variant === 'subtle') {
    return (
      <>
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isIOS ? t('Добавить на iPhone') : t('Установить приложение')}</span>
        </button>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={t('Установить приложение')}
        title={t('Установить приложение')}
        className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer shrink-0"
      >
        <Download className="w-4 h-4" />
      </button>
      {guideModal}
    </>
  );
}
