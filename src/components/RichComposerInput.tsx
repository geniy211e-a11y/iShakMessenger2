import {
  Bold,
  Clipboard,
  Code2,
  Copy,
  Eraser,
  EyeOff,
  Italic,
  Scissors,
  Strikethrough,
} from 'lucide-react';
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { MAX_MESSAGE_LENGTH } from '../types';
import {
  EMOJI_SEQUENCE_REGEX,
  getAppleEmojiFallbackUrl,
  getAppleEmojiUrl,
} from '../utils/appleEmoji';
import {
  getCustomEmojiById,
  makeCustomEmojiToken,
  parseCustomEmojiIdFromToken,
  useCustomEmojiVersion,
} from '../utils/customEmojiRegistry';
import { sanitizeRenderImageSrc } from '../utils/media';
import { useI18n } from '../i18n';

const COMBINED_EMOJI_REGEX = new RegExp(
  `\\[\\[ce:[a-zA-Z0-9_-]{1,64}\\]\\]|${EMOJI_SEQUENCE_REGEX.source}`,
  'u',
);
const COMBINED_EMOJI_REGEX_GLOBAL = new RegExp(
  `(\\[\\[ce:[a-zA-Z0-9_-]{1,64}\\]\\]|${EMOJI_SEQUENCE_REGEX.source.slice(1, -1)})`,
  'gu',
);

export type ComposerFormatKind = 'bold' | 'italic' | 'strike' | 'code' | 'spoiler' | 'clear';

export interface RichComposerHandle {
  focus: (options?: { preventScroll?: boolean }) => void;
  blur: () => void;
  insertEmoji: (emoji: string, options?: { focus?: boolean }) => void;
  insertCustomEmoji: (emojiId: string, options?: { focus?: boolean }) => void;
  setMarkdown: (md: string) => void;
}

interface RichComposerInputProps {
  value: string;
  placeholder: string;
  enterToSend: boolean;
  onChange: (markdown: string) => void;
  onSubmit: () => void;
  onCancelKey: () => void;
  onPasteFile: (file: File) => void;
  onFocus?: () => void;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createAppleEmojiImgNode(emoji: string): HTMLImageElement {
  const img = document.createElement('img');
  img.src = getAppleEmojiUrl(emoji);
  img.alt = emoji;
  img.dataset.emoji = emoji;
  img.draggable = false;
  img.className = 'inline-block w-[19px] h-[19px] align-[-0.24em] mx-[0.5px]';
  return img;
}

function createCustomEmojiNode(emojiId: string): HTMLElement {
  const token = makeCustomEmojiToken(emojiId);
  const item = getCustomEmojiById(emojiId);
  const safeSrc = sanitizeRenderImageSrc(item?.imageUrl);
  if (safeSrc) {
    const img = document.createElement('img');
    img.src = safeSrc;
    img.alt = token;
    if (item?.name) img.title = `:${item.name}:`;
    img.dataset.ceToken = token;
    img.draggable = false;
    img.className = 'inline-block w-[22px] h-[22px] align-[-0.26em] mx-[0.5px] rounded-[5px] object-contain';
    return img;
  }
  const span = document.createElement('span');
  span.dataset.ceToken = token;
  span.textContent = `:${emojiId.slice(0, 8)}:`;
  span.className = 'inline-block px-1 rounded bg-black/10 dark:bg-white/15 font-mono text-[0.8em] align-middle mx-[0.5px]';
  return span;
}

function createAnyEmojiNode(token: string): HTMLElement {
  const ceId = parseCustomEmojiIdFromToken(token);
  if (ceId) return createCustomEmojiNode(ceId);
  return createAppleEmojiImgNode(token);
}

function createFormatElement(kind: Exclude<ComposerFormatKind, 'clear'>): HTMLElement {
  if (kind === 'bold') {
    const el = document.createElement('strong');
    el.className = 'font-semibold';
    return el;
  }
  if (kind === 'italic') {
    const el = document.createElement('em');
    el.className = 'italic';
    return el;
  }
  if (kind === 'strike') {
    const el = document.createElement('s');
    el.className = 'line-through opacity-80';
    return el;
  }
  if (kind === 'code') {
    const el = document.createElement('code');
    el.className =
      'px-1 py-0.5 rounded bg-black/10 dark:bg-white/15 font-mono text-[0.9em]';
    return el;
  }
  const el = document.createElement('span');
  el.dataset.composerSpoiler = 'true';
  el.className =
    'rounded px-1 bg-neutral-400/35 dark:bg-white/20 border border-dashed border-neutral-500/50';
  return el;
}

function textToAppleEmojiHtml(escapedText: string): string {
  return escapedText.replace(COMBINED_EMOJI_REGEX_GLOBAL, (token) => {
    const ceId = parseCustomEmojiIdFromToken(token);
    if (ceId) {
      const safeToken = escapeHtml(token);
      const item = getCustomEmojiById(ceId);
      const safeSrc = sanitizeRenderImageSrc(item?.imageUrl);
      if (safeSrc) {
        const titleAttr = item?.name ? ` title=":${escapeHtml(item.name)}:"` : '';
        return `<img src="${escapeHtml(safeSrc)}" alt="${safeToken}"${titleAttr} data-ce-token="${safeToken}" draggable="false" class="inline-block w-[22px] h-[22px] align-[-0.26em] mx-[0.5px] rounded-[5px] object-contain" />`;
      }
      return `<span data-ce-token="${safeToken}" class="inline-block px-1 rounded bg-black/10 dark:bg-white/15 font-mono text-[0.8em] align-middle mx-[0.5px]">:${escapeHtml(ceId.slice(0, 8))}:</span>`;
    }
    const safeEmoji = escapeHtml(token);
    const url = escapeHtml(getAppleEmojiUrl(token));
    return `<img src="${url}" alt="${safeEmoji}" data-emoji="${safeEmoji}" draggable="false" class="inline-block w-[19px] h-[19px] align-[-0.24em] mx-[0.5px]" />`;
  });
}

const INLINE_MD_REGEX =
  /(`[^`\n]+`|\|\|[^|\n]+\|\||\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*)/g;

function markdownToEditorHtml(md: string): string {
  if (!md) return '';
  const parts = md.split(INLINE_MD_REGEX);
  const html = parts
    .map((part) => {
      if (!part) return '';
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return `<code class="px-1 py-0.5 rounded bg-black/10 dark:bg-white/15 font-mono text-[0.9em]">${escapeHtml(
          part.slice(1, -1),
        )}</code>`;
      }
      if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
        return `<span data-composer-spoiler="true" class="rounded px-1 bg-neutral-400/35 dark:bg-white/20 border border-dashed border-neutral-500/50">${textToAppleEmojiHtml(
          escapeHtml(part.slice(2, -2)),
        )}</span>`;
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return `<strong class="font-semibold">${textToAppleEmojiHtml(
          escapeHtml(part.slice(2, -2)),
        )}</strong>`;
      }
      if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
        return `<s class="line-through opacity-80">${textToAppleEmojiHtml(
          escapeHtml(part.slice(2, -2)),
        )}</s>`;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return `<em class="italic">${textToAppleEmojiHtml(
          escapeHtml(part.slice(1, -1)),
        )}</em>`;
      }
      return textToAppleEmojiHtml(escapeHtml(part));
    })
    .join('');

  return html.replace(/\n/g, '<br>');
}

function wrapWithMarkers(inner: string, marker: string): string {
  if (!inner) return '';
  if (!inner.trim()) return inner;
  const lead = inner.match(/^\s*/)?.[0] || '';
  const trail = inner.match(/\s*$/)?.[0] || '';
  const core = inner.slice(lead.length, inner.length - trail.length);
  if (!core) return inner;
  return `${lead}${marker}${core}${marker}${trail}`;
}

function serializeNodesToMarkdown(nodes: NodeListOf<ChildNode> | ChildNode[]): string {
  let out = '';
  const list = Array.from(nodes);

  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.nodeValue || '').replace(/\u200B/g, '');
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;

    const el = node as HTMLElement;
    const tag = el.tagName;

    if (el.dataset.ceToken) {
      out += el.dataset.ceToken;
      continue;
    }

    if (tag === 'IMG') {
      out += el.dataset.ceToken || el.dataset.emoji || el.getAttribute('alt') || '';
      continue;
    }

    if (tag === 'BR') {
      // Ignore single trailing browser-inserted sentinel BR at the very end of a block
      const isLast = i === list.length - 1;
      if (isLast && out.length > 0 && !out.endsWith('\n')) {
        // Still allow explicit trailing newline if user added two BRs, skip lone sentinel
        continue;
      }
      out += '\n';
      continue;
    }

    if (tag === 'DIV' || tag === 'P') {
      const inner = serializeNodesToMarkdown(el.childNodes);
      if (out.length > 0 && !out.endsWith('\n')) {
        out += '\n';
      }
      out += inner;
      if (i < list.length - 1 && !out.endsWith('\n')) {
        out += '\n';
      }
      continue;
    }

    const inner = serializeNodesToMarkdown(el.childNodes);
    if (el.dataset.composerSpoiler === 'true') {
      out += wrapWithMarkers(inner, '||');
    } else if (tag === 'STRONG' || tag === 'B') {
      out += wrapWithMarkers(inner, '**');
    } else if (tag === 'EM' || tag === 'I') {
      out += wrapWithMarkers(inner, '*');
    } else if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') {
      out += wrapWithMarkers(inner, '~~');
    } else if (tag === 'CODE') {
      out += wrapWithMarkers(inner, '`');
    } else {
      out += inner;
    }
  }

  return out;
}

function serializeNodesToPlainText(nodes: NodeListOf<ChildNode> | ChildNode[]): string {
  let out = '';
  const list = Array.from(nodes);
  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.nodeValue || '').replace(/\u200B/g, '');
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.dataset.ceToken) {
        out += el.dataset.ceToken;
      } else if (el.tagName === 'IMG') {
        out += el.dataset.ceToken || el.dataset.emoji || el.getAttribute('alt') || '';
      } else if (el.tagName === 'BR') {
        out += '\n';
      } else if (el.tagName === 'DIV' || el.tagName === 'P') {
        if (out.length > 0 && !out.endsWith('\n')) out += '\n';
        out += serializeNodesToPlainText(el.childNodes);
      } else {
        out += serializeNodesToPlainText(el.childNodes);
      }
    }
  }
  return out;
}

function getClosestFormatAncestor(
  node: Node | null,
  root: HTMLElement,
): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE) {
      const el = cur as HTMLElement;
      if (
        el.dataset.composerSpoiler === 'true' ||
        el.tagName === 'STRONG' ||
        el.tagName === 'B' ||
        el.tagName === 'EM' ||
        el.tagName === 'I' ||
        el.tagName === 'S' ||
        el.tagName === 'DEL' ||
        el.tagName === 'STRIKE' ||
        el.tagName === 'CODE'
      ) {
        return el;
      }
    }
    cur = cur.parentNode;
  }
  return null;
}

function isMatchingFormatElement(
  el: HTMLElement,
  kind: Exclude<ComposerFormatKind, 'clear'>,
): boolean {
  if (kind === 'spoiler') return el.dataset.composerSpoiler === 'true';
  if (kind === 'bold') return el.tagName === 'STRONG' || el.tagName === 'B';
  if (kind === 'italic') return el.tagName === 'EM' || el.tagName === 'I';
  if (kind === 'strike') return el.tagName === 'S' || el.tagName === 'DEL' || el.tagName === 'STRIKE';
  return el.tagName === 'CODE';
}

function stripFormatTagsFromFragment(
  frag: DocumentFragment,
  onlyKind?: Exclude<ComposerFormatKind, 'clear'>,
): void {
  const els = Array.from(frag.querySelectorAll('strong, b, em, i, s, del, strike, code, [data-composer-spoiler]'));
  for (const node of els) {
    const el = node as HTMLElement;
    if (onlyKind && !isMatchingFormatElement(el, onlyKind)) continue;
    const parent = el.parentNode;
    if (!parent) continue;
    while (el.firstChild) {
      parent.insertBefore(el.firstChild, el);
    }
    parent.removeChild(el);
  }
}

export const RichComposerInput = React.memo(
  React.forwardRef<RichComposerHandle, RichComposerInputProps>(function RichComposerInput(
    {
      value,
      placeholder,
      enterToSend,
      onChange,
      onSubmit,
      onCancelKey,
      onPasteFile,
      onFocus,
    },
    ref,
  ) {
    const { t } = useI18n();
    const editorRef = useRef<HTMLDivElement | null>(null);
    const contextMenuRef = useRef<HTMLDivElement | null>(null);
    const isComposingRef = useRef(false);
    const lastSerializedRef = useRef<string>('');
    const savedRangeRef = useRef<Range | null>(null);
    const [domHasContent, setDomHasContent] = useState<boolean>(() => Boolean(value));
    const ceVersion = useCustomEmojiVersion();

    const checkElHasContent = useCallback((el: HTMLElement | null): boolean => {
      if (!el) return false;
      const rawText = (el.textContent || '').replace(/\u200B/g, '');
      if (rawText.length > 0) return true;
      if (el.querySelector('img') !== null) return true;
      if (el.querySelectorAll('br').length > 1) return true;
      return false;
    }, []);

    const saveCurrentSelection = useCallback(() => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) {
        savedRangeRef.current = r.cloneRange();
      }
    }, []);

    const [contextMenu, setContextMenu] = useState<{
      x: number;
      y: number;
      hasSelection: boolean;
      inFormattedNode: boolean;
    } | null>(null);

    const syncFromDom = useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      const rawText = (el.textContent || '').replace(/\u200B/g, '');
      const hasImages = el.querySelector('img') !== null;
      const brCount = el.querySelectorAll('br').length;
      const hasContent = Boolean(rawText || hasImages || brCount > 1);
      setDomHasContent(hasContent);
      if (!hasContent) {
        if (!isComposingRef.current && el.innerHTML !== '') {
          el.innerHTML = '';
        }
        lastSerializedRef.current = '';
        onChange('');
        return;
      }
      let md = serializeNodesToMarkdown(el.childNodes);
      if (md.length > MAX_MESSAGE_LENGTH) {
        md = md.slice(0, MAX_MESSAGE_LENGTH);
      }
      lastSerializedRef.current = md;
      onChange(md);
    }, [onChange]);

    const convertTextEmojisInEditor = useCallback(() => {
      const root = editorRef.current;
      if (!root) return;

      const sel = window.getSelection();
      const activeRange =
        sel && sel.rangeCount > 0 && root.contains(sel.anchorNode) ? sel.getRangeAt(0) : null;
      const caretNode = activeRange?.endContainer || null;
      const caretOffset = activeRange?.endOffset || 0;

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const textNodes: Text[] = [];
      let current = walker.nextNode();
      while (current) {
        const txt = current as Text;
        if (txt.nodeValue && COMBINED_EMOJI_REGEX.test(txt.nodeValue)) {
          textNodes.push(txt);
        }
        current = walker.nextNode();
      }

      if (textNodes.length === 0) return;

      let restoredCaretNode: Node | null = null;
      let restoredCaretOffset = 0;

      for (const txtNode of textNodes) {
        const raw = txtNode.nodeValue || '';
        const parts = raw.split(COMBINED_EMOJI_REGEX_GLOBAL);
        if (parts.length <= 1) continue;

        const isCaretHere = caretNode === txtNode;
        let consumed = 0;
        const frag = document.createDocumentFragment();
        let lastCreatedNode: Node | null = null;

        for (let i = 0; i < parts.length; i += 1) {
          const part = parts[i];
          if (!part) continue;

          const startPos = consumed;
          const endPos = consumed + part.length;
          consumed = endPos;

          if (i % 2 === 1) {
            const img = createAnyEmojiNode(part);
            frag.appendChild(img);
            lastCreatedNode = img;
            if (isCaretHere && caretOffset >= startPos && caretOffset <= endPos) {
              const afterEmpty = document.createTextNode('');
              frag.appendChild(afterEmpty);
              restoredCaretNode = afterEmpty;
              restoredCaretOffset = 0;
            }
          } else {
            const tNode = document.createTextNode(part);
            frag.appendChild(tNode);
            lastCreatedNode = tNode;
            if (isCaretHere && caretOffset >= startPos && caretOffset <= endPos) {
              restoredCaretNode = tNode;
              restoredCaretOffset = Math.max(0, Math.min(part.length, caretOffset - startPos));
            }
          }
        }

        const parent = txtNode.parentNode;
        if (parent) {
          parent.replaceChild(frag, txtNode);
          if (isCaretHere && !restoredCaretNode && lastCreatedNode) {
            restoredCaretNode = lastCreatedNode;
          }
        }
      }

      if (sel && restoredCaretNode) {
        try {
          const nextRange = document.createRange();
          if (restoredCaretNode.nodeType === Node.TEXT_NODE) {
            nextRange.setStart(restoredCaretNode, restoredCaretOffset);
          } else {
            nextRange.setStartAfter(restoredCaretNode);
          }
          nextRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nextRange);
        } catch {
          // ignore invalid range
        }
      }
    }, []);

    // Keep DOM synced when `value` changes externally (e.g. chat switch, edit message, clear after send)
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      if (value === lastSerializedRef.current) {
        if (!value) setDomHasContent(checkElHasContent(el));
        return;
      }

      lastSerializedRef.current = value;
      el.innerHTML = markdownToEditorHtml(value);
      setDomHasContent(Boolean(value));
    }, [value, checkElHasContent]);

    // Upgrade any custom emoji token placeholders once Firestore customEmojis sync finishes
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      const placeholders = el.querySelectorAll('span[data-ce-token]');
      placeholders.forEach((span) => {
        const token = (span as HTMLElement).dataset.ceToken;
        const ceId = token ? parseCustomEmojiIdFromToken(token) : null;
        if (!ceId) return;
        const item = getCustomEmojiById(ceId);
        const safeSrc = sanitizeRenderImageSrc(item?.imageUrl);
        if (!safeSrc) return;
        const img = createCustomEmojiNode(ceId);
        span.parentNode?.replaceChild(img, span);
      });
    }, [ceVersion]);

    // Delegated capture listener for fallback Apple emoji PNG URLs inside contentEditable
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      const handleImgError = (event: Event) => {
        const target = event.target as HTMLElement | null;
        if (!target || target.tagName !== 'IMG') return;
        const img = target as HTMLImageElement;
        const emoji = img.dataset.emoji;
        if (!emoji) return;
        if (!img.dataset.triedFallback) {
          const fallback = getAppleEmojiFallbackUrl(emoji);
          if (fallback && fallback !== img.src) {
            img.dataset.triedFallback = '1';
            img.src = fallback;
            return;
          }
        }
        // Final fallback to native emoji text if both CDN URLs fail
        const txt = document.createTextNode(emoji);
        img.parentNode?.replaceChild(txt, img);
      };
      el.addEventListener('error', handleImgError, true);
      return () => el.removeEventListener('error', handleImgError, true);
    }, []);

    useEffect(() => {
      if (!contextMenu) return;
      const close = () => setContextMenu(null);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') close();
      };
      const onDown = (e: PointerEvent) => {
        if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
          close();
        }
      };
      window.addEventListener('keydown', onKey);
      document.addEventListener('pointerdown', onDown);
      return () => {
        window.removeEventListener('keydown', onKey);
        document.removeEventListener('pointerdown', onDown);
      };
    }, [contextMenu]);

    const placeCaretAtEnd = (el: HTMLElement) => {
      const sel = window.getSelection();
      if (!sel) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    };

    const insertTokenNode = useCallback(
      (nodeToInsert: HTMLElement, options?: { focus?: boolean }) => {
        const el = editorRef.current;
        if (!el) return;
        const shouldFocus = options?.focus !== false;
        if (shouldFocus) {
          el.focus({ preventScroll: true });
        }
        const sel = window.getSelection();
        let range: Range;
        if (shouldFocus && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
          range = sel.getRangeAt(0);
        } else if (
          savedRangeRef.current &&
          el.contains(savedRangeRef.current.commonAncestorContainer)
        ) {
          range = savedRangeRef.current.cloneRange();
        } else {
          range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
        }

        range.deleteContents();
        range.insertNode(nodeToInsert);

        const nextRange = document.createRange();
        nextRange.setStartAfter(nodeToInsert);
        nextRange.collapse(true);
        if (shouldFocus) {
          sel?.removeAllRanges();
          sel?.addRange(nextRange);
        }
        savedRangeRef.current = nextRange.cloneRange();

        syncFromDom();
      },
      [syncFromDom],
    );

    const insertEmoji = useCallback(
      (emoji: string, options?: { focus?: boolean }) => {
        insertTokenNode(createAppleEmojiImgNode(emoji), options);
      },
      [insertTokenNode],
    );

    const insertCustomEmoji = useCallback(
      (emojiId: string, options?: { focus?: boolean }) => {
        insertTokenNode(createCustomEmojiNode(emojiId), options);
      },
      [insertTokenNode],
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: (options?: { preventScroll?: boolean }) => {
          const el = editorRef.current;
          if (!el) return;
          el.focus({ preventScroll: options?.preventScroll ?? true });
          placeCaretAtEnd(el);
        },
        blur: () => {
          const el = editorRef.current;
          if (!el) return;
          saveCurrentSelection();
          el.blur();
        },
        insertEmoji,
        insertCustomEmoji,
        setMarkdown: (md: string) => {
          const el = editorRef.current;
          if (!el) return;
          lastSerializedRef.current = md;
          el.innerHTML = markdownToEditorHtml(md);
          el.focus({ preventScroll: true });
          placeCaretAtEnd(el);
          onChange(md);
        },
      }),
      [insertEmoji, insertCustomEmoji, onChange, saveCurrentSelection],
    );

    const applyFormat = useCallback(
      (kind: ComposerFormatKind, explicitRange?: Range | null) => {
        const el = editorRef.current;
        if (!el) return;
        el.focus();

        const sel = window.getSelection();
        const range = explicitRange || savedRangeRef.current || (sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null);
        if (!range || !el.contains(range.commonAncestorContainer)) return;

        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }

        if (kind === 'clear') {
          if (range.collapsed) {
            const fmtAncestor = getClosestFormatAncestor(range.startContainer, el);
            if (fmtAncestor && fmtAncestor.parentNode) {
              const parent = fmtAncestor.parentNode;
              const firstChild = fmtAncestor.firstChild;
              while (fmtAncestor.firstChild) {
                parent.insertBefore(fmtAncestor.firstChild, fmtAncestor);
              }
              parent.removeChild(fmtAncestor);
              if (firstChild && sel) {
                const nextR = document.createRange();
                nextR.setStartBefore(firstChild);
                nextR.collapse(true);
                sel.removeAllRanges();
                sel.addRange(nextR);
              }
              syncFromDom();
            }
            return;
          }

          const fmtAncestor = getClosestFormatAncestor(range.commonAncestorContainer, el);
          const frag = range.extractContents();
          stripFormatTagsFromFragment(frag);
          if (fmtAncestor && fmtAncestor.childNodes.length === 0 && fmtAncestor.parentNode) {
            fmtAncestor.parentNode.replaceChild(frag, fmtAncestor);
          } else {
            range.insertNode(frag);
          }
          range.collapse(false);
          sel?.removeAllRanges();
          sel?.addRange(range);
          syncFromDom();
          return;
        }

        if (range.collapsed) return;

        // Check if entire selection lives inside a matching tag (e.g. toggling bold off)
        let cur: Node | null = range.commonAncestorContainer;
        let matchingAncestor: HTMLElement | null = null;
        while (cur && cur !== el) {
          if (cur.nodeType === Node.ELEMENT_NODE && isMatchingFormatElement(cur as HTMLElement, kind)) {
            matchingAncestor = cur as HTMLElement;
            break;
          }
          cur = cur.parentNode;
        }

        if (matchingAncestor && matchingAncestor.parentNode) {
          const parent = matchingAncestor.parentNode;
          const markerSpan = document.createDocumentFragment();
          while (matchingAncestor.firstChild) {
            markerSpan.appendChild(matchingAncestor.firstChild);
          }
          const lastMoved = markerSpan.lastChild;
          parent.replaceChild(markerSpan, matchingAncestor);
          if (lastMoved && sel) {
            const nextR = document.createRange();
            nextR.setStartAfter(lastMoved);
            nextR.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextR);
          }
          syncFromDom();
          return;
        }

        const frag = range.extractContents();
        stripFormatTagsFromFragment(frag, kind);
        const wrapper = createFormatElement(kind);
        wrapper.appendChild(frag);
        range.insertNode(wrapper);

        const nextR = document.createRange();
        nextR.selectNodeContents(wrapper);
        sel?.removeAllRanges();
        sel?.addRange(nextR);
        syncFromDom();
      },
      [syncFromDom],
    );

    const handleInput = () => {
      if (!isComposingRef.current) {
        convertTextEmojisInEditor();
      }
      syncFromDom();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey) {
        const keyLower = e.key.toLowerCase();
        if (keyLower === 'b' && !e.shiftKey) {
          e.preventDefault();
          applyFormat('bold');
          return;
        }
        if (keyLower === 'i' && !e.shiftKey) {
          e.preventDefault();
          applyFormat('italic');
          return;
        }
        if (keyLower === 'x' && e.shiftKey) {
          e.preventDefault();
          applyFormat('strike');
          return;
        }
        if (keyLower === 'm' && e.shiftKey) {
          e.preventDefault();
          applyFormat('code');
          return;
        }
        if (keyLower === 'p' && e.shiftKey) {
          e.preventDefault();
          applyFormat('spoiler');
          return;
        }
      }

      if (e.key === 'Enter') {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          onSubmit();
          return;
        }
        if (enterToSend && !e.shiftKey) {
          e.preventDefault();
          onSubmit();
          return;
        }
        // New line inside contentEditable without wrapping messy divs
        e.preventDefault();
        const inserted =
          typeof document.execCommand === 'function' && document.execCommand('insertLineBreak');
        if (!inserted) {
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            const br = document.createElement('br');
            range.insertNode(br);
            const nextRange = document.createRange();
            nextRange.setStartAfter(br);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
        }
        syncFromDom();
        return;
      }

      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        onCancelKey();
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              onPasteFile(file);
              return;
            }
          }
        }
      }

      const plain = e.clipboardData?.getData('text/plain');
      if (typeof plain === 'string') {
        e.preventDefault();
        const el = editorRef.current;
        if (!el) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        range.deleteContents();

        const frag = document.createDocumentFragment();
        const lines = plain.split(/\r?\n/);
        let lastNode: Node | null = null;
        lines.forEach((line, lineIdx) => {
          if (lineIdx > 0) {
            const br = document.createElement('br');
            frag.appendChild(br);
            lastNode = br;
          }
          const parts = line.split(COMBINED_EMOJI_REGEX_GLOBAL);
          parts.forEach((part, partIdx) => {
            if (!part) return;
            if (partIdx % 2 === 1) {
              const img = createAnyEmojiNode(part);
              frag.appendChild(img);
              lastNode = img;
            } else {
              const t = document.createTextNode(part);
              frag.appendChild(t);
              lastNode = t;
            }
          });
        });

        range.insertNode(frag);
        if (lastNode) {
          const nextR = document.createRange();
          nextR.setStartAfter(lastNode);
          nextR.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nextR);
        }
        syncFromDom();
      }
    };

    const handleCopyOrCut = (e: React.ClipboardEvent<HTMLDivElement>, isCut: boolean) => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return;

      e.preventDefault();
      const frag = isCut ? range.extractContents() : range.cloneContents();
      const plain = serializeNodesToPlainText(frag.childNodes);
      e.clipboardData.setData('text/plain', plain);
      if (isCut) {
        syncFromDom();
      }
    };

    const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
      const el = editorRef.current;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();

      const sel = window.getSelection();
      let range: Range | null = null;
      if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
        range = sel.getRangeAt(0).cloneRange();
      }
      savedRangeRef.current = range;
      const hasSelection = Boolean(range && !range.collapsed);
      const inFormattedNode = Boolean(
        range && getClosestFormatAncestor(range.startContainer, el),
      );

      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        hasSelection,
        inFormattedNode,
      });
    };

    const handleMenuCopyOrCut = async (isCut: boolean) => {
      const el = editorRef.current;
      const range = savedRangeRef.current;
      setContextMenu(null);
      if (!el || !range || range.collapsed) return;
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      const frag = isCut ? range.extractContents() : range.cloneContents();
      const plain = serializeNodesToPlainText(frag.childNodes);
      try {
        await navigator.clipboard.writeText(plain);
      } catch {
        // ignore clipboard denial
      }
      if (isCut) {
        syncFromDom();
      }
    };

    const handleMenuPaste = async () => {
      const el = editorRef.current;
      const saved = savedRangeRef.current;
      setContextMenu(null);
      if (!el) return;
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        el.focus();
        const sel = window.getSelection();
        const range =
          saved && el.contains(saved.commonAncestorContainer)
            ? saved
            : document.createRange();
        if (!saved || !el.contains(saved.commonAncestorContainer)) {
          range.selectNodeContents(el);
          range.collapse(false);
        }
        range.deleteContents();
        const frag = document.createDocumentFragment();
        const parts = text.split(COMBINED_EMOJI_REGEX_GLOBAL);
        let lastNode: Node | null = null;
        parts.forEach((part, idx) => {
          if (!part) return;
          if (idx % 2 === 1) {
            const img = createAnyEmojiNode(part);
            frag.appendChild(img);
            lastNode = img;
          } else {
            const t = document.createTextNode(part);
            frag.appendChild(t);
            lastNode = t;
          }
        });
        range.insertNode(frag);
        if (lastNode && sel) {
          const nextR = document.createRange();
          nextR.setStartAfter(lastNode);
          nextR.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nextR);
        }
        syncFromDom();
      } catch {
        // Clipboard permission denied
      }
    };

    const formatMenuItems: {
      kind: ComposerFormatKind;
      label: string;
      shortcut?: string;
      icon: React.ReactNode;
    }[] = [
      { kind: 'bold', label: t('Жирный'), shortcut: 'Ctrl+B', icon: <Bold className="w-3.5 h-3.5" /> },
      { kind: 'italic', label: t('Курсив'), shortcut: 'Ctrl+I', icon: <Italic className="w-3.5 h-3.5" /> },
      { kind: 'strike', label: t('Зачёркнутый'), icon: <Strikethrough className="w-3.5 h-3.5" /> },
      { kind: 'code', label: t('Моноширинный'), icon: <Code2 className="w-3.5 h-3.5" /> },
      { kind: 'spoiler', label: t('Спойлер (скрытый)'), icon: <EyeOff className="w-3.5 h-3.5" /> },
    ];

    const isEmpty = !value && !domHasContent;

    return (
      <div className="relative flex-1 min-w-0">
        {isEmpty && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-2.5 text-base md:text-sm leading-relaxed text-neutral-400 select-none truncate right-3.5"
          >
            {placeholder}
          </span>
        )}

        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={t('Текст сообщения')}
          enterKeyHint={enterToSend ? 'send' : 'enter'}
          autoCorrect="on"
          spellCheck
          onFocus={() => {
            onFocus?.();
            saveCurrentSelection();
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
              window.setTimeout(() => window.scrollTo(0, 0), 60);
              window.setTimeout(() => window.scrollTo(0, 0), 260);
            }
          }}
          onPointerDown={() => {
            onFocus?.();
          }}
          onBeforeInput={() => {
            if (!domHasContent && editorRef.current) {
              setDomHasContent(true);
            }
          }}
          onInput={() => {
            handleInput();
            saveCurrentSelection();
          }}
          onKeyUp={saveCurrentSelection}
          onMouseUp={saveCurrentSelection}
          onBlur={saveCurrentSelection}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionUpdate={() => {
            setDomHasContent(checkElHasContent(editorRef.current));
            syncFromDom();
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            convertTextEmojisInEditor();
            syncFromDom();
            saveCurrentSelection();
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onCopy={(e) => handleCopyOrCut(e, false)}
          onCut={(e) => handleCopyOrCut(e, true)}
          onContextMenu={handleContextMenu}
          className="w-full min-h-[42px] md:min-h-[40px] max-h-[140px] overflow-y-auto px-3.5 py-2.5 text-base md:text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#141417] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400 transition-colors leading-relaxed whitespace-pre-wrap break-words"
        />

        {contextMenu && (
          <div
            ref={contextMenuRef}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              position: 'fixed',
              left: `${Math.min(
                Math.max(8, contextMenu.x),
                Math.max(8, (typeof window !== 'undefined' ? window.innerWidth : 400) - 248),
              )}px`,
              top: `${Math.min(
                Math.max(8, contextMenu.y - 260),
                Math.max(8, (typeof window !== 'undefined' ? window.innerHeight : 600) - 340),
              )}px`,
            }}
            className="z-50 w-60 rounded-2xl bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-1.5 text-xs space-y-0.5"
          >
            <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-neutral-400">
              {contextMenu.hasSelection
                ? t('Форматирование')
                : t('Выделите текст для формата')}
            </div>

            {formatMenuItems.map((item) => (
              <button
                key={item.kind}
                type="button"
                disabled={!contextMenu.hasSelection}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  applyFormat(item.kind);
                  setContextMenu(null);
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="text-neutral-500 shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.shortcut && (
                  <span className="text-[10px] text-neutral-400 font-mono shrink-0">
                    {item.shortcut}
                  </span>
                )}
              </button>
            ))}

            {(contextMenu.hasSelection || contextMenu.inFormattedNode) && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  applyFormat('clear');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span>{t('Обычный текст')}</span>
              </button>
            )}

            <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />

            {contextMenu.hasSelection && (
              <>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleMenuCopyOrCut(true)}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span>{t('Вырезать')}</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void handleMenuCopyOrCut(false)}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span>{t('Копировать')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void handleMenuPaste()}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Clipboard className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <span>{t('Вставить')}</span>
            </button>
          </div>
        )}
      </div>
    );
  }),
);
