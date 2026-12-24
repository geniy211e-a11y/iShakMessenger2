import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  FileText,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadMediaObjectUrl } from '../services/messengerService';
import { Message } from '../types';
import {
  formatDuration,
  formatFileSize,
  sanitizeFileName,
  sanitizeRenderImageSrc,
} from '../utils/media';
import { useI18n } from '../i18n';

/* -------------------- Global Single-Voice Playback Coordinator -------------------- */

let activeVoicePauseCallback: (() => void) | null = null;

/* -------------------- Voice Message Player -------------------- */

interface VoiceMessagePlayerProps {
  chatId: string;
  message: Message;
  isOutgoing: boolean;
}

export const VoiceMessagePlayer = React.memo(function VoiceMessagePlayer({
  chatId,
  message,
  isOutgoing,
}: VoiceMessagePlayerProps) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [errorMsg, setErrorMsg] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);
  const speedRef = useRef<1 | 1.5 | 2>(1);
  speedRef.current = speed;

  const bars =
    message.attachmentWaveform && message.attachmentWaveform.length > 0
      ? message.attachmentWaveform
      : [24, 42, 65, 38, 78, 55, 86, 48, 72, 34, 60, 82, 44, 68, 50, 30, 58, 74, 40, 26];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
      if (activeVoicePauseCallback === pauseSelfRef.current) {
        activeVoicePauseCallback = null;
      }
    };
  }, [message.id]);

  const pauseSelf = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (mountedRef.current) {
      setPlaying(false);
    }
  };
  const pauseSelfRef = useRef(pauseSelf);
  pauseSelfRef.current = pauseSelf;

  const activateExclusivePlayback = () => {
    if (activeVoicePauseCallback && activeVoicePauseCallback !== pauseSelfRef.current) {
      activeVoicePauseCallback();
    }
    activeVoicePauseCallback = pauseSelfRef.current;
  };

  const toggleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const togglePlay = async () => {
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      if (activeVoicePauseCallback === pauseSelfRef.current) {
        activeVoicePauseCallback = null;
      }
      return;
    }

    if (audioRef.current) {
      try {
        audioRef.current.playbackRate = speedRef.current;
        activateExclusivePlayback();
        await audioRef.current.play();
        audioRef.current.playbackRate = speedRef.current;
        setPlaying(true);
      } catch (err) {
        const unsupported = err instanceof DOMException && err.name === 'NotSupportedError';
        setErrorMsg(unsupported ? t('Формат не поддерживается') : t('Ошибка аудио'));
      }
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const url = await loadMediaObjectUrl(
        chatId,
        message.attachmentId,
        message.attachmentMime || 'audio/webm',
        'voice',
      );
      if (!mountedRef.current) return;
      const audio = new Audio(url);
      audio.setAttribute('playsinline', '');
      audio.preload = 'auto';
      audio.playbackRate = speedRef.current;
      audioRef.current = audio;

      const syncRate = () => {
        if (audioRef.current) {
          audioRef.current.playbackRate = speedRef.current;
        }
      };
      audio.addEventListener('loadedmetadata', syncRate);
      audio.addEventListener('play', syncRate);

      audio.addEventListener('timeupdate', () => {
        if (!mountedRef.current) return;
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : message.attachmentDuration || 1;
        setCurrentSec(audio.currentTime);
        setProgress(Math.min(1, audio.currentTime / dur));
      });

      audio.addEventListener('ended', () => {
        if (!mountedRef.current) return;
        setPlaying(false);
        setProgress(0);
        setCurrentSec(0);
        if (activeVoicePauseCallback === pauseSelfRef.current) {
          activeVoicePauseCallback = null;
        }
      });

      activateExclusivePlayback();
      await audio.play();
      syncRate();
      if (mountedRef.current) setPlaying(true);
    } catch (err) {
      if (mountedRef.current) {
        const unsupported = err instanceof DOMException && err.name === 'NotSupportedError';
        setErrorMsg(unsupported ? t('Формат не поддерживается') : t('Ошибка аудио'));
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const dur =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : message.attachmentDuration || 0;
    if (dur > 0) {
      audio.currentTime = ratio * dur;
      setProgress(ratio);
      setCurrentSec(audio.currentTime);
    }
  };

  return (
    <div className="flex items-center gap-3 w-[225px] sm:w-[260px] max-w-full min-w-0 py-0.5">
      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={playing ? t('Пауза') : t('Воспроизвести')}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
          isOutgoing
            ? 'bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white'
            : 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div
          className="flex items-center gap-[3px] h-7 cursor-pointer"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleSeek(ratio);
          }}
        >
          {bars.map((heightPct, idx) => {
            const barRatio = idx / bars.length;
            const active = barRatio <= progress && progress > 0;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  isOutgoing
                    ? active
                      ? 'bg-white dark:bg-neutral-950'
                      : 'bg-white/30 dark:bg-neutral-950/25'
                    : active
                      ? 'bg-neutral-950 dark:bg-white'
                      : 'bg-neutral-300 dark:bg-neutral-700'
                }`}
                style={{ height: `${Math.max(18, Math.min(100, heightPct))}%` }}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 mt-0.5">
          <div
            className={`text-[11px] font-mono-tabular ${
              isOutgoing
                ? 'text-white/75 dark:text-neutral-950/70'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {errorMsg
              ? errorMsg
              : playing || currentSec > 0
                ? `${formatDuration(currentSec)} / ${formatDuration(message.attachmentDuration)}`
                : formatDuration(message.attachmentDuration)}
          </div>

          <button
            type="button"
            onClick={toggleSpeed}
            title={t('Скорость воспроизведения')}
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold font-mono-tabular transition-colors cursor-pointer ${
              isOutgoing
                ? 'bg-white/15 hover:bg-white/25 text-white dark:bg-black/15 dark:hover:bg-black/25 dark:text-neutral-950'
                : 'bg-neutral-200/80 hover:bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-200'
            }`}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
});

/* -------------------- Image Attachment -------------------- */

interface ImageAttachmentProps {
  chatId: string;
  message: Message;
  onOpenLightbox: (url: string, name: string, messageId?: string) => void;
}

export const ImageAttachment = React.memo(function ImageAttachment({
  chatId,
  message,
  onOpenLightbox,
}: ImageAttachmentProps) {
  const { t } = useI18n();
  const [fullUrl, setFullUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [nearViewport, setNearViewport] = useState(false);
  const containerRef = useRef<HTMLButtonElement | null>(null);

  const safeThumb = sanitizeRenderImageSrc(message.attachmentThumb);

  useEffect(() => {
    setFullUrl('');
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [chatId, message.attachmentId]);

  useEffect(() => {
    if (!nearViewport || !message.attachmentId || fullUrl) return;
    let active = true;
    void loadMediaObjectUrl(
      chatId,
      message.attachmentId,
      message.attachmentMime || 'image/webp',
      'image',
    )
      .then((url) => {
        if (active) setFullUrl(url);
      })
      .catch(() => {
        // Fallback cleanly to inline thumbnail
      });
    return () => {
      active = false;
    };
  }, [nearViewport, chatId, message.attachmentId, message.attachmentMime, fullUrl]);

  const handleOpen = async () => {
    if (fullUrl) {
      onOpenLightbox(fullUrl, message.attachmentName, message.id);
      return;
    }
    setLoading(true);
    try {
      const url = await loadMediaObjectUrl(
        chatId,
        message.attachmentId,
        message.attachmentMime || 'image/webp',
        'image',
      );
      setFullUrl(url);
      onOpenLightbox(url, message.attachmentName, message.id);
    } catch {
      if (safeThumb) {
        onOpenLightbox(safeThumb, message.attachmentName, message.id);
      }
    } finally {
      setLoading(false);
    }
  };

  const displaySrc = sanitizeRenderImageSrc(fullUrl) || safeThumb;

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={() => void handleOpen()}
      className="relative block overflow-hidden rounded-xl mb-1.5 max-w-full sm:max-w-[320px] bg-black/5 dark:bg-white/5 cursor-pointer"
    >
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={message.attachmentName || t('Фото')}
          loading="lazy"
          decoding="async"
          className="max-h-72 w-auto object-cover rounded-xl"
        />
      ) : (
        <div className="w-56 h-40 flex items-center justify-center text-xs opacity-70">
          {t('Загрузка фото...')}
        </div>
      )}
      {loading && (
        <div className="absolute inset-0 bg-black/30 flex items-center justify-center text-white">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      )}
    </button>
  );
});

/* -------------------- File Attachment -------------------- */

interface FileAttachmentProps {
  chatId: string;
  message: Message;
  isOutgoing: boolean;
}

export const FileAttachment = React.memo(function FileAttachment({
  chatId,
  message,
  isOutgoing,
}: FileAttachmentProps) {
  const { t } = useI18n();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(false);
    try {
      const url = await loadMediaObjectUrl(
        chatId,
        message.attachmentId,
        message.attachmentMime || 'application/octet-stream',
        'file',
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = sanitizeFileName(message.attachmentName, 'file');
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  const mime = message.attachmentMime || '';
  const Icon = mime.startsWith('video/')
    ? Film
    : mime.startsWith('audio/')
      ? Music
      : FileText;

  return (
    <button
      type="button"
      onClick={() => void handleDownload()}
      className={`w-full min-w-0 max-w-[260px] flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer mb-1 ${
        isOutgoing
          ? 'bg-white/10 dark:bg-black/10 hover:bg-white/15 dark:hover:bg-black/15'
          : 'bg-neutral-200/60 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700'
      }`}
    >
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
          isOutgoing
            ? 'bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white'
            : 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
        }`}
      >
        {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium truncate">
          {sanitizeFileName(message.attachmentName, t('Файл'))}
        </div>
        <div
          className={`text-[11px] font-mono-tabular ${
            downloadError
              ? 'text-red-400'
              : isOutgoing
                ? 'text-white/70 dark:text-neutral-950/65'
                : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          {downloadError ? t('Ошибка загрузки') : formatFileSize(message.attachmentSize)}
        </div>
      </div>

      <Download className="w-4 h-4 opacity-70 shrink-0" />
    </button>
  );
});

/* -------------------- Image / Avatar / Banner Lightbox -------------------- */

export type LightboxVariant = 'image' | 'avatar' | 'banner';

export interface LightboxItem {
  id?: string;
  src: string;
  fallbackSrc?: string;
  name: string;
  variant?: LightboxVariant;
  loadSrc?: () => Promise<string>;
}

interface ImageLightboxProps {
  src?: string | null;
  name?: string;
  variant?: LightboxVariant;
  items?: LightboxItem[];
  initialIndex?: number;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

export const ImageLightbox = React.memo(function ImageLightbox({
  src,
  name = '',
  variant = 'image',
  items,
  initialIndex = 0,
  onClose,
}: ImageLightboxProps) {
  const { t } = useI18n();
  const resolvedItems = useMemo<LightboxItem[]>(() => {
    if (items && items.length > 0) return items;
    if (src) return [{ id: 'single', src, name, variant }];
    return [];
  }, [items, src, name, variant]);

  const isOpen = resolvedItems.length > 0;
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [loadedSrcMap, setLoadedSrcMap] = useState<Record<string, string>>({});
  const [loadingFull, setLoadingFull] = useState(false);

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragY, setDragY] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [avatarCircle, setAvatarCircle] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'swipe' | 'pinch';
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    startScale: number;
    startDist: number;
    startMidX: number;
    startMidY: number;
    moved: boolean;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    startScale: 1,
    startDist: 0,
    startMidX: 0,
    startMidY: 0,
    moved: false,
  });

  const clampedIndex = Math.max(0, Math.min(activeIndex, Math.max(0, resolvedItems.length - 1)));
  const currentItem = resolvedItems[clampedIndex] || null;
  const hasGallery = resolvedItems.length > 1;
  const itemKey = currentItem ? currentItem.id || `${clampedIndex}_${currentItem.name}` : '';
  const activeVariant: LightboxVariant = currentItem?.variant || variant;

  const resetTransform = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragX(0);
    setDragY(0);
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(Math.max(0, Math.min(initialIndex, Math.max(0, resolvedItems.length - 1))));
    setChromeVisible(true);
    setAvatarCircle(false);
    resetTransform();
  }, [isOpen, initialIndex, resolvedItems.length, resetTransform]);

  useEffect(() => {
    if (!isOpen) {
      setLoadedSrcMap({});
      setLoadingFull(false);
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      return;
    }
    resetTransform();
  }, [clampedIndex, isOpen, resetTransform]);

  useEffect(() => {
    if (!currentItem || !currentItem.loadSrc) {
      setLoadingFull(false);
      return;
    }
    const alreadyLoaded = loadedSrcMap[itemKey];
    if (alreadyLoaded) {
      setLoadingFull(false);
      return;
    }
    let active = true;
    setLoadingFull(true);
    void currentItem
      .loadSrc()
      .then((url) => {
        if (!active) return;
        const safe = sanitizeRenderImageSrc(url);
        if (safe) {
          setLoadedSrcMap((prev) => ({ ...prev, [itemKey]: safe }));
        }
      })
      .catch(() => {
        // Fallback to inline src / thumbnail
      })
      .finally(() => {
        if (active) setLoadingFull(false);
      });
    return () => {
      active = false;
    };
  }, [currentItem, itemKey, loadedSrcMap]);

  const rawDisplaySrc =
    (currentItem && loadedSrcMap[itemKey]) ||
    currentItem?.src ||
    currentItem?.fallbackSrc ||
    '';
  const safeSrc = sanitizeRenderImageSrc(rawDisplaySrc);
  const defaultFileName =
    activeVariant === 'avatar'
      ? 'avatar.webp'
      : activeVariant === 'banner'
        ? 'banner.webp'
        : 'image.webp';
  const safeDownloadName = sanitizeFileName(currentItem?.name || name, defaultFileName);

  const goPrev = useCallback(() => {
    if (!hasGallery) return;
    setActiveIndex((idx) => (idx - 1 + resolvedItems.length) % resolvedItems.length);
  }, [hasGallery, resolvedItems.length]);

  const goNext = useCallback(() => {
    if (!hasGallery) return;
    setActiveIndex((idx) => (idx + 1) % resolvedItems.length);
  }, [hasGallery, resolvedItems.length]);

  const clampOffset = useCallback((x: number, y: number, targetScale: number) => {
    if (targetScale <= 1) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return { x, y };
    const maxX = Math.max(0, (img.offsetWidth * targetScale - stage.clientWidth) / 2 + 48);
    const maxY = Math.max(0, (img.offsetHeight * targetScale - stage.clientHeight) / 2 + 48);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }, []);

  const applyZoom = useCallback(
    (nextScaleRaw: number, focalClientX?: number, focalClientY?: number) => {
      const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScaleRaw));
      if (nextScale <= 1.02) {
        resetTransform();
        return;
      }
      if (focalClientX !== undefined && focalClientY !== undefined && stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const ratio = nextScale / scale;
        const nextX = (offset.x - (focalClientX - cx)) * ratio + (focalClientX - cx);
        const nextY = (offset.y - (focalClientY - cy)) * ratio + (focalClientY - cy);
        setScale(nextScale);
        setOffset(clampOffset(nextX, nextY, nextScale));
      } else {
        setScale(nextScale);
        setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
      }
    },
    [scale, offset.x, offset.y, clampOffset, resetTransform],
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasGallery) {
        goPrev();
      } else if (e.key === 'ArrowRight' && hasGallery) {
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        applyZoom(scale + 0.5);
      } else if (e.key === '-') {
        applyZoom(scale - 0.5);
      } else if (e.key === '0') {
        resetTransform();
      }
    };
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onAppBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onAppBack);
    };
  }, [isOpen, onClose, hasGallery, goPrev, goNext, applyZoom, scale, resetTransform]);

  if (!isOpen || !currentItem || !safeSrc || typeof document === 'undefined') return null;

  const getTouchDistance = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      e.stopPropagation();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
        startScale: scale,
        startDist: Math.max(10, getTouchDistance(t1, t2)),
        startMidX: (t1.clientX + t2.clientX) / 2,
        startMidY: (t1.clientY + t2.clientY) / 2,
        moved: true,
      };
      setIsDragging(true);
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      gestureRef.current = {
        mode: scale > 1.02 ? 'pan' : 'swipe',
        startX: t.clientX,
        startY: t.clientY,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
        startScale: scale,
        startDist: 0,
        startMidX: t.clientX,
        startMidY: t.clientY,
        moved: false,
      };
      setIsDragging(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (e.touches.length === 2 && g.mode === 'pinch') {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getTouchDistance(t1, t2);
      const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, g.startScale * (dist / g.startDist)));
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const dx = midX - g.startMidX;
      const dy = midY - g.startMidY;
      setScale(nextScale);
      setOffset(clampOffset(g.startOffsetX + dx, g.startOffsetY + dy, nextScale));
      g.moved = true;
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;
    if (Math.hypot(dx, dy) > 8) {
      g.moved = true;
    }

    if (g.mode === 'pan') {
      setOffset(clampOffset(g.startOffsetX + dx, g.startOffsetY + dy, scale));
      return;
    }

    if (g.mode === 'swipe') {
      if (hasGallery && Math.abs(dx) > Math.abs(dy) * 1.15) {
        setDragX(dx);
        setDragY(0);
      } else {
        setDragY(dy);
        setDragX(0);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (e.touches.length === 1 && g.mode === 'pinch') {
      const t = e.touches[0];
      gestureRef.current = {
        ...g,
        mode: scale > 1.02 ? 'pan' : 'swipe',
        startX: t.clientX,
        startY: t.clientY,
        startOffsetX: offset.x,
        startOffsetY: offset.y,
        startScale: scale,
        moved: true,
      };
      return;
    }

    setIsDragging(false);

    if (g.mode === 'pinch') {
      if (scale <= 1.05) resetTransform();
      g.mode = 'none';
      return;
    }

    if (g.mode === 'swipe') {
      if (Math.abs(dragY) > 95) {
        g.mode = 'none';
        onClose();
        return;
      }
      if (hasGallery && Math.abs(dragX) > 70) {
        if (dragX < 0) goNext();
        else goPrev();
        g.mode = 'none';
        return;
      }
      setDragX(0);
      setDragY(0);
    }

    if (!g.moved && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const now = Date.now();
      const prev = lastTapRef.current;
      const targetEl = e.target as HTMLElement | null;
      const tappedImage = Boolean(targetEl?.closest('img'));

      if (prev && now - prev.time < 280 && Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 32) {
        lastTapRef.current = null;
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        if (tappedImage) {
          if (scale > 1.05) resetTransform();
          else applyZoom(2.5, t.clientX, t.clientY);
        }
      } else {
        lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
        }
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          if (tappedImage) {
            setChromeVisible((v) => !v);
          } else {
            onClose();
          }
        }, 220);
      }
    }

    g.mode = 'none';
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || scale <= 1.02) return;
    e.preventDefault();
    gestureRef.current = {
      ...gestureRef.current,
      mode: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode !== 'pan') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > 4) g.moved = true;
    setOffset(clampOffset(g.startOffsetX + dx, g.startOffsetY + dy, scale));
  };

  const handleMouseUp = () => {
    if (gestureRef.current.mode === 'pan') {
      gestureRef.current.mode = 'none';
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    applyZoom(scale + delta, e.clientX, e.clientY);
  };

  const backdropAlpha = Math.max(0.35, 0.94 - Math.min(1, Math.abs(dragY) / 360) * 0.55);
  const titleLabel =
    currentItem.name ||
    (activeVariant === 'avatar'
      ? t('Аватар')
      : activeVariant === 'banner'
        ? t('Баннер профиля')
        : t('Фото'));
  const subtitleLabel = hasGallery
    ? t('{current} из {total}', { current: clampedIndex + 1, total: resolvedItems.length })
    : activeVariant === 'avatar'
      ? t('Аватар')
      : activeVariant === 'banner'
        ? t('Баннер профиля')
        : '';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleLabel}
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropAlpha})` }}
      className="fixed inset-0 z-[90] flex flex-col select-none transition-colors duration-150"
      onClick={() => {
        if (gestureRef.current.moved) {
          gestureRef.current.moved = false;
          return;
        }
        onClose();
      }}
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-20 flex items-center justify-between gap-3 px-3 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent text-white transition-opacity duration-200 ${
          chromeVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0 flex-1 pr-2">
          <div className="text-sm font-medium truncate">{titleLabel}</div>
          {subtitleLabel && (
            <div className="text-[11px] text-white/65 truncate">{subtitleLabel}</div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeVariant === 'avatar' && (
            <button
              type="button"
              onClick={() => setAvatarCircle((v) => !v)}
              aria-label={avatarCircle ? t('Показать полностью') : t('Показать в круге')}
              title={avatarCircle ? t('Показать полностью') : t('Показать в круге')}
              className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              {avatarCircle ? <Square className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1 rounded-xl bg-white/10 p-0.5">
            <button
              type="button"
              disabled={scale <= MIN_ZOOM}
              onClick={() => applyZoom(scale - 0.5)}
              aria-label={t('Уменьшить')}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetTransform}
              title={t('Сбросить масштаб')}
              className="px-2 h-8 text-[11px] font-mono-tabular rounded-lg hover:bg-white/15 cursor-pointer"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              disabled={scale >= MAX_ZOOM}
              onClick={() => applyZoom(scale + 0.5)}
              aria-label={t('Увеличить')}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <a
            href={safeSrc}
            download={safeDownloadName}
            rel="noopener noreferrer"
            aria-label={t('Скачать')}
            title={t('Скачать')}
            className="h-10 sm:h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-white/12 hover:bg-white/22 active:scale-95 text-xs font-medium transition-all touch-manipulation"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">{t('Скачать')}</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть просмотр')}
            className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 active:scale-95 transition-all cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* Main Zoom / Pan / Swipe Stage */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (scale > 1.05) resetTransform();
          else applyZoom(2.5, e.clientX, e.clientY);
        }}
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden px-2 sm:px-6 pb-[max(16px,env(safe-area-inset-bottom))] touch-none ${
          scale > 1.02 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        <img
          ref={imgRef}
          src={safeSrc}
          alt={titleLabel}
          draggable={false}
          referrerPolicy="no-referrer"
          onClick={(e) => {
            e.stopPropagation();
            if (gestureRef.current.moved) {
              gestureRef.current.moved = false;
              return;
            }
            // Ignore synthetic desktop click after touch handled tap
            if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
              setChromeVisible((v) => !v);
            }
          }}
          style={{
            transform: `translate3d(${offset.x + dragX}px, ${offset.y + dragY}px, 0) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`select-none will-change-transform ${
            activeVariant === 'avatar'
              ? avatarCircle
                ? 'w-[min(86vw,72dvh,460px)] h-[min(86vw,72dvh,460px)] object-cover rounded-full ring-2 ring-white/20 shadow-2xl'
                : 'max-h-[80dvh] max-w-[92vw] object-contain rounded-2xl shadow-2xl'
              : activeVariant === 'banner'
                ? 'max-h-[82dvh] max-w-[96vw] w-auto object-contain rounded-2xl shadow-2xl'
                : 'max-h-[84dvh] max-w-[96vw] object-contain rounded-xl shadow-2xl'
          }`}
        />

        {loadingFull && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/65 text-white text-xs flex items-center gap-2 backdrop-blur-sm">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{t('Загрузка оригинала...')}</span>
          </div>
        )}

        {/* Prev / Next Gallery Arrows */}
        {hasGallery && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label={t('Предыдущее фото')}
              className={`hidden sm:inline-flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-sm active:scale-95 transition-all cursor-pointer ${
                chromeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label={t('Следующее фото')}
              className={`hidden sm:inline-flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 items-center justify-center rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-sm active:scale-95 transition-all cursor-pointer ${
                chromeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Subtle Bottom Mobile Hint / Zoom Reset */}
      {(hasGallery || scale > 1.05) && chromeVisible && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-20 sm:hidden flex items-center justify-center gap-2 pb-[max(14px,env(safe-area-inset-bottom))] pt-1"
        >
          {scale > 1.05 && (
            <button
              type="button"
              onClick={resetTransform}
              className="px-3 py-1.5 rounded-full bg-white/15 text-white text-xs font-medium backdrop-blur-sm active:scale-95 touch-manipulation"
            >
              {Math.round(scale * 100)}% · {t('Сбросить')}
            </button>
          )}
          {hasGallery && scale <= 1.05 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm">
              {resolvedItems.slice(0, 12).map((item, idx) => (
                <button
                  key={item.id || idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={t('Фото {num}', { num: idx + 1 })}
                  className={`h-1.5 rounded-full transition-all touch-manipulation ${
                    idx === clampedIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/40'
                  }`}
                />
              ))}
              {resolvedItems.length > 12 && (
                <span className="text-[10px] text-white/75 ml-1 font-mono-tabular">
                  {clampedIndex + 1}/{resolvedItems.length}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
});
