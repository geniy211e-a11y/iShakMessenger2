import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'settings';
}

export function LanguageSwitcher({ variant = 'compact' }: LanguageSwitcherProps) {
  const { lang, languageOption, setLanguage, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => searchRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGE_OPTIONS;
    return LANGUAGE_OPTIONS.filter(
      (o) =>
        o.nativeName.toLowerCase().includes(q) ||
        o.englishName.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('Язык интерфейса')}
          title={t('Язык интерфейса')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#111114]/80 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer touch-manipulation"
        >
          <Globe className="w-3.5 h-3.5 text-neutral-500" />
          <span>{languageOption.flag}</span>
          <span className="uppercase font-mono text-[11px]">{languageOption.code}</span>
          <ChevronDown className="w-3 h-3 text-neutral-400" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#111114] hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-neutral-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                {t('Язык интерфейса')}
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {languageOption.flag} {languageOption.nativeName} · {languageOption.englishName}
              </div>
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
        </button>
      )}

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-neutral-500" />
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                    {t('Язык интерфейса')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('Закрыть')}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('Поиск языка...')}
                    className="w-full pl-8 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-500"
                  />
                </div>
              </div>

              <div className="overflow-y-auto p-2 space-y-1">
                {filtered.map((opt) => {
                  const active = opt.code === lang;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setLanguage(opt.code);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
                          : 'hover:bg-neutral-100 dark:hover:bg-neutral-800/80 text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg leading-none shrink-0">{opt.flag}</span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{opt.nativeName}</div>
                          <div
                            className={`text-[11px] truncate ${
                              active ? 'opacity-75' : 'text-neutral-500 dark:text-neutral-400'
                            }`}
                          >
                            {opt.englishName}
                          </div>
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="py-6 text-center text-xs text-neutral-500">
                    {t('Ничего не найдено')}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
