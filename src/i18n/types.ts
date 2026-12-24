export type AppLanguage =
  | 'en'
  | 'ru'
  | 'uk'
  | 'be'
  | 'kk'
  | 'uz'
  | 'az'
  | 'hy'
  | 'ka'
  | 'ky'
  | 'tg'
  | 'tk'
  | 'ro'
  | 'tr'
  | 'zh'
  | 'ja'
  | 'ko';

export type PluralUnit =
  | 'member'
  | 'voter'
  | 'chat'
  | 'message'
  | 'minute'
  | 'second'
  | 'hour'
  | 'day'
  | 'user'
  | 'sticker'
  | 'emoji'
  | 'pack'
  | 'selected'
  | 'file'
  | 'result';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  flag: string;
  locale: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', flag: '🇬🇧', locale: 'en-US' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', flag: '🇷🇺', locale: 'ru-RU' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', flag: '🇺🇦', locale: 'uk-UA' },
  { code: 'be', nativeName: 'Беларуская', englishName: 'Belarusian', flag: '🇧🇾', locale: 'be-BY' },
  { code: 'kk', nativeName: 'Қазақша', englishName: 'Kazakh', flag: '🇰🇿', locale: 'kk-KZ' },
  { code: 'uz', nativeName: 'Oʻzbekcha', englishName: 'Uzbek', flag: '🇺🇿', locale: 'uz-UZ' },
  { code: 'az', nativeName: 'Azərbaycan', englishName: 'Azerbaijani', flag: '🇦🇿', locale: 'az-AZ' },
  { code: 'hy', nativeName: 'Հայերեն', englishName: 'Armenian', flag: '🇦🇲', locale: 'hy-AM' },
  { code: 'ka', nativeName: 'ქართული', englishName: 'Georgian', flag: '🇬🇪', locale: 'ka-GE' },
  { code: 'ky', nativeName: 'Кыргызча', englishName: 'Kyrgyz', flag: '🇰🇬', locale: 'ky-KG' },
  { code: 'tg', nativeName: 'Тоҷикӣ', englishName: 'Tajik', flag: '🇹🇯', locale: 'tg-TJ' },
  { code: 'tk', nativeName: 'Türkmençe', englishName: 'Turkmen', flag: '🇹🇲', locale: 'tk-TM' },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian / Moldovan', flag: '🇲🇩', locale: 'ro-MD' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', flag: '🇹🇷', locale: 'tr-TR' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', flag: '🇨🇳', locale: 'zh-CN' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', flag: '🇯🇵', locale: 'ja-JP' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', flag: '🇰🇷', locale: 'ko-KR' },
];

export const LANGUAGE_MAP: Record<AppLanguage, LanguageOption> = LANGUAGE_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.code] = opt;
    return acc;
  },
  {} as Record<AppLanguage, LanguageOption>,
);
