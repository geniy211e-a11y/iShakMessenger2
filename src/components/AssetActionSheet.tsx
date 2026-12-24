import { Loader2, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sanitizeRenderImageSrc } from '../utils/media';
import { useI18n } from '../i18n';

export interface AssetActionMenuState {
  x: number;
  y: number;
  imageUrl?: string;
  title: string;
  subtitle?: string;
  actionLabel: string;
  onConfirm: () => Promise<void>;
}

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 14;
const CONTEXTMENU_GUARD_MS = 750;

interface LongPressBinding {
  onTouchStart: (e: React.TouchEvent<HTMLElement>) => void;
  onTouchMove: (e: React.TouchEvent<HTMLElement>) => void;
  onTouchEnd: () => void;
  onTouchCancel: () => void;
  onMouseDown: (e: React.MouseEvent<HTMLElement>) => void;
  onMouseMove: (e: React.MouseEvent<HTMLElement>) => void;
  onMouseUp: () => void;
  onMouseLeave: () => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
  onClickCapture: (e: React.MouseEvent<HTMLElement>) => void;
}

/**
 * Reusable long-press + right-click handler factory for emoji/sticker items.
 * Uses native touch events on mobile (immune to scroll-container pointercancel quirks)
 * and mouse/contextmenu events on desktop. Swallows the trailing click after a hold completes
 * so lifting a finger never accidentally sends/inserts the item.
 */
export function useLongPressHandlers() {
  const timerRef = useRef<number | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);
  const lastTouchAtRef = useRef(0);
  const lastTriggerAtRef = useRef(0);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPtRef.current = null;
  };

  const fireTrigger = (onTrigger: (x: number, y: number) => void, x: number, y: number) => {
    clearTimer();
    triggeredRef.current = true;
    lastTriggerAtRef.current = Date.now();
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15);
      }
    } catch {
      // ignore
    }
    onTrigger(x, y);
  };

  useEffect(() => () => clearTimer(), []);

  return (onTrigger: (x: number, y: number) => void): LongPressBinding => ({
    onTouchStart: (e) => {
      lastTouchAtRef.current = Date.now();
      if (e.touches.length !== 1) {
        clearTimer();
        return;
      }
      const touch = e.touches[0];
      triggeredRef.current = false;
      clearTimer();
      const x = touch.clientX;
      const y = touch.clientY;
      startPtRef.current = { x, y };
      timerRef.current = window.setTimeout(() => {
        fireTrigger(onTrigger, x, y);
      }, LONG_PRESS_MS);
    },
    onTouchMove: (e) => {
      if (!startPtRef.current || e.touches.length !== 1) {
        clearTimer();
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - startPtRef.current.x;
      const dy = touch.clientY - startPtRef.current.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearTimer();
      }
    },
    onTouchEnd: () => {
      lastTouchAtRef.current = Date.now();
      clearTimer();
    },
    onTouchCancel: () => clearTimer(),
    onMouseDown: (e) => {
      if (e.button !== 0 || Date.now() - lastTouchAtRef.current < 800) return;
      triggeredRef.current = false;
      clearTimer();
      const x = e.clientX;
      const y = e.clientY;
      startPtRef.current = { x, y };
      timerRef.current = window.setTimeout(() => {
        fireTrigger(onTrigger, x, y);
      }, LONG_PRESS_MS);
    },
    onMouseMove: (e) => {
      if (!startPtRef.current || Date.now() - lastTouchAtRef.current < 800) return;
      const dx = e.clientX - startPtRef.current.x;
      const dy = e.clientY - startPtRef.current.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearTimer();
      }
    },
    onMouseUp: () => clearTimer(),
    onMouseLeave: () => clearTimer(),
    onContextMenu: (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Ignore native Android contextmenu if our long-press timer already opened the menu
      if (Date.now() - lastTriggerAtRef.current < CONTEXTMENU_GUARD_MS) {
        return;
      }
      fireTrigger(onTrigger, e.clientX, e.clientY);
    },
    onClickCapture: (e) => {
      if (triggeredRef.current) {
        triggeredRef.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  });
}

interface AssetActionMenuProps {
  menu: AssetActionMenuState | null;
  onClose: () => void;
  onError?: (message: string) => void;
}

export function AssetActionMenu({ menu, onClose, onError }: AssetActionMenuProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const startedOnBackdropRef = useRef(false);
  const openedAtRef = useRef(0);
  const lastMenuRef = useRef<AssetActionMenuState | null>(null);

  if (menu && menu !== lastMenuRef.current) {
    openedAtRef.current = Date.now();
    startedOnBackdropRef.current = false;
  }
  lastMenuRef.current = menu;

  useEffect(() => {
    setBusy(false);
    setLocalError('');
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (!busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onAppBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onAppBack);
    };
  }, [menu, busy, onClose]);

  if (!menu || typeof document === 'undefined') return null;

  const menuWidth = 232;
  const menuHeight = localError ? 176 : 144;
  const x = Math.max(8, Math.min(menu.x, window.innerWidth - menuWidth - 8));
  const y = Math.max(8, Math.min(menu.y, window.innerHeight - menuHeight - 8));
  const safeSrc = sanitizeRenderImageSrc(menu.imageUrl);

  return createPortal(
    <div
      data-asset-menu="true"
      className="fixed inset-0 z-[95] bg-black/25 touch-manipulation"
      onPointerDown={(e) => {
        if (Date.now() - openedAtRef.current < 150) {
          startedOnBackdropRef.current = false;
          return;
        }
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const shouldClose =
          startedOnBackdropRef.current &&
          e.target === e.currentTarget &&
          Date.now() - openedAtRef.current >= 150;
        startedOnBackdropRef.current = false;
        if (shouldClose && !busy) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // Never let Android's delayed native contextmenu close the menu that just opened
        if (Date.now() - openedAtRef.current < CONTEXTMENU_GUARD_MS) {
          return;
        }
        if (!busy) onClose();
      }}
    >
      <div
        role="menu"
        style={{ left: x, top: y, width: menuWidth }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="fixed rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-2xl p-1.5 animate-modal-pop"
      >
        <div className="flex items-center gap-2.5 px-2.5 py-2 border-b border-neutral-100 dark:border-neutral-800/80 mb-1">
          {safeSrc && (
            <img
              src={safeSrc}
              alt=""
              draggable={false}
              className="w-9 h-9 object-contain rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 shrink-0 select-none"
            />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
              {menu.title}
            </div>
            {menu.subtitle && (
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {menu.subtitle}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={async (e) => {
            e.stopPropagation();
            setBusy(true);
            setLocalError('');
            try {
              await menu.onConfirm();
              onClose();
            } catch (err) {
              const raw = err instanceof Error ? err.message : t('Не удалось выполнить действие');
              let friendly = raw;
              if (raw.toLowerCase().includes('permission')) {
                friendly = t('Нет прав на удаление. Попробуйте обновить страницу.');
              } else if (raw.toLowerCase().includes('offline') || raw.toLowerCase().includes('unavailable')) {
                friendly = t('Нет соединения с сервером. Попробуйте ещё раз.');
              } else if (raw.startsWith('{')) {
                friendly = t('Не удалось удалить. Попробуйте ещё раз.');
              }
              setLocalError(friendly);
              if (onError) onError(friendly);
            } finally {
              setBusy(false);
            }
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-neutral-950 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors cursor-pointer disabled:opacity-50 text-left touch-manipulation"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Trash2 className="w-4 h-4 shrink-0" />
          )}
          <span>{menu.actionLabel}</span>
        </button>

        {localError && (
          <p className="px-2.5 pt-1 pb-0.5 text-[11px] text-red-600 dark:text-red-400 leading-snug">
            {localError}
          </p>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="w-full mt-0.5 px-3 py-2 rounded-xl text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors cursor-pointer disabled:opacity-50 text-left touch-manipulation"
        >
          {t('Отмена')}
        </button>
      </div>
    </div>,
    document.body,
  );
}
