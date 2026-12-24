import {
  BubbleRadiusStyle,
  ChatFontScale,
  CustomThemeConfig,
  ThemeMode,
  WallpaperPattern,
} from '../types';

export const ACTIVE_THEME_STORAGE_KEY = 'ishak_custom_theme_v1';
export const SAVED_THEMES_STORAGE_KEY = 'ishak_saved_themes_v1';

export const THEME_PRESETS: CustomThemeConfig[] = [
  {
    id: 'minimal-light',
    name: 'Светлая классика',
    baseMode: 'light',
    sidebarBg: '#FFFFFF',
    chatBg: '#FFFFFF',
    chatBgSecondary: '#E4E4E7',
    gradientAngle: 135,
    wallpaperPattern: 'solid',
    patternOpacity: 35,
    accentColor: '#0A0A0A',
    textColor: '#0A0A0A',
    mutedTextColor: '#71717A',
    borderColor: '#E4E4E7',
    outgoingBg: '#0A0A0A',
    outgoingText: '#FFFFFF',
    incomingBg: '#F4F4F5',
    incomingText: '#0A0A0A',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'minimal-dark',
    name: 'Тёмная классика',
    baseMode: 'dark',
    sidebarBg: '#0C0C0E',
    chatBg: '#0C0C0E',
    chatBgSecondary: '#27272A',
    gradientAngle: 135,
    wallpaperPattern: 'solid',
    patternOpacity: 30,
    accentColor: '#FFFFFF',
    textColor: '#F4F4F5',
    mutedTextColor: '#A1A1AA',
    borderColor: '#27272A',
    outgoingBg: '#FFFFFF',
    outgoingText: '#09090B',
    incomingBg: '#18181B',
    incomingText: '#F4F4F5',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'tg-day',
    name: 'Небесный день',
    baseMode: 'light',
    sidebarBg: '#FFFFFF',
    chatBg: '#EAF4FB',
    chatBgSecondary: '#CFE8F7',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#2AABEE',
    textColor: '#0F172A',
    mutedTextColor: '#64748B',
    borderColor: '#DCEAF4',
    outgoingBg: '#2AABEE',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#0F172A',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'tg-night',
    name: 'Ночной синий',
    baseMode: 'dark',
    sidebarBg: '#17212B',
    chatBg: '#0E1621',
    chatBgSecondary: '#1B2B3C',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#5288C1',
    textColor: '#F5F5F5',
    mutedTextColor: '#7F91A4',
    borderColor: '#22303F',
    outgoingBg: '#2B5278',
    outgoingText: '#FFFFFF',
    incomingBg: '#182533',
    incomingText: '#F5F5F5',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'midnight',
    name: 'Полночь',
    baseMode: 'dark',
    sidebarBg: '#0B1120',
    chatBg: '#0F172A',
    chatBgSecondary: '#1E1B4B',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 40,
    accentColor: '#38BDF8',
    textColor: '#F1F5F9',
    mutedTextColor: '#94A3B8',
    borderColor: '#1E293B',
    outgoingBg: '#0284C7',
    outgoingText: '#FFFFFF',
    incomingBg: '#1E293B',
    incomingText: '#F1F5F9',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'emerald-forest',
    name: 'Изумрудный лес',
    baseMode: 'dark',
    sidebarBg: '#071410',
    chatBg: '#0A1D17',
    chatBgSecondary: '#144234',
    gradientAngle: 155,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#34D399',
    textColor: '#ECFDF5',
    mutedTextColor: '#86EFAC',
    borderColor: '#16382D',
    outgoingBg: '#059669',
    outgoingText: '#FFFFFF',
    incomingBg: '#112A22',
    incomingText: '#ECFDF5',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'mint-breeze',
    name: 'Свежая мята',
    baseMode: 'light',
    sidebarBg: '#F4FBF8',
    chatBg: '#E6F7F0',
    chatBgSecondary: '#C5EFE0',
    gradientAngle: 135,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#059669',
    textColor: '#064E3B',
    mutedTextColor: '#047857',
    borderColor: '#CBECE0',
    outgoingBg: '#059669',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#064E3B',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'lavender-mist',
    name: 'Лаванда',
    baseMode: 'light',
    sidebarBg: '#FAF7FF',
    chatBg: '#F4EDFF',
    chatBgSecondary: '#E4D4FF',
    gradientAngle: 140,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#7C3AED',
    textColor: '#1E1B4B',
    mutedTextColor: '#6D28D9',
    borderColor: '#E4D8FE',
    outgoingBg: '#7C3AED',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#1E1B4B',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'deep-amethyst',
    name: 'Аметист',
    baseMode: 'dark',
    sidebarBg: '#130D1E',
    chatBg: '#170F26',
    chatBgSecondary: '#311B57',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 40,
    accentColor: '#A78BFA',
    textColor: '#F5F3FF',
    mutedTextColor: '#C4B5FD',
    borderColor: '#2E1F47',
    outgoingBg: '#7C3AED',
    outgoingText: '#FFFFFF',
    incomingBg: '#231838',
    incomingText: '#F5F3FF',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'ocean-breeze',
    name: 'Океан',
    baseMode: 'light',
    sidebarBg: '#F2FAFF',
    chatBg: '#E6F6FF',
    chatBgSecondary: '#CCFBF1',
    gradientAngle: 125,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#0284C7',
    textColor: '#0C4A6E',
    mutedTextColor: '#0369A1',
    borderColor: '#BAE6FD',
    outgoingBg: '#0284C7',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#0C4A6E',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'deep-teal',
    name: 'Глубина',
    baseMode: 'dark',
    sidebarBg: '#07171B',
    chatBg: '#091E24',
    chatBgSecondary: '#11424D',
    gradientAngle: 150,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#2DD4BF',
    textColor: '#ECFEFF',
    mutedTextColor: '#67E8F9',
    borderColor: '#133942',
    outgoingBg: '#0D9488',
    outgoingText: '#FFFFFF',
    incomingBg: '#0E2B33',
    incomingText: '#ECFEFF',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'velvet-wine',
    name: 'Бордовый бархат',
    baseMode: 'dark',
    sidebarBg: '#160B10',
    chatBg: '#1B0D14',
    chatBgSecondary: '#3B1526',
    gradientAngle: 135,
    wallpaperPattern: 'gradient',
    patternOpacity: 40,
    accentColor: '#FB7185',
    textColor: '#FFF1F2',
    mutedTextColor: '#FDA4AF',
    borderColor: '#341925',
    outgoingBg: '#BE123C',
    outgoingText: '#FFFFFF',
    incomingBg: '#2B141E',
    incomingText: '#FFF1F2',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'rose-quartz',
    name: 'Пыльная роза',
    baseMode: 'light',
    sidebarBg: '#FFF8F9',
    chatBg: '#FFF0F3',
    chatBgSecondary: '#FFD9E2',
    gradientAngle: 135,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#E11D48',
    textColor: '#4C0519',
    mutedTextColor: '#9F1239',
    borderColor: '#FECDD3',
    outgoingBg: '#E11D48',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#4C0519',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'sakura',
    name: 'Сакура',
    baseMode: 'light',
    sidebarBg: '#FFF9FB',
    chatBg: '#FDF2F8',
    chatBgSecondary: '#F9A8D4',
    gradientAngle: 135,
    wallpaperPattern: 'dots',
    patternOpacity: 35,
    accentColor: '#DB2777',
    textColor: '#500724',
    mutedTextColor: '#9D174D',
    borderColor: '#FBCFE8',
    outgoingBg: '#DB2777',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#500724',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'cyber-grid',
    name: 'Кибер-сетка',
    baseMode: 'dark',
    sidebarBg: '#07090F',
    chatBg: '#090C14',
    chatBgSecondary: '#00E5FF',
    gradientAngle: 135,
    wallpaperPattern: 'grid',
    patternOpacity: 12,
    accentColor: '#00E5FF',
    textColor: '#E2E8F0',
    mutedTextColor: '#94A3B8',
    borderColor: '#1E293B',
    outgoingBg: '#0284C7',
    outgoingText: '#FFFFFF',
    incomingBg: '#111827',
    incomingText: '#E2E8F0',
    bubbleRadius: 'sharp',
    fontScale: 'md',
  },
  {
    id: 'matrix-code',
    name: 'Матрица',
    baseMode: 'dark',
    sidebarBg: '#050A06',
    chatBg: '#070F08',
    chatBgSecondary: '#22C55E',
    gradientAngle: 135,
    wallpaperPattern: 'grid',
    patternOpacity: 12,
    accentColor: '#22C55E',
    textColor: '#DCFCE7',
    mutedTextColor: '#4ADE80',
    borderColor: '#14331C',
    outgoingBg: '#16A34A',
    outgoingText: '#FFFFFF',
    incomingBg: '#0D1F11',
    incomingText: '#DCFCE7',
    bubbleRadius: 'sharp',
    fontScale: 'md',
  },
  {
    id: 'synthwave',
    name: 'Синтвейв',
    baseMode: 'dark',
    sidebarBg: '#160B24',
    chatBg: '#1A0B2E',
    chatBgSecondary: '#4A1259',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 40,
    accentColor: '#F472B6',
    textColor: '#FDF4FF',
    mutedTextColor: '#E879F9',
    borderColor: '#3B1954',
    outgoingBg: '#C026D3',
    outgoingText: '#FFFFFF',
    incomingBg: '#2A1344',
    incomingText: '#FDF4FF',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'warm-paper',
    name: 'Тёплая бумага',
    baseMode: 'light',
    sidebarBg: '#FCF9F2',
    chatBg: '#F7F1E5',
    chatBgSecondary: '#A8A29E',
    gradientAngle: 135,
    wallpaperPattern: 'dots',
    patternOpacity: 28,
    accentColor: '#B45309',
    textColor: '#292524',
    mutedTextColor: '#78716C',
    borderColor: '#E7E0D3',
    outgoingBg: '#292524',
    outgoingText: '#FAF7F2',
    incomingBg: '#FFFFFF',
    incomingText: '#292524',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'espresso',
    name: 'Эспрессо',
    baseMode: 'dark',
    sidebarBg: '#17110E',
    chatBg: '#1C1512',
    chatBgSecondary: '#362720',
    gradientAngle: 145,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#D97706',
    textColor: '#FAF5F0',
    mutedTextColor: '#C2A898',
    borderColor: '#33261F',
    outgoingBg: '#B45309',
    outgoingText: '#FFFFFF',
    incomingBg: '#291E19',
    incomingText: '#FAF5F0',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'sunset-peach',
    name: 'Тёплый закат',
    baseMode: 'light',
    sidebarBg: '#FFFBF7',
    chatBg: '#FFF2E6',
    chatBgSecondary: '#FED7AA',
    gradientAngle: 140,
    wallpaperPattern: 'gradient',
    patternOpacity: 35,
    accentColor: '#EA580C',
    textColor: '#431407',
    mutedTextColor: '#9A3412',
    borderColor: '#FED7AA',
    outgoingBg: '#EA580C',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#431407',
    bubbleRadius: 'round',
    fontScale: 'md',
  },
  {
    id: 'amber-gold',
    name: 'Чёрное золото',
    baseMode: 'dark',
    sidebarBg: '#11100C',
    chatBg: '#14120D',
    chatBgSecondary: '#F59E0B',
    gradientAngle: 135,
    wallpaperPattern: 'diagonal',
    patternOpacity: 10,
    accentColor: '#F59E0B',
    textColor: '#FEFCE8',
    mutedTextColor: '#CA8A04',
    borderColor: '#2E2818',
    outgoingBg: '#D97706',
    outgoingText: '#FFFFFF',
    incomingBg: '#1F1C13',
    incomingText: '#FEFCE8',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'crimson-night',
    name: 'Рубин',
    baseMode: 'dark',
    sidebarBg: '#14090A',
    chatBg: '#190B0D',
    chatBgSecondary: '#451218',
    gradientAngle: 140,
    wallpaperPattern: 'gradient',
    patternOpacity: 40,
    accentColor: '#EF4444',
    textColor: '#FEF2F2',
    mutedTextColor: '#FCA5A5',
    borderColor: '#36161B',
    outgoingBg: '#DC2626',
    outgoingText: '#FFFFFF',
    incomingBg: '#261114',
    incomingText: '#FEF2F2',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'graphite-slate',
    name: 'Графит',
    baseMode: 'dark',
    sidebarBg: '#111317',
    chatBg: '#16191F',
    chatBgSecondary: '#272C36',
    gradientAngle: 135,
    wallpaperPattern: 'dots',
    patternOpacity: 25,
    accentColor: '#60A5FA',
    textColor: '#F1F5F9',
    mutedTextColor: '#94A3B8',
    borderColor: '#262B35',
    outgoingBg: '#2563EB',
    outgoingText: '#FFFFFF',
    incomingBg: '#1F242D',
    incomingText: '#F1F5F9',
    bubbleRadius: 'balanced',
    fontScale: 'md',
  },
  {
    id: 'arctic-frost',
    name: 'Арктика',
    baseMode: 'light',
    sidebarBg: '#F8FAFC',
    chatBg: '#F1F5F9',
    chatBgSecondary: '#94A3B8',
    gradientAngle: 135,
    wallpaperPattern: 'grid',
    patternOpacity: 15,
    accentColor: '#334155',
    textColor: '#0F172A',
    mutedTextColor: '#64748B',
    borderColor: '#CBD5E1',
    outgoingBg: '#1E293B',
    outgoingText: '#FFFFFF',
    incomingBg: '#FFFFFF',
    incomingText: '#0F172A',
    bubbleRadius: 'sharp',
    fontScale: 'md',
  },
];

export function getDefaultThemeForMode(mode: ThemeMode): CustomThemeConfig {
  return mode === 'dark' ? { ...THEME_PRESETS[1] } : { ...THEME_PRESETS[0] };
}

export function normalizeHex(raw: string, fallback = '#000000'): string {
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex, '#000000').slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

export function getContrastText(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.56 ? '#09090B' : '#FFFFFF';
}

export function buildWallpaperStyle(theme: CustomThemeConfig): {
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
} {
  const opacity = Math.max(5, Math.min(100, theme.patternOpacity)) / 100;
  const patternColor = hexToRgba(theme.chatBgSecondary, opacity);

  switch (theme.wallpaperPattern) {
    case 'gradient':
      return {
        backgroundColor: theme.chatBg,
        backgroundImage: `linear-gradient(${theme.gradientAngle}deg, ${theme.chatBg} 0%, ${theme.chatBgSecondary} 100%)`,
        backgroundSize: '100% 100%',
      };
    case 'dots':
      return {
        backgroundColor: theme.chatBg,
        backgroundImage: `radial-gradient(${patternColor} 1.35px, transparent 1.35px)`,
        backgroundSize: '18px 18px',
      };
    case 'grid':
      return {
        backgroundColor: theme.chatBg,
        backgroundImage: `linear-gradient(to right, ${patternColor} 1px, transparent 1px), linear-gradient(to bottom, ${patternColor} 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
      };
    case 'diagonal':
      return {
        backgroundColor: theme.chatBg,
        backgroundImage: `repeating-linear-gradient(45deg, transparent, transparent 12px, ${patternColor} 12px, ${patternColor} 13.5px)`,
        backgroundSize: 'auto',
      };
    case 'solid':
    default:
      return {
        backgroundColor: theme.chatBg,
        backgroundImage: 'none',
        backgroundSize: 'auto',
      };
  }
}

export function getBubbleRadiusPx(style: BubbleRadiusStyle): string {
  if (style === 'sharp') return '8px';
  if (style === 'round') return '22px';
  return '16px';
}

export function getChatFontPx(scale: ChatFontScale): string {
  if (scale === 'sm') return '13px';
  if (scale === 'lg') return '16px';
  return '14px';
}

export function applyThemeToDocument(theme: CustomThemeConfig): void {
  const root = document.documentElement;
  if (theme.baseMode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.classList.add('custom-theme');

  const wallpaper = buildWallpaperStyle(theme);
  const accentText = getContrastText(theme.accentColor);
  const surfaceHover =
    theme.baseMode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.045)';
  const surfaceActive =
    theme.baseMode === 'dark' ? 'rgba(255, 255, 255, 0.11)' : 'rgba(0, 0, 0, 0.07)';

  const style = root.style;
  style.setProperty('--t-sidebar-bg', theme.sidebarBg);
  style.setProperty('--t-chat-bg', wallpaper.backgroundColor);
  style.setProperty('--t-chat-wallpaper', wallpaper.backgroundImage);
  style.setProperty('--t-chat-wallpaper-size', wallpaper.backgroundSize);
  style.setProperty('--t-accent', theme.accentColor);
  style.setProperty('--t-accent-text', accentText);
  style.setProperty('--t-text', theme.textColor);
  style.setProperty('--t-muted', theme.mutedTextColor);
  style.setProperty('--t-border', theme.borderColor);
  style.setProperty('--t-surface-hover', surfaceHover);
  style.setProperty('--t-surface-active', surfaceActive);
  style.setProperty('--t-out-bg', theme.outgoingBg);
  style.setProperty('--t-out-text', theme.outgoingText);
  style.setProperty('--t-in-bg', theme.incomingBg);
  style.setProperty('--t-in-text', theme.incomingText);
  style.setProperty('--t-msg-radius', getBubbleRadiusPx(theme.bubbleRadius));
  style.setProperty('--t-msg-size', getChatFontPx(theme.fontScale));

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      'content',
      theme.sidebarBg || (theme.baseMode === 'dark' ? '#0C0C0E' : '#FFFFFF'),
    );
  }
}

export function sanitizeThemeConfig(
  raw: Partial<CustomThemeConfig> | null | undefined,
  fallbackMode: ThemeMode = 'light',
): CustomThemeConfig {
  const baseMode: ThemeMode =
    raw?.baseMode === 'dark' || raw?.baseMode === 'light' ? raw.baseMode : fallbackMode;
  const defaults = getDefaultThemeForMode(baseMode);
  const validPatterns: WallpaperPattern[] = ['solid', 'gradient', 'dots', 'grid', 'diagonal'];
  const validRadii: BubbleRadiusStyle[] = ['sharp', 'balanced', 'round'];
  const validScales: ChatFontScale[] = ['sm', 'md', 'lg'];

  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 60) : defaults.id,
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 40)
        : defaults.name,
    baseMode,
    sidebarBg: normalizeHex(raw?.sidebarBg || '', defaults.sidebarBg),
    chatBg: normalizeHex(raw?.chatBg || '', defaults.chatBg),
    chatBgSecondary: normalizeHex(raw?.chatBgSecondary || '', defaults.chatBgSecondary),
    gradientAngle:
      typeof raw?.gradientAngle === 'number' && Number.isFinite(raw.gradientAngle)
        ? Math.max(0, Math.min(360, Math.round(raw.gradientAngle)))
        : defaults.gradientAngle,
    wallpaperPattern: validPatterns.includes(raw?.wallpaperPattern as WallpaperPattern)
      ? (raw?.wallpaperPattern as WallpaperPattern)
      : defaults.wallpaperPattern,
    patternOpacity:
      typeof raw?.patternOpacity === 'number' && Number.isFinite(raw.patternOpacity)
        ? Math.max(5, Math.min(100, Math.round(raw.patternOpacity)))
        : defaults.patternOpacity,
    accentColor: normalizeHex(raw?.accentColor || '', defaults.accentColor),
    textColor: normalizeHex(raw?.textColor || '', defaults.textColor),
    mutedTextColor: normalizeHex(raw?.mutedTextColor || '', defaults.mutedTextColor),
    borderColor: normalizeHex(raw?.borderColor || '', defaults.borderColor),
    outgoingBg: normalizeHex(raw?.outgoingBg || '', defaults.outgoingBg),
    outgoingText: normalizeHex(raw?.outgoingText || '', defaults.outgoingText),
    incomingBg: normalizeHex(raw?.incomingBg || '', defaults.incomingBg),
    incomingText: normalizeHex(raw?.incomingText || '', defaults.incomingText),
    bubbleRadius: validRadii.includes(raw?.bubbleRadius as BubbleRadiusStyle)
      ? (raw?.bubbleRadius as BubbleRadiusStyle)
      : defaults.bubbleRadius,
    fontScale: validScales.includes(raw?.fontScale as ChatFontScale)
      ? (raw?.fontScale as ChatFontScale)
      : defaults.fontScale,
  };
}

export function loadStoredActiveTheme(fallbackMode: ThemeMode): CustomThemeConfig {
  try {
    const raw = localStorage.getItem(ACTIVE_THEME_STORAGE_KEY);
    if (!raw) return getDefaultThemeForMode(fallbackMode);
    return sanitizeThemeConfig(JSON.parse(raw) as Partial<CustomThemeConfig>, fallbackMode);
  } catch {
    return getDefaultThemeForMode(fallbackMode);
  }
}

export function saveStoredActiveTheme(theme: CustomThemeConfig): void {
  try {
    localStorage.setItem(ACTIVE_THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore
  }
}

export function loadSavedCustomThemes(): CustomThemeConfig[] {
  try {
    const raw = localStorage.getItem(SAVED_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 20)
      .map((item) => sanitizeThemeConfig(item as Partial<CustomThemeConfig>));
  } catch {
    return [];
  }
}

export function saveCustomThemesList(list: CustomThemeConfig[]): void {
  try {
    localStorage.setItem(SAVED_THEMES_STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // ignore
  }
}
