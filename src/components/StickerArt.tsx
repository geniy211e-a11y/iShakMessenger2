import React from 'react';
import { formatStickerDisplayLabel } from '../utils/customEmojiRegistry';
import { isCustomStickerId, useCustomSticker } from '../utils/customStickerRegistry';
import { sanitizeRenderImageSrc } from '../utils/media';
import { getStickerById, StickerItem } from '../utils/stickers';
import { useI18n } from '../i18n';

interface StickerArtProps {
  stickerId: string;
  size?: number;
  className?: string;
  thumbSrc?: string;
  fitSquare?: boolean;
}

function renderCatIllustration(s: StickerItem) {
  const isAngry = s.variant === 'cat_angry';
  const isSleep = s.variant === 'cat_sleep';
  const isCool = s.variant === 'cat_cool';
  const isLove = s.variant === 'cat_love';
  const isShock = s.variant === 'cat_shock';
  const isCry = s.variant === 'cat_cry';
  const isHi = s.variant === 'cat_hi';

  return (
    <g>
      {/* Ears */}
      <polygon points="34,54 42,24 62,42" fill="#FFFDF9" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
      <polygon points="106,54 98,24 78,42" fill="#FFFDF9" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
      <polygon points="40,48 45,31 56,42" fill="#FDA4AF" />
      <polygon points="100,48 95,31 84,42" fill="#FDA4AF" />

      {/* Head */}
      <ellipse cx="70" cy="68" rx="38" ry="31" fill="#FFFDF9" stroke="#18181B" strokeWidth="3.5" />

      {/* Whiskers */}
      <path d="M26 65 L40 67 M24 73 L40 72 M114 65 L100 67 M116 73 L100 72" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />

      {/* Cheeks */}
      <ellipse cx="47" cy="75" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />
      <ellipse cx="93" cy="75" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />

      {/* Eyes */}
      {isLove ? (
        <>
          <path d="M51 64 C51 59, 44 59, 44 64 C44 68, 51 72, 51 72 C51 72, 58 68, 58 64 C58 59, 51 59, 51 64 Z" fill="#EF4444" />
          <path d="M89 64 C89 59, 82 59, 82 64 C82 68, 89 72, 89 72 C89 72, 96 68, 96 64 C96 59, 89 59, 89 64 Z" fill="#EF4444" />
        </>
      ) : isCool ? (
        <>
          <rect x="40" y="57" width="24" height="14" rx="4" fill="#18181B" />
          <rect x="76" y="57" width="24" height="14" rx="4" fill="#18181B" />
          <line x1="64" y1="62" x2="76" y2="62" stroke="#18181B" strokeWidth="3" />
          <line x1="44" y1="60" x2="50" y2="60" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <line x1="80" y1="60" x2="86" y2="60" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </>
      ) : isSleep ? (
        <>
          <path d="M46 66 Q52 71 58 66" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
          <path d="M82 66 Q88 71 94 66" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : isShock ? (
        <>
          <circle cx="52" cy="64" r="7" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="88" cy="64" r="7" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="52" cy="64" r="2.2" fill="#18181B" />
          <circle cx="88" cy="64" r="2.2" fill="#18181B" />
        </>
      ) : (
        <>
          <circle cx="52" cy="64" r="4.5" fill="#18181B" />
          <circle cx="88" cy="64" r="4.5" fill="#18181B" />
          <circle cx="50.5" cy="62.5" r="1.4" fill="#FFFFFF" />
          <circle cx="86.5" cy="62.5" r="1.4" fill="#FFFFFF" />
          {isAngry && (
            <>
              <line x1="44" y1="54" x2="58" y2="60" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
              <line x1="96" y1="54" x2="82" y2="60" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
            </>
          )}
          {isCry && (
            <>
              <rect x="49" y="69" width="5" height="11" rx="2.5" fill="#38BDF8" />
              <rect x="86" y="69" width="5" height="11" rx="2.5" fill="#38BDF8" />
            </>
          )}
        </>
      )}

      {/* Nose & Mouth */}
      <polygon points="67,71 73,71 70,75" fill="#FB7185" />
      {isShock ? (
        <ellipse cx="70" cy="82" rx="4.5" ry="6" fill="#18181B" />
      ) : isCry || isAngry ? (
        <path d="M62 84 Q70 77 78 84" fill="none" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
      ) : (
        <path d="M62 79 Q66 84 70 78 Q74 84 78 79" fill="none" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
      )}

      {/* Extra paw / thumbs up for ok & hi */}
      {s.variant === 'cat_ok' && (
        <g transform="translate(96, 72)">
          <circle cx="14" cy="14" r="11" fill="#FFFDF9" stroke="#18181B" strokeWidth="3" />
          <path d="M9 14 L13 18 L20 10" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {isHi && (
        <g transform="translate(18, 68)">
          <ellipse cx="10" cy="12" rx="9" ry="11" fill="#FFFDF9" stroke="#18181B" strokeWidth="3" />
          <circle cx="10" cy="13" r="3.5" fill="#FDA4AF" />
        </g>
      )}
    </g>
  );
}

function renderVibeOrBadgeIllustration(s: StickerItem) {
  switch (s.variant) {
    case 'vibe_rocket':
      return (
        <g transform="translate(70, 56) rotate(-25)">
          <path d="M0 -34 C14 -18, 16 10, 10 22 L-10 22 C-16 10, -14 -18, 0 -34 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="3.2" />
          <circle cx="0" cy="-6" r="6.5" fill="#38BDF8" stroke="#18181B" strokeWidth="2.5" />
          <path d="M-11 12 L-22 24 L-9 22 Z M11 12 L22 24 L9 22 Z" fill="#EF4444" stroke="#18181B" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M-6 23 L0 37 L6 23 Z" fill="#FDE047" />
        </g>
      );
    case 'vibe_coffee':
      return (
        <g>
          <path d="M56 32 Q52 24 58 18 M70 30 Q66 22 72 16 M84 32 Q80 24 86 18" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
          <path d="M44 42 H94 L89 88 C88 94 82 97 69 97 C56 97 50 94 49 88 Z" fill="#FFFDF9" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M93 50 C106 50, 106 72, 91 74" fill="none" stroke="#FFFDF9" strokeWidth="6" strokeLinecap="round" />
          <path d="M93 50 C106 50, 106 72, 91 74" fill="none" stroke="#18181B" strokeWidth="3.2" strokeLinecap="round" />
          <ellipse cx="69" cy="44" rx="22" ry="5" fill="#78350F" />
        </g>
      );
    case 'vibe_crown':
      return (
        <g>
          <polygon points="30,84 24,42 50,60 70,32 90,60 116,42 110,84" fill="#FACC15" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="24" cy="40" r="5" fill="#EF4444" stroke="#18181B" strokeWidth="2.5" />
          <circle cx="70" cy="30" r="6" fill="#38BDF8" stroke="#18181B" strokeWidth="2.5" />
          <circle cx="116" cy="40" r="5" fill="#EF4444" stroke="#18181B" strokeWidth="2.5" />
        </g>
      );
    case 'vibe_ghost':
      return (
        <g>
          <path d="M42 88 V56 C42 36, 98 36, 98 56 V88 L88 80 L79 89 L70 80 L61 89 L52 80 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="59" cy="58" r="4.5" fill="#18181B" />
          <circle cx="81" cy="58" r="4.5" fill="#18181B" />
          <ellipse cx="70" cy="70" rx="5" ry="6" fill="#18181B" />
        </g>
      );
    case 'vibe_100':
      return (
        <g>
          <text x="70" y="68" textAnchor="middle" fill="#FFFFFF" stroke="#18181B" strokeWidth="3" paintOrder="stroke" fontSize="42" fontWeight="900" fontFamily="system-ui, sans-serif">100</text>
          <path d="M36 78 L104 74 M40 87 L100 83" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case 'vibe_gift':
      return (
        <g>
          <rect x="38" y="52" width="64" height="40" rx="7" fill="#FFFDF9" stroke="#18181B" strokeWidth="3.2" />
          <rect x="34" y="42" width="72" height="14" rx="5" fill="#FDE047" stroke="#18181B" strokeWidth="3.2" />
          <rect x="64" y="42" width="12" height="50" fill="#EC4899" stroke="#18181B" strokeWidth="2.6" />
          <path d="M70 42 C56 26, 42 36, 56 42 Z M70 42 C84 26, 98 36, 84 42 Z" fill="#EC4899" stroke="#18181B" strokeWidth="2.8" />
        </g>
      );
    case 'vibe_bolt':
      return (
        <polygon points="78,22 44,68 68,68 60,100 98,54 73,54" fill="#FFFBEB" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
      );
    case 'vibe_heart':
      return (
        <path
          d="M70 92 C40 72, 30 48, 45 35 C56 26, 68 35, 70 42 C72 35, 84 26, 95 35 C110 48, 100 72, 70 92 Z"
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      );
    default:
      return (
        <g>
          <polygon
            points="70,20 82,42 106,36 96,58 114,76 90,82 84,102 64,90 42,98 46,74 26,60 48,46 44,24 64,34"
            fill="#FFFFFF"
            fillOpacity="0.22"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <text
            x="70"
            y="67"
            textAnchor="middle"
            fill={s.accent}
            stroke={s.accent === '#FFFFFF' ? '#18181B' : 'none'}
            strokeWidth={s.accent === '#FFFFFF' ? '3.5' : '0'}
            paintOrder="stroke"
            fontSize={s.caption && s.caption.length > 5 ? '21' : '27'}
            fontWeight="900"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {s.caption}
          </text>
        </g>
      );
  }
}

export const StickerArt = React.memo(function StickerArt({
  stickerId,
  size = 140,
  className = '',
  thumbSrc,
  fitSquare = false,
}: StickerArtProps) {
  const { t } = useI18n();
  const isCustom = isCustomStickerId(stickerId);
  const customSticker = useCustomSticker(isCustom ? stickerId : undefined);
  const sticker = !isCustom ? getStickerById(stickerId) : null;

  if (isCustom) {
    const safeSrc = sanitizeRenderImageSrc(customSticker?.imageUrl || thumbSrc);
    if (!safeSrc) {
      return (
        <div
          style={{ width: size, height: size }}
          className={`rounded-2xl bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-xs text-neutral-500 ${className}`}
        >
          {t('Стикер')}
        </div>
      );
    }
    const stickerTitle = formatStickerDisplayLabel(customSticker || {});
    return (
      <img
        src={safeSrc}
        alt={stickerTitle}
        title={stickerTitle}
        draggable={false}
        style={
          fitSquare
            ? { width: size, height: size }
            : { maxWidth: size, maxHeight: size, width: 'auto', height: 'auto' }
        }
        className={`block object-contain select-none rounded-2xl drop-shadow-md transition-transform duration-200 ${className}`}
      />
    );
  }

  if (!sticker) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-xs text-neutral-500 ${className}`}
      >
        {t('Стикер')}
      </div>
    );
  }

  const gradId = `stk_grad_${sticker.id}`;
  const isCat = sticker.packId === 'cat';
  const showBottomRibbon = isCat || sticker.packId === 'vibes';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      role="img"
      aria-label={t(sticker.label)}
      className={`select-none drop-shadow-md transition-transform duration-200 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={sticker.bgGradient[0]} />
          <stop offset="100%" stopColor={sticker.bgGradient[1]} />
        </linearGradient>
      </defs>

      {/* Rounded soft sticker backing with crisp white die-cut outline */}
      <rect
        x="10"
        y="10"
        width="120"
        height="120"
        rx="32"
        fill={`url(#${gradId})`}
        stroke="#FFFFFF"
        strokeWidth="4"
      />

      {isCat ? renderCatIllustration(sticker) : renderVibeOrBadgeIllustration(sticker)}

      {showBottomRibbon && sticker.caption && (
        <g transform="translate(70, 113)">
          <rect
            x="-42"
            y="-13"
            width="84"
            height="24"
            rx="12"
            fill="#18181B"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="800"
            letterSpacing="0.5"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {sticker.caption}
          </text>
        </g>
      )}
    </svg>
  );
});
