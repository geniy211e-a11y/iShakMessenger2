import { X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';

interface ColorPickerModalProps {
  open: boolean;
  title?: string;
  initialColor: string;
  onApply: (hex: string) => void;
  onClose: () => void;
}

const PRESET_SWATCHES = [
  '#0A0A0A',
  '#27272A',
  '#52525B',
  '#71717A',
  '#A1A1AA',
  '#E4E4E7',
  '#FFFFFF',
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function normalizeHexColor(value: string, fallback = '#3B82F6'): string {
  const cleaned = value.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = normalizeHexColor(hex, '#000000').slice(1);
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function ColorPickerModal({
  open,
  title,
  initialColor,
  onApply,
  onClose,
}: ColorPickerModalProps) {
  const { t } = useI18n();
  const resolvedTitle = title ?? t('Выберите цвет');
  const normalizedInitial = normalizeHexColor(initialColor);
  const initialRgb = hexToRgb(normalizedInitial);
  const initialHsv = rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b);

  const [hue, setHue] = useState(initialHsv.h);
  const [sat, setSat] = useState(initialHsv.s);
  const [val, setVal] = useState(initialHsv.v);
  const [hexInput, setHexInput] = useState(normalizedInitial);

  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);
  const draggingSvRef = useRef(false);
  const draggingHueRef = useRef(false);
  const backdropStartedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const norm = normalizeHexColor(initialColor);
    const rgb = hexToRgb(norm);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
    setHexInput(norm);
  }, [open, initialColor]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    const onBack = (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onBack);
    };
  }, [open]);

  const currentRgb = useMemo(() => hsvToRgb(hue, sat, val), [hue, sat, val]);
  const currentHex = useMemo(
    () => rgbToHex(currentRgb.r, currentRgb.g, currentRgb.b),
    [currentRgb],
  );
  const pureHueHex = useMemo(() => {
    const rgb = hsvToRgb(hue, 1, 1);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }, [hue]);

  const updateSvFromClient = (clientX: number, clientY: number) => {
    const box = svBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const s = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const v = clamp(1 - (clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    setSat(s);
    setVal(v);
    const rgb = hsvToRgb(hue, s, v);
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const updateHueFromClient = (clientX: number) => {
    const bar = hueBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const h = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1) * 360;
    const clampedH = h >= 360 ? 359.9 : h;
    setHue(clampedH);
    const rgb = hsvToRgb(clampedH, sat, val);
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const pickHex = (hex: string) => {
    const norm = normalizeHexColor(hex, currentHex);
    const rgb = hexToRgb(norm);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    if (hsv.s > 0) setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
    setHexInput(norm);
  };

  const updateRgbChannel = (channel: 'r' | 'g' | 'b', raw: string) => {
    const num = clamp(Number(raw) || 0, 0, 255);
    const next = {
      r: channel === 'r' ? num : currentRgb.r,
      g: channel === 'g' ? num : currentRgb.g,
      b: channel === 'b' ? num : currentRgb.b,
    };
    const hex = rgbToHex(next.r, next.g, next.b);
    const hsv = rgbToHsv(next.r, next.g, next.b);
    if (hsv.s > 0) setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
    setHexInput(hex);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-color-picker="true"
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/50 animate-fade-in"
      onPointerDown={(e) => {
        backdropStartedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const shouldClose = backdropStartedRef.current && e.target === e.currentTarget;
        backdropStartedRef.current = false;
        if (shouldClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={resolvedTitle}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[330px] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] text-neutral-950 dark:text-neutral-100 shadow-2xl p-4 space-y-3.5 animate-modal-pop"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight truncate">{resolvedTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saturation / Value square */}
        <div
          ref={svBoxRef}
          className="relative w-full h-40 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700 cursor-crosshair select-none touch-none"
          style={{
            backgroundColor: pureHueHex,
            backgroundImage:
              'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #FFFFFF, transparent)',
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingSvRef.current = true;
            updateSvFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingSvRef.current) return;
            updateSvFromClient(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingSvRef.current = false;
          }}
          onPointerCancel={() => {
            draggingSvRef.current = false;
          }}
        >
          <div
            className="absolute w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.55)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              left: `${sat * 100}%`,
              top: `${(1 - val) * 100}%`,
              backgroundColor: currentHex,
            }}
          />
        </div>

        {/* Hue slider */}
        <div
          ref={hueBarRef}
          className="relative w-full h-4 rounded-full border border-neutral-200 dark:border-neutral-700 cursor-pointer select-none touch-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingHueRef.current = true;
            updateHueFromClient(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingHueRef.current) return;
            updateHueFromClient(e.clientX);
          }}
          onPointerUp={() => {
            draggingHueRef.current = false;
          }}
          onPointerCancel={() => {
            draggingHueRef.current = false;
          }}
        >
          <div
            className="absolute top-1/2 w-5 h-5 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.45)] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              left: `${(hue / 360) * 100}%`,
              backgroundColor: pureHueHex,
            }}
          />
        </div>

        {/* Preview + HEX + RGB */}
        <div className="flex items-center gap-2">
          <div
            className="w-10 h-10 rounded-xl border border-neutral-300 dark:border-neutral-700 shrink-0"
            style={{ backgroundColor: currentHex }}
          />
          <div className="flex-1 min-w-0 space-y-1">
            <input
              type="text"
              name="ishak_color_hex"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              value={hexInput}
              maxLength={7}
              onChange={(e) => {
                const raw = e.target.value.toUpperCase();
                if (/^#?[0-9A-F]{0,6}$/.test(raw)) {
                  const withHash = raw.startsWith('#') ? raw : `#${raw}`;
                  setHexInput(withHash);
                  if (/^#[0-9A-F]{6}$/.test(withHash)) {
                    const rgb = hexToRgb(withHash);
                    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                    if (hsv.s > 0) setHue(hsv.h);
                    setSat(hsv.s);
                    setVal(hsv.v);
                  }
                }
              }}
              onBlur={() => setHexInput(currentHex)}
              aria-label={t('HEX код цвета')}
              className="w-full px-2.5 py-1 text-xs font-mono-tabular uppercase rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-400"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 w-[132px] shrink-0">
            {(
              [
                ['R', 'r', currentRgb.r],
                ['G', 'g', currentRgb.g],
                ['B', 'b', currentRgb.b],
              ] as const
            ).map(([label, key, ch]) => (
              <div
                key={key}
                className="flex flex-col items-center px-1 py-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0C0C0E]"
              >
                <span className="text-[9px] font-mono text-neutral-400 leading-none">{label}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  name={`ishak_rgb_${key}`}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={ch}
                  maxLength={3}
                  onChange={(e) => updateRgbChannel(key, e.target.value.replace(/\D/g, ''))}
                  aria-label={t('{label} канал', { label })}
                  className="w-full text-center text-[11px] font-mono-tabular bg-transparent text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Swatches */}
        <div className="grid grid-cols-8 gap-1.5">
          {PRESET_SWATCHES.map((swatch) => {
            const active = swatch.toUpperCase() === currentHex.toUpperCase();
            return (
              <button
                key={swatch}
                type="button"
                onClick={() => pickHex(swatch)}
                aria-label={t('Цвет {swatch}', { swatch })}
                className={`w-full aspect-square rounded-lg border cursor-pointer transition-transform active:scale-90 ${
                  active
                    ? 'border-neutral-950 dark:border-white scale-110 ring-2 ring-neutral-400/50'
                    : 'border-black/15 dark:border-white/20'
                }`}
                style={{ backgroundColor: swatch }}
              />
            );
          })}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.97] transition-all cursor-pointer"
          >
            {t('Отмена')}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(currentHex);
              onClose();
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
          >
            {t('Применить')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
