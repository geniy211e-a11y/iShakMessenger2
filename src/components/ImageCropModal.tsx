import { Loader2, Maximize2, Minimize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { renderCroppedImageToDataUrl } from '../utils/media';
import { useI18n } from '../i18n';

export interface ImageCropModalProps {
  open: boolean;
  file: File | null;
  title: string;
  aspect: number;
  cropShape?: 'circle' | 'rect';
  outputWidth: number;
  outputHeight: number;
  maxDataUrlLength: number;
  preferPngFallback?: boolean;
  allowFitWhole?: boolean;
  initialFitWhole?: boolean;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}

export const ImageCropModal = React.memo(function ImageCropModal({
  open,
  file,
  title,
  aspect,
  cropShape = 'rect',
  outputWidth,
  outputHeight,
  maxDataUrlLength,
  preferPngFallback = false,
  allowFitWhole = false,
  initialFitWhole = false,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const { t } = useI18n();
  const [objectUrl, setObjectUrl] = useState('');
  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const frameSize = useMemo(() => {
    if (aspect >= 2.2) {
      return { w: 320, h: Math.round(320 / aspect) };
    }
    if (aspect > 1) {
      return { w: 280, h: Math.round(280 / aspect) };
    }
    return { w: 256, h: 256 };
  }, [aspect]);

  useEffect(() => {
    if (!open || !file) {
      setObjectUrl('');
      setNatSize(null);
      setError('');
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setNatSize(null);
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setError('');
    setProcessing(false);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processing) onCancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, processing]);

  const metrics = useMemo(() => {
    if (!natSize) {
      return {
        coverScale: 1,
        containScale: 1,
        minZoom: 1,
        containZoom: 1,
      };
    }
    const coverScale = Math.max(frameSize.w / natSize.w, frameSize.h / natSize.h);
    const containScale = Math.min(frameSize.w / natSize.w, frameSize.h / natSize.h);
    const containZoom = Math.min(1, containScale / Math.max(0.0001, coverScale));
    const minZoom = allowFitWhole ? Math.max(0.35, Math.min(1, containZoom * 0.92)) : 1;
    return {
      coverScale,
      containScale,
      minZoom,
      containZoom,
    };
  }, [natSize, frameSize, allowFitWhole]);

  const clampPan = useCallback(
    (nextX: number, nextY: number, targetZoom: number) => {
      if (!natSize) return { x: 0, y: 0 };
      const effScale = metrics.coverScale * targetZoom;
      const dispW = natSize.w * effScale;
      const dispH = natSize.h * effScale;

      if (allowFitWhole && targetZoom < 1) {
        const maxOverX = Math.max(frameSize.w * 0.42, Math.abs(frameSize.w - dispW) / 2 + 24);
        const maxOverY = Math.max(frameSize.h * 0.42, Math.abs(frameSize.h - dispH) / 2 + 24);
        return {
          x: Math.max(-maxOverX, Math.min(maxOverX, nextX)),
          y: Math.max(-maxOverY, Math.min(maxOverY, nextY)),
        };
      }

      const maxX = Math.max(0, (dispW - frameSize.w) / 2);
      const maxY = Math.max(0, (dispH - frameSize.h) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [natSize, metrics.coverScale, frameSize, allowFitWhole],
  );

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const w = Math.max(1, img.naturalWidth);
    const h = Math.max(1, img.naturalHeight);
    setNatSize({ w, h });
    const coverScale = Math.max(frameSize.w / w, frameSize.h / h);
    const containScale = Math.min(frameSize.w / w, frameSize.h / h);
    const startZoom =
      allowFitWhole && initialFitWhole
        ? Math.min(1, containScale / Math.max(0.0001, coverScale))
        : 1;
    setZoom(startZoom);
    setPan({ x: 0, y: 0 });
  };

  const applyZoom = (rawZoom: number) => {
    const nextZoom = Math.max(metrics.minZoom, Math.min(3.5, rawZoom));
    setZoom(nextZoom);
    setPan((prev) => clampPan(prev.x, prev.y, nextZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!natSize || processing) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setPan(clampPan(drag.origPanX + dx, drag.origPanY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current?.pointerId === e.pointerId) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!natSize || processing) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.0018;
    applyZoom(zoom + delta);
  };

  const handleConfirm = async () => {
    if (!file || !natSize || processing) return;
    setError('');
    setProcessing(true);
    try {
      const effScale = metrics.coverScale * zoom;
      const dispW = natSize.w * effScale;
      const dispH = natSize.h * effScale;
      const imgLeft = frameSize.w / 2 - dispW / 2 + pan.x;
      const imgTop = frameSize.h / 2 - dispH / 2 + pan.y;

      const outRatioX = outputWidth / frameSize.w;
      const outRatioY = outputHeight / frameSize.h;

      const dataUrl = await renderCroppedImageToDataUrl(file, {
        sx: 0,
        sy: 0,
        sw: natSize.w,
        sh: natSize.h,
        dx: imgLeft * outRatioX,
        dy: imgTop * outRatioY,
        dw: dispW * outRatioX,
        dh: dispH * outRatioY,
        outputWidth,
        outputHeight,
        maxDataUrlLength,
        preferPngFallback,
      });
      onConfirm(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось обработать изображение'));
    } finally {
      setProcessing(false);
    }
  };

  if (!open || !file) return null;

  const effScale = natSize ? metrics.coverScale * zoom : 1;
  const dispW = natSize ? natSize.w * effScale : frameSize.w;
  const dispH = natSize ? natSize.h * effScale : frameSize.h;
  const imgLeft = frameSize.w / 2 - dispW / 2 + pan.x;
  const imgTop = frameSize.h / 2 - dispH / 2 + pan.y;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !processing) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-crop-modal-title"
        className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-5 shadow-2xl animate-modal-pop"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3
            id="image-crop-modal-title"
            className="text-sm font-semibold text-neutral-950 dark:text-neutral-50 truncate"
          >
            {title}
          </h3>
          <button
            type="button"
            disabled={processing}
            onClick={onCancel}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-3">
          {t('Перетащите фото и выберите масштаб, чтобы задать нужный кадр.')}
        </p>

        {/* Interactive Stage */}
        <div className="flex items-center justify-center py-2 px-2 rounded-2xl bg-neutral-100 dark:bg-[#0B0B0D] border border-neutral-200 dark:border-neutral-800">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: frameSize.w, height: frameSize.h }}
            className={`relative overflow-hidden select-none touch-none ${
              cropShape === 'circle' ? 'rounded-full' : 'rounded-xl'
            } ${
              preferPngFallback
                ? 'bg-[linear-gradient(45deg,rgba(128,128,128,0.14)_25%,transparent_25%),linear-gradient(-45deg,rgba(128,128,128,0.14)_25%,transparent_25%),linear-gradient(45deg,transparent_75%,rgba(128,128,128,0.14)_75%),linear-gradient(-45deg,transparent_75%,rgba(128,128,128,0.14)_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]'
                : 'bg-neutral-900'
            } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            {objectUrl && (
              <img
                src={objectUrl}
                alt={t('Предпросмотр кадра')}
                onLoad={handleImageLoad}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: imgLeft,
                  top: imgTop,
                  width: dispW,
                  height: dispH,
                  maxWidth: 'none',
                  maxHeight: 'none',
                }}
                className="pointer-events-none select-none"
              />
            )}

            {/* Subtle framing border & thirds grid */}
            <div
              className={`pointer-events-none absolute inset-0 border-2 border-white/85 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)] ${
                cropShape === 'circle' ? 'rounded-full' : 'rounded-xl'
              }`}
            />
            <div
              className={`pointer-events-none absolute inset-0 transition-opacity ${
                isDragging ? 'opacity-65' : 'opacity-25'
              }`}
            >
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/60" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/60" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/60" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/60" />
            </div>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="mt-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!natSize || processing}
              onClick={() => applyZoom(zoom - 0.15)}
              aria-label={t('Уменьшить')}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={metrics.minZoom}
              max={3.5}
              step={0.02}
              value={zoom}
              disabled={!natSize || processing}
              onChange={(e) => applyZoom(Number(e.target.value))}
              className="flex-1 accent-neutral-900 dark:accent-white cursor-pointer"
            />
            <button
              type="button"
              disabled={!natSize || processing}
              onClick={() => applyZoom(zoom + 0.15)}
              aria-label={t('Увеличить')}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {allowFitWhole ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!natSize || processing}
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{t('Заполнить')}</span>
                </button>
                <button
                  type="button"
                  disabled={!natSize || processing}
                  onClick={() => {
                    setZoom(metrics.containZoom);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>{t('Целиком')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!natSize || processing}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('Сбросить')}</span>
              </button>
            )}

            <button
              type="button"
              disabled={!natSize || processing}
              onClick={() => void handleConfirm()}
              className="px-4 py-1.5 text-xs font-medium rounded-xl t-accent-btn disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer ml-auto"
            >
              {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t('Применить')}</span>
            </button>
          </div>
        </div>

        {error && <p className="mt-2.5 text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </div>
  );
});
