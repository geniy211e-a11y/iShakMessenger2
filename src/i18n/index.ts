import { useCallback, useEffect, useState } from 'react';
import { ALL_PLURALS, ALL_TRANSLATIONS } from './translations';
import { AppLanguage, LANGUAGE_MAP, LANGUAGE_OPTIONS, PluralUnit } from './types';

export { LANGUAGE_MAP, LANGUAGE_OPTIONS };
export type { AppLanguage, PluralUnit };

const STORAGE_KEY = 'ishak_lang_v1';

const SUPPORTED_CODES = new Set<string>(LANGUAGE_OPTIONS.map((o) => o.code));

const ALIAS_MAP: Record<string, AppLanguage> = {
  mo: 'ro',
  kz: 'kk',
  ua: 'uk',
  by: 'be',
  am: 'hy',
  ge: 'ka',
  kg: 'ky',
  tj: 'tg',
  tm: 'tk',
  cn: 'zh',
  jp: 'ja',
  kr: 'ko',
};

function normalizeLangTag(raw: string | undefined | null): AppLanguage | null {
  if (!raw) return null;
  const tag = raw.trim().toLowerCase().replace('_', '-');
  if (SUPPORTED_CODES.has(tag)) return tag as AppLanguage;
  const primary = tag.split('-')[0];
  if (SUPPORTED_CODES.has(primary)) return primary as AppLanguage;
  if (primary in ALIAS_MAP) return ALIAS_MAP[primary];
  return null;
}

function detectInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = normalizeLangTag(localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  try {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ];
    for (const c of candidates) {
      const match = normalizeLangTag(c);
      if (match) return match;
    }
  } catch {
    // ignore navigator errors
  }
  return 'en';
}

let currentLang: AppLanguage = detectInitialLanguage();
const listeners = new Set<() => void>();

export function syncDocumentLocale(lang: AppLanguage = currentLang): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
}

export function initI18n(): void {
  currentLang = detectInitialLanguage();
  syncDocumentLocale(currentLang);
}

export function getLanguage(): AppLanguage {
  return currentLang;
}

export function getLocale(): string {
  return LANGUAGE_MAP[currentLang]?.locale || 'en-US';
}

export function setLanguage(next: AppLanguage): void {
  if (!SUPPORTED_CODES.has(next)) return;
  currentLang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  syncDocumentLocale(next);
  listeners.forEach((cb) => cb());
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

export function tr(ruText: string, params?: Record<string, string | number>): string {
  if (!ruText) return '';
  if (currentLang === 'ru') return interpolate(ruText, params);
  const langDict = ALL_TRANSLATIONS[currentLang];
  const translated = langDict?.[ruText] ?? ALL_TRANSLATIONS.en[ruText] ?? ruText;
  return interpolate(translated, params);
}

function selectSlavicForm(count: number, forms: [string, string, string]): string {
  const n = Math.abs(count);
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

export function trCount(unit: PluralUnit, count: number): string {
  const langPlurals = ALL_PLURALS[currentLang] || ALL_PLURALS.en;
  const forms = langPlurals[unit] || ALL_PLURALS.en[unit];
  if (!forms) return String(count);
  if (forms.length === 1) {
    return `${count} ${forms[0]}`;
  }
  if (forms.length === 2) {
    return `${count} ${Math.abs(count) === 1 ? forms[0] : forms[1]}`;
  }
  return `${count} ${selectSlavicForm(count, forms)}`;
}

export function useI18n() {
  const [lang, setLangState] = useState<AppLanguage>(currentLang);

  useEffect(() => {
    const listener = () => setLangState(currentLang);
    listeners.add(listener);
    if (lang !== currentLang) setLangState(currentLang);
    return () => {
      listeners.delete(listener);
    };
  }, [lang]);

  const t = useCallback(
    (ruText: string, params?: Record<string, string | number>) => tr(ruText, params),
    [lang],
  );

  const tp = useCallback(
    (unit: PluralUnit, count: number) => trCount(unit, count),
    [lang],
  );

  const changeLanguage = useCallback((next: AppLanguage) => {
    setLanguage(next);
  }, []);

  return {
    lang,
    locale: LANGUAGE_MAP[lang]?.locale || 'en-US',
    languageOption: LANGUAGE_MAP[lang] || LANGUAGE_MAP.en,
    t,
    tp,
    setLanguage: changeLanguage,
    changingLang: false,
  };
}
