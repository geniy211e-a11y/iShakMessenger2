import { AppLanguage, PluralUnit } from './types';

export type PluralForms = [string] | [string, string] | [string, string, string];

export const EN_PLURALS: Record<PluralUnit, PluralForms> = {
  member: ['member', 'members'],
  voter: ['vote', 'votes'],
  chat: ['chat', 'chats'],
  message: ['message', 'messages'],
  minute: ['minute', 'minutes'],
  second: ['second', 'seconds'],
  hour: ['hour', 'hours'],
  day: ['day', 'days'],
  user: ['user', 'users'],
  sticker: ['sticker', 'stickers'],
  emoji: ['emoji', 'emojis'],
  pack: ['pack', 'packs'],
  selected: ['selected', 'selected'],
  file: ['file', 'files'],
  result: ['result', 'results'],
};

export const RU_PLURALS: Record<PluralUnit, PluralForms> = {
  member: ['участник', 'участника', 'участников'],
  voter: ['проголосовавший', 'проголосовавших', 'проголосовавших'],
  chat: ['чат', 'чата', 'чатов'],
  message: ['сообщение', 'сообщения', 'сообщений'],
  minute: ['минута', 'минуты', 'минут'],
  second: ['секунда', 'секунды', 'секунд'],
  hour: ['час', 'часа', 'часов'],
  day: ['день', 'дня', 'дней'],
  user: ['пользователь', 'пользователя', 'пользователей'],
  sticker: ['стикер', 'стикера', 'стикеров'],
  emoji: ['эмодзи', 'эмодзи', 'эмодзи'],
  pack: ['пак', 'пака', 'паков'],
  selected: ['выбран', 'выбрано', 'выбрано'],
  file: ['файл', 'файла', 'файлов'],
  result: ['результат', 'результата', 'результатов'],
};

export const EN_STRINGS: Record<string, string> = {};

export const ALL_PLURALS: Record<AppLanguage, Record<PluralUnit, PluralForms>> = {
  en: EN_PLURALS,
  ru: RU_PLURALS,
  uk: RU_PLURALS,
  be: RU_PLURALS,
  kk: EN_PLURALS,
  uz: EN_PLURALS,
  az: EN_PLURALS,
  hy: EN_PLURALS,
  ka: EN_PLURALS,
  ky: EN_PLURALS,
  tg: EN_PLURALS,
  tk: EN_PLURALS,
  ro: EN_PLURALS,
  tr: EN_PLURALS,
  zh: EN_PLURALS,
  ja: EN_PLURALS,
  ko: EN_PLURALS,
};

export const ALL_TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  en: EN_STRINGS,
  ru: {},
  uk: {},
  be: {},
  kk: {},
  uz: {},
  az: {},
  hy: {},
  ka: {},
  ky: {},
  tg: {},
  tk: {},
  ro: {},
  tr: {},
  zh: {},
  ja: {},
  ko: {},
};
