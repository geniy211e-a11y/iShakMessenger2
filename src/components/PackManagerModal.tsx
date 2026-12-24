import {
  Check,
  Crop,
  Eraser,
  Loader2,
  Paintbrush,
  Plus,
  Search,
  Smile,
  Sticker,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CustomEmoji,
  CustomSticker,
  CustomStickerPack,
  EmojiPack,
  MAX_PACK_TITLE_LENGTH,
  MAX_STICKER_LABEL_LENGTH,
  PublicUser,
} from '../types';
import {
  formatAuthorHandle,
  formatCustomEmojiDisplayName,
  formatStickerDisplayLabel,
  formatStickerFallbackLabel,
} from '../utils/customEmojiRegistry';
import { AssetActionMenu, AssetActionMenuState, useLongPressHandlers } from './AssetActionSheet';
import { sanitizeRenderImageSrc } from '../utils/media';
import { useI18n } from '../i18n';
import { ImageCropModal } from './ImageCropModal';

export type PackManagerTab = 'emoji' | 'sticker';

interface PackManagerModalProps {
  open: boolean;
  initialTab?: PackManagerTab;
  focusedPackId?: string;
  currentUid: string;
  creatorHandle?: string;
  userDirectory?: Record<string, PublicUser>;
  emojiPacks: EmojiPack[];
  customEmojis: CustomEmoji[];
  savedEmojiPackIds: string[];
  stickerPacks: CustomStickerPack[];
  customStickers: CustomSticker[];
  savedStickerPackIds: string[];
  onClose: () => void;
  onToggleSavedEmojiPack: (packId: string, save: boolean) => Promise<void>;
  onDeleteEmojiPack: (packId: string) => Promise<void>;
  onDeleteCustomEmoji: (emoji: CustomEmoji) => Promise<void>;
  onOpenCustomEmojiCreator: (packId?: string) => void;
  onToggleSavedStickerPack: (packId: string, save: boolean) => Promise<void>;
  onCreateStickerPack: (
    title: string,
    items: { label: string; imageUrl: string }[],
  ) => Promise<void>;
  onAddStickerToPack: (
    pack: CustomStickerPack,
    label: string,
    imageUrl: string,
  ) => Promise<void>;
  onDeleteCustomSticker: (sticker: CustomSticker, packCount: number) => Promise<void>;
  onDeleteStickerPack: (packId: string) => Promise<void>;
}

const BRUSH_COLORS = [
  '#111111',
  '#FFFFFF',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];

export const PackManagerModal = React.memo(function PackManagerModal({
  open,
  initialTab = 'emoji',
  focusedPackId = '',
  currentUid,
  creatorHandle = '',
  userDirectory = {},
  emojiPacks,
  customEmojis,
  savedEmojiPackIds,
  stickerPacks,
  customStickers,
  savedStickerPackIds,
  onClose,
  onToggleSavedEmojiPack,
  onDeleteEmojiPack,
  onDeleteCustomEmoji,
  onOpenCustomEmojiCreator,
  onToggleSavedStickerPack,
  onCreateStickerPack,
  onAddStickerToPack,
  onDeleteCustomSticker,
  onDeleteStickerPack,
}: PackManagerModalProps) {
  const { t, tp } = useI18n();
  const [tab, setTab] = useState<PackManagerTab>(initialTab);
  const [queryText, setQueryText] = useState('');
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [assetMenu, setAssetMenu] = useState<AssetActionMenuState | null>(null);
  const assetMenuOpenRef = useRef(false);
  assetMenuOpenRef.current = Boolean(assetMenu);
  const bindLongPress = useLongPressHandlers();
  const [error, setError] = useState('');

  // Sticker creator state (either creating a new sticker pack or adding to existing own pack)
  const [stickerCreatorMode, setStickerCreatorMode] = useState<
    | null
    | { type: 'new' }
    | { type: 'append'; pack: CustomStickerPack }
  >(null);
  const [drawOrUpload, setDrawOrUpload] = useState<'upload' | 'draw'>('upload');
  const [packTitle, setPackTitle] = useState('');
  const [stickerLabel, setStickerLabel] = useState('');
  const [uploadedStickerFile, setUploadedStickerFile] = useState<File | null>(null);
  const [cropStickerFile, setCropStickerFile] = useState<File | null>(null);
  const [uploadedStickerUrl, setUploadedStickerUrl] = useState('');
  const [stagedStickers, setStagedStickers] = useState<{ label: string; imageUrl: string }[]>([]);
  const [brushColor, setBrushColor] = useState('#3B82F6');
  const [brushSize, setBrushSize] = useState(8);
  const [eraserMode, setEraserMode] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [savingCreator, setSavingCreator] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const stickerFileRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const cropOpenRef = useRef(false);
  cropOpenRef.current = Boolean(cropStickerFile);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setQueryText('');
    setBusyPackId(null);
    setAssetMenu(null);
    setError('');
    setStickerCreatorMode(null);
    setPackTitle('');
    setStickerLabel('');
    setUploadedStickerFile(null);
    setCropStickerFile(null);
    setUploadedStickerUrl('');
    setStagedStickers([]);
    setHasDrawn(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cropOpenRef.current && !assetMenuOpenRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialTab]);

  const savedEmojiSet = useMemo(() => new Set(savedEmojiPackIds), [savedEmojiPackIds]);
  const savedStickerSet = useMemo(() => new Set(savedStickerPackIds), [savedStickerPackIds]);

  const emojisByPack = useMemo(() => {
    const map = new Map<string, CustomEmoji[]>();
    customEmojis.forEach((ce) => {
      if (!ce.packId) return;
      const list = map.get(ce.packId) || [];
      list.push(ce);
      map.set(ce.packId, list);
    });
    return map;
  }, [customEmojis]);

  const stickersByPack = useMemo(() => {
    const map = new Map<string, CustomSticker[]>();
    customStickers.forEach((stk) => {
      const list = map.get(stk.packId) || [];
      list.push(stk);
      map.set(stk.packId, list);
    });
    return map;
  }, [customStickers]);

  const filteredEmojiPacks = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = q
      ? emojiPacks.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.creatorName.toLowerCase().includes(q),
        )
      : emojiPacks;
    if (!focusedPackId) return list;
    return [...list].sort((a, b) =>
      a.id === focusedPackId ? -1 : b.id === focusedPackId ? 1 : 0,
    );
  }, [emojiPacks, queryText, focusedPackId]);

  const filteredStickerPacks = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = q
      ? stickerPacks.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.creatorName.toLowerCase().includes(q),
        )
      : stickerPacks;
    if (!focusedPackId) return list;
    return [...list].sort((a, b) =>
      a.id === focusedPackId ? -1 : b.id === focusedPackId ? 1 : 0,
    );
  }, [stickerPacks, queryText, focusedPackId]);

  if (!open) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPtRef.current = pt;
    ctx.save();
    ctx.globalCompositeOperation = eraserMode ? 'destination-out' : 'source-over';
    ctx.fillStyle = brushColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    setHasDrawn(true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    const prev = lastPtRef.current || pt;
    ctx.save();
    ctx.globalCompositeOperation = eraserMode ? 'destination-out' : 'source-over';
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();
    lastPtRef.current = pt;
    setHasDrawn(true);
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const exportDrawnSticker = (): string => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return '';
    let url = canvas.toDataURL('image/webp', 0.86);
    if (!url.startsWith('data:image/webp') || url.length > 31000) {
      url = canvas.toDataURL('image/png');
    }
    return url;
  };

  const getCurrentStickerDraftUrl = (): string => {
    return drawOrUpload === 'upload' ? uploadedStickerUrl : exportDrawnSticker();
  };

  const handleStickerFilePick = (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) {
      setError(t('Выберите файл изображения'));
      return;
    }
    setCropStickerFile(file);
  };

  const resetStickerDraft = () => {
    setStickerLabel('');
    setUploadedStickerFile(null);
    setUploadedStickerUrl('');
    clearCanvas();
  };

  const handleStageSticker = () => {
    setError('');
    const url = getCurrentStickerDraftUrl();
    if (!url) {
      setError(drawOrUpload === 'upload' ? t('Загрузите картинку стикера') : t('Нарисуйте стикер'));
      return;
    }
    if (stagedStickers.length >= 25) {
      setError(t('Максимум 25 стикеров за одно создание'));
      return;
    }
    const fallbackLabel = formatStickerFallbackLabel(creatorHandle);
    const label =
      stickerLabel.trim().slice(0, MAX_STICKER_LABEL_LENGTH) || fallbackLabel;
    setStagedStickers((prev) => [...prev, { label, imageUrl: url }]);
    resetStickerDraft();
  };

  const handleSaveStickerCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCreator || !stickerCreatorMode) return;
    setError('');
    const draftUrl = getCurrentStickerDraftUrl();
    const fallbackLabel = formatStickerFallbackLabel(creatorHandle);

    if (stickerCreatorMode.type === 'append') {
      if (!draftUrl) {
        setError(drawOrUpload === 'upload' ? t('Выберите картинку') : t('Нарисуйте стикер'));
        return;
      }
      const label = stickerLabel.trim().slice(0, MAX_STICKER_LABEL_LENGTH) || fallbackLabel;
      setSavingCreator(true);
      try {
        await onAddStickerToPack(stickerCreatorMode.pack, label, draftUrl);
        resetStickerDraft();
        setStickerCreatorMode(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Не удалось добавить стикер'));
      } finally {
        setSavingCreator(false);
      }
      return;
    }

    const cleanTitle = packTitle.trim().slice(0, MAX_PACK_TITLE_LENGTH);
    if (!cleanTitle) {
      setError(t('Введите название стикерпака'));
      return;
    }
    const items = [...stagedStickers];
    if (draftUrl) {
      items.push({
        label: stickerLabel.trim().slice(0, MAX_STICKER_LABEL_LENGTH) || fallbackLabel,
        imageUrl: draftUrl,
      });
    }
    if (items.length === 0) {
      setError(t('Добавьте хотя бы один стикер в набор'));
      return;
    }
    setSavingCreator(true);
    try {
      await onCreateStickerPack(cleanTitle, items);
      resetStickerDraft();
      setStagedStickers([]);
      setPackTitle('');
      setStickerCreatorMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось создать стикерпак'));
    } finally {
      setSavingCreator(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !savingCreator) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pack-manager-title"
        className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-5 animate-modal-pop max-h-[88dvh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
          <h2
            id="pack-manager-title"
            className="text-base font-semibold text-neutral-950 dark:text-neutral-50"
          >
            {t('Наборы эмодзи и стикеров')}
          </h2>
          <button
            type="button"
            disabled={savingCreator}
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 mb-3 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F] shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('emoji');
              setStickerCreatorMode(null);
              setError('');
            }}
            className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'emoji'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            <span>{t('Наборы эмодзи ({count})', { count: emojiPacks.length })}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('sticker');
              setError('');
            }}
            className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'sticker'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Sticker className="w-3.5 h-3.5" />
            <span>{t('Стикерпаки ({count})', { count: stickerPacks.length })}</span>
          </button>
        </div>

        {/* Search + Create CTA */}
        {!stickerCreatorMode && (
          <div className="flex items-center gap-2 mb-3 shrink-0">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                name="ishak_packs_lookup"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={
                  tab === 'emoji' ? t('Поиск наборов эмодзи...') : t('Поиск стикерпаков...')
                }
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>
            {tab === 'emoji' ? (
              <button
                type="button"
                onClick={() => onOpenCustomEmojiCreator()}
                className="px-3 py-1.5 text-xs font-medium rounded-xl t-accent-btn inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Создать набор')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  resetStickerDraft();
                  setPackTitle('');
                  setStagedStickers([]);
                  setDrawOrUpload('upload');
                  setError('');
                  setStickerCreatorMode({ type: 'new' });
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-xl t-accent-btn inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Создать стикерпак')}</span>
              </button>
            )}
          </div>
        )}

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 mb-2 shrink-0">{error}</p>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-2.5 min-h-[240px]">
          {tab === 'sticker' && stickerCreatorMode ? (
            <form onSubmit={(e) => void handleSaveStickerCreator(e)} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  {stickerCreatorMode.type === 'new'
                    ? t('Новый стикерпак')
                    : t('Добавить стикер в «{title}»', { title: stickerCreatorMode.pack.title })}
                </div>
                <button
                  type="button"
                  onClick={() => setStickerCreatorMode(null)}
                  className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 underline cursor-pointer"
                >
                  {t('Назад к списку')}
                </button>
              </div>

              {stickerCreatorMode.type === 'new' && (
                <div>
                  <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {t('Название стикерпака')}
                  </label>
                  <input
                    type="text"
                    name="ishak_sticker_pack_label"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    aria-autocomplete="none"
                    maxLength={MAX_PACK_TITLE_LENGTH}
                    value={packTitle}
                    onChange={(e) => setPackTitle(e.target.value)}
                    placeholder={t('Например: Мои мемы')}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
                <button
                  type="button"
                  onClick={() => setDrawOrUpload('upload')}
                  className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    drawOrUpload === 'upload'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('Загрузить фото')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawOrUpload('draw')}
                  className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    drawOrUpload === 'draw'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>{t('Нарисовать')}</span>
                </button>
              </div>

              <input
                ref={stickerFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) handleStickerFilePick(f);
                }}
              />

              {drawOrUpload === 'upload' ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => stickerFileRef.current?.click()}
                    className="w-full py-5 px-4 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0C0C0E] hover:bg-neutral-100 dark:hover:bg-neutral-900 flex flex-col items-center justify-center gap-2 cursor-pointer"
                  >
                    {uploadedStickerUrl ? (
                      <img
                        src={uploadedStickerUrl}
                        alt={t('Превью стикера')}
                        className="w-24 h-24 object-contain rounded-xl"
                      />
                    ) : (
                      <Upload className="w-7 h-7 text-neutral-400" />
                    )}
                    <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      {uploadedStickerUrl
                        ? t('Выбрать другую картинку')
                        : t('Выбрать фото или PNG-стикер')}
                    </span>
                  </button>
                  {uploadedStickerFile && uploadedStickerUrl && (
                    <button
                      type="button"
                      onClick={() => setCropStickerFile(uploadedStickerFile)}
                      className="w-full py-1.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>{t('Изменить кадр / масштаб')}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {BRUSH_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            setBrushColor(hex);
                            setEraserMode(false);
                          }}
                          className={`w-5 h-5 rounded-full border border-black/20 dark:border-white/25 cursor-pointer ${
                            !eraserMode && brushColor === hex
                              ? 'scale-125 ring-2 ring-neutral-500'
                              : ''
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        role="group"
                        aria-label={t('Толщина кисти')}
                        className="inline-flex items-center p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-[#0C0C0E]"
                      >
                        {(
                          [
                            [4, 'Тонк.'],
                            [8, 'Сред.'],
                            [14, 'Толст.'],
                          ] as const
                        ).map(([size, label]) => {
                          const active = brushSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setBrushSize(size)}
                              className={`px-1.5 py-0.5 text-[10px] font-medium rounded-md transition-colors cursor-pointer ${
                                active
                                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                              }`}
                            >
                              {t(label)}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEraserMode((v) => !v)}
                        className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                          eraserMode
                            ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                            : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        <Eraser className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] text-neutral-600 dark:text-neutral-300 cursor-pointer"
                      >
                        {t('Сброс')}
                      </button>
                    </div>
                  </div>
                  <canvas
                    ref={canvasRef}
                    width={160}
                    height={160}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerCancel={handleCanvasPointerUp}
                    className="mx-auto w-44 h-44 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[linear-gradient(45deg,rgba(128,128,128,0.1)_25%,transparent_25%),linear-gradient(-45deg,rgba(128,128,128,0.1)_25%,transparent_25%),linear-gradient(45deg,transparent_75%,rgba(128,128,128,0.1)_75%),linear-gradient(-45deg,transparent_75%,rgba(128,128,128,0.1)_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0] touch-none cursor-crosshair block"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  name="ishak_sticker_caption"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  aria-autocomplete="none"
                  maxLength={MAX_STICKER_LABEL_LENGTH}
                  value={stickerLabel}
                  onChange={(e) => setStickerLabel(e.target.value)}
                  placeholder={t('Подпись (необязательно, по умолч. {label})', { label: formatStickerFallbackLabel(creatorHandle) })}
                  className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
                {stickerCreatorMode.type === 'new' && (
                  <button
                    type="button"
                    onClick={handleStageSticker}
                    className="px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('Ещё стикер')}</span>
                  </button>
                )}
              </div>

              {stickerCreatorMode.type === 'new' && stagedStickers.length > 0 && (
                <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[11px] font-medium text-neutral-500 mb-1.5">
                    {t('Стикеров в паке: {count}', { count: stagedStickers.length })}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {stagedStickers.map((stk, idx) => (
                      <div
                        key={`${stk.label}_${idx}`}
                        className="relative group p-1 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700"
                      >
                        <img
                          src={stk.imageUrl}
                          alt={stk.label}
                          className="w-12 h-12 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setStagedStickers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-neutral-900 text-white text-[10px] flex items-center justify-center cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingCreator}
                  className="px-4 py-2 text-xs font-medium rounded-xl t-accent-btn disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingCreator && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {savingCreator
                      ? t('Сохранение...')
                      : stickerCreatorMode.type === 'append'
                        ? t('Добавить стикер')
                        : t('Создать стикерпак ({count})', {
                            count:
                              stagedStickers.length +
                              (uploadedStickerUrl || hasDrawn ? 1 : 0),
                          })}
                  </span>
                </button>
              </div>
            </form>
          ) : tab === 'emoji' ? (
            filteredEmojiPacks.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-400">
                {emojiPacks.length === 0
                  ? t('Пока нет наборов эмодзи. Создайте первый набор — он станет доступен всем!')
                  : t('Ничего не найдено')}
              </div>
            ) : (
              filteredEmojiPacks.map((pack) => {
                const isOwn = pack.creatorId === currentUid;
                const isSaved = savedEmojiSet.has(pack.id);
                const items = emojisByPack.get(pack.id) || [];
                const isHighlighted = focusedPackId === pack.id;
                return (
                  <div
                    key={pack.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      isHighlighted
                        ? 'border-neutral-950 dark:border-white bg-neutral-50 dark:bg-[#19191F]'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#16161B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {sanitizeRenderImageSrc(pack.iconUrl) ? (
                          <img
                            src={sanitizeRenderImageSrc(pack.iconUrl)}
                            alt={pack.title}
                            className="w-7 h-7 object-contain rounded-lg bg-white dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-700 shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-neutral-200 dark:bg-neutral-800 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                            {pack.title}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate">
                            {t('от {author}', { author: formatAuthorHandle(pack.creatorName, userDirectory[pack.creatorId]?.handle) })} · {tp('emoji', items.length || pack.emojiCount)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isOwn && (
                          <button
                            type="button"
                            onClick={() => onOpenCustomEmojiCreator(pack.id)}
                            title={t('Добавить эмодзи в этот набор')}
                            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyPackId === pack.id}
                          onClick={async () => {
                            setBusyPackId(pack.id);
                            try {
                              await onToggleSavedEmojiPack(pack.id, !isSaved);
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : t('Не удалось обновить'),
                              );
                            } finally {
                              setBusyPackId(null);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            isSaved
                              ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                              : 't-accent-btn'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{t('Добавлен')}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>{t('Добавить')}</span>
                            </>
                          )}
                        </button>
                        {isOwn && (
                          <button
                            type="button"
                            disabled={busyPackId === pack.id}
                            onClick={async () => {
                              setBusyPackId(pack.id);
                              try {
                                await onDeleteEmojiPack(pack.id);
                              } finally {
                                setBusyPackId(null);
                              }
                            }}
                            title={t('Удалить набор')}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {items.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                        {items.map((em) => {
                          const src = sanitizeRenderImageSrc(em.imageUrl);
                          if (!src) return null;
                          const canDeleteEmoji = em.creatorId === currentUid;
                          const canRemovePack = !canDeleteEmoji && isSaved;
                          const displayName = formatCustomEmojiDisplayName(
                            em,
                            userDirectory[em.creatorId]?.handle,
                          );
                          const lp =
                            canDeleteEmoji || canRemovePack
                              ? bindLongPress((x, y) => {
                                  setError('');
                                  setAssetMenu({
                                    x,
                                    y,
                                    imageUrl: src,
                                    title: canDeleteEmoji ? displayName : pack.title,
                                    subtitle: canDeleteEmoji
                                      ? t('Ваш эмодзи')
                                      : t('Добавленный набор эмодзи'),
                                    actionLabel: canDeleteEmoji ? t('Удалить') : t('Убрать набор'),
                                    onConfirm: async () => {
                                      if (canDeleteEmoji) {
                                        await onDeleteCustomEmoji(em);
                                      } else {
                                        await onToggleSavedEmojiPack(pack.id, false);
                                      }
                                    },
                                  });
                                })
                              : {};
                          return (
                            <div
                              key={em.id}
                              {...lp}
                              title={
                                canDeleteEmoji || canRemovePack
                                  ? t('{name} (удерживайте для удаления)', { name: displayName })
                                  : displayName
                              }
                              className={`relative rounded-lg select-none touch-manipulation ${
                                canDeleteEmoji || canRemovePack ? 'cursor-pointer active:scale-95 transition-transform' : ''
                              }`}
                            >
                              <img
                                src={src}
                                alt={displayName}
                                draggable={false}
                                className="w-9 h-9 object-contain rounded-lg bg-white/75 dark:bg-neutral-900/75 p-0.5 border border-neutral-200/70 dark:border-neutral-800 pointer-events-none select-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : filteredStickerPacks.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-400">
              {stickerPacks.length === 0
                ? t('Пока нет пользовательских стикерпаков. Создайте первый стикерпак!')
                : t('Ничего не найдено')}
            </div>
          ) : (
            filteredStickerPacks.map((pack) => {
              const isOwn = pack.creatorId === currentUid;
              const isSaved = savedStickerSet.has(pack.id);
              const items = stickersByPack.get(pack.id) || [];
              const isHighlighted = focusedPackId === pack.id;
              return (
                <div
                  key={pack.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    isHighlighted
                      ? 'border-neutral-950 dark:border-white bg-neutral-50 dark:bg-[#19191F]'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#16161B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {sanitizeRenderImageSrc(pack.iconUrl) ? (
                        <img
                          src={sanitizeRenderImageSrc(pack.iconUrl)}
                          alt={pack.title}
                          className="w-8 h-8 object-contain rounded-lg bg-white dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-700 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-neutral-200 dark:bg-neutral-800 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                          {pack.title}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">
                          {t('от {author}', { author: formatAuthorHandle(pack.creatorName, userDirectory[pack.creatorId]?.handle) })} · {tp('sticker', items.length || pack.stickerCount)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => {
                            resetStickerDraft();
                            setDrawOrUpload('upload');
                            setError('');
                            setStickerCreatorMode({ type: 'append', pack });
                          }}
                          title={t('Добавить стикер в этот пак')}
                          className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyPackId === pack.id}
                        onClick={async () => {
                          setBusyPackId(pack.id);
                          try {
                            await onToggleSavedStickerPack(pack.id, !isSaved);
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : t('Не удалось обновить'),
                            );
                          } finally {
                            setBusyPackId(null);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isSaved
                            ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                            : 't-accent-btn'
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>{t('Добавлен')}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>{t('Добавить')}</span>
                          </>
                        )}
                      </button>
                      {isOwn && (
                        <button
                          type="button"
                          disabled={busyPackId === pack.id}
                          onClick={async () => {
                            setBusyPackId(pack.id);
                            try {
                              await onDeleteStickerPack(pack.id);
                            } finally {
                              setBusyPackId(null);
                            }
                          }}
                          title={t('Удалить стикерпак')}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {items.length > 0 && (
                    <div className="grid grid-cols-5 gap-1.5 pt-1">
                      {items.map((stk) => {
                        const src = sanitizeRenderImageSrc(stk.imageUrl);
                        if (!src) return null;
                        const canRemovePack = !isOwn && isSaved;
                        const label = formatStickerDisplayLabel(
                          stk,
                          pack.creatorName,
                          userDirectory[pack.creatorId]?.handle,
                        );
                        const lp =
                          isOwn || canRemovePack
                            ? bindLongPress((x, y) => {
                                setError('');
                                setAssetMenu({
                                  x,
                                  y,
                                  imageUrl: src,
                                  title: isOwn ? label : pack.title,
                                  subtitle: isOwn ? t('Ваш стикер') : t('Добавленный стикерпак'),
                                  actionLabel: isOwn ? t('Удалить') : t('Убрать набор'),
                                  onConfirm: async () => {
                                    if (isOwn) {
                                      await onDeleteCustomSticker(stk, items.length);
                                    } else {
                                      await onToggleSavedStickerPack(pack.id, false);
                                    }
                                  },
                                });
                              })
                            : {};
                        return (
                          <div
                            key={stk.id}
                            {...lp}
                            title={
                              isOwn || canRemovePack
                                ? t('{name} (удерживайте для удаления)', { name: label })
                                : label
                            }
                            className={`relative p-1 rounded-xl bg-white/80 dark:bg-neutral-900/80 border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-center select-none touch-manipulation ${
                              isOwn || canRemovePack ? 'cursor-pointer active:scale-95 transition-transform' : ''
                            }`}
                          >
                            <img
                              src={src}
                              alt={label}
                              draggable={false}
                              className="w-12 h-12 object-contain pointer-events-none select-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <AssetActionMenu
        menu={assetMenu}
        onClose={() => setAssetMenu(null)}
        onError={(msg) => setError(msg)}
      />

      <ImageCropModal
        open={Boolean(cropStickerFile)}
        file={cropStickerFile}
        title={t('Область для стикера')}
        aspect={1}
        cropShape="rect"
        outputWidth={224}
        outputHeight={224}
        maxDataUrlLength={63500}
        preferPngFallback
        allowFitWhole
        initialFitWhole={
          cropStickerFile?.type === 'image/png' || cropStickerFile?.type === 'image/webp'
        }
        onCancel={() => setCropStickerFile(null)}
        onConfirm={(dataUrl) => {
          const picked = cropStickerFile;
          setCropStickerFile(null);
          if (picked) {
            setUploadedStickerFile(picked);
          }
          setUploadedStickerUrl(dataUrl);
        }}
      />
    </div>
  );
});
