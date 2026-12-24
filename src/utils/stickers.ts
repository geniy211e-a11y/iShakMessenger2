export interface StickerItem {
  id: string;
  label: string;
  packId: string;
  caption?: string;
  emojiHint?: string;
  bgGradient: [string, string];
  accent: string;
  variant:
    | 'cat_ok'
    | 'cat_love'
    | 'cat_shock'
    | 'cat_sleep'
    | 'cat_cool'
    | 'cat_cry'
    | 'cat_angry'
    | 'cat_hi'
    | 'badge_top'
    | 'badge_go'
    | 'badge_thanks'
    | 'badge_wait'
    | 'badge_fire'
    | 'badge_cringe'
    | 'badge_ok'
    | 'badge_stop'
    | 'vibe_rocket'
    | 'vibe_coffee'
    | 'vibe_crown'
    | 'vibe_ghost'
    | 'vibe_100'
    | 'vibe_gift'
    | 'vibe_bolt'
    | 'vibe_heart';
}

export interface StickerPack {
  id: string;
  title: string;
  iconStickerId: string;
  stickers: StickerItem[];
}

export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'cat',
    title: 'Кот Исхак',
    iconStickerId: 'stk_cat_ok',
    stickers: [
      {
        id: 'stk_cat_ok',
        label: 'Кот — ОК!',
        packId: 'cat',
        caption: 'ОК!',
        bgGradient: ['#FDE68A', '#F59E0B'],
        accent: '#18181B',
        variant: 'cat_ok',
      },
      {
        id: 'stk_cat_love',
        label: 'Кот — Люблю',
        packId: 'cat',
        caption: 'ЛЮБЛЮ',
        bgGradient: ['#FBCFE8', '#EC4899'],
        accent: '#831843',
        variant: 'cat_love',
      },
      {
        id: 'stk_cat_shock',
        label: 'Кот — Шок',
        packId: 'cat',
        caption: 'ШОК!',
        bgGradient: ['#BFDBFE', '#3B82F6'],
        accent: '#1E3A8A',
        variant: 'cat_shock',
      },
      {
        id: 'stk_cat_sleep',
        label: 'Кот — Сон',
        packId: 'cat',
        caption: 'Zzz...',
        bgGradient: ['#DDD6FE', '#6366F1'],
        accent: '#312E81',
        variant: 'cat_sleep',
      },
      {
        id: 'stk_cat_cool',
        label: 'Кот — Крутой',
        packId: 'cat',
        caption: 'ИЗИ',
        bgGradient: ['#A7F3D0', '#10B981'],
        accent: '#064E3B',
        variant: 'cat_cool',
      },
      {
        id: 'stk_cat_cry',
        label: 'Кот — Грусть',
        packId: 'cat',
        caption: 'ПЛАК(',
        bgGradient: ['#BAE6FD', '#0284C7'],
        accent: '#0C4A6E',
        variant: 'cat_cry',
      },
      {
        id: 'stk_cat_angry',
        label: 'Кот — Злой',
        packId: 'cat',
        caption: 'АРР!',
        bgGradient: ['#FECACA', '#EF4444'],
        accent: '#7F1D1D',
        variant: 'cat_angry',
      },
      {
        id: 'stk_cat_hi',
        label: 'Кот — Привет!',
        packId: 'cat',
        caption: 'КУ!',
        bgGradient: ['#FED7AA', '#F97316'],
        accent: '#7C2D12',
        variant: 'cat_hi',
      },
    ],
  },
  {
    id: 'reactions',
    title: 'Реакции',
    iconStickerId: 'stk_badge_top',
    stickers: [
      {
        id: 'stk_badge_top',
        label: 'Стикер — ТОП',
        packId: 'reactions',
        caption: 'ТОП!',
        bgGradient: ['#FDE047', '#EAB308'],
        accent: '#18181B',
        variant: 'badge_top',
      },
      {
        id: 'stk_badge_go',
        label: 'Стикер — ПОГНАЛИ',
        packId: 'reactions',
        caption: 'ГО!',
        bgGradient: ['#6EE7B7', '#059669'],
        accent: '#022C22',
        variant: 'badge_go',
      },
      {
        id: 'stk_badge_thanks',
        label: 'Стикер — СПАСИБО',
        packId: 'reactions',
        caption: 'СПС ❤️',
        bgGradient: ['#F9A8D4', '#DB2777'],
        accent: '#FFFFFF',
        variant: 'badge_thanks',
      },
      {
        id: 'stk_badge_wait',
        label: 'Стикер — ЖДУ',
        packId: 'reactions',
        caption: 'ЖДУ...',
        bgGradient: ['#C4B5FD', '#7C3AED'],
        accent: '#FFFFFF',
        variant: 'badge_wait',
      },
      {
        id: 'stk_badge_fire',
        label: 'Стикер — ОГОНЬ',
        packId: 'reactions',
        caption: 'ОГОНЬ!',
        bgGradient: ['#FDBA74', '#EA580C'],
        accent: '#FFFFFF',
        variant: 'badge_fire',
      },
      {
        id: 'stk_badge_cringe',
        label: 'Стикер — КРИНЖ',
        packId: 'reactions',
        caption: 'КРИНЖ',
        bgGradient: ['#99F6E4', '#0D9488'],
        accent: '#134E4A',
        variant: 'badge_cringe',
      },
      {
        id: 'stk_badge_ok',
        label: 'Стикер — ЛАДНО',
        packId: 'reactions',
        caption: 'ЛАДНО',
        bgGradient: ['#E2E8F0', '#64748B'],
        accent: '#0F172A',
        variant: 'badge_ok',
      },
      {
        id: 'stk_badge_stop',
        label: 'Стикер — СТОП',
        packId: 'reactions',
        caption: 'СТОП!',
        bgGradient: ['#FCA5A5', '#DC2626'],
        accent: '#FFFFFF',
        variant: 'badge_stop',
      },
    ],
  },
  {
    id: 'vibes',
    title: 'Вайб',
    iconStickerId: 'stk_vibe_rocket',
    stickers: [
      {
        id: 'stk_vibe_rocket',
        label: 'Стикер — Ракета',
        packId: 'vibes',
        caption: 'ПОЛЕТЕЛИ',
        bgGradient: ['#93C5FD', '#2563EB'],
        accent: '#FFFFFF',
        variant: 'vibe_rocket',
      },
      {
        id: 'stk_vibe_coffee',
        label: 'Стикер — Кофе',
        packId: 'vibes',
        caption: 'КОФЕЙКУ?',
        bgGradient: ['#D6D3D1', '#78350F'],
        accent: '#FFFFFF',
        variant: 'vibe_coffee',
      },
      {
        id: 'stk_vibe_crown',
        label: 'Стикер — Король',
        packId: 'vibes',
        caption: 'КОРОЛЬ',
        bgGradient: ['#FEF08A', '#CA8A04'],
        accent: '#422006',
        variant: 'vibe_crown',
      },
      {
        id: 'stk_vibe_ghost',
        label: 'Стикер — Призрак',
        packId: 'vibes',
        caption: 'БУ!',
        bgGradient: ['#E0E7FF', '#4F46E5'],
        accent: '#1E1B4B',
        variant: 'vibe_ghost',
      },
      {
        id: 'stk_vibe_100',
        label: 'Стикер — 100%',
        packId: 'vibes',
        caption: 'ФАКТ',
        bgGradient: ['#FCA5A5', '#B91C1C'],
        accent: '#FFFFFF',
        variant: 'vibe_100',
      },
      {
        id: 'stk_vibe_gift',
        label: 'Стикер — Подарок',
        packId: 'vibes',
        caption: 'СЮРПРИЗ',
        bgGradient: ['#FBCFE8', '#9333EA'],
        accent: '#FFFFFF',
        variant: 'vibe_gift',
      },
      {
        id: 'stk_vibe_bolt',
        label: 'Стикер — Молния',
        packId: 'vibes',
        caption: 'ЗАРЯД!',
        bgGradient: ['#FDE68A', '#F59E0B'],
        accent: '#18181B',
        variant: 'vibe_bolt',
      },
      {
        id: 'stk_vibe_heart',
        label: 'Стикер — Сердце',
        packId: 'vibes',
        caption: 'В СЕРДЕЧКЕ',
        bgGradient: ['#FECDD3', '#E11D48'],
        accent: '#FFFFFF',
        variant: 'vibe_heart',
      },
    ],
  },
];

const STICKER_BY_ID = new Map<string, StickerItem>(
  STICKER_PACKS.flatMap((pack) => pack.stickers.map((s) => [s.id, s])),
);

export function getStickerById(id: string): StickerItem | null {
  return STICKER_BY_ID.get(id) || null;
}
