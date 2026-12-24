import { Check, ChevronDown, Crop, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  EmojiPack,
  MAX_CUSTOM_EMOJI_NAME,
  MAX_PACK_TITLE_LENGTH,
} from '../types';
import { formatEmojiFallbackName } from '../utils/customEmojiRegistry';
import { ImageCropModal } from './ImageCropModal';
import { useI18n } from '../i18n';

interface CustomEmojiCreatorModalProps {
  open: boolean;
  onClose: () => void;
  creatorHandle?: string;
  ownPacks?: EmojiPack[];
  initialPackId?: string;
  onCreateEmoji: (
    name: string,
    imageUrl: string,
    pack?: EmojiPack | null,
  ) => Promise<void>;
  onCreateEmojiPack?: (
    title: string,
    items: { name: string; imageUrl: string }[],
  ) => Promise<void>;
}

export const CustomEmojiCreatorModal = React.memo(function CustomEmojiCreatorModal({
  open,
  onClose,
  creatorHandle = '',
  ownPacks = [],
  initialPackId = '',
  onCreateEmoji,
  onCreateEmojiPack,
}: CustomEmojiCreatorModalProps) {
  const { t } = useI18n();
  const [targetMode, setTargetMode] = useState<string>('');
  const [packTitle, setPackTitle] = useState('');
  const [stagedItems, setStagedItems] = useState<{ name: string; imageUrl: string }[]>([]);

  const [name, setName] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploadedDataUrl, setUploadedDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [packMenuOpen, setPackMenuOpen] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const packMenuRef = useRef<HTMLDivElement | null>(null);
  const packMenuOpenRef = useRef(false);
  packMenuOpenRef.current = packMenuOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const cropOpenRef = useRef(false);
  cropOpenRef.current = Boolean(cropFile);

  useEffect(() => {
    if (!packMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (packMenuRef.current && !packMenuRef.current.contains(e.target as Node)) {
        setPackMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [packMenuOpen]);

  useEffect(() => {
    if (!open) return;
    setTargetMode(initialPackId || '');
    setPackMenuOpen(false);
    setPackTitle('');
    setStagedItems([]);
    setName('');
    setUploadedFile(null);
    setCropFile(null);
    setUploadedDataUrl('');
    setBusy(false);
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || cropOpenRef.current) return;
      if (packMenuOpenRef.current) {
        setPackMenuOpen(false);
        return;
      }
      onCloseRef.current();
    };
    const onBack = (e: Event) => {
      if (e.defaultPrevented || cropOpenRef.current) return;
      if (packMenuOpenRef.current) {
        e.preventDefault();
        setPackMenuOpen(false);
        return;
      }
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onBack);
    };
  }, [open, initialPackId]);

  const activePreviewUrl = uploadedDataUrl;

  if (!open) return null;

  const isNewPack = targetMode === '__new__';
  const selectedExistingPack =
    targetMode && targetMode !== '__new__'
      ? ownPacks.find((p) => p.id === targetMode) || null
      : null;

  const resetDraft = () => {
    setName('');
    setUploadedFile(null);
    setUploadedDataUrl('');
  };

  const handleFilePick = (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) {
      setError(t('Выберите файл изображения'));
      return;
    }
    setCropFile(file);
  };

  const defaultFallbackName = formatEmojiFallbackName(creatorHandle);

  const handleStageItem = () => {
    setError('');
    if (!activePreviewUrl) {
      setError(t('Загрузите картинку'));
      return;
    }
    if (stagedItems.length >= 25) {
      setError(t('Максимум 25 эмодзи за одно создание набора'));
      return;
    }
    const cleanName = name.trim().slice(0, MAX_CUSTOM_EMOJI_NAME) || defaultFallbackName;
    setStagedItems((prev) => [...prev, { name: cleanName, imageUrl: activePreviewUrl }]);
    resetDraft();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (isNewPack) {
      if (!onCreateEmojiPack) return;
      const cleanTitle = packTitle.trim().slice(0, MAX_PACK_TITLE_LENGTH);
      if (!cleanTitle) {
        setError(t('Введите название набора эмодзи'));
        return;
      }
      const items = [...stagedItems];
      const cleanDraftName = name.trim().slice(0, MAX_CUSTOM_EMOJI_NAME) || defaultFallbackName;
      if (activePreviewUrl) {
        items.push({ name: cleanDraftName, imageUrl: activePreviewUrl });
      }
      if (items.length === 0) {
        setError(t('Добавьте хотя бы один эмодзи в набор'));
        return;
      }
      setBusy(true);
      try {
        await onCreateEmojiPack(cleanTitle, items);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Не удалось создать набор'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!activePreviewUrl) {
      setError(t('Загрузите картинку'));
      return;
    }
    const cleanName = name.trim().slice(0, MAX_CUSTOM_EMOJI_NAME) || defaultFallbackName;
    setBusy(true);
    try {
      await onCreateEmoji(cleanName, activePreviewUrl, selectedExistingPack);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось создать эмодзи'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-emoji-creator-title"
        className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-5 animate-modal-pop max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <h2
            id="custom-emoji-creator-title"
            className="text-base font-semibold text-neutral-950 dark:text-neutral-50"
          >
            {t('Создать свой эмодзи')}
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleFilePick(f);
          }}
        />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {/* Destination pack */}
          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Куда сохранить')}
            </label>
            <div ref={packMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={packMenuOpen}
                onClick={() => setPackMenuOpen((v) => !v)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 flex items-center justify-between gap-2 hover:bg-neutral-100 dark:hover:bg-[#151519] transition-colors cursor-pointer"
              >
                <span className="truncate text-left">
                  {targetMode === '__new__'
                    ? t('+ Создать новый набор эмодзи')
                    : selectedExistingPack
                      ? t('В набор: {title}', { title: selectedExistingPack.title })
                      : t('Без набора (одиночный)')}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${
                    packMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {packMenuOpen && (
                <div
                  role="listbox"
                  className="absolute z-20 left-0 right-0 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#16161B] shadow-xl p-1 animate-popover-in"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={targetMode === ''}
                    onClick={() => {
                      setTargetMode('');
                      setPackMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 text-xs rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                      targetMode === ''
                        ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white font-medium'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/70'
                    }`}
                  >
                    <span className="truncate">{t('Без набора (одиночный)')}</span>
                    {targetMode === '' && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                  {ownPacks.map((pack) => {
                    const active = targetMode === pack.id;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setTargetMode(pack.id);
                          setPackMenuOpen(false);
                        }}
                        className={`w-full px-2.5 py-2 text-xs rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white font-medium'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/70'
                        }`}
                      >
                        <span className="truncate">{t('В набор: {title}', { title: pack.title })}</span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                  {onCreateEmojiPack && (
                    <button
                      type="button"
                      role="option"
                      aria-selected={targetMode === '__new__'}
                      onClick={() => {
                        setTargetMode('__new__');
                        setPackMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 text-xs rounded-lg flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                        targetMode === '__new__'
                          ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white font-medium'
                          : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/70'
                      }`}
                    >
                      <span className="truncate">{t('+ Создать новый набор эмодзи')}</span>
                      {targetMode === '__new__' && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {isNewPack && (
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                {t('Название набора')}
              </label>
              <input
                type="text"
                name="ishak_emoji_pack_label"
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
                placeholder={t('Например: Мои котики')}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full py-5 px-4 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0C0C0E] hover:bg-neutral-100 dark:hover:bg-neutral-900 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {uploadedDataUrl ? (
                <img
                  src={uploadedDataUrl}
                  alt={t('Превью эмодзи')}
                  className="w-16 h-16 object-contain rounded-xl bg-white/60 dark:bg-white/5 p-0.5 border border-neutral-200 dark:border-neutral-800"
                />
              ) : (
                <Upload className="w-6 h-6 text-neutral-400" />
              )}
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {uploadedDataUrl ? t('Выбрать другую картинку') : t('Выбрать фото или PNG-значок')}
              </span>
              <span className="text-[11px] text-neutral-400">
                {t('Чёткое качество 128×128')}
              </span>
            </button>
            {uploadedFile && uploadedDataUrl && (
              <button
                type="button"
                onClick={() => setCropFile(uploadedFile)}
                className="w-full py-1.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crop className="w-3.5 h-3.5" />
                <span>{t('Изменить кадр / масштаб')}</span>
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Название эмодзи (необязательно)')}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                name="ishak_emoji_label"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                maxLength={MAX_CUSTOM_EMOJI_NAME}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={defaultFallbackName}
                className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
              {isNewPack && (
                <button
                  type="button"
                  onClick={handleStageItem}
                  title={t('Добавить в набор и загрузить ещё')}
                  className="px-2.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Ещё')}</span>
                </button>
              )}
            </div>
          </div>

          {isNewPack && stagedItems.length > 0 && (
            <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] font-medium text-neutral-500 mb-1.5">
                {t('В наборе уже: {count}', { count: stagedItems.length })}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {stagedItems.map((item, idx) => (
                  <div
                    key={`${item.name}_${idx}`}
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[11px]"
                  >
                    <img src={item.imageUrl} alt={item.name} className="w-4 h-4 object-contain" />
                    <span className="max-w-[70px] truncate">{item.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setStagedItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activePreviewUrl && (
            <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-neutral-500 shrink-0">{t('В чате:')}</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                  <span>{t('Привет')}</span>
                  <img src={activePreviewUrl} alt="" className="w-6 h-6 object-contain rounded-[5px]" />
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-neutral-500 shrink-0">{t('У ника:')}</span>
                <span className="inline-flex items-center gap-1 font-medium text-neutral-900 dark:text-neutral-100 truncate">
                  <span>{t('Ник')}</span>
                  <img src={activePreviewUrl} alt="" className="w-[18px] h-[18px] object-contain rounded-[4px]" />
                </span>
              </div>
            </div>
          )}

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium rounded-xl t-accent-btn disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {busy
                  ? t('Сохранение...')
                  : isNewPack
                    ? t('Создать набор ({count})', { count: stagedItems.length + (activePreviewUrl ? 1 : 0) })
                    : selectedExistingPack
                      ? t('Добавить в «{title}»', { title: selectedExistingPack.title })
                      : t('Сохранить эмодзи')}
              </span>
            </button>
          </div>
        </form>
      </div>

      <ImageCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        title={t('Область для эмодзи')}
        aspect={1}
        cropShape="rect"
        outputWidth={128}
        outputHeight={128}
        maxDataUrlLength={32000}
        preferPngFallback
        allowFitWhole
        initialFitWhole={
          cropFile?.type === 'image/png' || cropFile?.type === 'image/webp'
        }
        onCancel={() => setCropFile(null)}
        onConfirm={(dataUrl) => {
          const picked = cropFile;
          setCropFile(null);
          if (picked) {
            setUploadedFile(picked);
          }
          setUploadedDataUrl(dataUrl);
        }}
      />
    </div>
  );
});
