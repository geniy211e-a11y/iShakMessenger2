const APPLE_EMOJI_CDN =
  'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64';
const APPLE_EMOJI_DATA_URL =
  'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/emoji.json';
const EMOJI_CACHE_KEY = 'ishak_apple_emoji_catalog_v2';

export interface EmojiCatalogItem {
  emoji: string;
  unified: string;
  keywords: string;
}

export interface EmojiCatalogCategory {
  id: string;
  label: string;
  icon: string;
  items: EmojiCatalogItem[];
}

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}

const RU_KEYWORDS: Record<string, string> = {
  '😀': 'улыбка радость смайл веселье',
  '😂': 'смех слёзы ржу прикол lol',
  '🤣': 'катаюсь смех ржу угар',
  '😍': 'влюблён сердечки любовь',
  '🥰': 'любовь милота нежность',
  '😘': 'поцелуй чмок',
  '😭': 'плач слёзы грусть рыдаю',
  '😢': 'грусть слеза печаль',
  '😡': 'злость гнев ярость',
  '🤬': 'мат злость бесит',
  '🤯': 'взрыв мозга шок офигеть',
  '😳': 'смущение шок стыд',
  '🤔': 'думаю вопрос сомнение хм',
  '🫡': 'честь салют понял',
  '😴': 'сон спать устал zzz',
  '🤮': 'тошнит фу кринж',
  '🤡': 'клоун цирк рофл',
  '💀': 'череп смерть капец',
  '💩': 'какашка ерунда',
  '👍': 'лайк ок класс хорошо супер',
  '👎': 'дизлайк плохо фу',
  '👏': 'хлопки аплодисменты браво',
  '🙏': 'спасибо пожалуйста молю',
  '🤝': 'рукопожатие договорились',
  '✌️': 'мир победа пис',
  '👌': 'ок отлично супер',
  '💪': 'сила мощь бицепс',
  '👀': 'глаза смотрю слежу',
  '❤️': 'сердце любовь лайк',
  '❤️‍🔥': 'огонь сердце страсть',
  '💔': 'разбитое сердце грусть',
  '🔥': 'огонь топ круто жара',
  '💯': 'сто процентов сотка факт',
  '✨': 'блёстки магия красота',
  '⚡': 'молния быстро ток',
  '✅': 'галочка готово да верно',
  '❌': 'крестик нет ошибка отмена',
  '🚀': 'ракета старт погнали космос',
  '🎉': 'праздник поздравляю хлопушка',
  '🏆': 'кубок победа чемпион',
  '💡': 'идея лампочка мысль',
  '📌': 'булавка закреп важно',
  '☕': 'кофе утро чай кружка',
  '🍕': 'пицца еда перекус',
  '🐱': 'кот котик мяу',
  '🐶': 'собака пёс гав',
  '🇷🇺': 'россия флаг ru',
};

const STARTER_RAW: { id: string; label: string; icon: string; emojis: string[] }[] = [
  {
    id: 'smileys',
    label: 'Смайлы',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰',
      '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜',
      '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳',
      '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️',
      '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤',
      '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱',
      '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫',
      '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦',
      '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵',
      '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕',
      '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩',
      '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃', '🫠',
      '🫡', '🥹', '🫶', '❤️‍🔥',
    ],
  },
  {
    id: 'people',
    label: 'Люди и жесты',
    icon: '👍',
    emojis: [
      '👍', '👎', '👏', '🙌', '👐', '🤲', '🤝', '🙏',
      '✌️', '🤞', '🫰', '🤟', '🤘', '👌', '🤌', '🤏',
      '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️',
      '🖖', '👋', '🤙', '💪', '🦾', '🖕', '✍️', '🫂',
      '🧠', '🫀', '🫁', '🦷', '🦴', '👀', '👁️', '👅',
      '👄', '🫦', '👶', '🧒', '👦', '👧', '🧑', '👨',
      '👩', '🧔', '👵', '👴', '🕵️', '👮', '🥷', '🤴',
    ],
  },
  {
    id: 'nature',
    label: 'Животные и природа',
    icon: '🦊',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼',
      '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈',
      '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🦆',
      '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝',
      '🦋', '🐌', '🐞', '🐢', '🐍', '🦎', '🦖', '🐙',
      '🐬', '🐳', '🦈', '🌸', '🌹', '🌻', '🌲', '🌴',
      '🌵', '🍀', '🍁', '☀️', '🌙', '⭐', '🌟', '🌈',
      '☁️', '❄️', '💧', '🌊',
    ],
  },
  {
    id: 'food',
    label: 'Еда и напитки',
    icon: '🍕',
    emojis: [
      '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓',
      '🫐', '🍒', '🍑', '🥭', '🍍', '🥑', '🍅', '🥒',
      '🥐', '🥖', '🥨', '🧀', '🥚', '🍳', '🥞', '🥓',
      '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🍜',
      '🍝', '🍣', '🍤', '🥟', '🍦', '🍩', '🍪', '🎂',
      '🍰', '🧁', '🍫', '🍬', '☕', '🍵', '🧋', '🥤',
      '🍺', '🍻', '🥂', '🍷', '🥃', '🍸',
    ],
  },
  {
    id: 'activities',
    label: 'Активность',
    icon: '⚽',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏉', '🎱',
      '🏓', '🏸', '🏒', '🥊', '🥋', '🎯', '⛳', '🎿',
      '🛹', '🎮', '🕹️', '🎲', '🧩', '♟️', '🎭', '🎨',
      '🎬', '🎤', '🎧', '🎼', '🎹', '🥁', '🎸', '🎺',
      '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️',
    ],
  },
  {
    id: 'travel',
    label: 'Места',
    icon: '🚀',
    emojis: [
      '🚗', '🚕', '🚙', '🚌', '🏎️', '🚓', '🚑', '🚒',
      '🚚', '🚲', '🛵', '🏍️', '🚂', '🚆', '✈️', '🛫',
      '🚀', '🛸', '🚁', '⛵', '🚢', '🏠', '🏡', '🏢',
      '🏫', '🏥', '🏰', '🗽', '🗼', '🗻', '🏝️', '🏖️',
      '🌆', '🌃', '🌉',
    ],
  },
  {
    id: 'objects',
    label: 'Предметы',
    icon: '💡',
    emojis: [
      '⌚', '📱', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '📷',
      '📹', '🎥', '📞', '📺', '📻', '⏰', '🔋', '🔌',
      '💡', '🔦', '🕯️', '💸', '💵', '💳', '💎', '⚖️',
      '🔧', '🔨', '⚙️', '🔫', '💣', '🔪', '🛡️', '🚬',
      '💊', '💉', '🧬', '🔭', '🔬', '🧹', '🧺', '🧼',
      '🎁', '🎈', '🎊', '🎉', '✉️', '📦', '📝', '📁',
      '📅', '📌', '📍', '📎', '✂️', '🔒', '🔓', '🔑',
    ],
  },
  {
    id: 'symbols',
    label: 'Символы',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖',
      '💘', '💝', '💯', '💢', '💥', '💫', '💦', '💨',
      '🕳️', '💬', '💭', '💤', '🔥', '✨', '⚡', '❗',
      '❓', '❕', '❔', '‼️', '⁉️', '✅', '❌', '🚫',
      '⭕', '⛔', '📛', '♨️', '⚠️', '♻️', '⚜️', '🔱',
      '♾️', '🎵', '🎶', '➕', '➖', '✖️', '➗', '🔴',
      '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪',
    ],
  },
  {
    id: 'flags',
    label: 'Флаги',
    icon: '🏳️‍🌈',
    emojis: [
      '🏁', '🚩', '🎌', '🏴', '🏳️', '🏳️‍🌈', '🏳️‍⚧️', '🏴‍☠️',
      '🇷🇺', '🇺🇸', '🇬🇧', '🇩🇪', '🇫🇷', '🇮🇹', '🇪🇸', '🇵🇱',
      '🇺🇦', '🇧🇾', '🇰🇿', '🇹🇷', '🇨🇳', '🇯🇵', '🇰🇷', '🇧🇷',
      '🇨🇦', '🇦🇺',
    ],
  },
];

export const APPLE_EMOJI_CATEGORIES: EmojiCategory[] = STARTER_RAW.map((cat) => ({
  id: cat.id,
  label: cat.label,
  icon: cat.icon,
  emojis: cat.emojis,
}));

export const INITIAL_APPLE_EMOJI_CATALOG: EmojiCatalogCategory[] = STARTER_RAW.map((cat) => ({
  id: cat.id,
  label: cat.label,
  icon: cat.icon,
  items: cat.emojis.map((emoji) => ({
    emoji,
    unified: emojiToUnifiedRaw(emoji),
    keywords: RU_KEYWORDS[emoji] || '',
  })),
}));

export const EMOJI_SEQUENCE_REGEX =
  /([0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F)*(?:\u200D(?:\p{Extended_Pictographic}|[\u2600-\u27BF])(?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F)*)*)/u;

export const EMOJI_SEQUENCE_REGEX_GLOBAL = new RegExp(EMOJI_SEQUENCE_REGEX.source, 'gu');

const UNIFIED_OVERRIDE_MAP = new Map<string, string>();
let fullCatalogCache: EmojiCatalogCategory[] | null = null;
let fullCatalogPromise: Promise<EmojiCatalogCategory[]> | null = null;

function emojiToUnifiedRaw(emoji: string): string {
  const codepoints: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) {
      codepoints.push(cp.toString(16).toLowerCase().padStart(4, '0'));
    }
  }
  return codepoints.join('-');
}

function registerEmojiMapping(emoji: string, unified: string): void {
  const cleanUnified = unified.toLowerCase();
  UNIFIED_OVERRIDE_MAP.set(emoji, cleanUnified);
  const stripped = emoji.replace(/\uFE0F/g, '');
  if (stripped && !UNIFIED_OVERRIDE_MAP.has(stripped)) {
    UNIFIED_OVERRIDE_MAP.set(stripped, cleanUnified);
  }
}

export function emojiToUnified(emoji: string): string {
  return UNIFIED_OVERRIDE_MAP.get(emoji) || emojiToUnifiedRaw(emoji);
}

export function getAppleEmojiUrl(emoji: string): string {
  const unified = emojiToUnified(emoji);
  return `${APPLE_EMOJI_CDN}/${unified}.png`;
}

export function getAppleEmojiFallbackUrl(emoji: string): string | null {
  const raw = emojiToUnifiedRaw(emoji);
  const mapped = UNIFIED_OVERRIDE_MAP.get(emoji);
  if (mapped && mapped !== raw) {
    return `${APPLE_EMOJI_CDN}/${raw}.png`;
  }
  if (raw.includes('-fe0f')) {
    return `${APPLE_EMOJI_CDN}/${raw.replace(/-fe0f/g, '')}.png`;
  }
  if (!raw.includes('-') && raw.length <= 5) {
    return `${APPLE_EMOJI_CDN}/${raw}-fe0f.png`;
  }
  return null;
}

export function countOnlyEmojis(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const stripped = trimmed.replace(/\s+/g, '');
  if (!stripped) return 0;
  const combinedRegex = new RegExp(
    `(\\[\\[ce:[a-zA-Z0-9_-]{1,64}\\]\\]|${EMOJI_SEQUENCE_REGEX.source})`,
    'gu',
  );
  const matches = stripped.match(combinedRegex);
  if (!matches) return 0;
  if (matches.join('') !== stripped) return 0;
  return matches.length;
}

interface RawEmojiRecord {
  unified?: string;
  has_img_apple?: boolean;
  category?: string;
  sort_order?: number;
  short_names?: string[];
  name?: string | null;
}

const CATEGORY_META_MAP: Record<string, { id: string; label: string; icon: string; order: number }> = {
  'Smileys & Emotion': { id: 'smileys', label: 'Смайлы', icon: '😀', order: 0 },
  'People & Body': { id: 'people', label: 'Люди и жесты', icon: '👍', order: 1 },
  'Animals & Nature': { id: 'nature', label: 'Животные и природа', icon: '🦊', order: 2 },
  'Food & Drink': { id: 'food', label: 'Еда и напитки', icon: '🍕', order: 3 },
  Activities: { id: 'activities', label: 'Активность', icon: '⚽', order: 4 },
  'Travel & Places': { id: 'travel', label: 'Места', icon: '🚀', order: 5 },
  Objects: { id: 'objects', label: 'Предметы', icon: '💡', order: 6 },
  Symbols: { id: 'symbols', label: 'Символы', icon: '❤️', order: 7 },
  Flags: { id: 'flags', label: 'Флаги', icon: '🏳️‍🌈', order: 8 },
};

function hydrateCatalog(cats: EmojiCatalogCategory[]): EmojiCatalogCategory[] {
  for (const cat of cats) {
    for (const item of cat.items) {
      registerEmojiMapping(item.emoji, item.unified);
    }
  }
  return cats;
}

function unifiedToEmojiChar(unified: string): string | null {
  try {
    const cps = unified
      .split('-')
      .map((hex) => Number.parseInt(hex, 16))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (cps.length === 0) return null;
    return String.fromCodePoint(...cps);
  } catch {
    return null;
  }
}

export async function loadFullAppleEmojiCatalog(): Promise<EmojiCatalogCategory[]> {
  if (fullCatalogCache) return fullCatalogCache;

  try {
    const cachedRaw = localStorage.getItem(EMOJI_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { v?: number; cats?: EmojiCatalogCategory[] };
      if (parsed?.v === 2 && Array.isArray(parsed.cats) && parsed.cats.length >= 8) {
        fullCatalogCache = hydrateCatalog(parsed.cats);
        return fullCatalogCache;
      }
    }
  } catch {
    // Ignore cache read error
  }

  if (!fullCatalogPromise) {
    fullCatalogPromise = (async () => {
      try {
        const res = await fetch(APPLE_EMOJI_DATA_URL);
        if (!res.ok) throw new Error('Emoji catalog fetch failed');
        const records = (await res.json()) as RawEmojiRecord[];

        const buckets = new Map<
          string,
          { id: string; label: string; icon: string; order: number; rows: { sort: number; item: EmojiCatalogItem }[] }
        >();

        for (const rec of records) {
          if (!rec.has_img_apple || !rec.unified || !rec.category) continue;
          const meta = CATEGORY_META_MAP[rec.category];
          if (!meta) continue;
          const emoji = unifiedToEmojiChar(rec.unified);
          if (!emoji) continue;
          const cleanUnified = rec.unified.toLowerCase();
          registerEmojiMapping(emoji, cleanUnified);

          const kwParts: string[] = [];
          if (RU_KEYWORDS[emoji]) kwParts.push(RU_KEYWORDS[emoji]);
          if (rec.name) kwParts.push(rec.name.toLowerCase());
          if (Array.isArray(rec.short_names)) {
            kwParts.push(rec.short_names.join(' ').replace(/_/g, ' ').toLowerCase());
          }

          let bucket = buckets.get(meta.id);
          if (!bucket) {
            bucket = { ...meta, rows: [] };
            buckets.set(meta.id, bucket);
          }
          bucket.rows.push({
            sort: rec.sort_order ?? 9999,
            item: {
              emoji,
              unified: cleanUnified,
              keywords: kwParts.join(' '),
            },
          });
        }

        const built: EmojiCatalogCategory[] = Array.from(buckets.values())
          .sort((a, b) => a.order - b.order)
          .map((b) => ({
            id: b.id,
            label: b.label,
            icon: b.icon,
            items: b.rows.sort((x, y) => x.sort - y.sort).map((r) => r.item),
          }));

        if (built.length > 0) {
          fullCatalogCache = built;
          try {
            localStorage.setItem(EMOJI_CACHE_KEY, JSON.stringify({ v: 2, cats: built }));
          } catch {
            // Storage quota full — memory cache is enough
          }
          return built;
        }
      } catch {
        // Fallback to starter catalog
      }
      return INITIAL_APPLE_EMOJI_CATALOG;
    })().finally(() => {
      fullCatalogPromise = null;
    });
  }

  return fullCatalogPromise;
}

export function searchAppleEmojis(
  categories: EmojiCatalogCategory[],
  rawQuery: string,
  limitCount = 160,
): EmojiCatalogItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results: EmojiCatalogItem[] = [];
  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.emoji === q || item.keywords.includes(q)) {
        results.push(item);
        if (results.length >= limitCount) return results;
      }
    }
  }
  return results;
}
