import { tr } from '../i18n';

const SAFE_RASTER_IMAGE_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
]);

const RASTER_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const MAX_INPUT_IMAGE_BYTES = 15_000_000;

export function sanitizeStoredImageUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 65536) return '';
  if (RASTER_DATA_URL_REGEX.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // invalid URL
  }
  return '';
}

export function sanitizeRenderImageSrc(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    typeof window !== 'undefined' &&
    trimmed.startsWith(`blob:${window.location.origin}/`)
  ) {
    return trimmed;
  }
  return sanitizeStoredImageUrl(trimmed);
}

export function sanitizeExternalHttpUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // invalid URL
  }
  return '';
}

export function sanitizeFileName(raw?: string | null, fallback = 'file'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/[/\\]+/g, '_')
    .trim()
    .slice(0, 180);
  return cleaned || fallback;
}

export function sanitizeMediaMime(
  mime: string | undefined,
  kind: 'image' | 'voice' | 'file',
): string {
  const clean = (mime || '').trim().toLowerCase().slice(0, 120);
  if (kind === 'image') {
    return SAFE_RASTER_IMAGE_MIMES.has(clean) ? clean : 'image/webp';
  }
  if (kind === 'voice') {
    if (clean.startsWith('audio/')) {
      return clean.replace(/[^a-z0-9/=+.; -]/g, '') || 'audio/webm';
    }
    return 'audio/webm';
  }
  // Force opaque binary download type for arbitrary files so browsers never execute HTML/SVG
  return 'application/octet-stream';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes)} ${tr('Б')}`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} ${tr('КБ')}`;
  return `${(kb / 1024).toFixed(1)} ${tr('МБ')}`;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(tr('Не удалось прочитать файл')));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(tr('Не удалось загрузить изображение')));
    };
    img.src = url;
  });
}

export interface ImageCropExportSpec {
  /** Normalized crop coordinates relative to original image dimensions */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx?: number;
  dy?: number;
  dw?: number;
  dh?: number;
  outputWidth: number;
  outputHeight: number;
  maxDataUrlLength: number;
  preferPngFallback?: boolean;
}

export async function renderCroppedImageToDataUrl(
  file: File,
  spec: ImageCropExportSpec,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const tryDraw = (
    scaleFactor: number,
    format: 'image/webp' | 'image/jpeg' | 'image/png',
    quality: number,
  ): string => {
    const outW = Math.max(24, Math.round(spec.outputWidth * scaleFactor));
    const outH = Math.max(24, Math.round(spec.outputHeight * scaleFactor));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(tr('Canvas недоступен'));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const dx = Math.round((spec.dx ?? 0) * scaleFactor);
    const dy = Math.round((spec.dy ?? 0) * scaleFactor);
    const dw = Math.round((spec.dw ?? spec.outputWidth) * scaleFactor);
    const dh = Math.round((spec.dh ?? spec.outputHeight) * scaleFactor);

    ctx.drawImage(
      img,
      spec.sx,
      spec.sy,
      Math.max(1, spec.sw),
      Math.max(1, spec.sh),
      dx,
      dy,
      Math.max(1, dw),
      Math.max(1, dh),
    );
    return canvas.toDataURL(format, quality);
  };

  const limit = spec.maxDataUrlLength;
  const attempts: [number, 'image/webp' | 'image/jpeg' | 'image/png', number][] = spec.preferPngFallback
    ? [
        [1, 'image/webp', 0.9],
        [1, 'image/webp', 0.8],
        [0.8, 'image/webp', 0.82],
        [0.65, 'image/webp', 0.76],
        [0.6, 'image/png', 0.9],
        [0.45, 'image/png', 0.9],
      ]
    : [
        [1, 'image/webp', 0.86],
        [1, 'image/webp', 0.74],
        [1, 'image/jpeg', 0.8],
        [0.8, 'image/jpeg', 0.72],
        [0.65, 'image/jpeg', 0.62],
      ];

  for (const [factor, format, quality] of attempts) {
    const out = tryDraw(factor, format, quality);
    if (out.startsWith(`data:${format}`) && out.length <= limit) {
      return out;
    }
  }
  throw new Error(tr('Изображение слишком тяжёлое после сжатия, выберите файл попроще'));
}

export async function compressAvatarToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(tr('Canvas недоступен'));

  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;

  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  let dataUrl = canvas.toDataURL('image/webp', 0.82);
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 55000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  }
  if (dataUrl.length > 62000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.58);
  }
  return dataUrl;
}

export async function compressCustomEmojiToDataUrl(
  file: File,
  fit: 'cover' | 'contain' = 'contain',
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const tryEncode = (dim: number, quality: number, format: 'image/webp' | 'image/png'): string => {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(tr('Canvas недоступен'));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (fit === 'cover') {
      const minSide = Math.max(1, Math.min(img.width, img.height));
      const sx = Math.round((img.width - minSide) / 2);
      const sy = Math.round((img.height - minSide) / 2);
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, dim, dim);
    } else {
      const scale = Math.min(dim / Math.max(1, img.width), dim / Math.max(1, img.height));
      const drawW = Math.max(1, Math.round(img.width * scale));
      const drawH = Math.max(1, Math.round(img.height * scale));
      const dx = Math.round((dim - drawW) / 2);
      const dy = Math.round((dim - drawH) / 2);
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }
    return canvas.toDataURL(format, quality);
  };

  let dataUrl = tryEncode(128, 0.88, 'image/webp');
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 29000) {
    dataUrl = tryEncode(96, 0.84, 'image/webp');
  }
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 30500) {
    dataUrl = tryEncode(96, 0.72, 'image/webp');
  }
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 31500) {
    dataUrl = tryEncode(72, 0.9, 'image/png');
  }
  if (dataUrl.length > 32000) {
    throw new Error(tr('Эмодзи слишком тяжёлый, выберите картинку попроще'));
  }
  return dataUrl;
}

export async function compressStickerToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const tryEncode = (
    dim: number,
    quality: number,
    format: 'image/webp' | 'image/png',
  ): string => {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(tr('Canvas недоступен'));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const scale = Math.min(dim / Math.max(1, img.width), dim / Math.max(1, img.height));
    const drawW = Math.max(1, Math.round(img.width * scale));
    const drawH = Math.max(1, Math.round(img.height * scale));
    const dx = Math.round((dim - drawW) / 2);
    const dy = Math.round((dim - drawH) / 2);
    ctx.drawImage(img, dx, dy, drawW, drawH);
    return canvas.toDataURL(format, quality);
  };

  let dataUrl = tryEncode(224, 0.88, 'image/webp');
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 60000) {
    dataUrl = tryEncode(192, 0.82, 'image/webp');
  }
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 62000) {
    dataUrl = tryEncode(160, 0.78, 'image/webp');
  }
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 63000) {
    dataUrl = tryEncode(128, 0.88, 'image/png');
  }
  if (dataUrl.length > 64000) {
    throw new Error(tr('Стикер слишком тяжёлый, выберите картинку попроще'));
  }
  return dataUrl;
}

export async function compressBannerToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const targetW = 600;
  const targetH = 200;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(tr('Canvas недоступен'));

  const srcRatio = img.width / Math.max(1, img.height);
  const dstRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (srcRatio > dstRatio) {
    sw = Math.round(img.height * dstRatio);
    sx = Math.round((img.width - sw) / 2);
  } else {
    sh = Math.round(img.width / dstRatio);
    sy = Math.round((img.height - sh) / 2);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/webp', 0.8);
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 58000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.74);
  }
  if (dataUrl.length > 62000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.56);
  }
  if (dataUrl.length > 64000) {
    throw new Error(tr('Баннер слишком тяжёлый, выберите другое изображение'));
  }
  return dataUrl;
}

export async function prepareImageForChat(file: File): Promise<{
  blob: Blob;
  mimeType: string;
  thumbDataUrl: string;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error(tr('Выберите файл изображения'));
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error(tr('Изображение слишком большое (макс. 15 МБ)'));
  }
  const img = await loadImageElement(file);
  const maxDim = 1440;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = w;
  mainCanvas.height = h;
  const mainCtx = mainCanvas.getContext('2d');
  if (!mainCtx) throw new Error(tr('Canvas недоступен'));
  mainCtx.drawImage(img, 0, 0, w, h);

  const mainBlob = await new Promise<Blob>((resolve, reject) => {
    mainCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(tr('Ошибка сжатия изображения')))),
      'image/webp',
      0.84,
    );
  });

  // Tiny thumbnail for instant rendering inside message list
  const thumbMax = 220;
  const tScale = Math.min(1, thumbMax / Math.max(img.width, img.height));
  const tw = Math.max(1, Math.round(img.width * tScale));
  const th = Math.max(1, Math.round(img.height * tScale));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = tw;
  thumbCanvas.height = th;
  const thumbCtx = thumbCanvas.getContext('2d');
  let thumbDataUrl = '';
  if (thumbCtx) {
    thumbCtx.drawImage(img, 0, 0, tw, th);
    thumbDataUrl = thumbCanvas.toDataURL('image/webp', 0.65);
    if (thumbDataUrl.length > 28000) {
      thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.55);
    }
    if (thumbDataUrl.length > 31000) {
      thumbDataUrl = '';
    }
  }

  return {
    blob: mainBlob,
    mimeType: sanitizeMediaMime(mainBlob.type, 'image'),
    thumbDataUrl,
  };
}
