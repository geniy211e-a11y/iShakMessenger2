import {
  Clock,
  FolderPlus,
  Package,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CUSTOM_REACTION_PREFIX,
  CustomEmoji,
  CustomSticker,
  CustomStickerPack,
  EmojiPack,
  makeCustomReactionKey,
  parseCustomReactionId,
} from '../types';
import {
  EmojiCatalogCategory,
  INITIAL_APPLE_EMOJI_CATALOG,
  loadFullAppleEmojiCatalog,
  searchAppleEmojis,
} from '../utils/appleEmoji';
import { formatCustomEmojiDisplayName } from '../utils/customEmojiRegistry';
import { AppleEmoji } from './AppleEmoji';
import { AssetActionMenuState, useLongPressHandlers } from './AssetActionSheet';
import { StickerArt } from './StickerArt';
import { useI18n } from '../i18n';

export type EmojiPanelMode = 'popover' | 'docked-left' | 'mobile-keyboard';

const RECENT_EMOJIS_KEY = 'ishak_recent_emojis_v1';

function readRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 28);
  } catch {
    return [];
  }
}

function pushRecentEmoji(entry: string): string[] {
  try {
    const prev = readRecentEmojis();
    const next = [entry, ...prev.filter((x) => x !== entry)].slice(0, 28);
    localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [entry];
  }
}

interface EmojiStickerPanelProps {
  mode: EmojiPanelMode;
  tab: 'emoji' | 'stickers';
  onTabChange: (tab: 'emoji' | 'stickers') => void;
  disableStickers?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
  onClose: () => void;
  currentUserId: string;
  customEmojis: CustomEmoji[];
  emojiPacks: EmojiPack[];
  savedEmojiPackIds: string[];
  savedEmojiIds?: string[];
  stickerPacks: CustomStickerPack[];
  customStickers: CustomSticker[];
  savedStickerPackIds: string[];
  sending?: boolean;
  onInsertEmoji: (emoji: string) => void;
  onInsertCustomEmoji: (emojiId: string) => void;
  onSendSticker: (stickerId: string, stickerLabel: string, thumbDataUrl?: string) => void;
  onOpenCustomEmojiCreator: (packId?: string) => void;
  onOpenPackManager: (tab: 'emoji' | 'sticker', focusedPackId?: string) => void;
  onDeleteCustomEmoji: (emoji: CustomEmoji) => Promise<void>;
  onToggleSavedEmoji?: (emojiId: string, save: boolean) => Promise<void>;
  onToggleSavedEmojiPack?: (packId: string, save: boolean) => Promise<void>;
  onDeleteCustomSticker?: (sticker: CustomSticker, packCount: number) => Promise<void>;
  onToggleSavedStickerPack?: (packId: string, save: boolean) => Promise<void>;
  onOpenAssetMenu: (menu: AssetActionMenuState) => void;
  onError?: (msg: string) => void;
}

export const EmojiStickerPanel = React.memo(function EmojiStickerPanel({
  mode,
  tab,
  onTabChange,
  disableStickers = false,
  pinned = false,
  onTogglePin,
  onClose,
  currentUserId,
  customEmojis,
  emojiPacks,
  savedEmojiPackIds,
  savedEmojiIds = [],
  stickerPacks,
  customStickers,
  savedStickerPackIds,
  sending = false,
  onInsertEmoji,
  onInsertCustomEmoji,
  onSendSticker,
  onOpenCustomEmojiCreator,
  onOpenPackManager,
  onDeleteCustomEmoji,
  onToggleSavedEmoji,
  onToggleSavedEmojiPack,
  onDeleteCustomSticker,
  onToggleSavedStickerPack,
  onOpenAssetMenu,
  onError,
}: EmojiStickerPanelProps) {
  const { t } = useI18n();
  const [emojiCatalog, setEmojiCatalog] = useState<EmojiCatalogCategory[]>(
    INITIAL_APPLE_EMOJI_CATALOG,
  );
  const [emojiQuery, setEmojiQuery] = useState('');
  const [activeCat, setActiveCat] = useState<string>('all');
  const [activeStickerPack, setActiveStickerPack] = useState('');
  const [recentItems, setRecentItems] = useState<string[]>(() => readRecentEmojis());
  const [hoveredCustomEmoji, setHoveredCustomEmoji] = useState<CustomEmoji | null>(null);

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const bindLongPress = useLongPressHandlers();

  useEffect(() => {
    let cancelled = false;
    void loadFullAppleEmojiCatalog().then((cats) => {
      if (!cancelled && cats.length > 0) {
        setEmojiCatalog(cats);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const savedEmojiPackSet = useMemo(() => new Set(savedEmojiPackIds), [savedEmojiPackIds]);
  const savedEmojiSet = useMemo(() => new Set(savedEmojiIds), [savedEmojiIds]);
  const savedStickerPackSet = useMemo(() => new Set(savedStickerPackIds), [savedStickerPackIds]);

  const availableEmojiPacks = useMemo(
    () =>
      emojiPacks.filter(
        (pack) => savedEmojiPackSet.has(pack.id) || pack.creatorId === currentUserId,
      ),
    [emojiPacks, savedEmojiPackSet, currentUserId],
  );

  const availableEmojiPackIds = useMemo(
    () => new Set(availableEmojiPacks.map((p) => p.id)),
    [availableEmojiPacks],
  );

  const myAccessibleCustomEmojis = useMemo(
    () =>
      customEmojis.filter(
        (ce) =>
          !ce.archived &&
          (ce.creatorId === currentUserId ||
            savedEmojiSet.has(ce.id) ||
            (ce.packId && availableEmojiPackIds.has(ce.packId))),
      ),
    [customEmojis, currentUserId, savedEmojiSet, availableEmojiPackIds],
  );

  const customEmojiById = useMemo(() => {
    const map = new Map<string, CustomEmoji>();
    myAccessibleCustomEmojis.forEach((ce) => map.set(ce.id, ce));
    customEmojis.forEach((ce) => {
      if (!map.has(ce.id) && !ce.archived) map.set(ce.id, ce);
    });
    return map;
  }, [myAccessibleCustomEmojis, customEmojis]);

  const standaloneCustomEmojis = useMemo(
    () =>
      myAccessibleCustomEmojis.filter(
        (ce) => !ce.packId || !availableEmojiPackIds.has(ce.packId),
      ),
    [myAccessibleCustomEmojis, availableEmojiPackIds],
  );

  const filteredCustomEmojis = useMemo(() => {
    const q = emojiQuery.trim().toLowerCase();
    if (!q) return standaloneCustomEmojis;
    return myAccessibleCustomEmojis.filter((ce) =>
      formatCustomEmojiDisplayName(ce).toLowerCase().includes(q),
    );
  }, [myAccessibleCustomEmojis, standaloneCustomEmojis, emojiQuery]);

  const availableCustomStickerPacks = useMemo(
    () =>
      stickerPacks.filter(
        (pack) => savedStickerPackSet.has(pack.id) || pack.creatorId === currentUserId,
      ),
    [stickerPacks, savedStickerPackSet, currentUserId],
  );

  useEffect(() => {
    const isCustom = availableCustomStickerPacks.some((p) => p.id === activeStickerPack);
    if (!isCustom) {
      setActiveStickerPack(availableCustomStickerPacks[0]?.id || '');
    }
  }, [activeStickerPack, availableCustomStickerPacks]);

  const resolvedRecents = useMemo(
    () =>
      recentItems
        .map((entry) => {
          const ceId = parseCustomReactionId(entry);
          if (ceId) {
            const found = customEmojiById.get(ceId);
            return found ? { kind: 'custom' as const, key: entry, ce: found } : null;
          }
          return { kind: 'unicode' as const, key: entry, emoji: entry };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [recentItems, customEmojiById],
  );

  const searchedStandardEmojis = useMemo(() => {
    if (!emojiQuery.trim()) return [];
    return searchAppleEmojis(emojiCatalog, emojiQuery, 180);
  }, [emojiCatalog, emojiQuery]);

  const activeCategoryObj = useMemo(() => {
    if (activeCat === 'all' || activeCat === 'recent' || activeCat === 'custom' || activeCat.startsWith('pack:')) {
      return emojiCatalog[0];
    }
    return emojiCatalog.find((c) => c.id === activeCat) || emojiCatalog[0];
  }, [emojiCatalog, activeCat]);

  const handlePickUnicode = (em: string) => {
    setRecentItems(pushRecentEmoji(em));
    onInsertEmoji(em);
  };

  const handlePickCustom = (ceId: string) => {
    setRecentItems(pushRecentEmoji(makeCustomReactionKey(ceId)));
    onInsertCustomEmoji(ceId);
  };

  const jumpToSection = (sectionId: string) => {
    setEmojiQuery('');
    setActiveCat(sectionId);
    window.requestAnimationFrame(() => {
      const target = sectionRefs.current[sectionId];
      const container = scrollBodyRef.current;
      if (target && container) {
        container.scrollTo({
          top: Math.max(0, target.offsetTop - 6),
          behavior: 'smooth',
        });
      } else if (container) {
        container.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  };

  const wrapperClass =
    mode === 'docked-left'
      ? 'w-[304px] lg:w-[332px] h-full shrink-0 border-r t-border t-sidebar-surface flex flex-col overflow-hidden select-none animate-fade-in'
      : mode === 'mobile-keyboard'
        ? 'w-full h-[min(310px,42dvh)] min-h-[220px] shrink-0 border-t t-border t-sidebar-surface flex flex-col overflow-hidden select-none pb-[env(safe-area-inset-bottom)] animate-panel-up'
        : 'w-[344px] h-[440px] max-w-[calc(100vw-24px)] rounded-2xl border t-border t-sidebar-surface shadow-2xl flex flex-col overflow-hidden select-none animate-popover-in';

  const closeIfTransient = () => {
    if (mode !== 'docked-left') {
      onClose();
    }
  };

  return (
    <div data-emoji-panel="true" className={wrapperClass}>
      {/* Top Tabs Header */}
      <div className="flex items-center justify-between px-2 border-b t-border shrink-0 h-11">
        <div className="flex items-center h-full gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('emoji')}
            className={`relative h-full px-3 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'emoji'
                ? 't-text-primary'
                : 't-text-muted hover:opacity-80'
            }`}
          >
            <span>{t('Эмодзи')}</span>
            {tab === 'emoji' && (
              <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-neutral-950 dark:bg-white" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onTabChange('stickers')}
            disabled={disableStickers}
            className={`relative h-full px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
              tab === 'stickers'
                ? 't-text-primary'
                : 't-text-muted hover:opacity-80'
            }`}
          >
            <span>{t('Стикеры')}</span>
            {tab === 'stickers' && (
              <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-neutral-950 dark:bg-white" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {mode !== 'mobile-keyboard' && onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              title={pinned ? t('Открепить панель') : t('Закрепить слева')}
              aria-label={pinned ? t('Открепить панель') : t('Закрепить слева')}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                pinned
                  ? 'bg-neutral-100 dark:bg-neutral-800 t-text-primary'
                  : 't-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800/70'
              }`}
            >
              {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          )}
          {mode === 'docked-left' && (
            <button
              type="button"
              onClick={onClose}
              title={t('Скрыть панель')}
              aria-label={t('Скрыть панель')}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center t-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {tab === 'emoji' ? (
        <>
          {/* Search Bar */}
          <div className="px-2.5 pt-2 pb-1.5 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                name="ishak_emoji_lookup"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
                placeholder={t('Поиск эмодзи...')}
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border t-border bg-neutral-100/80 dark:bg-[#17171B] t-text-primary placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
              {emojiQuery && (
                <button
                  type="button"
                  onClick={() => setEmojiQuery('')}
                  aria-label={t('Очистить поиск')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Emoji Body */}
          <div
            ref={scrollBodyRef}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 pb-2 space-y-3"
          >
            {emojiQuery.trim() ? (
              <>
                {filteredCustomEmojis.length > 0 && (
                  <div>
                    <div className="px-1 mb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      {t('Свои')} ({filteredCustomEmojis.length})
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {filteredCustomEmojis.map((ce) => (
                        <button
                          key={ce.id}
                          type="button"
                          title={formatCustomEmojiDisplayName(ce)}
                          onClick={() => handlePickCustom(ce.id)}
                          onMouseEnter={() => setHoveredCustomEmoji(ce)}
                          onMouseLeave={() =>
                            setHoveredCustomEmoji((p) => (p?.id === ce.id ? null : p))
                          }
                          className="aspect-square flex items-center justify-center rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 active:scale-90 transition-transform cursor-pointer"
                        >
                          <img
                            src={ce.imageUrl}
                            alt={formatCustomEmojiDisplayName(ce)}
                            draggable={false}
                            className="w-7 h-7 object-contain rounded-[6px] pointer-events-none select-none"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-7 gap-1 content-start">
                  {searchedStandardEmojis.length === 0 && filteredCustomEmojis.length === 0 ? (
                    <div className="col-span-7 text-center py-10 text-xs text-neutral-400">
                      {t('Ничего не найдено')}
                    </div>
                  ) : (
                    searchedStandardEmojis.map((item) => (
                      <button
                        key={`${item.unified}_${item.emoji}`}
                        type="button"
                        onClick={() => handlePickUnicode(item.emoji)}
                        className="aspect-square flex items-center justify-center rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 active:scale-90 transition-transform cursor-pointer"
                      >
                        <AppleEmoji emoji={item.emoji} size={25} />
                      </button>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Recent Emojis */}
                {resolvedRecents.length > 0 && (
                  <div
                    ref={(el) => {
                      sectionRefs.current.recent = el;
                    }}
                  >
                    <div className="px-1 mb-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      {t('Недавние')}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {resolvedRecents.map((item) =>
                        item.kind === 'custom' ? (
                          <button
                            key={item.key}
                            type="button"
                            title={formatCustomEmojiDisplayName(item.ce)}
                            onClick={() => handlePickCustom(item.ce.id)}
                            onMouseEnter={() => setHoveredCustomEmoji(item.ce)}
                            onMouseLeave={() =>
                              setHoveredCustomEmoji((p) => (p?.id === item.ce.id ? null : p))
                            }
                            className="aspect-square flex items-center justify-center rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 active:scale-90 transition-transform cursor-pointer"
                          >
                            <img
                              src={item.ce.imageUrl}
                              alt={formatCustomEmojiDisplayName(item.ce)}
                              draggable={false}
                              className="w-7 h-7 object-contain rounded-[6px] pointer-events-none select-none"
                            />
                          </button>
                        ) : (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handlePickUnicode(item.emoji)}
                            className="aspect-square flex items-center justify-center rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 active:scale-90 transition-transform cursor-pointer"
                          >
                            <AppleEmoji emoji={item.emoji} size={25} />
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {/* Standalone Custom Emojis */}
                <div
                  ref={(el) => {
                    sectionRefs.current.custom = el;
                  }}
                >
                  <div className="flex items-center justify-between gap-2 px-1 mb-1">
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      {t('Свои')} ({standaloneCustomEmojis.length})
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          closeIfTransient();
                          onOpenPackManager('emoji');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 cursor-pointer"
                      >
                        <Package className="w-3 h-3" />
                        <span>{t('Наборы')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeIfTransient();
                          onOpenCustomEmojiCreator();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{t('Создать')}</span>
                      </button>
                    </div>
                  </div>

                  {standaloneCustomEmojis.length > 0 ? (
                    <div className="grid grid-cols-7 gap-1">
                      {standaloneCustomEmojis.map((ce) => {
                        const isOwn = ce.creatorId === currentUserId;
                        const isSaved = savedEmojiSet.has(ce.id);
                        const canRemove = isOwn || (isSaved && Boolean(onToggleSavedEmoji));
                        const displayName = formatCustomEmojiDisplayName(ce);
                        const lp = canRemove
                          ? bindLongPress((x, y) => {
                              onError?.('');
                              onOpenAssetMenu({
                                x,
                                y,
                                imageUrl: ce.imageUrl,
                                title: displayName,
                                subtitle: isOwn ? t('Ваш эмодзи') : t('Из вашей коллекции'),
                                actionLabel: t('Удалить'),
                                onConfirm: async () => {
                                  if (isOwn) {
                                    await onDeleteCustomEmoji(ce);
                                    if (isSaved && onToggleSavedEmoji) {
                                      await onToggleSavedEmoji(ce.id, false);
                                    }
                                  } else if (onToggleSavedEmoji) {
                                    await onToggleSavedEmoji(ce.id, false);
                                  }
                                },
                              });
                            })
                          : {};
                        return (
                          <button
                            key={ce.id}
                            type="button"
                            title={
                              canRemove
                                ? t('{name} (удерживайте для удаления)', { name: displayName })
                                : displayName
                            }
                            onClick={() => handlePickCustom(ce.id)}
                            onMouseEnter={() => setHoveredCustomEmoji(ce)}
                            onMouseLeave={() =>
                              setHoveredCustomEmoji((p) => (p?.id === ce.id ? null : p))
                            }
                            {...lp}
                            className="aspect-square flex items-center justify-center rounded-xl bg-neutral-100/60 dark:bg-neutral-800/40 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 active:scale-90 transition-transform cursor-pointer select-none touch-manipulation"
                          >
                            <img
                              src={ce.imageUrl}
                              alt={displayName}
                              draggable={false}
                              className="w-7 h-7 object-contain rounded-[6px] pointer-events-none select-none"
                            />
                          </button>
                        );
                      })}
                    </div>
                  ) : availableEmojiPacks.length === 0 ? (
                    <p className="px-1 text-[11px] text-neutral-400">
                      {t('Создайте эмодзи или добавьте набор через «Наборы»')}
                    </p>
                  ) : null}
                </div>

                {/* Custom Emoji Packs */}
                {availableEmojiPacks.map((pack) => {
                  const items = customEmojis.filter(
                    (ce) => !ce.archived && ce.packId === pack.id,
                  );
                  const isOwner = pack.creatorId === currentUserId;
                  if (items.length === 0 && !isOwner) return null;
                  return (
                    <div
                      key={pack.id}
                      ref={(el) => {
                        sectionRefs.current[`pack:${pack.id}`] = el;
                      }}
                      className="pt-1 border-t t-border"
                    >
                      <div className="flex items-center justify-between gap-2 px-1 mb-1">
                        <button
                          type="button"
                          onClick={() => {
                            closeIfTransient();
                            onOpenPackManager('emoji', pack.id);
                          }}
                          className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 truncate cursor-pointer"
                        >
                          {pack.title} · {items.length}
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            title={t('Добавить в этот набор')}
                            onClick={() => {
                              closeIfTransient();
                              onOpenCustomEmojiCreator(pack.id);
                            }}
                            className="p-0.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {items.length > 0 ? (
                        <div className="grid grid-cols-7 gap-1">
                          {items.map((ce) => {
                            const isOwnEmoji = ce.creatorId === currentUserId;
                            const isPackSaved = savedEmojiPackSet.has(pack.id);
                            const canAct =
                              isOwnEmoji || (isPackSaved && Boolean(onToggleSavedEmojiPack));
                            const displayName = formatCustomEmojiDisplayName(ce);
                            const lp = canAct
                              ? bindLongPress((x, y) => {
                                  onError?.('');
                                  onOpenAssetMenu({
                                    x,
                                    y,
                                    imageUrl: ce.imageUrl,
                                    title: isOwnEmoji ? displayName : pack.title,
                                    subtitle: isOwnEmoji
                                      ? t('Ваш эмодзи')
                                      : t('Добавленный набор эмодзи'),
                                    actionLabel: isOwnEmoji ? t('Удалить') : t('Убрать набор'),
                                    onConfirm: async () => {
                                      if (isOwnEmoji) {
                                        await onDeleteCustomEmoji(ce);
                                      } else if (onToggleSavedEmojiPack) {
                                        await onToggleSavedEmojiPack(pack.id, false);
                                      }
                                    },
                                  });
                                })
                              : {};
                            return (
                              <button
                                key={ce.id}
                                type="button"
                                title={
                                  canAct
                                    ? t('{name} (удерживайте для удаления)', { name: displayName })
                                    : displayName
                                }
                                onClick={() => handlePickCustom(ce.id)}
                                onMouseEnter={() => setHoveredCustomEmoji(ce)}
                                onMouseLeave={() =>
                                  setHoveredCustomEmoji((p) => (p?.id === ce.id ? null : p))
                                }
                                {...lp}
                                className="aspect-square flex items-center justify-center rounded-xl bg-neutral-100/60 dark:bg-neutral-800/40 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 active:scale-90 transition-transform cursor-pointer select-none touch-manipulation"
                              >
                                <img
                                  src={ce.imageUrl}
                                  alt={displayName}
                                  draggable={false}
                                  className="w-7 h-7 object-contain rounded-[6px] pointer-events-none select-none"
                                />
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="px-1 text-[11px] text-neutral-400">{t('Набор пока пуст')}</p>
                      )}
                    </div>
                  );
                })}

                {/* Active Standard Apple Emoji Category */}
                {activeCategoryObj && (
                  <div
                    ref={(el) => {
                      sectionRefs.current[activeCategoryObj.id] = el;
                    }}
                    className="pt-1 border-t t-border"
                  >
                    <div className="px-1 mb-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      {t(activeCategoryObj.label)}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {activeCategoryObj.items.map((item) => (
                        <button
                          key={`${item.unified}_${item.emoji}`}
                          type="button"
                          onClick={() => handlePickUnicode(item.emoji)}
                          className="aspect-square flex items-center justify-center rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 active:scale-90 transition-transform cursor-pointer"
                        >
                          <AppleEmoji emoji={item.emoji} size={25} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Hover Preview Bar (Desktop Only) */}
          {mode !== 'mobile-keyboard' && hoveredCustomEmoji && (
            <div className="px-2.5 py-1.5 border-t t-border flex items-center gap-2 shrink-0 bg-neutral-50/70 dark:bg-[#111115]">
              <img
                src={hoveredCustomEmoji.imageUrl}
                alt={formatCustomEmojiDisplayName(hoveredCustomEmoji)}
                className="w-7 h-7 object-contain rounded-lg bg-white dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800 shrink-0"
              />
              <span className="text-xs font-medium t-text-primary truncate">
                {formatCustomEmojiDisplayName(hoveredCustomEmoji)}
              </span>
            </div>
          )}

          {/* Bottom Quick Navigation Strip */}
          <div className="h-10 px-1.5 border-t t-border flex items-center gap-0.5 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => jumpToSection('recent')}
              title={t('Недавние')}
              className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                activeCat === 'recent'
                  ? 'bg-neutral-200/80 dark:bg-neutral-800 t-text-primary'
                  : 't-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('custom')}
              title={t('Свои эмодзи')}
              className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                activeCat === 'custom'
                  ? 'bg-neutral-200/80 dark:bg-neutral-800 t-text-primary'
                  : 't-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            {emojiCatalog.map((cat) => {
              const active = activeCat === cat.id || (activeCat === 'all' && cat.id === emojiCatalog[0]?.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => jumpToSection(cat.id)}
                  title={t(cat.label)}
                  className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-neutral-200/80 dark:bg-neutral-800 opacity-100'
                      : 'opacity-65 hover:opacity-100 hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <AppleEmoji emoji={cat.icon} size={18} />
                </button>
              );
            })}
            {availableEmojiPacks.length > 0 && (
              <span className="w-px h-5 bg-neutral-200 dark:bg-neutral-800 mx-0.5 shrink-0" />
            )}
            {availableEmojiPacks.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => jumpToSection(`pack:${pack.id}`)}
                title={pack.title}
                className={`w-8 h-8 rounded-lg shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                  activeCat === `pack:${pack.id}`
                    ? 'bg-neutral-200/80 dark:bg-neutral-800'
                    : 'opacity-80 hover:opacity-100 hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                }`}
              >
                {pack.iconUrl ? (
                  <img
                    src={pack.iconUrl}
                    alt={pack.title}
                    draggable={false}
                    className="w-5 h-5 object-contain rounded-[4px]"
                  />
                ) : (
                  <Package className="w-4 h-4 t-text-muted" />
                )}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Stickers Grid Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 grid grid-cols-4 gap-2 content-start">
            {(() => {
              const customPack = availableCustomStickerPacks.find(
                (p) => p.id === activeStickerPack,
              );
              if (customPack) {
                const packStickers = customStickers.filter(
                  (s) => !s.archived && s.packId === customPack.id,
                );
                if (packStickers.length === 0) {
                  return (
                    <div className="col-span-4 py-10 text-center space-y-2">
                      <p className="text-xs text-neutral-400">{t('В наборе пока нет стикеров')}</p>
                      {customPack.creatorId === currentUserId && (
                        <button
                          type="button"
                          onClick={() => {
                            closeIfTransient();
                            onOpenPackManager('sticker', customPack.id);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-medium t-accent-btn cursor-pointer"
                        >
                          {t('Добавить стикер')}
                        </button>
                      )}
                    </div>
                  );
                }
                return packStickers.map((stk) => {
                  const isOwnSticker = stk.creatorId === currentUserId;
                  const isPackSaved = savedStickerPackSet.has(customPack.id);
                  const canAct =
                    (isOwnSticker && Boolean(onDeleteCustomSticker)) ||
                    (!isOwnSticker && isPackSaved && Boolean(onToggleSavedStickerPack));
                  const lp = canAct
                    ? bindLongPress((x, y) => {
                        onError?.('');
                        onOpenAssetMenu({
                          x,
                          y,
                          imageUrl: stk.imageUrl,
                          title: isOwnSticker ? stk.label : customPack.title,
                          subtitle: isOwnSticker
                            ? t('Ваш стикер')
                            : t('Добавленный стикерпак'),
                          actionLabel: isOwnSticker ? t('Удалить') : t('Убрать набор'),
                          onConfirm: async () => {
                            if (isOwnSticker && onDeleteCustomSticker) {
                              await onDeleteCustomSticker(stk, packStickers.length);
                            } else if (onToggleSavedStickerPack) {
                              await onToggleSavedStickerPack(customPack.id, false);
                            }
                          },
                        });
                      })
                    : {};
                  return (
                    <button
                      key={stk.id}
                      type="button"
                      disabled={sending}
                      title={
                        canAct ? t('{name} (удерживайте для удаления)', { name: stk.label }) : stk.label
                      }
                      onClick={() => onSendSticker(stk.id, stk.label, stk.imageUrl)}
                      {...lp}
                      className="p-1.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/80 flex items-center justify-center transition-transform active:scale-90 cursor-pointer select-none touch-manipulation"
                    >
                      <div className="pointer-events-none select-none">
                        <StickerArt
                          stickerId={stk.id}
                          thumbSrc={stk.imageUrl}
                          size={66}
                          fitSquare
                        />
                      </div>
                    </button>
                  );
                });
              }
              return (
                <div className="col-span-4 py-12 text-center space-y-2.5">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {t('У вас пока нет наборов стикеров')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closeIfTransient();
                      onOpenPackManager('sticker');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium t-accent-btn cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{t('Создать или добавить набор')}</span>
                  </button>
                </div>
              );
            })()}
          </div>

          {/* Bottom Sticker Pack Strip */}
          <div className="h-11 px-2 border-t t-border flex items-center gap-1 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                closeIfTransient();
                onOpenPackManager('sticker');
              }}
              title={t('Создать или добавить стикерпак')}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 t-text-primary hover:opacity-85 shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
            {availableCustomStickerPacks.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setActiveStickerPack(pack.id)}
                title={pack.title}
                className={`h-8 px-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                  activeStickerPack === pack.id
                    ? 'bg-neutral-200/80 dark:bg-neutral-800 t-text-primary'
                    : 't-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                }`}
              >
                {pack.iconUrl ? (
                  <img
                    src={pack.iconUrl}
                    alt={pack.title}
                    className="w-5 h-5 rounded object-contain shrink-0"
                  />
                ) : (
                  <Package className="w-4 h-4 shrink-0" />
                )}
                <span className="max-w-[78px] truncate">{pack.title}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
});

export { CUSTOM_REACTION_PREFIX };
