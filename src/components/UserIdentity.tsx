import { BadgeCheck, Maximize2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { NAME_FONT_OPTIONS } from '../types';
import {
  getCustomEmojiById,
  isCustomEmojiId,
  openCustomEmojiInspector,
  useCustomEmoji,
} from '../utils/customEmojiRegistry';
import { sanitizeRenderImageSrc } from '../utils/media';
import { hexToRgb, normalizeHex } from '../utils/theme';
import { AppleEmoji, renderTextWithAppleEmojis } from './AppleEmoji';
import { useI18n } from '../i18n';

export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

const GRADIENT_NAME_REGEX =
  /^grad:(360|3[0-5][0-9]|[12][0-9]{2}|[1-9]?[0-9]):(#[0-9a-fA-F]{6}):(#[0-9a-fA-F]{6})$/;

export interface ParsedGradientName {
  angle: number;
  startHex: string;
  endHex: string;
}

export function parseGradientNameColor(raw?: string | null): ParsedGradientName | null {
  if (!raw) return null;
  const m = raw.trim().match(GRADIENT_NAME_REGEX);
  if (!m) return null;
  return {
    angle: Number(m[1]),
    startHex: normalizeHex(m[2]),
    endHex: normalizeHex(m[3]),
  };
}

export function formatGradientNameColor(
  angle: number,
  startHex: string,
  endHex: string,
): string {
  const safeAngle = Math.max(0, Math.min(360, Math.round(angle)));
  return `grad:${safeAngle}:${normalizeHex(startHex)}:${normalizeHex(endHex)}`;
}

function adjustSingleHexForContrast(rawHex: string, isDark: boolean): string {
  const hex = normalizeHex(rawHex);
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  if (isDark && lum < 0.34) {
    const boost = Math.round((0.34 - lum) * 255);
    const nr = Math.min(255, r + boost);
    const ng = Math.min(255, g + boost);
    const nb = Math.min(255, b + boost);
    return `rgb(${nr}, ${ng}, ${nb})`;
  }
  if (!isDark && lum > 0.72) {
    const factor = 0.62;
    const nr = Math.max(0, Math.round(r * factor));
    const ng = Math.max(0, Math.round(g * factor));
    const nb = Math.max(0, Math.round(b * factor));
    return `rgb(${nr}, ${ng}, ${nb})`;
  }
  return hex;
}

/**
 * Adjusts user's chosen hex or gradient nickname color only when contrast on the active
 * light/dark background would make the text unreadable.
 */
export function resolveReadableNameColor(
  rawColor: string | undefined,
  isDark: boolean,
): string | undefined {
  if (!rawColor || !/^#[0-9a-fA-F]{6}$/.test(rawColor.trim())) return undefined;
  return adjustSingleHexForContrast(rawColor, isDark);
}

export function resolveNameFontFamily(nameFont?: string): string | undefined {
  if (!nameFont) return undefined;
  const opt = NAME_FONT_OPTIONS.find((f) => f.id === nameFont);
  return opt?.id ? opt.fontFamily : undefined;
}

export function resolveNameTextStyle(
  rawColor: string | undefined,
  nameFont: string | undefined,
  isDark: boolean,
): React.CSSProperties | undefined {
  const fontFamily = resolveNameFontFamily(nameFont);
  const grad = parseGradientNameColor(rawColor);

  if (grad) {
    const c1 = adjustSingleHexForContrast(grad.startHex, isDark);
    const c2 = adjustSingleHexForContrast(grad.endHex, isDark);
    return {
      backgroundImage: `linear-gradient(${grad.angle}deg, ${c1}, ${c2})`,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      color: 'transparent',
      ...(fontFamily ? { fontFamily } : {}),
    };
  }

  const solid = resolveReadableNameColor(rawColor, isDark);
  if (!solid && !fontFamily) return undefined;
  return {
    ...(solid ? { color: solid } : {}),
    ...(fontFamily ? { fontFamily } : {}),
  };
}

export const BadgeEmojiIcon = React.memo(function BadgeEmojiIcon({
  badge,
  size = 15,
  className = '',
  interactive = false,
}: {
  badge?: string;
  size?: number;
  className?: string;
  interactive?: boolean;
}) {
  const { t } = useI18n();
  const custom = useCustomEmoji(isCustomEmojiId(badge) ? badge : undefined);

  if (!badge) return null;

  if (isCustomEmojiId(badge)) {
    const item = custom || getCustomEmojiById(badge);
    const safeSrc = sanitizeRenderImageSrc(item?.imageUrl);
    if (!safeSrc) return null;
    const handleOpen = (e: React.SyntheticEvent) => {
      if (!interactive) return;
      e.preventDefault();
      e.stopPropagation();
      openCustomEmojiInspector(badge);
    };
    const imgEl = (
      <img
        src={safeSrc}
        alt={item?.name || t('значок')}
        title={
          interactive
            ? item?.name
              ? t(':{name}: — нажмите, чтобы подробнее', { name: item.name })
              : t('Кастомный эмодзи — нажмите, чтобы подробнее')
            : item?.name
              ? t('Значок :{name}:', { name: item.name })
              : t('Значок')
        }
        width={size}
        height={size}
        draggable={false}
        className={`inline-block object-contain shrink-0 align-[-0.2em] rounded-[4px] ${
          interactive
            ? 'cursor-pointer transition-transform hover:scale-110'
            : 'pointer-events-none'
        } ${className}`}
        style={{ width: `${size}px`, height: `${size}px` }}
      />
    );
    if (!interactive) return imgEl;
    return (
      <span
        role="button"
        tabIndex={0}
        aria-label={item?.name ? t('Подробнее о эмодзи :{name}:', { name: item.name }) : t('Подробнее о эмодзи')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleOpen(e);
          }
        }}
        className="inline-flex items-center justify-center shrink-0 rounded-[4px] focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 dark:focus-visible:ring-white cursor-pointer"
      >
        {imgEl}
      </span>
    );
  }

  return (
    <AppleEmoji
      emoji={badge}
      size={size}
      className={`${interactive ? '' : 'pointer-events-none'} ${className}`}
    />
  );
});

interface UserNameWithBadgeProps {
  name: string;
  nameColor?: string;
  nameFont?: string;
  badgeEmoji?: string;
  isVerified?: boolean;
  staffRole?: string;
  className?: string;
  badgeSize?: number;
  badgeInteractive?: boolean;
  forceLightContrast?: boolean;
  forceDarkContrast?: boolean;
  suffix?: React.ReactNode;
}

export const UserNameWithBadge = React.memo(function UserNameWithBadge({
  name,
  nameColor,
  nameFont,
  badgeEmoji,
  isVerified = false,
  staffRole,
  className = '',
  badgeSize = 15,
  badgeInteractive = false,
  forceLightContrast = false,
  forceDarkContrast = false,
  suffix,
}: UserNameWithBadgeProps) {
  const { t } = useI18n();
  const isDarkTheme = useIsDarkTheme();
  const effectiveDark = forceDarkContrast ? true : forceLightContrast ? false : isDarkTheme;
  const textStyle = resolveNameTextStyle(nameColor, nameFont, effectiveDark);

  return (
    <span className={`inline-flex items-center gap-1 min-w-0 max-w-full ${className}`}>
      <span
        className="truncate"
        style={textStyle}
      >
        {renderTextWithAppleEmojis(name, Math.max(13, badgeSize - 1), false)}
      </span>
      {isVerified && (
        <BadgeCheck
          aria-label={t('Подтверждённый')}
          className="shrink-0 text-sky-500 dark:text-sky-400"
          style={{ width: `${Math.max(13, badgeSize - 1)}px`, height: `${Math.max(13, badgeSize - 1)}px` }}
        />
      )}
      {badgeEmoji && (
        <BadgeEmojiIcon
          badge={badgeEmoji}
          size={badgeSize}
          interactive={badgeInteractive}
          className="shrink-0"
        />
      )}
      {staffRole && (
        <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide leading-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
          {t(staffRole)}
        </span>
      )}
      {suffix}
    </span>
  );
});

export const UserBanner = React.memo(function UserBanner({
  bannerURL,
  fallbackColor = '#27272A',
  className = '',
  onClick,
  previewLabel,
  children,
}: {
  bannerURL?: string;
  bannerColor?: string;
  fallbackColor?: string;
  className?: string;
  onClick?: () => void;
  previewLabel?: string;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const resolvedPreviewLabel = previewLabel ?? t('Открыть баннер');
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = sanitizeRenderImageSrc(bannerURL);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const hasPhoto = Boolean(safeUrl && !imgFailed);
  const interactive = hasPhoto && Boolean(onClick);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={
        !hasPhoto
          ? {
              background: `linear-gradient(135deg, ${fallbackColor} 0%, #18181B 100%)`,
            }
          : undefined
      }
    >
      {hasPhoto && (
        <img
          src={safeUrl}
          alt={t('Баннер профиля')}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover select-none"
        />
      )}
      {interactive && (
        <button
          type="button"
          onClick={onClick}
          aria-label={resolvedPreviewLabel}
          title={resolvedPreviewLabel}
          className="absolute inset-0 z-[1] w-full h-full cursor-pointer touch-manipulation bg-transparent hover:bg-black/15 active:bg-black/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70"
        >
          <span className="pointer-events-none absolute top-2 left-2 w-7 h-7 rounded-lg bg-black/45 text-white/90 inline-flex items-center justify-center backdrop-blur-sm">
            <Maximize2 className="w-3.5 h-3.5" />
          </span>
        </button>
      )}
      {children}
    </div>
  );
});
