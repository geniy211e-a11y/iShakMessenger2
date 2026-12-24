import React, { useEffect, useState } from 'react';
import {
  EMOJI_SEQUENCE_REGEX,
  getAppleEmojiFallbackUrl,
  getAppleEmojiUrl,
} from '../utils/appleEmoji';
import {
  formatCustomEmojiDisplayName,
  makeCustomEmojiToken,
  openCustomEmojiInspector,
  parseCustomEmojiIdFromToken,
  useCustomEmoji,
} from '../utils/customEmojiRegistry';
import { sanitizeRenderImageSrc } from '../utils/media';

interface AppleEmojiProps {
  emoji: string;
  size?: number;
  className?: string;
}

export const AppleEmoji = React.memo(function AppleEmoji({
  emoji,
  size = 18,
  className = '',
}: AppleEmojiProps) {
  const primaryUrl = getAppleEmojiUrl(emoji);
  const fallbackUrl = getAppleEmojiFallbackUrl(emoji);
  const [stage, setStage] = useState<'primary' | 'fallback' | 'native'>('primary');

  useEffect(() => {
    setStage('primary');
  }, [emoji]);

  if (stage === 'native') {
    return (
      <span
        data-emoji={emoji}
        className={`inline-block align-[-0.1em] leading-none ${className}`}
        style={{ fontSize: `${size}px`, WebkitTextFillColor: 'initial' }}
      >
        {emoji}
      </span>
    );
  }

  const src = stage === 'primary' ? primaryUrl : fallbackUrl || primaryUrl;

  return (
    <img
      src={src}
      alt={emoji}
      data-emoji={emoji}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => {
        if (stage === 'primary' && fallbackUrl && fallbackUrl !== primaryUrl) {
          setStage('fallback');
        } else {
          setStage('native');
        }
      }}
      className={`inline-block align-[-0.22em] object-contain shrink-0 ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
});

export const CustomInlineEmoji = React.memo(function CustomInlineEmoji({
  emojiId,
  size = 20,
  className = '',
  interactive = true,
}: {
  emojiId: string;
  size?: number;
  className?: string;
  interactive?: boolean;
}) {
  const item = useCustomEmoji(emojiId);
  const safeSrc = sanitizeRenderImageSrc(item?.imageUrl);
  const token = makeCustomEmojiToken(emojiId);
  const visualSize = size <= 24 ? size + 4 : size;

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!interactive) return;
    if ((e.currentTarget as HTMLElement).closest('[contenteditable="true"]')) return;
    e.stopPropagation();
    openCustomEmojiInspector(emojiId);
  };

  if (!safeSrc) {
    return (
      <span
        data-ce-token={token}
        onClick={interactive ? handleClick : undefined}
        className={`inline-block px-1 py-0.5 rounded bg-black/10 dark:bg-white/15 font-mono text-[0.78em] align-middle text-zinc-700 dark:text-zinc-200 ${
          interactive ? 'cursor-pointer hover:opacity-80' : 'pointer-events-none'
        } ${className}`}
        style={{ WebkitTextFillColor: 'initial' }}
      >
        :{emojiId.slice(0, 8)}:
      </span>
    );
  }

  const displayTitle = item ? formatCustomEmojiDisplayName(item) : undefined;

  return (
    <img
      src={safeSrc}
      alt={token}
      title={interactive ? displayTitle : undefined}
      data-ce-token={token}
      width={visualSize}
      height={visualSize}
      loading="lazy"
      decoding="async"
      draggable={false}
      onClick={interactive ? handleClick : undefined}
      className={`inline-block align-[-0.24em] object-contain shrink-0 ${
        interactive
          ? 'cursor-pointer transition-transform hover:scale-105'
          : 'pointer-events-none'
      } ${visualSize >= 32 ? 'rounded-[8px]' : 'rounded-[5px]'} ${className}`}
      style={{ width: `${visualSize}px`, height: `${visualSize}px` }}
    />
  );
});

const COMBINED_EMOJI_REGEX_GLOBAL = new RegExp(
  `\\[\\[ce:[a-zA-Z0-9_-]{1,64}\\]\\]|${EMOJI_SEQUENCE_REGEX.source}`,
  'gu',
);

export function renderTextWithAppleEmojis(
  text: string,
  size = 18,
  interactive = true,
): React.ReactNode {
  if (!text) return text;
  COMBINED_EMOJI_REGEX_GLOBAL.lastIndex = 0;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let keyIdx = 0;

  for (const match of text.matchAll(COMBINED_EMOJI_REGEX_GLOBAL)) {
    const idx = match.index ?? 0;
    const token = match[0];
    if (idx > lastIndex) {
      nodes.push(<React.Fragment key={keyIdx++}>{text.slice(lastIndex, idx)}</React.Fragment>);
    }
    const ceId = parseCustomEmojiIdFromToken(token);
    if (ceId) {
      nodes.push(
        <CustomInlineEmoji
          key={keyIdx++}
          emojiId={ceId}
          size={size}
          className="mx-[0.5px]"
          interactive={interactive}
        />,
      );
    } else {
      nodes.push(<AppleEmoji key={keyIdx++} emoji={token} size={size} className="mx-[0.5px]" />);
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) {
    nodes.push(<React.Fragment key={keyIdx++}>{text.slice(lastIndex)}</React.Fragment>);
  }
  return nodes;
}

export function serializeDomNodeToCopyText(root: Node): string {
  if (root.nodeType === Node.TEXT_NODE) {
    return (root.nodeValue || '').replace(/\u200B/g, '');
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
    return '';
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as HTMLElement;
    if (el.dataset.copyIgnore === 'true') return '';
    if (el.tagName === 'IMG') {
      return el.dataset.ceToken || el.dataset.emoji || el.getAttribute('alt') || '';
    }
    if (el.tagName === 'BR') {
      return '\n';
    }
  }

  const children = Array.from(root.childNodes);
  let out = '';
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const chunk = serializeDomNodeToCopyText(child);
    if (!chunk) continue;
    if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = (child as HTMLElement).tagName;
      if ((tag === 'DIV' || tag === 'P') && out.length > 0 && !out.endsWith('\n')) {
        out += '\n';
      }
    }
    out += chunk;
  }
  return out;
}
