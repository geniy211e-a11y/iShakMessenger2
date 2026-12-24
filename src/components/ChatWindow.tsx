import {
  ArrowDown,
  ArrowLeft,
  BarChart2,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  FileText,
  Forward,
  Keyboard,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  CallKind,
  Chat,
  ChatType,
  CustomEmoji,
  CustomSticker,
  CustomStickerPack,
  EmojiPack,
  LEGACY_REACTION_KEY_MAP,
  MAX_MESSAGE_LENGTH,
  MAX_UPLOAD_BYTES,
  Message,
  PERMANENT_MUTE_TS,
  PollData,
  PublicUser,
  REACTION_OPTIONS,
  ReactionKey,
  TELEGRAM_REACTION_EMOJIS,
  canUserDeleteOthersMessages,
  canUserPinMessages,
  getEffectiveMemberPermissions,
  getUserMuteExpiry,
  isGroupAdmin,
  makeCustomReactionKey,
  parseCustomReactionId,
} from '../types';
import {
  formatDateDivider,
  formatMessageTime,
  formatUserPresence,
  getDateKey,
  getMillis,
  maskDeletedUser,
} from '../utils/format';
import { tr, trCount, useI18n } from '../i18n';
import { formatCustomEmojiDisplayName } from '../utils/customEmojiRegistry';
import { loadMediaObjectUrl } from '../services/messengerService';
import {
  formatDuration,
  formatFileSize,
  prepareImageForChat,
  sanitizeExternalHttpUrl,
  sanitizeFileName,
} from '../utils/media';
import {
  FileAttachment,
  ImageAttachment,
  ImageLightbox,
  LightboxItem,
  VoiceMessagePlayer,
} from './MediaWidgets';
import { AppleEmoji, renderTextWithAppleEmojis, serializeDomNodeToCopyText } from './AppleEmoji';
import { countOnlyEmojis } from '../utils/appleEmoji';
import { AssetActionMenu, AssetActionMenuState } from './AssetActionSheet';
import { EmojiStickerPanel } from './EmojiStickerPanel';
import { StickerArt } from './StickerArt';
import { RichComposerHandle, RichComposerInput } from './RichComposerInput';
import { UserAvatar } from './UserAvatar';
import { UserNameWithBadge } from './UserIdentity';

const EMOJI_PANEL_PINNED_KEY = 'ishak_emoji_panel_pinned_v1';

function readPinnedEmojiPanel(): boolean {
  try {
    return localStorage.getItem(EMOJI_PANEL_PINNED_KEY) === '1';
  } catch {
    return false;
  }
}

function writePinnedEmojiPanel(pinned: boolean): void {
  try {
    localStorage.setItem(EMOJI_PANEL_PINNED_KEY, pinned ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

interface NormalizedReactionEntry {
  key: string;
  voters: string[];
  customEmojiId: string | null;
}

function getNormalizedReactions(
  reactions: Message['reactions'] | undefined,
): NormalizedReactionEntry[] {
  if (!reactions || typeof reactions !== 'object') return [];
  const merged = new Map<string, Set<string>>();
  for (const [rawKey, rawVoters] of Object.entries(reactions)) {
    if (!Array.isArray(rawVoters) || rawVoters.length === 0) continue;
    const canonicalKey = LEGACY_REACTION_KEY_MAP[rawKey] || rawKey;
    let bucket = merged.get(canonicalKey);
    if (!bucket) {
      bucket = new Set<string>();
      merged.set(canonicalKey, bucket);
    }
    for (const uid of rawVoters) {
      if (typeof uid === 'string' && uid) bucket.add(uid);
    }
  }
  const result: NormalizedReactionEntry[] = [];
  merged.forEach((set, key) => {
    if (set.size > 0) {
      result.push({
        key,
        voters: Array.from(set),
        customEmojiId: parseCustomReactionId(key),
      });
    }
  });
  return result;
}

function hasUserVotedReaction(
  reactions: Message['reactions'] | undefined,
  canonicalKey: string,
  userId: string,
): boolean {
  if (!reactions) return false;
  if (Array.isArray(reactions[canonicalKey]) && reactions[canonicalKey]!.includes(userId)) {
    return true;
  }
  for (const [legacyKey, mapped] of Object.entries(LEGACY_REACTION_KEY_MAP)) {
    if (mapped === canonicalKey && Array.isArray(reactions[legacyKey]) && reactions[legacyKey]!.includes(userId)) {
      return true;
    }
  }
  return false;
}

const ReactionEmojiGlyph = React.memo(function ReactionEmojiGlyph({
  reactionKey,
  customEmojiMap,
  size = 16,
}: {
  reactionKey: string;
  customEmojiMap: Map<string, CustomEmoji>;
  size?: number;
}) {
  const customId = parseCustomReactionId(reactionKey);
  if (customId) {
    const ce = customEmojiMap.get(customId);
    if (!ce) return null;
    return (
      <img
        src={ce.imageUrl}
        alt={formatCustomEmojiDisplayName(ce)}
        draggable={false}
        style={{ width: size, height: size }}
        className="object-contain rounded-[4px] pointer-events-none select-none shrink-0"
      />
    );
  }
  return <AppleEmoji emoji={reactionKey} size={size} />;
});

function safeStopRecorder(recorder: MediaRecorder | null): void {
  if (!recorder) return;
  try {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  } catch {
    // ignore InvalidStateError if recorder already stopped
  }
}

interface PendingAttachment {
  kind: 'image' | 'file';
  blob: Blob;
  fileName: string;
  mimeType: string;
  thumbDataUrl?: string;
  previewUrl?: string;
}

interface ChatWindowProps {
  chat: Chat | null;
  messages: Message[];
  loadingMessages: boolean;
  currentUser: PublicUser;
  userDirectory: Record<string, PublicUser>;
  onBackMobile: () => void;
  onOpenChatInfo: () => void;
  onSendMessage: (text: string, replyTo?: Message | null) => Promise<void>;
  onSendAttachment: (
    params: {
      kind: 'image' | 'voice' | 'file';
      blob: Blob;
      fileName: string;
      mimeType: string;
      caption?: string;
      durationSec?: number;
      waveform?: number[];
      thumbDataUrl?: string;
    },
    replyTo?: Message | null,
  ) => Promise<void>;
  onSendSticker: (
    stickerId: string,
    stickerLabel: string,
    replyTo?: Message | null,
    thumbDataUrl?: string,
  ) => Promise<void>;
  onEditMessage: (messageId: string, text: string, isLatest: boolean) => Promise<void>;
  onDeleteMessage: (
    messageId: string,
    isLatest: boolean,
    fallbackPrev: Message | null,
    isPinned: boolean,
    attachmentId?: string,
    attachmentType?: Message['attachmentType'],
  ) => Promise<void>;
  onHideMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (message: Message, key: ReactionKey) => Promise<void>;
  onPinMessage: (messageId: string, text: string) => Promise<void>;
  onUnpinMessage: () => Promise<void>;
  onForwardMessage: (msg: Message) => void;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
  onOpenCreatePoll: () => void;
  onTypingChange: (chatId: string, active: boolean) => void;
  onStartCall?: (kind: CallKind, peer: PublicUser) => void;
  callBusy?: boolean;
  enterToSend?: boolean;
  customEmojis: CustomEmoji[];
  emojiPacks: EmojiPack[];
  savedEmojiPackIds: string[];
  savedEmojiIds?: string[];
  stickerPacks: CustomStickerPack[];
  customStickers: CustomSticker[];
  savedStickerPackIds: string[];
  onOpenCustomEmojiCreator: (packId?: string) => void;
  onOpenPackManager: (tab: 'emoji' | 'sticker', focusedPackId?: string) => void;
  onDeleteCustomEmoji: (emoji: CustomEmoji) => Promise<void>;
  onToggleSavedEmoji?: (emojiId: string, save: boolean) => Promise<void>;
  onToggleSavedEmojiPack?: (packId: string, save: boolean) => Promise<void>;
  onDeleteCustomSticker?: (sticker: CustomSticker, packCount: number) => Promise<void>;
  onToggleSavedStickerPack?: (packId: string, save: boolean) => Promise<void>;
}

const CHAT_SCROLL_STORAGE_KEY = 'ishak_chat_scroll_v1';

interface SavedChatScroll {
  atBottom: boolean;
  scrollTop: number;
  anchorMsgId?: string;
  anchorOffset?: number;
}

function readScrollStore(): Record<string, SavedChatScroll> {
  try {
    const raw = localStorage.getItem(CHAT_SCROLL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SavedChatScroll>) : {};
  } catch {
    return {};
  }
}

function writeScrollStore(map: Record<string, SavedChatScroll>): void {
  try {
    const entries = Object.entries(map).slice(-40);
    localStorage.setItem(CHAT_SCROLL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore
  }
}

export function clearChatScrollPosition(chatId: string): void {
  const store = readScrollStore();
  if (chatId in store) {
    delete store[chatId];
    writeScrollStore(store);
  }
}

function formatMembersCount(count: number): string {
  return trCount('member', count);
}

const INLINE_TOKEN_REGEX =
  /(`[^`\n]+`|\|\|[^|\n]+\|\||\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;
const CODE_FENCE_REGEX = /(```(?:[a-zA-Z0-9_-]+)?\n?[\s\S]*?```)/g;

function SpoilerSpan({ text, isOut, emojiSize = 18 }: { text: string; isOut: boolean; emojiSize?: number }) {
  const [revealed, setRevealed] = useState(false);

  return (
    <span
      data-spoiler="true"
      role="button"
      tabIndex={0}
      title={tr(revealed ? 'Нажмите, чтобы скрыть' : 'Спойлер — нажмите, чтобы открыть')}
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          setRevealed((v) => !v);
        }
      }}
      className={`inline-block rounded-md px-1 transition-all duration-200 cursor-pointer select-none ${
        revealed
          ? isOut
            ? 'bg-white/15 dark:bg-black/15'
            : 'bg-neutral-200/70 dark:bg-neutral-800'
          : isOut
            ? 'bg-white/30 text-transparent blur-[4px] dark:bg-black/30'
            : 'bg-neutral-400/50 dark:bg-neutral-600/60 text-transparent blur-[4px]'
      }`}
    >
      {renderTextWithAppleEmojis(text, emojiSize)}
    </span>
  );
}

function CopyableCodeBlock({ code, isOut }: { code: string; isOut: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };

  return (
    <div
      className={`my-1.5 rounded-xl overflow-hidden border text-xs ${
        isOut
          ? 'bg-black/25 border-white/15 text-white dark:bg-black/15 dark:border-black/15 dark:text-neutral-950'
          : 'bg-neutral-900 border-neutral-800 text-neutral-100'
      }`}
    >
      <div className="flex items-center justify-between px-2.5 py-1 border-b border-white/10 text-[10px] opacity-75">
        <span className="font-mono uppercase tracking-wider">code</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:opacity-100 cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{t(copied ? 'Скопировано' : 'Копировать')}</span>
        </button>
      </div>
      <pre className="p-2.5 overflow-x-auto font-mono text-[12px] leading-snug whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineFormatting(text: string, isOut: boolean, emojiSize = 18): React.ReactNode {
  const parts = text.split(INLINE_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[0.88em] ${
            isOut
              ? 'bg-white/15 dark:bg-black/15'
              : 'bg-neutral-200/80 dark:bg-neutral-800'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
      return <SpoilerSpan key={idx} text={part.slice(2, -2)} isOut={isOut} emojiSize={emojiSize} />;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {renderTextWithAppleEmojis(part.slice(2, -2), emojiSize)}
        </strong>
      );
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return (
        <del key={idx} className="opacity-75">
          {renderTextWithAppleEmojis(part.slice(2, -2), emojiSize)}
        </del>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx}>
          {renderTextWithAppleEmojis(part.slice(1, -1), emojiSize)}
        </em>
      );
    }
    if (/^https?:\/\//.test(part)) {
      const safeHref = sanitizeExternalHttpUrl(part);
      if (safeHref) {
        return (
          <a
            key={idx}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 break-all hover:opacity-75"
          >
            {part}
          </a>
        );
      }
    }
    return <React.Fragment key={idx}>{renderTextWithAppleEmojis(part, emojiSize)}</React.Fragment>;
  });
}

function renderRichMessageText(text: string, isOut: boolean): React.ReactNode {
  const onlyEmojiCount = countOnlyEmojis(text);
  const emojiSize = onlyEmojiCount >= 1 && onlyEmojiCount <= 3 ? 40 : 22;
  const blocks = text.split(CODE_FENCE_REGEX);
  return blocks.map((block, idx) => {
    if (!block) return null;
    if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
      const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, '').trimEnd();
      return <CopyableCodeBlock key={idx} code={inner} isOut={isOut} />;
    }
    return <React.Fragment key={idx}>{renderInlineFormatting(block, isOut, emojiSize)}</React.Fragment>;
  });
}

/* -------------------- Interactive Poll Card -------------------- */

const PollCard = React.memo(function PollCard({
  messageId,
  poll,
  currentUserId,
  isOut,
  onVote,
}: {
  messageId: string;
  poll: PollData;
  currentUserId: string;
  isOut: boolean;
  onVote: (messageId: string, optionId: string) => Promise<void>;
}) {
  const { t, tp } = useI18n();
  const [votingOptId, setVotingOptId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState('');

  const uniqueVoters = useMemo(() => {
    const set = new Set<string>();
    for (const opt of poll.options) {
      for (const uid of opt.votes || []) set.add(uid);
    }
    return set.size;
  }, [poll.options]);

  const totalVotes = useMemo(
    () => poll.options.reduce((sum, opt) => sum + (opt.votes?.length || 0), 0),
    [poll.options],
  );

  const hasUserVotedAny = useMemo(
    () => poll.options.some((opt) => (opt.votes || []).includes(currentUserId)),
    [poll.options, currentUserId],
  );

  const handleVoteClick = async (e: React.MouseEvent, optionId: string) => {
    e.stopPropagation();
    if (votingOptId) return;
    setVotingOptId(optionId);
    setVoteError('');
    try {
      await onVote(messageId, optionId);
    } catch (err) {
      setVoteError(err instanceof Error ? err.message : t('Не удалось проголосовать'));
    } finally {
      setVotingOptId(null);
    }
  };

  return (
    <div className="w-[245px] sm:w-[290px] max-w-full space-y-2 py-0.5">
      <div>
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold opacity-65 mb-0.5">
          <BarChart2 className="w-3 h-3" />
          <span>{t(poll.multiple ? 'Опрос · несколько вариантов' : 'Опрос')}</span>
        </div>
        <div className="text-sm font-semibold leading-snug break-words">
          {renderTextWithAppleEmojis(poll.question, 16)}
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const votesCount = opt.votes?.length || 0;
          const votedByMe = (opt.votes || []).includes(currentUserId);
          const pct = poll.multiple
            ? uniqueVoters > 0
              ? Math.min(100, Math.round((votesCount / uniqueVoters) * 100))
              : 0
            : totalVotes > 0
              ? Math.round((votesCount / totalVotes) * 100)
              : 0;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(votingOptId)}
              onClick={(e) => void handleVoteClick(e, opt.id)}
              className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                isOut
                  ? votedByMe
                    ? 'border-white/50 dark:border-neutral-950/50 bg-white/15 dark:bg-black/10'
                    : 'border-white/20 dark:border-neutral-950/20 hover:bg-white/10 dark:hover:bg-black/10'
                  : votedByMe
                    ? 'border-neutral-900 dark:border-neutral-200 bg-neutral-200/60 dark:bg-neutral-800/80'
                    : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
              }`}
            >
              {(hasUserVotedAny || totalVotes > 0) && (
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    isOut
                      ? 'bg-white/20 dark:bg-black/15'
                      : 'bg-neutral-900/10 dark:bg-white/15'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}

              <div className="relative flex items-start justify-between gap-2">
                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                  {votedByMe ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-45" />
                  )}
                  <span className={`break-words leading-snug ${votedByMe ? 'font-semibold' : ''}`}>
                    {renderTextWithAppleEmojis(opt.text, 15)}
                  </span>
                </div>
                {(hasUserVotedAny || totalVotes > 0) && (
                  <span className="text-[11px] font-mono-tabular opacity-80 shrink-0 mt-0.5">
                    {votesCount > 0 ? `${votesCount} · ${pct}%` : `${pct}%`}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {voteError && (
        <div className="text-[11px] text-red-500 dark:text-red-400">
          {voteError}
        </div>
      )}

      <div className="text-[11px] opacity-70 font-mono-tabular">
        {uniqueVoters === 0
          ? t('Пока нет голосов')
          : tp('voter', uniqueVoters)}
      </div>
    </div>
  );
});

/* -------------------- Memoized Chat Header (Owns 30s Presence + Typing Timer) -------------------- */

interface ChatHeaderProps {
  chat: Chat;
  currentUserId: string;
  directPeer: PublicUser | null;
  userDirectory: Record<string, PublicUser>;
  onBackMobile: () => void;
  onOpenChatInfo: () => void;
  onStartCall?: (kind: CallKind, peer: PublicUser) => void;
  callBusy: boolean;
  showInChatSearch: boolean;
  onToggleSearch: () => void;
}

const ChatHeader = React.memo(function ChatHeader({
  chat,
  currentUserId,
  directPeer,
  userDirectory,
  onBackMobile,
  onOpenChatInfo,
  onStartCall,
  callBusy,
  showInChatSearch,
  onToggleSearch,
}: ChatHeaderProps) {
  const { t, tp } = useI18n();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [typingNowMs, setTypingNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (chat.type !== 'direct') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [chat.type, chat.id]);

  const hasRecentTyping = useMemo(() => {
    if (!chat.typingAt) return false;
    const cutoff = Date.now() - 6000;
    return Object.entries(chat.typingAt).some(
      ([uid, ts]) => uid !== currentUserId && typeof ts === 'number' && ts > cutoff,
    );
  }, [chat.typingAt, currentUserId]);

  useEffect(() => {
    if (!hasRecentTyping) return;
    setTypingNowMs(Date.now());
    const id = window.setInterval(() => setTypingNowMs(Date.now()), 1200);
    return () => window.clearInterval(id);
  }, [hasRecentTyping]);

  const activeTypingLabel = useMemo(() => {
    if (!chat.typingAt) return '';
    const typers = Object.entries(chat.typingAt)
      .filter(([uid, ts]) => uid !== currentUserId && typeof ts === 'number' && typingNowMs - ts < 5000)
      .map(([uid]) => userDirectory[uid]?.displayName || t('Кто-то'));
    if (typers.length === 0) return '';
    if (chat.type === 'direct') return t('печатает...');
    if (typers.length === 1) return t('{name} печатает...', { name: typers[0] });
    return t('{name} и ещё {count} печатают...', { name: typers[0], count: typers.length - 1 });
  }, [chat.typingAt, chat.type, currentUserId, typingNowMs, userDirectory, t]);

  const meta = useMemo(() => {
    if (chat.type === 'direct') {
      const fallbackTitle = chat.createdBy === currentUserId ? chat.name : t('Собеседник');
      const presence = formatUserPresence(directPeer, nowMs);
      const rawTitle = directPeer?.displayName || fallbackTitle;
      return {
        title: directPeer?.isDeleted ? t(rawTitle) : rawTitle,
        subtitle: presence.restricted
          ? presence.label
          : activeTypingLabel ||
            presence.label ||
            (directPeer?.handle ? `@${directPeer.handle}` : t('Личный чат')),
        subtitleOnline: !presence.restricted && (Boolean(activeTypingLabel) || presence.online),
        subtitleRestricted: Boolean(presence.restricted),
        avatarColor: directPeer?.avatarColor || '#27272A',
        avatarSrc: directPeer?.photoURL || '',
        isDeleted: Boolean(directPeer?.isDeleted),
        kind: 'user' as const,
      };
    }
    if (chat.type === 'group') {
      return {
        title: chat.name,
        subtitle:
          activeTypingLabel ||
          `${tp('member', chat.memberIds.length)}${chat.description ? ` · ${chat.description}` : ''}`,
        subtitleOnline: Boolean(activeTypingLabel),
        subtitleRestricted: false,
        avatarColor: '#27272A',
        avatarSrc: chat.avatarUrl || '',
        kind: 'group' as const,
      };
    }
    return {
      title: t(chat.name),
      subtitle: chat.description || t('Личные заметки'),
      subtitleOnline: false,
      subtitleRestricted: false,
      avatarColor: '#18181B',
      avatarSrc: '',
      kind: 'notes' as const,
    };
  }, [chat, currentUserId, directPeer, nowMs, activeTypingLabel, t, tp]);

  return (
    <header className="w-full min-w-0 px-4 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:py-3 border-b t-border t-sidebar-surface flex items-center justify-between gap-3 shrink-0 min-h-[64px]">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onBackMobile}
          aria-label={t('Назад к чатам')}
          className="md:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-transform shrink-0 cursor-pointer touch-manipulation"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenChatInfo}
          title={t(
            chat.type === 'group'
              ? 'О группе'
              : chat.type === 'notes'
                ? 'Заметки'
                : 'О собеседнике',
          )}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group rounded-xl px-2 py-1 -ml-2 t-chat-row transition-colors"
        >
          <UserAvatar
            name={meta.title}
            src={meta.avatarSrc}
            color={meta.avatarColor}
            kind={meta.kind}
            deleted={'isDeleted' in meta ? meta.isDeleted : false}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-sm sm:text-[15px] font-semibold t-text-primary truncate flex items-center">
              <UserNameWithBadge
                name={meta.title}
                nameColor={chat.type === 'direct' ? directPeer?.nameColor : undefined}
                nameFont={chat.type === 'direct' ? directPeer?.nameFont : undefined}
                badgeEmoji={chat.type === 'direct' ? directPeer?.badgeEmoji : undefined}
                isVerified={chat.type === 'direct' ? directPeer?.isVerified : chat.type === 'group' ? chat.verified : false}
                staffRole={chat.type === 'direct' ? directPeer?.staffRole : undefined}
                badgeSize={18}
              />
            </h1>
            <p
              className={`text-xs truncate ${
                meta.subtitleRestricted
                  ? 'text-red-500 dark:text-red-400 font-medium'
                  : meta.subtitleOnline
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 't-text-muted'
              }`}
            >
              {meta.subtitle}
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {chat.type === 'direct' && directPeer && !directPeer.isBanned && !directPeer.isDeleted && onStartCall && (
          <>
            <button
              type="button"
              disabled={callBusy}
              onClick={() => onStartCall('audio', directPeer)}
              aria-label={t('Аудиозвонок')}
              title={t('Аудиозвонок')}
              className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-neutral-100 disabled:opacity-40 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              <Phone className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={callBusy}
              onClick={() => onStartCall('video', directPeer)}
              aria-label={t('Видеозвонок')}
              title={t('Видеозвонок')}
              className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-neutral-100 disabled:opacity-40 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              <Video className="w-4 h-4" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onToggleSearch}
          aria-label={t('Поиск в чате')}
          title={t('Поиск в чате')}
          className={`w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer touch-manipulation ${
            showInChatSearch
              ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
              : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-neutral-100'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
});

/* -------------------- Memoized Message Row -------------------- */

interface MessageRowProps {
  chatId: string;
  chatType: Chat['type'];
  msg: Message;
  prevMsg: Message | null;
  currentUserId: string;
  senderProfile?: PublicUser;
  userDirectory: Record<string, PublicUser>;
  customEmojiMap: Map<string, CustomEmoji>;
  showDateDivider: boolean;
  isSameSenderAsPrev: boolean;
  isSameSenderAsNext: boolean;
  isSearchMatch: boolean;
  isHighlighted: boolean;
  isPinned: boolean;
  isLatest: boolean;
  isRead: boolean;
  contextMenuActive: boolean;
  registerMsgRef: (id: string, el: HTMLDivElement | null) => void;
  onJumpToMessage: (id: string) => void;
  onOpenLightbox: (src: string, name: string, messageId?: string) => void;
  onReply: (msg: Message) => void;
  onOpenContextMenu: (
    msg: Message,
    clientX: number,
    clientY: number,
    isLatest: boolean,
    prevMsg: Message | null,
    isPinned: boolean,
    selectedText?: string,
  ) => void;
  onToggleReaction: (msg: Message, key: ReactionKey) => void;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
  onInspectCustomSticker?: (stickerId: string) => void;
}

const MessageRow = React.memo(function MessageRow({
  chatId,
  chatType,
  msg,
  prevMsg,
  currentUserId,
  senderProfile,
  userDirectory,
  customEmojiMap,
  showDateDivider,
  isSameSenderAsPrev,
  isSameSenderAsNext,
  isSearchMatch,
  isHighlighted,
  isPinned,
  isLatest,
  isRead,
  contextMenuActive,
  registerMsgRef,
  onJumpToMessage,
  onOpenLightbox,
  onReply,
  onOpenContextMenu,
  onToggleReaction,
  onVotePoll,
  onInspectCustomSticker,
}: MessageRowProps) {
  const { t } = useI18n();
  const isOut = msg.senderId === currentUserId;
  const maskedSender = senderProfile ? maskDeletedUser(senderProfile) : undefined;
  const showGroupAvatar = chatType === 'group' && !isOut && !isSameSenderAsNext;
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const activeReactions = useMemo(
    () =>
      getNormalizedReactions(msg.reactions).filter(
        (entry) => !entry.customEmojiId || customEmojiMap.has(entry.customEmojiId),
      ),
    [msg.reactions, customEmojiMap],
  );

  const isShortEmojiOnly = useMemo(() => {
    if (!msg.text || msg.attachmentType) return false;
    const count = countOnlyEmojis(msg.text);
    return count >= 1 && count <= 3;
  }, [msg.text, msg.attachmentType]);

  const renderedText = useMemo(
    () => (msg.text ? renderRichMessageText(msg.text, isOut) : null),
    [msg.text, isOut],
  );

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handleBubbleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, [data-spoiler], pre, code')) return;
    onReply(msg);
  };

  const handleBubbleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    let selectedText = '';
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && bubbleRef.current) {
      const range = sel.getRangeAt(0);
      if (bubbleRef.current.contains(range.commonAncestorContainer)) {
        selectedText = serializeDomNodeToCopyText(range.cloneContents()).trim();
      }
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('a') && !selectedText) return;
    e.preventDefault();
    e.stopPropagation();
    onOpenContextMenu(msg, e.clientX, e.clientY, isLatest, prevMsg, isPinned, selectedText);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, [data-spoiler]')) return;
    const touch = e.touches[0];
    const x = touch.clientX;
    const y = touch.clientY;
    touchStartRef.current = { x, y };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      touchStartRef.current = null;
      onOpenContextMenu(msg, x, y, isLatest, prevMsg, isPinned);
    }, 460);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.touches.length !== 1) {
      clearLongPress();
      return;
    }
    const touch = e.touches[0];
    if (
      Math.abs(touch.clientX - touchStartRef.current.x) > 10 ||
      Math.abs(touch.clientY - touchStartRef.current.y) > 10
    ) {
      clearLongPress();
    }
  };

  return (
    <div>
      {showDateDivider && (
        <div className="flex items-center justify-center my-4">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-[#141417] px-3 py-1 rounded-lg">
            {formatDateDivider(msg.createdAt)}
          </span>
        </div>
      )}

      <div
        ref={(el) => registerMsgRef(msg.id, el)}
        className={`flex flex-col min-w-0 max-w-full ${isOut ? 'items-end' : 'items-start'} ${
          isSameSenderAsPrev ? 'mt-0.5' : 'mt-3'
        } animate-msg-enter`}
      >
        <div
          className={`relative flex items-end gap-2 min-w-0 max-w-[88%] sm:max-w-[74%] ${
            isOut ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          {chatType === 'group' && !isOut && (
            <div className="w-7 shrink-0">
              {showGroupAvatar && (
                <UserAvatar
                  name={maskedSender?.displayName || msg.senderName}
                  src={maskedSender?.photoURL}
                  color={maskedSender?.avatarColor || '#3F3F46'}
                  deleted={Boolean(maskedSender?.isDeleted)}
                  size="xs"
                />
              )}
            </div>
          )}

          {/* Message Bubble / Bubble-less Sticker */}
          {msg.attachmentType === 'sticker' ? (
            <div
              ref={bubbleRef}
              onDoubleClick={handleBubbleDoubleClick}
              onContextMenu={handleBubbleContextMenu}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={clearLongPress}
              onTouchCancel={clearLongPress}
              className={`relative min-w-0 max-w-full p-1 rounded-2xl transition-all select-none ${
                isHighlighted || isSearchMatch || contextMenuActive
                  ? 'ring-2 ring-neutral-950 dark:ring-white ring-offset-2 dark:ring-offset-[#0C0C0E]'
                  : ''
              }`}
            >
              {msg.forwardedFrom && (
                <div
                  data-copy-ignore="true"
                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg bg-black/40 text-white mb-1 max-w-full select-none"
                >
                  <Forward className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {t('Переслано от')} {renderTextWithAppleEmojis(msg.forwardedFrom, 13, false)}
                  </span>
                </div>
              )}

              {!isOut && chatType === 'group' && !isSameSenderAsPrev && (
                <div
                  data-copy-ignore="true"
                  className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-1 px-1 select-none"
                >
                  <UserNameWithBadge
                    name={maskedSender?.displayName || msg.senderName}
                    nameColor={maskedSender?.nameColor}
                    nameFont={maskedSender?.nameFont}
                    badgeEmoji={maskedSender?.badgeEmoji}
                    isVerified={maskedSender?.isVerified}
                    staffRole={maskedSender?.staffRole}
                    badgeSize={16}
                  />
                </div>
              )}

              {msg.replyToId && msg.replyToText && (
                <button
                  type="button"
                  data-copy-ignore="true"
                  onClick={() => onJumpToMessage(msg.replyToId)}
                  className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-xl text-xs cursor-pointer transition-opacity hover:opacity-80 bg-neutral-200/80 dark:bg-neutral-800/80 text-neutral-900 dark:text-neutral-100 select-none"
                >
                  <div className="font-semibold truncate">{msg.replyToSender}</div>
                  <div className="truncate opacity-75">
                    {renderTextWithAppleEmojis(msg.replyToText, 14, false)}
                  </div>
                </button>
              )}

              <div className="inline-flex flex-col items-end w-fit max-w-full">
                <button
                  type="button"
                  onClick={() => onInspectCustomSticker?.(msg.attachmentId)}
                  className="block rounded-2xl focus:outline-none cursor-pointer"
                  title={msg.attachmentId.startsWith('cstk_') ? t('Открыть стикерпак') : msg.attachmentName}
                >
                  <StickerArt
                    stickerId={msg.attachmentId}
                    thumbSrc={msg.attachmentThumb}
                    size={168}
                    className="hover:scale-[1.03] cursor-pointer"
                  />
                </button>

                <div data-copy-ignore="true" className="mt-1 flex items-center justify-end gap-1 select-none">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-neutral-900/70 dark:bg-black/60 text-white text-[10px] font-mono-tabular">
                    {isPinned && <Pin className="w-2.5 h-2.5" />}
                    <span>{formatMessageTime(msg.createdAt)}</span>
                    {isOut && chatType !== 'notes' && (
                      isRead ? (
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      )
                    )}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={bubbleRef}
              onDoubleClick={handleBubbleDoubleClick}
              onContextMenu={handleBubbleContextMenu}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={clearLongPress}
              onTouchCancel={clearLongPress}
              className={`relative min-w-0 max-w-full ${
                isShortEmojiOnly ? 'px-2.5 pt-2 pb-1.5 leading-none' : 'px-3.5 py-2.5 leading-relaxed'
              } transition-all ${
                isOut ? 't-bubble-out' : 't-bubble-in'
              } ${
                isHighlighted || isSearchMatch || contextMenuActive
                  ? 'ring-2 ring-neutral-950 dark:ring-white ring-offset-2 dark:ring-offset-[#0C0C0E]'
                  : ''
              }`}
              style={{
                overflowWrap: 'anywhere',
                ...(isOut
                  ? { borderBottomRightRadius: isSameSenderAsNext ? '6px' : '4px' }
                  : { borderBottomLeftRadius: isSameSenderAsNext ? '6px' : '4px' }),
              }}
            >
              {msg.forwardedFrom && (
                <div
                  data-copy-ignore="true"
                  className="flex items-center gap-1 text-[11px] opacity-75 mb-1 select-none"
                >
                  <Forward className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {t('Переслано от')} {renderTextWithAppleEmojis(msg.forwardedFrom, 13, false)}
                  </span>
                </div>
              )}

              {!isOut && chatType === 'group' && !isSameSenderAsPrev && (
                <div data-copy-ignore="true" className="text-xs font-semibold mb-1 select-none">
                  <UserNameWithBadge
                    name={maskedSender?.displayName || msg.senderName}
                    nameColor={maskedSender?.nameColor}
                    nameFont={maskedSender?.nameFont}
                    badgeEmoji={maskedSender?.badgeEmoji}
                    isVerified={maskedSender?.isVerified}
                    staffRole={maskedSender?.staffRole}
                    badgeSize={16}
                  />
                </div>
              )}

              {msg.replyToId && msg.replyToText && (
                <button
                  type="button"
                  data-copy-ignore="true"
                  onClick={() => onJumpToMessage(msg.replyToId)}
                  className={`w-full text-left mb-2 px-2.5 py-1.5 rounded-xl text-xs cursor-pointer transition-opacity hover:opacity-80 select-none ${
                    isOut ? 'bg-black/15 dark:bg-black/15' : 'bg-black/5 dark:bg-white/10'
                  }`}
                >
                  <div className="font-semibold truncate">{msg.replyToSender}</div>
                  <div className="truncate opacity-75">
                    {renderTextWithAppleEmojis(msg.replyToText, 14, false)}
                  </div>
                </button>
              )}

              {msg.attachmentType === 'image' && (
                <ImageAttachment
                  chatId={chatId}
                  message={msg}
                  onOpenLightbox={onOpenLightbox}
                />
              )}

              {msg.attachmentType === 'voice' && (
                <VoiceMessagePlayer chatId={chatId} message={msg} isOutgoing={isOut} />
              )}

              {msg.attachmentType === 'file' && (
                <FileAttachment chatId={chatId} message={msg} isOutgoing={isOut} />
              )}

              {msg.attachmentType === 'poll' && msg.poll && (
                <PollCard
                  messageId={msg.id}
                  poll={msg.poll}
                  currentUserId={currentUserId}
                  isOut={isOut}
                  onVote={onVotePoll}
                />
              )}

              {renderedText && (
                <div
                  className={
                    isShortEmojiOnly
                      ? 'flex items-center gap-1.5 leading-none select-text'
                      : 'whitespace-pre-wrap select-text'
                  }
                >
                  {renderedText}
                </div>
              )}

              <div
                data-copy-ignore="true"
                className="mt-1 flex items-center justify-end gap-1 text-[10px] font-mono-tabular opacity-70 select-none"
              >
                {isPinned && <Pin className="w-2.5 h-2.5" />}
                {msg.edited && <span>{t('ред.')}</span>}
                <span>{formatMessageTime(msg.createdAt)}</span>
                {isOut && chatType !== 'notes' && (
                  isRead ? (
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {/* Active Reactions Row */}
        {activeReactions.length > 0 && (
          <div
            className={`flex flex-wrap items-center gap-1.5 mt-1.5 max-w-[88%] sm:max-w-[74%] min-w-0 ${
              chatType === 'group' && !isOut ? 'ml-9' : 'mx-0.5'
            } ${isOut ? 'justify-end' : 'justify-start'}`}
          >
            {activeReactions.map((entry) => {
              const iVoted = entry.voters.includes(currentUserId);
              const label = entry.customEmojiId
                ? formatCustomEmojiDisplayName(customEmojiMap.get(entry.customEmojiId)!)
                : t(REACTION_OPTIONS.find((r) => r.key === entry.key)?.label || entry.key);
              const voterAvatars =
                chatType === 'group' && entry.voters.length <= 3
                  ? entry.voters
                      .map((uid) => userDirectory[uid])
                      .filter((u): u is PublicUser => Boolean(u))
                      .map((u) => maskDeletedUser(u))
                  : [];
              const showAvatars =
                chatType === 'group' &&
                entry.voters.length <= 3 &&
                voterAvatars.length === entry.voters.length;

              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onToggleReaction(msg, entry.key)}
                  title={label}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs border transition-all duration-150 active:scale-90 cursor-pointer animate-reaction-pop select-none ${
                    iVoted
                      ? 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white shadow-sm font-semibold'
                      : 'bg-white/95 dark:bg-[#17171C]/95 border-neutral-200/90 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#222229] shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                  }`}
                >
                  <ReactionEmojiGlyph
                    reactionKey={entry.key}
                    customEmojiMap={customEmojiMap}
                    size={16}
                  />
                  {showAvatars && entry.voters.length > 0 ? (
                    <span className="flex items-center -space-x-1.5">
                      {voterAvatars.map((u) => (
                        <span
                          key={u.uid}
                          className={`w-4 h-4 rounded-full overflow-hidden inline-flex items-center justify-center text-[8px] font-semibold text-white shrink-0 ring-1 ${
                            iVoted
                              ? 'ring-neutral-950 dark:ring-white'
                              : 'ring-white dark:ring-[#17171C]'
                          }`}
                          style={
                            !u.isDeleted && u.photoURL
                              ? undefined
                              : { backgroundColor: u.isDeleted ? '#71717A' : u.avatarColor || '#3F3F46' }
                          }
                        >
                          {!u.isDeleted && u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.displayName}
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          ) : u.isDeleted ? (
                            ''
                          ) : (
                            (u.displayName || '?').slice(0, 1).toUpperCase()
                          )}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-[11px] leading-none">
                      {entry.voters.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

/* -------------------- Isolated Composer (Owns Drafts & Recording State) -------------------- */

export interface ChatComposerHandle {
  insertEmoji: (emoji: string, options?: { focus?: boolean }) => void;
  insertCustomEmoji: (emojiId: string, options?: { focus?: boolean }) => void;
  sendSticker: (stickerId: string, stickerLabel: string, thumbDataUrl?: string) => Promise<void>;
  blur: () => void;
  focus: (options?: { preventScroll?: boolean }) => void;
}

interface ChatComposerProps {
  chatId: string;
  chatType: ChatType;
  currentUserId: string;
  latestMessageId?: string;
  enterToSend: boolean;
  isPeerDeleted?: boolean;
  isFrozen?: boolean;
  muteUntilMs?: number;
  allowText?: boolean;
  allowMedia?: boolean;
  allowLinks?: boolean;
  slowModeSec?: number;
  lastSentMs?: number;
  isDesktop: boolean;
  emojiPanelOpen: boolean;
  emojiPanelTab: 'emoji' | 'stickers';
  emojiPanelPinned: boolean;
  onToggleEmojiPanel: () => void;
  onCloseEmojiPanel: () => void;
  onEmojiPanelTabChange: (tab: 'emoji' | 'stickers') => void;
  onToggleEmojiPanelPin: () => void;
  onOpenAssetMenu: (menu: AssetActionMenuState) => void;
  hasAssetMenu: boolean;
  replyTarget: Message | null;
  editingTarget: Message | null;
  pendingFileSignal: { id: number; file: File } | null;
  focusTrigger: number;
  customEmojis: CustomEmoji[];
  emojiPacks: EmojiPack[];
  savedEmojiPackIds: string[];
  savedEmojiIds?: string[];
  stickerPacks: CustomStickerPack[];
  customStickers: CustomSticker[];
  savedStickerPackIds: string[];
  onOpenCustomEmojiCreator: (packId?: string) => void;
  onOpenPackManager: (tab: 'emoji' | 'sticker', focusedPackId?: string) => void;
  onDeleteCustomEmoji: (emoji: CustomEmoji) => Promise<void>;
  onToggleSavedEmoji?: (emojiId: string, save: boolean) => Promise<void>;
  onToggleSavedEmojiPack?: (packId: string, save: boolean) => Promise<void>;
  onDeleteCustomSticker?: (sticker: CustomSticker, packCount: number) => Promise<void>;
  onToggleSavedStickerPack?: (packId: string, save: boolean) => Promise<void>;
  onClearReply: () => void;
  onClearEditing: () => void;
  onSendMessage: (text: string, replyTo?: Message | null) => Promise<void>;
  onSendAttachment: (
    params: {
      kind: 'image' | 'voice' | 'file';
      blob: Blob;
      fileName: string;
      mimeType: string;
      caption?: string;
      durationSec?: number;
      waveform?: number[];
      thumbDataUrl?: string;
    },
    replyTo?: Message | null,
  ) => Promise<void>;
  onSendSticker: (
    stickerId: string,
    stickerLabel: string,
    replyTo?: Message | null,
    thumbDataUrl?: string,
  ) => Promise<void>;
  onEditMessage: (messageId: string, text: string, isLatest: boolean) => Promise<void>;
  onScrollToBottom: () => void;
  onOpenCreatePoll: () => void;
  onTypingChange: (chatId: string, active: boolean) => void;
}

const ChatComposer = React.memo(
  React.forwardRef<ChatComposerHandle, ChatComposerProps>(function ChatComposer(
    {
      chatId,
      chatType,
      currentUserId,
      latestMessageId,
      enterToSend,
      isPeerDeleted = false,
      isFrozen = false,
      muteUntilMs = 0,
      allowText = true,
      allowMedia = true,
      allowLinks = true,
      slowModeSec = 0,
      lastSentMs = 0,
      isDesktop,
      emojiPanelOpen,
      emojiPanelTab,
      emojiPanelPinned,
      onToggleEmojiPanel,
      onCloseEmojiPanel,
      onEmojiPanelTabChange,
      onToggleEmojiPanelPin,
      onOpenAssetMenu,
      hasAssetMenu,
      replyTarget,
      editingTarget,
      pendingFileSignal,
      focusTrigger,
      customEmojis,
      emojiPacks,
      savedEmojiPackIds,
      savedEmojiIds = [],
      stickerPacks,
      customStickers,
      savedStickerPackIds,
      onOpenCustomEmojiCreator,
      onOpenPackManager,
      onDeleteCustomEmoji,
      onToggleSavedEmoji,
      onToggleSavedEmojiPack,
      onDeleteCustomSticker,
      onToggleSavedStickerPack,
      onClearReply,
      onClearEditing,
      onSendMessage,
      onSendAttachment,
      onSendSticker,
      onEditMessage,
      onScrollToBottom,
      onOpenCreatePoll,
      onTypingChange,
    },
    ref,
  ) {
  const { t, locale } = useI18n();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const preEditDraftRef = useRef<Record<string, string>>({});
  const wasEditingIdRef = useRef<string | null>(null);
  const editingTargetRef = useRef(editingTarget);
  editingTargetRef.current = editingTarget;
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [mediaError, setMediaError] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  useEffect(() => {
    const activeMute = muteUntilMs > Date.now() && muteUntilMs < PERMANENT_MUTE_TS;
    const activeSlow = slowModeSec > 0 && lastSentMs > 0 && lastSentMs + slowModeSec * 1000 > Date.now();
    if (!activeMute && !activeSlow) return;
    setNowTickMs(Date.now());
    const id = window.setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [muteUntilMs, slowModeSec, lastSentMs]);

  const isMuted = muteUntilMs > nowTickMs;
  const slowModeLeftSec =
    slowModeSec > 0 && lastSentMs > 0
      ? Math.max(0, Math.ceil((lastSentMs + slowModeSec * 1000 - nowTickMs) / 1000))
      : 0;
  const composerBlockedMessage = isPeerDeleted
    ? t('Аккаунт удалён. Отправка сообщений недоступна.')
    : isFrozen
      ? t('Группа заморожена администрацией. Отправка сообщений недоступна.')
      : isMuted
        ? muteUntilMs >= PERMANENT_MUTE_TS
          ? t('Вам запрещено писать в этой группе (мут навсегда).')
          : t('Вам запрещено писать до {date}.', {
              date: new Date(muteUntilMs).toLocaleString(locale, {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              }),
            })
        : !allowText && !allowMedia
          ? t('Администратор ограничил отправку сообщений для участников.')
          : '';

  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordingBars, setRecordingBars] = useState<number[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const waveformSamplesRef = useRef<number[]>([]);
  const recordCancelledRef = useRef(false);
  const recordStartRef = useRef(0);
  const recordingRef = useRef(false);
  recordingRef.current = recording;

  const previewUrlRef = useRef<string | undefined>(undefined);
  previewUrlRef.current = pendingAttachment?.previewUrl;

  const composerInputRef = useRef<RichComposerHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const emojiMenuRef = useRef<HTMLDivElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const attachHoverCloseTimerRef = useRef<number | null>(null);
  const replyTargetRef = useRef(replyTarget);
  replyTargetRef.current = replyTarget;

  const typingIdleTimerRef = useRef<number | null>(null);
  const lastTypingPingRef = useRef<{ chatId: string; ts: number }>({ chatId: '', ts: 0 });
  const isTypingActiveRef = useRef(false);

  const stopTypingNow = useCallback(
    (targetChatId: string) => {
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      if (isTypingActiveRef.current) {
        isTypingActiveRef.current = false;
        lastTypingPingRef.current = { chatId: '', ts: 0 };
        onTypingChange(targetChatId, false);
      }
    },
    [onTypingChange],
  );

  const currentDraft = drafts[chatId] || '';

  const setCurrentDraft = useCallback(
    (val: string) => {
      setDrafts((prev) => ({ ...prev, [chatId]: val }));
    },
    [chatId],
  );

  const handleDraftInput = useCallback(
    (val: string) => {
      setCurrentDraft(val);
      if (editingTarget) return;

      if (!val.trim()) {
        stopTypingNow(chatId);
        return;
      }

      const now = Date.now();
      if (
        !isTypingActiveRef.current ||
        lastTypingPingRef.current.chatId !== chatId ||
        now - lastTypingPingRef.current.ts > 2500
      ) {
        isTypingActiveRef.current = true;
        lastTypingPingRef.current = { chatId, ts: now };
        onTypingChange(chatId, true);
      }

      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
      }
      typingIdleTimerRef.current = window.setTimeout(() => {
        typingIdleTimerRef.current = null;
        stopTypingNow(chatId);
      }, 3500);
    },
    [chatId, editingTarget, onTypingChange, setCurrentDraft, stopTypingNow],
  );

  const openAttachMenu = () => {
    if (attachHoverCloseTimerRef.current !== null) {
      window.clearTimeout(attachHoverCloseTimerRef.current);
      attachHoverCloseTimerRef.current = null;
    }
    if (!(isDesktop && emojiPanelPinned)) {
      onCloseEmojiPanel();
    }
    setShowAttachMenu(true);
  };

  const scheduleCloseAttachMenu = () => {
    if (attachHoverCloseTimerRef.current !== null) {
      window.clearTimeout(attachHoverCloseTimerRef.current);
    }
    attachHoverCloseTimerRef.current = window.setTimeout(() => {
      attachHoverCloseTimerRef.current = null;
      setShowAttachMenu(false);
    }, 180);
  };

  const insertEmojiAtCursor = useCallback((em: string, options?: { focus?: boolean }) => {
    composerInputRef.current?.insertEmoji(em, options);
  }, []);

  const insertCustomEmojiAtCursor = useCallback((emojiId: string, options?: { focus?: boolean }) => {
    composerInputRef.current?.insertCustomEmoji(emojiId, options);
  }, []);

  const cleanupRecording = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordingSec(0);
    setRecordingBars([]);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (attachHoverCloseTimerRef.current !== null) {
        window.clearTimeout(attachHoverCloseTimerRef.current);
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [cleanupRecording]);

  useEffect(() => {
    setShowAttachMenu(false);
    setMediaError('');
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (recordingRef.current) {
      recordCancelledRef.current = true;
      safeStopRecorder(mediaRecorderRef.current);
      cleanupRecording();
    }
    return () => {
      stopTypingNow(chatId);
    };
  }, [chatId, cleanupRecording, stopTypingNow]);

  useEffect(() => {
    if (editingTarget) {
      if (!wasEditingIdRef.current) {
        preEditDraftRef.current[chatId] = draftsRef.current[chatId] || '';
      }
      wasEditingIdRef.current = editingTarget.id;
      setDrafts((prev) => ({ ...prev, [chatId]: editingTarget.text }));
      composerInputRef.current?.setMarkdown(editingTarget.text);
      if (emojiPanelTab === 'stickers') {
        onEmojiPanelTabChange('emoji');
      }
    } else {
      wasEditingIdRef.current = null;
    }
  }, [editingTarget, chatId, emojiPanelTab, onEmojiPanelTabChange]);

  const cancelEditingAndRestoreDraft = useCallback(() => {
    const restored = preEditDraftRef.current[chatId] || '';
    delete preEditDraftRef.current[chatId];
    onClearEditing();
    setDrafts((prev) => ({ ...prev, [chatId]: restored }));
    composerInputRef.current?.setMarkdown(restored);
  }, [chatId, onClearEditing]);

  useEffect(() => {
    if (focusTrigger > 0) {
      composerInputRef.current?.focus({ preventScroll: true });
    }
  }, [focusTrigger]);

  const isTransientPopoverOpen = emojiPanelOpen && isDesktop && !emojiPanelPinned;

  useEffect(() => {
    if (!isTransientPopoverOpen && !showAttachMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hasAssetMenu) {
        if (isTransientPopoverOpen) onCloseEmojiPanel();
        setShowAttachMenu(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest?.('[data-asset-menu="true"]')) return;
      if (
        isTransientPopoverOpen &&
        emojiMenuRef.current &&
        !emojiMenuRef.current.contains(target as Node)
      ) {
        onCloseEmojiPanel();
      }
      if (showAttachMenu && attachMenuRef.current && !attachMenuRef.current.contains(target as Node)) {
        setShowAttachMenu(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [isTransientPopoverOpen, showAttachMenu, hasAssetMenu, onCloseEmojiPanel]);

  useEffect(() => {
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented || hasAssetMenu) return;
      if (showAttachMenu) {
        e.preventDefault();
        setShowAttachMenu(false);
      }
    };
    window.addEventListener('ishak:back', onAppBack);
    return () => window.removeEventListener('ishak:back', onAppBack);
  }, [showAttachMenu, hasAssetMenu]);

  const handleSelectFile = useCallback(async (file: File) => {
    if (editingTargetRef.current) {
      setMediaError(tr('Сначала завершите или отмените редактирование'));
      return;
    }
    setMediaError('');
    try {
      const safeName = sanitizeFileName(file.name, 'file');
      if (file.type.startsWith('image/')) {
        const prepared = await prepareImageForChat(file);
        if (prepared.blob.size > MAX_UPLOAD_BYTES) {
          setMediaError(tr('Фото слишком большое (макс. 3.5 МБ)'));
          return;
        }
        const previewUrl = URL.createObjectURL(prepared.blob);
        setPendingAttachment((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return {
            kind: 'image',
            blob: prepared.blob,
            fileName: safeName,
            mimeType: prepared.mimeType,
            thumbDataUrl: prepared.thumbDataUrl,
            previewUrl,
          };
        });
      } else {
        if (file.size > MAX_UPLOAD_BYTES) {
          setMediaError(tr('Файл больше 3.5 МБ ({size})', { size: formatFileSize(file.size) }));
          return;
        }
        if (file.size === 0) {
          setMediaError(tr('Файл пустой'));
          return;
        }
        setPendingAttachment((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return {
            kind: 'file',
            blob: file,
            fileName: safeName,
            mimeType: file.type || 'application/octet-stream',
          };
        });
      }
      composerInputRef.current?.focus();
    } catch {
      setMediaError(tr('Не удалось подготовить файл'));
    }
  }, []);

  useEffect(() => {
    if (pendingFileSignal) {
      void handleSelectFile(pendingFileSignal.file);
    }
  }, [pendingFileSignal, handleSelectFile]);

  const stopAndSendVoice = () => {
    if (!recording) return;
    recordCancelledRef.current = false;
    safeStopRecorder(mediaRecorderRef.current);
  };

  const cancelVoiceRecording = () => {
    if (!recording) return;
    recordCancelledRef.current = true;
    safeStopRecorder(mediaRecorderRef.current);
  };

  const startVoiceRecording = async () => {
    if (recording) return;
    setMediaError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaError(t('Запись голоса не поддерживается в этом браузере'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const isMp4 = mimeType.includes('mp4');
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? isMp4
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 28000 })
          : new MediaRecorder(stream);
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }

      mediaRecorderRef.current = recorder;
      recordChunksRef.current = [];
      waveformSamplesRef.current = [];
      recordCancelledRef.current = false;
      recordStartRef.current = Date.now();

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) throw new Error('AudioContext unavailable');
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);

        recordTimerRef.current = window.setInterval(() => {
          analyser.getByteFrequencyData(dataArr);
          const avg = dataArr.reduce((acc, v) => acc + v, 0) / dataArr.length;
          const level = Math.max(12, Math.min(100, Math.round((avg / 140) * 100)));
          waveformSamplesRef.current.push(level);
          setRecordingBars(waveformSamplesRef.current.slice(-24));
          const elapsed = (Date.now() - recordStartRef.current) / 1000;
          setRecordingSec(elapsed);
          if (elapsed >= 120) {
            recordCancelledRef.current = false;
            safeStopRecorder(mediaRecorderRef.current);
          }
        }, 120);
      } catch {
        recordTimerRef.current = window.setInterval(() => {
          const level = 25 + Math.floor(Math.random() * 55);
          waveformSamplesRef.current.push(level);
          setRecordingBars(waveformSamplesRef.current.slice(-24));
          setRecordingSec((Date.now() - recordStartRef.current) / 1000);
        }, 150);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const cancelled = recordCancelledRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: finalType });
        const rawSamples = [...waveformSamplesRef.current];
        cleanupRecording();

        if (cancelled || blob.size < 100) return;

        const targetBars = 24;
        const waveform: number[] = [];
        if (rawSamples.length === 0) {
          for (let i = 0; i < targetBars; i += 1) waveform.push(35);
        } else {
          for (let i = 0; i < targetBars; i += 1) {
            const idx = Math.min(
              rawSamples.length - 1,
              Math.floor((i / targetBars) * rawSamples.length),
            );
            waveform.push(rawSamples[idx]);
          }
        }

        const ext = finalType.includes('mp4') ? 'm4a' : 'webm';
        setSending(true);
        void onSendAttachment(
          {
            kind: 'voice',
            blob,
            fileName: `voice_${Date.now()}.${ext}`,
            mimeType: finalType,
            durationSec,
            waveform,
          },
          replyTargetRef.current,
        )
          .then(() => {
            onClearReply();
            onScrollToBottom();
          })
          .catch((err) => {
            setMediaError(err instanceof Error ? err.message : tr('Не удалось отправить голосовое'));
          })
          .finally(() => setSending(false));
      };

      if (isMp4) {
        recorder.start();
      } else {
        recorder.start(250);
      }
      setRecording(true);
    } catch {
      cleanupRecording();
      setMediaError(tr('Нет доступа к микрофону'));
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sending) return;
    const text = currentDraft.trim();
    if (!text && !pendingAttachment) return;

    if (!editingTarget) {
      if (isFrozen) {
        setMediaError(t('Группа заморожена администрацией.'));
        return;
      }
      if (isMuted) {
        setMediaError(t('Вам запрещено отправлять сообщения в этой группе.'));
        return;
      }
      if (slowModeLeftSec > 0) {
        setMediaError(t('Медленный режим: подождите {sec} сек.', { sec: slowModeLeftSec }));
        return;
      }
      if (pendingAttachment && !allowMedia) {
        setMediaError(t('Отправка медиа и файлов отключена для участников.'));
        return;
      }
      if (!pendingAttachment && text && !allowText) {
        setMediaError(t('Отправка текстовых сообщений отключена для участников.'));
        return;
      }
      if (!allowLinks && /(https?:\/\/|www\.|t\.me\/)/i.test(text)) {
        setMediaError(t('Отправка ссылок запрещена в этой группе.'));
        return;
      }
    }

    const keepFocusAfterSend = isDesktop || !emojiPanelOpen;
    setSending(true);
    setMediaError('');
    if (!(isDesktop && emojiPanelPinned) && isDesktop) {
      onCloseEmojiPanel();
    }
    setShowAttachMenu(false);
    stopTypingNow(chatId);
    try {
      if (editingTarget) {
        const isLatest = latestMessageId === editingTarget.id;
        onClearEditing();
        setCurrentDraft('');
        if (keepFocusAfterSend) {
          composerInputRef.current?.focus({ preventScroll: true });
        }
        await onEditMessage(editingTarget.id, text, isLatest);
        delete preEditDraftRef.current[chatId];
      } else if (pendingAttachment) {
        const att = pendingAttachment;
        const reply = replyTarget;
        setPendingAttachment(null);
        setCurrentDraft('');
        onClearReply();
        if (keepFocusAfterSend) {
          composerInputRef.current?.focus({ preventScroll: true });
        }
        await onSendAttachment(
          {
            kind: att.kind,
            blob: att.blob,
            fileName: att.fileName,
            mimeType: att.mimeType,
            caption: text,
            thumbDataUrl: att.thumbDataUrl,
          },
          reply,
        );
        if (att.previewUrl) URL.revokeObjectURL(att.previewUrl);
        onScrollToBottom();
      } else {
        const reply = replyTarget;
        setCurrentDraft('');
        onClearReply();
        if (keepFocusAfterSend) {
          composerInputRef.current?.focus({ preventScroll: true });
        }
        await onSendMessage(text, reply);
        onScrollToBottom();
      }
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : t('Ошибка отправки'));
    } finally {
      setSending(false);
      if (keepFocusAfterSend) {
        composerInputRef.current?.focus({ preventScroll: true });
      }
    }
  };

  const handleStickerClick = useCallback(
    async (stickerId: string, stickerLabel: string, thumbDataUrl?: string) => {
      if (sending) return;
      setSending(true);
      setMediaError('');
      if (!(isDesktop && emojiPanelPinned)) {
        onCloseEmojiPanel();
      }
      setShowAttachMenu(false);
      stopTypingNow(chatId);
      try {
        const reply = replyTargetRef.current;
        onClearReply();
        await onSendSticker(stickerId, stickerLabel, reply, thumbDataUrl);
        onScrollToBottom();
      } catch (err) {
        setMediaError(err instanceof Error ? err.message : tr('Не удалось отправить стикер'));
      } finally {
        setSending(false);
      }
    },
    [
      sending,
      isDesktop,
      emojiPanelPinned,
      onCloseEmojiPanel,
      stopTypingNow,
      chatId,
      onClearReply,
      onSendSticker,
      onScrollToBottom,
    ],
  );

  useImperativeHandle(
    ref,
    () => ({
      insertEmoji: insertEmojiAtCursor,
      insertCustomEmoji: insertCustomEmojiAtCursor,
      sendSticker: handleStickerClick,
      blur: () => composerInputRef.current?.blur(),
      focus: (options?: { preventScroll?: boolean }) =>
        composerInputRef.current?.focus(options),
    }),
    [insertEmojiAtCursor, insertCustomEmojiAtCursor, handleStickerClick],
  );

  return (
    <>
    <div
      className={`w-full min-w-0 border-t t-border t-sidebar-surface px-3 sm:px-5 pt-3 shrink-0 ${
        !isDesktop && emojiPanelOpen
          ? 'pb-2.5'
          : 'pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3 ios-kb-hide-safe'
      }`}
    >
      {composerBlockedMessage && !editingTarget ? (
        <div className="w-full py-2.5 px-4 rounded-xl bg-neutral-100 dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-300 text-center">
          {composerBlockedMessage}
        </div>
      ) : (
      <>
      {!editingTarget && (slowModeLeftSec > 0 || !allowLinks || !allowText || !allowMedia) && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          {slowModeLeftSec > 0 && (
            <span className="font-mono-tabular">
              {t('Медленный режим: подождите {sec} сек.', { sec: slowModeLeftSec })}
            </span>
          )}
          {!allowText && <span>{t('Текстовые сообщения ограничены')}</span>}
          {!allowMedia && <span>{t('Медиа и файлы ограничены')}</span>}
          {!allowLinks && <span>{t('Ссылки запрещены')}</span>}
        </div>
      )}
      {mediaError && (
        <div className="w-full min-w-0 mb-2 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
          <span className="min-w-0 truncate">{mediaError}</span>
          <button
            type="button"
            onClick={() => setMediaError('')}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {(replyTarget || editingTarget) && (
        <div className="w-full min-w-0 mb-2.5 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#141417] flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {editingTarget
                ? t('Редактирование')
                : t('Ответ для {name}', { name: replyTarget?.senderName || '' })}
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {renderTextWithAppleEmojis(
                editingTarget
                  ? editingTarget.text
                  : replyTarget?.text || replyTarget?.attachmentName || '',
                14,
                false,
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (editingTarget) {
                cancelEditingAndRestoreDraft();
              } else {
                onClearReply();
              }
            }}
            aria-label={t('Отменить')}
            className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pendingAttachment && (
        <div className="w-full min-w-0 mb-2.5 p-2.5 rounded-xl bg-neutral-100 dark:bg-[#141417] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {pendingAttachment.kind === 'image' && pendingAttachment.previewUrl ? (
              <img
                src={pendingAttachment.previewUrl}
                alt={pendingAttachment.fileName}
                className="w-11 h-11 rounded-lg object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                {pendingAttachment.fileName}
              </div>
              <div className="text-[11px] text-neutral-500 font-mono-tabular">
                {formatFileSize(pendingAttachment.blob.size)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (pendingAttachment.previewUrl) {
                URL.revokeObjectURL(pendingAttachment.previewUrl);
              }
              setPendingAttachment(null);
            }}
            aria-label={t('Убрать вложение')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleSelectFile(file);
        }}
      />

      {recording ? (
        <div className="w-full min-w-0 flex items-center gap-3 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-sm font-medium font-mono-tabular text-neutral-950 dark:text-neutral-100">
              {formatDuration(recordingSec)}
            </span>
          </div>

          <div className="flex-1 min-w-0 flex items-center gap-1 h-7 overflow-hidden">
            {recordingBars.map((val, i) => (
              <div
                key={i}
                className="flex-1 max-w-[4px] rounded-full bg-neutral-800 dark:bg-neutral-200 transition-all"
                style={{ height: `${Math.max(16, val)}%` }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={cancelVoiceRecording}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            {t('Отмена')}
          </button>

          <button
            type="button"
            onClick={stopAndSendVoice}
            aria-label={t('Отправить голосовое')}
            className="w-9 h-9 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="w-full min-w-0 flex items-end gap-1.5 sm:gap-2 relative">
          {!editingTarget && (allowMedia || chatType !== 'direct') && (
            <div
              className="relative shrink-0"
              ref={attachMenuRef}
              onMouseEnter={openAttachMenu}
              onMouseLeave={scheduleCloseAttachMenu}
            >
              <button
                type="button"
                onClick={() => {
                  if (!(isDesktop && emojiPanelPinned)) {
                    onCloseEmojiPanel();
                  }
                  setShowAttachMenu((v) => !v);
                }}
                aria-label={t(chatType === 'direct' ? 'Прикрепить файл' : 'Прикрепить или создать опрос')}
                title={t(chatType === 'direct' ? 'Прикрепить' : 'Прикрепить или опрос')}
                className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer shrink-0 ${
                  showAttachMenu
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-neutral-100'
                    : 'text-neutral-500 hover:text-neutral-950 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {showAttachMenu && (
                <div className="absolute bottom-full left-0 pb-2 z-30">
                  <div className="w-52 rounded-2xl bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800 shadow-xl p-1.5 space-y-1">
                    {allowMedia && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span>{t('Фото или файл')}</span>
                      </button>
                    )}
                    {chatType !== 'direct' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu(false);
                          onOpenCreatePoll();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <BarChart2 className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span>{t('Создать опрос')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="relative shrink-0" ref={emojiMenuRef}>
            <button
              type="button"
              onMouseDown={(e) => {
                // Prevent input blur jitter before toggling panel
                if (isDesktop) e.preventDefault();
              }}
              onClick={() => {
                setShowAttachMenu(false);
                onToggleEmojiPanel();
              }}
              aria-label={t(
                !isDesktop && emojiPanelOpen ? 'Открыть клавиатуру' : 'Эмодзи и стикеры',
              )}
              title={t(!isDesktop && emojiPanelOpen ? 'Клавиатура' : 'Эмодзи и стикеры')}
              className={`w-9 h-10 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer touch-manipulation ${
                emojiPanelOpen
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-neutral-100'
                  : 'text-neutral-500 hover:text-neutral-950 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {!isDesktop && emojiPanelOpen ? (
                <Keyboard className="w-4 h-4" />
              ) : (
                <Smile className="w-4 h-4" />
              )}
            </button>

            {isDesktop && emojiPanelOpen && !emojiPanelPinned && (
              <div className="absolute bottom-full left-0 mb-2 z-30">
                <EmojiStickerPanel
                  mode="popover"
                  tab={emojiPanelTab}
                  onTabChange={onEmojiPanelTabChange}
                  disableStickers={Boolean(editingTarget)}
                  pinned={false}
                  onTogglePin={onToggleEmojiPanelPin}
                  onClose={onCloseEmojiPanel}
                  currentUserId={currentUserId}
                  customEmojis={customEmojis}
                  emojiPacks={emojiPacks}
                  savedEmojiPackIds={savedEmojiPackIds}
                  savedEmojiIds={savedEmojiIds}
                  stickerPacks={stickerPacks}
                  customStickers={customStickers}
                  savedStickerPackIds={savedStickerPackIds}
                  sending={sending}
                  onInsertEmoji={(em) => insertEmojiAtCursor(em, { focus: true })}
                  onInsertCustomEmoji={(id) => insertCustomEmojiAtCursor(id, { focus: true })}
                  onSendSticker={(id, label, thumb) => void handleStickerClick(id, label, thumb)}
                  onOpenCustomEmojiCreator={onOpenCustomEmojiCreator}
                  onOpenPackManager={onOpenPackManager}
                  onDeleteCustomEmoji={onDeleteCustomEmoji}
                  onToggleSavedEmoji={onToggleSavedEmoji}
                  onToggleSavedEmojiPack={onToggleSavedEmojiPack}
                  onDeleteCustomSticker={onDeleteCustomSticker}
                  onToggleSavedStickerPack={onToggleSavedStickerPack}
                  onOpenAssetMenu={onOpenAssetMenu}
                  onError={setMediaError}
                />
              </div>
            )}
          </div>

          <RichComposerInput
            ref={composerInputRef}
            value={currentDraft}
            placeholder={t(pendingAttachment ? 'Подпись...' : 'Сообщение...')}
            enterToSend={enterToSend}
            onChange={handleDraftInput}
            onSubmit={() => void handleSubmit()}
            onFocus={() => {
              if (!isDesktop && emojiPanelOpen) {
                onCloseEmojiPanel();
              }
            }}
            onCancelKey={() => {
              if (editingTarget) {
                cancelEditingAndRestoreDraft();
              } else if (replyTarget) {
                onClearReply();
              }
            }}
            onPasteFile={(file) => void handleSelectFile(file)}
          />

          {currentDraft.trim() || pendingAttachment || editingTarget ? (
            <button
              type="submit"
              disabled={sending}
              onPointerDown={(e) => {
                // Keep mobile soft keyboard open when tapping Send
                e.preventDefault();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
              }}
              aria-label={t(editingTarget ? 'Сохранить' : 'Отправить')}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl t-accent-btn disabled:opacity-40 hover:opacity-90 active:scale-95 transition-all cursor-pointer shrink-0 touch-manipulation"
            >
              <Send className="w-4 h-4" />
            </button>
          ) : allowMedia ? (
            <button
              type="button"
              onClick={() => void startVoiceRecording()}
              disabled={sending || slowModeLeftSec > 0}
              aria-label={t('Записать голосовое сообщение')}
              title={t('Голосовое сообщение')}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-all cursor-pointer shrink-0 touch-manipulation disabled:opacity-40"
            >
              <Mic className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled
              aria-label={t('Отправить')}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl t-accent-btn opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      )}
      </>
      )}
    </div>
    </>
  );
  }),
);

/* -------------------- Main ChatWindow -------------------- */

export const ChatWindow = React.memo(function ChatWindow({
  chat,
  messages,
  loadingMessages,
  currentUser,
  userDirectory,
  onBackMobile,
  onOpenChatInfo,
  onSendMessage,
  onSendAttachment,
  onSendSticker,
  onEditMessage,
  onDeleteMessage,
  onHideMessage,
  onToggleReaction,
  onPinMessage,
  onUnpinMessage,
  onForwardMessage,
  onVotePoll,
  onOpenCreatePoll,
  onTypingChange,
  onStartCall,
  callBusy = false,
  enterToSend = true,
  customEmojis,
  emojiPacks,
  savedEmojiPackIds,
  savedEmojiIds = [],
  stickerPacks,
  customStickers,
  savedStickerPackIds,
  onOpenCustomEmojiCreator,
  onOpenPackManager,
  onDeleteCustomEmoji,
  onToggleSavedEmoji,
  onToggleSavedEmojiPack,
  onDeleteCustomSticker,
  onToggleSavedStickerPack,
}: ChatWindowProps) {
  const { t } = useI18n();
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [editingTarget, setEditingTarget] = useState<Message | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pendingFileSignal, setPendingFileSignal] = useState<{ id: number; file: File } | null>(
    null,
  );
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );
  const [emojiPanelOpen, setEmojiPanelOpen] = useState(false);
  const [emojiPanelTab, setEmojiPanelTab] = useState<'emoji' | 'stickers'>('emoji');
  const [emojiPanelPinned, setEmojiPanelPinned] = useState<boolean>(() => readPinnedEmojiPanel());
  const [panelAssetMenu, setPanelAssetMenu] = useState<AssetActionMenuState | null>(null);
  const [panelError, setPanelError] = useState('');
  const [expandedReactions, setExpandedReactions] = useState(false);

  const [msgContextMenu, setMsgContextMenu] = useState<{
    msg: Message;
    x: number;
    y: number;
    isLatest: boolean;
    prevMsg: Message | null;
    isPinned: boolean;
    selectedText?: string;
  } | null>(null);
  const [deleteModalTarget, setDeleteModalTarget] = useState<{
    msg: Message;
    isLatest: boolean;
    prevMsg: Message | null;
    isPinned: boolean;
  } | null>(null);
  const [deleteForEveryone, setDeleteForEveryone] = useState(false);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [deleteMsgError, setDeleteMsgError] = useState('');
  const [copiedToast, setCopiedToast] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [searchMatchCursor, setSearchMatchCursor] = useState(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [lightbox, setLightbox] = useState<{ items: LightboxItem[]; index: number } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<ChatComposerHandle | null>(null);
  const msgContextMenuRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollMapRef = useRef<Record<string, SavedChatScroll>>(readScrollStore());
  const restoredForChatRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const lastBottomMsgIdRef = useRef<string | null>(null);
  const lastClientHeightRef = useRef<number>(0);
  const scrollRafRef = useRef<number | null>(null);
  const scrollSaveTimerRef = useRef<number | null>(null);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const activeChatIdRef = useRef<string | null>(chat?.id || null);
  activeChatIdRef.current = chat?.id || null;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const customEmojiMap = useMemo(() => {
    const map = new Map<string, CustomEmoji>();
    customEmojis.forEach((ce) => {
      if (!ce.archived) map.set(ce.id, ce);
    });
    return map;
  }, [customEmojis]);

  const savedEmojiPackSet = useMemo(() => new Set(savedEmojiPackIds), [savedEmojiPackIds]);
  const savedEmojiSet = useMemo(() => new Set(savedEmojiIds), [savedEmojiIds]);

  const availableReactionCustomEmojis = useMemo(() => {
    const packIds = new Set(
      emojiPacks
        .filter((p) => savedEmojiPackSet.has(p.id) || p.creatorId === currentUser.uid)
        .map((p) => p.id),
    );
    return customEmojis.filter(
      (ce) =>
        !ce.archived &&
        (ce.creatorId === currentUser.uid ||
          savedEmojiSet.has(ce.id) ||
          (ce.packId && packIds.has(ce.packId))),
    );
  }, [customEmojis, emojiPacks, savedEmojiPackSet, savedEmojiSet, currentUser.uid]);

  const handleToggleEmojiPanel = useCallback(() => {
    setEmojiPanelOpen((prev) => {
      const next = !prev;
      if (!isDesktop) {
        if (next) {
          composerRef.current?.blur();
        } else {
          composerRef.current?.focus({ preventScroll: true });
        }
      }
      return next;
    });
  }, [isDesktop]);

  const handleCloseEmojiPanel = useCallback(() => {
    setEmojiPanelOpen(false);
  }, []);

  const handleToggleEmojiPanelPin = useCallback(() => {
    setEmojiPanelPinned((prev) => {
      const next = !prev;
      writePinnedEmojiPanel(next);
      setEmojiPanelOpen(true);
      return next;
    });
  }, []);

  const persistScrollSnapshot = useCallback((chatId: string) => {
    const el = scrollContainerRef.current;
    if (!el || el.clientHeight === 0) return;
    if (restoredForChatRef.current !== chatId) return;

    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = dist <= 48;

    let anchorMsgId: string | undefined;
    let anchorOffset = 0;
    if (!atBottom) {
      for (const msg of messagesRef.current) {
        const node = msgRefs.current[msg.id];
        if (node && node.offsetTop + node.offsetHeight > el.scrollTop + 4) {
          anchorMsgId = msg.id;
          anchorOffset = node.offsetTop - el.scrollTop;
          break;
        }
      }
    }

    scrollMapRef.current[chatId] = {
      atBottom,
      scrollTop: el.scrollTop,
      anchorMsgId,
      anchorOffset,
    };
    writeScrollStore(scrollMapRef.current);
  }, []);

  const flushPendingScrollSave = useCallback(
    (chatId?: string | null) => {
      if (scrollSaveTimerRef.current !== null) {
        window.clearTimeout(scrollSaveTimerRef.current);
        scrollSaveTimerRef.current = null;
        if (chatId) {
          persistScrollSnapshot(chatId);
        }
      }
    },
    [persistScrollSnapshot],
  );

  useEffect(() => {
    const prevId = activeChatIdRef.current;
    return () => {
      flushPendingScrollSave(prevId);
    };
  }, [chat?.id, flushPendingScrollSave]);

  useEffect(() => {
    const handlePageHide = () => {
      flushPendingScrollSave(activeChatIdRef.current);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
      flushPendingScrollSave(activeChatIdRef.current);
    };
  }, [flushPendingScrollSave]);

  useEffect(() => {
    setReplyTarget(null);
    setEditingTarget(null);
    setMsgContextMenu(null);
    setExpandedReactions(false);
    setDeleteModalTarget(null);
    setDeleteForEveryone(false);
    setDeleteMsgError('');
    setShowInChatSearch(false);
    setInChatQuery('');
    setSearchMatchCursor(0);
    if (!(isDesktop && emojiPanelPinned)) {
      setEmojiPanelOpen(false);
    }
    restoredForChatRef.current = null;
    prevMsgCountRef.current = 0;
    lastBottomMsgIdRef.current = null;
  }, [chat?.id, isDesktop, emojiPanelPinned]);

  useEffect(() => {
    if (!msgContextMenu) {
      setExpandedReactions(false);
      return;
    }
    const closeMenu = () => {
      setExpandedReactions(false);
      setMsgContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (expandedReactions) {
          setExpandedReactions(false);
        } else {
          closeMenu();
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (msgContextMenuRef.current && !msgContextMenuRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [msgContextMenu, expandedReactions]);

  useEffect(() => {
    if (!deleteModalTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingMsg) {
        setDeleteModalTarget(null);
        setDeleteMsgError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteModalTarget, deletingMsg]);

  useEffect(() => {
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (lightbox) {
        e.preventDefault();
        setLightbox(null);
        return;
      }
      if (deleteModalTarget) {
        e.preventDefault();
        if (!deletingMsg) {
          setDeleteModalTarget(null);
          setDeleteMsgError('');
        }
        return;
      }
      if (msgContextMenu) {
        e.preventDefault();
        if (expandedReactions) {
          setExpandedReactions(false);
        } else {
          setMsgContextMenu(null);
        }
        return;
      }
      if (emojiPanelOpen && !panelAssetMenu && !(isDesktop && emojiPanelPinned)) {
        e.preventDefault();
        setEmojiPanelOpen(false);
        return;
      }
      if (showInChatSearch) {
        e.preventDefault();
        setShowInChatSearch(false);
        setInChatQuery('');
      }
    };
    window.addEventListener('ishak:back', onAppBack);
    return () => window.removeEventListener('ishak:back', onAppBack);
  }, [
    lightbox,
    deleteModalTarget,
    deletingMsg,
    msgContextMenu,
    expandedReactions,
    emojiPanelOpen,
    panelAssetMenu,
    isDesktop,
    emojiPanelPinned,
    showInChatSearch,
  ]);

  const applySavedScroll = useCallback((chatId: string) => {
    const el = scrollContainerRef.current;
    if (!el || el.clientHeight === 0) return false;
    const saved = scrollMapRef.current[chatId];
    if (!saved || saved.atBottom) {
      el.scrollTop = el.scrollHeight;
      setShowScrollBottom(false);
    } else {
      const anchorEl = saved.anchorMsgId ? msgRefs.current[saved.anchorMsgId] : null;
      if (anchorEl) {
        el.scrollTop = Math.max(0, anchorEl.offsetTop - (saved.anchorOffset ?? 0));
      } else {
        el.scrollTop = Math.min(el.scrollHeight, Math.max(0, saved.scrollTop));
      }
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollBottom(dist > 260);
    }
    return true;
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !chat?.id || loadingMessages) return;

    const messagesMatchChat = messages.length === 0 || messages[0]?.chatId === chat.id;
    if (!messagesMatchChat) return;

    const bottomId = messages[messages.length - 1]?.id || null;

    if (restoredForChatRef.current !== chat.id) {
      const raf = window.requestAnimationFrame(() => {
        if (applySavedScroll(chat.id)) {
          restoredForChatRef.current = chat.id;
          prevMsgCountRef.current = messages.length;
          lastBottomMsgIdRef.current = bottomId;
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const hasNewBottomMessage =
      messages.length > prevMsgCountRef.current ||
      (bottomId !== null && bottomId !== lastBottomMsgIdRef.current);

    if (hasNewBottomMessage) {
      const saved = scrollMapRef.current[chat.id];
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (!saved || saved.atBottom || distFromBottom < 240) {
        el.scrollTop = el.scrollHeight;
        scrollMapRef.current[chat.id] = { atBottom: true, scrollTop: el.scrollHeight };
        writeScrollStore(scrollMapRef.current);
        setShowScrollBottom(false);
      }
    }
    prevMsgCountRef.current = messages.length;
    lastBottomMsgIdRef.current = bottomId;
  }, [messages, chat?.id, loadingMessages, applySavedScroll]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const prevH = lastClientHeightRef.current;
      const nextH = el.clientHeight;
      lastClientHeightRef.current = nextH;
      if (prevH === 0 && nextH > 0 && chat?.id && !loadingMessages) {
        if (applySavedScroll(chat.id)) {
          restoredForChatRef.current = chat.id;
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [chat?.id, loadingMessages, applySavedScroll]);

  const handleScroll = useCallback(() => {
    setMsgContextMenu(null);
    const el = scrollContainerRef.current;
    const chatId = activeChatIdRef.current;
    if (!el || !chatId || loadingMessages || el.clientHeight === 0) return;
    if (restoredForChatRef.current !== chatId) return;

    if (scrollRafRef.current === null) {
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const container = scrollContainerRef.current;
        if (!container) return;
        const dist = container.scrollHeight - container.scrollTop - container.clientHeight;
        const shouldShow = dist > 260;
        setShowScrollBottom((prev) => (prev === shouldShow ? prev : shouldShow));
      });
    }

    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current);
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      scrollSaveTimerRef.current = null;
      persistScrollSnapshot(chatId);
    }, 200);
  }, [loadingMessages, persistScrollSnapshot]);

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    if (activeChatIdRef.current) {
      scrollMapRef.current[activeChatIdRef.current] = {
        atBottom: true,
        scrollTop: el.scrollHeight,
      };
      writeScrollStore(scrollMapRef.current);
    }
  }, []);

  const jumpToMessage = useCallback((messageId: string) => {
    const target = msgRefs.current[messageId];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    setTimeout(() => setHighlightedMsgId((prev) => (prev === messageId ? null : prev)), 1600);
  }, []);

  const registerMsgRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      msgRefs.current[id] = el;
    } else {
      delete msgRefs.current[id];
    }
  }, []);

  const directPeer = useMemo(() => {
    if (!chat || chat.type !== 'direct') return null;
    const peerId = chat.memberIds.find((id) => id !== currentUser.uid);
    if (!peerId) return null;
    const raw = userDirectory[peerId];
    return raw ? maskDeletedUser(raw) : null;
  }, [chat, currentUser.uid, userDirectory]);

  const isDirectPeerDeleted = Boolean(chat?.type === 'direct' && directPeer?.isDeleted);

  const normalizedSearchQuery = inChatQuery.trim().toLowerCase();

  const matchingSearchSet = useMemo(() => {
    if (!normalizedSearchQuery) return null;
    const matched = new Set<string>();
    for (const m of messages) {
      if (
        m.text.toLowerCase().includes(normalizedSearchQuery) ||
        m.attachmentName.toLowerCase().includes(normalizedSearchQuery)
      ) {
        matched.add(m.id);
      }
    }
    return matched;
  }, [normalizedSearchQuery, messages]);

  const matchingSearchIds = useMemo(
    () => (matchingSearchSet ? Array.from(matchingSearchSet) : []),
    [matchingSearchSet],
  );

  useEffect(() => {
    setSearchMatchCursor(0);
  }, [normalizedSearchQuery, matchingSearchIds.length]);

  const handleStepSearchMatch = useCallback(() => {
    if (matchingSearchIds.length === 0) return;
    const idx =
      (matchingSearchIds.length - 1 - (searchMatchCursor % matchingSearchIds.length) + matchingSearchIds.length) %
      matchingSearchIds.length;
    jumpToMessage(matchingSearchIds[idx]);
    setSearchMatchCursor((prev) => (prev + 1) % matchingSearchIds.length);
  }, [matchingSearchIds, searchMatchCursor, jumpToMessage]);

  const handleToggleSearch = useCallback(() => {
    setShowInChatSearch((v) => !v);
    setInChatQuery('');
    setSearchMatchCursor(0);
  }, []);

  const handleOpenLightbox = useCallback(
    (src: string, name: string, messageId?: string) => {
      const chatId = chat?.id || '';
      const imageMsgs = messages.filter((m) => m.attachmentType === 'image');
      if (imageMsgs.length > 0 && messageId && chatId) {
        const items: LightboxItem[] = imageMsgs.map((m) => ({
          id: m.id,
          src: m.id === messageId ? src : m.attachmentThumb || '',
          fallbackSrc: m.attachmentThumb || '',
          name: m.attachmentName || tr('Фото'),
          variant: 'image',
          loadSrc:
            m.id !== messageId && m.attachmentId
              ? () =>
                  loadMediaObjectUrl(
                    chatId,
                    m.attachmentId,
                    m.attachmentMime || 'image/webp',
                    'image',
                  )
              : undefined,
        }));
        const foundIdx = imageMsgs.findIndex((m) => m.id === messageId);
        setLightbox({ items, index: Math.max(0, foundIdx) });
        return;
      }
      setLightbox({
        items: [{ id: messageId || 'single', src, name: name || tr('Фото'), variant: 'image' }],
        index: 0,
      });
    },
    [chat?.id, messages],
  );

  const handleOpenContextMenu = useCallback(
    (
      msg: Message,
      clientX: number,
      clientY: number,
      isLatest: boolean,
      prevMsg: Message | null,
      isPinned: boolean,
      selectedText?: string,
    ) => {
      setMsgContextMenu({ msg, x: clientX, y: clientY, isLatest, prevMsg, isPinned, selectedText });
    },
    [],
  );

  const handleReply = useCallback(
    (msg: Message) => {
      if (isDirectPeerDeleted) return;
      setEditingTarget(null);
      setReplyTarget(msg);
      setFocusTrigger((v) => v + 1);
    },
    [isDirectPeerDeleted],
  );

  const handleCopyText = useCallback(async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 1600);
    } catch {
      // Clipboard blocked
    }
  }, []);

  const handleMessagesCopy = useCallback((e: React.ClipboardEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;
    const copied = serializeDomNodeToCopyText(range.cloneContents());
    if (!copied) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', copied);
  }, []);

  const handleTogglePin = useCallback(
    (msg: Message, isPinned: boolean) => {
      if (isPinned) {
        void onUnpinMessage();
      } else {
        void onPinMessage(msg.id, msg.text || msg.attachmentName || tr('Вложение'));
      }
    },
    [onPinMessage, onUnpinMessage],
  );

  const handleStartEdit = useCallback(
    (msg: Message) => {
      if (isDirectPeerDeleted) return;
      setReplyTarget(null);
      setEditingTarget(msg);
      setFocusTrigger((v) => v + 1);
    },
    [isDirectPeerDeleted],
  );

  const handleToggleMsgReaction = useCallback(
    (msg: Message, key: ReactionKey) => {
      void onToggleReaction(msg, key);
    },
    [onToggleReaction],
  );

  const handleClearReply = useCallback(() => setReplyTarget(null), []);
  const handleClearEditing = useCallback(() => setEditingTarget(null), []);

  const handleInspectCustomSticker = useCallback(
    (stickerId: string) => {
      if (!stickerId.startsWith('cstk_')) return;
      const found = customStickers.find((s) => s.id === stickerId);
      onOpenPackManager('sticker', found?.packId || undefined);
    },
    [customStickers, onOpenPackManager],
  );

  if (!chat) {
    return (
      <main className="h-full w-full min-h-0 min-w-0 overflow-hidden flex flex-col items-center justify-center t-chat-wallpaper p-8 text-center">
        <div className="max-w-xs">
          <h2 className="text-base font-medium t-text-primary mb-1">{t('Выберите чат')}</h2>
          <p className="text-xs t-text-muted">
            {t('Откройте переписку слева или найдите собеседника через поиск')}
          </p>
        </div>
      </main>
    );
  }

  const latestMessageId = messages[messages.length - 1]?.id;

  const showDockedLeftPanel = isDesktop && emojiPanelOpen && emojiPanelPinned;
  const showMobileKeyboardPanel = !isDesktop && emojiPanelOpen;

  return (
    <main
      className="h-full w-full min-h-0 min-w-0 overflow-hidden flex flex-row t-chat-wallpaper relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (isDirectPeerDeleted) return;
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (isDirectPeerDeleted) return;
        const file = e.dataTransfer.files?.[0];
        if (file) {
          setPendingFileSignal({ id: Date.now(), file });
        }
      }}
    >
      {/* Desktop Docked-Left Emoji & Sticker Panel */}
      {showDockedLeftPanel && (
        <EmojiStickerPanel
          mode="docked-left"
          tab={emojiPanelTab}
          onTabChange={setEmojiPanelTab}
          disableStickers={Boolean(editingTarget)}
          pinned
          onTogglePin={handleToggleEmojiPanelPin}
          onClose={handleCloseEmojiPanel}
          currentUserId={currentUser.uid}
          customEmojis={customEmojis}
          emojiPacks={emojiPacks}
          savedEmojiPackIds={savedEmojiPackIds}
          savedEmojiIds={savedEmojiIds}
          stickerPacks={stickerPacks}
          customStickers={customStickers}
          savedStickerPackIds={savedStickerPackIds}
          onInsertEmoji={(em) => composerRef.current?.insertEmoji(em, { focus: true })}
          onInsertCustomEmoji={(id) =>
            composerRef.current?.insertCustomEmoji(id, { focus: true })
          }
          onSendSticker={(id, label, thumb) =>
            void composerRef.current?.sendSticker(id, label, thumb)
          }
          onOpenCustomEmojiCreator={onOpenCustomEmojiCreator}
          onOpenPackManager={onOpenPackManager}
          onDeleteCustomEmoji={onDeleteCustomEmoji}
          onToggleSavedEmoji={onToggleSavedEmoji}
          onToggleSavedEmojiPack={onToggleSavedEmojiPack}
          onDeleteCustomSticker={onDeleteCustomSticker}
          onToggleSavedStickerPack={onToggleSavedStickerPack}
          onOpenAssetMenu={setPanelAssetMenu}
          onError={setPanelError}
        />
      )}

      {/* Right / Main Chat Column */}
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col relative overflow-hidden">
      {/* Drag & Drop Overlay */}
      {dragOver && (
        <div className="absolute inset-0 z-40 bg-white/90 dark:bg-[#0C0C0E]/90 border-2 border-dashed border-neutral-400 dark:border-neutral-600 m-3 rounded-2xl flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-7 h-7 text-neutral-800 dark:text-neutral-200 mb-2" />
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            {t('Отпустите файл, чтобы прикрепить')}
          </p>
        </div>
      )}

      {/* Chat Header */}
      <ChatHeader
        chat={chat}
        currentUserId={currentUser.uid}
        directPeer={directPeer}
        userDirectory={userDirectory}
        onBackMobile={onBackMobile}
        onOpenChatInfo={onOpenChatInfo}
        onStartCall={onStartCall}
        callBusy={callBusy}
        showInChatSearch={showInChatSearch}
        onToggleSearch={handleToggleSearch}
      />

      {/* In-Chat Search Bar */}
      {showInChatSearch && (
        <div className="w-full min-w-0 px-4 sm:px-5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#141417] flex items-center gap-2 shrink-0">
          <Search className="w-4 h-4 text-neutral-400 shrink-0" />
          <input
            type="text"
            name="ishak_inchat_lookup"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            aria-autocomplete="none"
            value={inChatQuery}
            onChange={(e) => setInChatQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchingSearchIds.length > 0) {
                e.preventDefault();
                handleStepSearchMatch();
              } else if (e.key === 'Escape') {
                setShowInChatSearch(false);
                setInChatQuery('');
              }
            }}
            placeholder={t('Поиск по сообщениям...')}
            autoFocus
            className="flex-1 min-w-0 bg-transparent text-sm text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none"
          />
          {inChatQuery && (
            <span className="text-xs text-neutral-500 font-mono-tabular shrink-0">
              {matchingSearchIds.length}
            </span>
          )}
          {matchingSearchIds.length > 0 && (
            <button
              type="button"
              onClick={handleStepSearchMatch}
              className="px-2.5 py-1 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-white dark:hover:bg-neutral-800 cursor-pointer shrink-0"
            >
              {t('Перейти')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowInChatSearch(false);
              setInChatQuery('');
            }}
            aria-label={t('Закрыть поиск')}
            className="p-1.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {chat.pinnedMessageId && chat.pinnedMessageText && (
        <div className="w-full min-w-0 px-4 sm:px-5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#141417] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => jumpToMessage(chat.pinnedMessageId)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer hover:opacity-80"
          >
            <Pin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                {t('Закреплено')}
              </div>
              <div className="text-xs text-neutral-900 dark:text-neutral-100 truncate">
                {renderTextWithAppleEmojis(chat.pinnedMessageText, 14, false)}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => void onUnpinMessage()}
            aria-label={t('Открепить')}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <PinOff className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onCopy={handleMessagesCopy}
        className="flex-1 w-full min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-3 sm:px-6 pt-6 pb-4 space-y-1 t-chat-wallpaper"
      >
        {loadingMessages ? (
          <div className="space-y-3 py-4">
            <div className="h-12 w-56 rounded-2xl bg-neutral-100 dark:bg-neutral-900 animate-pulse" />
            <div className="h-12 w-64 ml-auto rounded-2xl bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
            <div className="h-12 w-48 rounded-2xl bg-neutral-100 dark:bg-neutral-900 animate-pulse" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
              {t('Сообщений пока нет')}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;

            const showDateDivider =
              !prevMsg || getDateKey(prevMsg.createdAt) !== getDateKey(msg.createdAt);

            const isSameSenderAsPrev = Boolean(
              prevMsg &&
                !showDateDivider &&
                prevMsg.senderId === msg.senderId &&
                Math.abs(getMillis(msg.createdAt) - getMillis(prevMsg.createdAt)) < 180000,
            );

            const isSameSenderAsNext = Boolean(
              nextMsg &&
                getDateKey(nextMsg.createdAt) === getDateKey(msg.createdAt) &&
                nextMsg.senderId === msg.senderId &&
                Math.abs(getMillis(nextMsg.createdAt) - getMillis(msg.createdAt)) < 180000,
            );

            const isSearchMatch = Boolean(matchingSearchSet?.has(msg.id));
            const isPinned = chat.pinnedMessageId === msg.id;
            const senderProfile =
              chat.type === 'group'
                ? msg.senderId === currentUser.uid
                  ? currentUser
                  : userDirectory[msg.senderId]
                : undefined;
            const peerReadMs =
              chat.type === 'direct' && directPeer
                ? chat.readAt?.[directPeer.uid] || 0
                : chat.type === 'group' && chat.readAt
                  ? Math.max(
                      0,
                      ...Object.entries(chat.readAt)
                        .filter(([uid]) => uid !== currentUser.uid)
                        .map(([, ts]) => ts || 0),
                    )
                  : 0;
            const isRead =
              msg.senderId === currentUser.uid &&
              chat.type !== 'notes' &&
              peerReadMs >= getMillis(msg.createdAt);

            return (
              <MessageRow
                key={msg.id}
                chatId={chat.id}
                chatType={chat.type}
                msg={msg}
                prevMsg={prevMsg}
                currentUserId={currentUser.uid}
                senderProfile={senderProfile}
                userDirectory={userDirectory}
                customEmojiMap={customEmojiMap}
                showDateDivider={showDateDivider}
                isSameSenderAsPrev={isSameSenderAsPrev}
                isSameSenderAsNext={isSameSenderAsNext}
                isSearchMatch={isSearchMatch}
                isHighlighted={highlightedMsgId === msg.id}
                isPinned={isPinned}
                isLatest={idx === messages.length - 1}
                isRead={isRead}
                contextMenuActive={msgContextMenu?.msg.id === msg.id}
                registerMsgRef={registerMsgRef}
                onJumpToMessage={jumpToMessage}
                onOpenLightbox={handleOpenLightbox}
                onReply={handleReply}
                onOpenContextMenu={handleOpenContextMenu}
                onToggleReaction={handleToggleMsgReaction}
                onVotePoll={onVotePoll}
                onInspectCustomSticker={handleInspectCustomSticker}
              />
            );
          })
        )}
      </div>

      {/* Copy Toast */}
      {copiedToast && (
        <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-xl bg-neutral-950/90 dark:bg-white/95 text-white dark:text-neutral-950 text-xs font-medium shadow-lg flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" />
          <span>{t('Скопировано')}</span>
        </div>
      )}

      {/* Right-Click / Long-Press Message Context Menu */}
      {msgContextMenu && (
        <div
          ref={msgContextMenuRef}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            position: 'fixed',
            left: `${Math.min(
              Math.max(8, msgContextMenu.x),
              Math.max(
                8,
                (typeof window !== 'undefined' ? window.innerWidth : 400) -
                  (expandedReactions ? 320 : 284),
              ),
            )}px`,
            top: `${Math.min(
              Math.max(8, msgContextMenu.y),
              Math.max(
                8,
                (typeof window !== 'undefined' ? window.innerHeight : 600) -
                  (expandedReactions ? 370 : 350),
              ),
            )}px`,
          }}
          className={`z-50 rounded-2xl bg-white dark:bg-[#141417] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-1.5 text-xs animate-popover-in ${
            expandedReactions ? 'w-[310px] max-w-[calc(100vw-16px)]' : 'w-[276px] space-y-0.5'
          }`}
        >
          {expandedReactions ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setExpandedReactions(false)}
                  className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-lg text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t('Реакции')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExpandedReactions(false);
                    setMsgContextMenu(null);
                  }}
                  aria-label={t('Закрыть')}
                  className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="max-h-[300px] overflow-y-auto px-0.5 pb-1 space-y-2.5">
                {availableReactionCustomEmojis.length > 0 && (
                  <div>
                    <div className="px-1 mb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      {t('Свои эмодзи')}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {availableReactionCustomEmojis.map((ce) => {
                        const rKey = makeCustomReactionKey(ce.id);
                        const iVoted = hasUserVotedReaction(
                          msgContextMenu.msg.reactions,
                          rKey,
                          currentUser.uid,
                        );
                        return (
                          <button
                            key={ce.id}
                            type="button"
                            title={formatCustomEmojiDisplayName(ce)}
                            onClick={() => {
                              handleToggleMsgReaction(msgContextMenu.msg, rKey);
                              setExpandedReactions(false);
                              setMsgContextMenu(null);
                            }}
                            className={`aspect-square flex items-center justify-center rounded-xl transition-transform hover:scale-110 active:scale-90 cursor-pointer ${
                              iVoted
                                ? 'bg-neutral-950/10 dark:bg-white/20 ring-1 ring-neutral-950/30 dark:ring-white/40'
                                : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
                            }`}
                          >
                            <img
                              src={ce.imageUrl}
                              alt={formatCustomEmojiDisplayName(ce)}
                              draggable={false}
                              className="w-6 h-6 object-contain rounded-[5px] pointer-events-none select-none"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  {availableReactionCustomEmojis.length > 0 && (
                    <div className="px-1 mb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      {t('Все реакции')}
                    </div>
                  )}
                  <div className="grid grid-cols-7 gap-1">
                    {TELEGRAM_REACTION_EMOJIS.map((emoji) => {
                      const iVoted = hasUserVotedReaction(
                        msgContextMenu.msg.reactions,
                        emoji,
                        currentUser.uid,
                      );
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            handleToggleMsgReaction(msgContextMenu.msg, emoji);
                            setExpandedReactions(false);
                            setMsgContextMenu(null);
                          }}
                          className={`aspect-square flex items-center justify-center rounded-xl transition-transform hover:scale-110 active:scale-90 cursor-pointer ${
                            iVoted
                              ? 'bg-neutral-950/10 dark:bg-white/20 ring-1 ring-neutral-950/30 dark:ring-white/40'
                              : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <AppleEmoji emoji={emoji} size={22} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
          {/* Quick Reaction Strip + Expand Button */}
          <div className="flex items-center justify-between gap-0.5 px-1.5 py-1 rounded-full bg-neutral-100/90 dark:bg-neutral-900/90 mb-1.5">
            {REACTION_OPTIONS.map((opt) => {
              const iVoted = hasUserVotedReaction(
                msgContextMenu.msg.reactions,
                opt.key,
                currentUser.uid,
              );
              return (
                <button
                  key={opt.key}
                  type="button"
                  title={t(opt.label)}
                  onClick={() => {
                    handleToggleMsgReaction(msgContextMenu.msg, opt.key);
                    setMsgContextMenu(null);
                  }}
                  className={`w-7 h-7 flex items-center justify-center rounded-full transition-transform hover:scale-115 active:scale-90 cursor-pointer ${
                    iVoted
                      ? 'bg-white dark:bg-neutral-700 shadow-sm ring-1 ring-neutral-950/15 dark:ring-white/25'
                      : 'hover:bg-white/70 dark:hover:bg-neutral-800'
                  }`}
                >
                  <AppleEmoji emoji={opt.emoji} size={19} />
                </button>
              );
            })}
            <button
              type="button"
              title={t('Все реакции')}
              aria-label={t('Все реакции')}
              onClick={() => setExpandedReactions(true)}
              className="w-7 h-7 flex items-center justify-center rounded-full bg-neutral-200/80 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300/80 dark:hover:bg-neutral-700 transition-transform active:scale-90 cursor-pointer shrink-0"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isDirectPeerDeleted && (
            <button
              type="button"
              onClick={() => {
                handleReply(msgContextMenu.msg);
                setMsgContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <span>{t('Ответить')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onForwardMessage(msgContextMenu.msg);
              setMsgContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <Forward className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span>{t('Переслать')}</span>
          </button>

          {msgContextMenu.selectedText ? (
            <button
              type="button"
              onClick={() => {
                void handleCopyText(msgContextMenu.selectedText || '');
                setMsgContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <span>{t('Копировать выделенное')}</span>
            </button>
          ) : null}

          {msgContextMenu.msg.attachmentType !== 'sticker' &&
            (msgContextMenu.msg.text || msgContextMenu.msg.attachmentName) && (
              <button
                type="button"
                onClick={() => {
                  void handleCopyText(
                    msgContextMenu.msg.text || msgContextMenu.msg.attachmentName,
                  );
                  setMsgContextMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span>{t(msgContextMenu.selectedText ? 'Копировать всё' : 'Копировать')}</span>
              </button>
            )}

          {canUserPinMessages(chat, currentUser.uid) && (
            <button
              type="button"
              onClick={() => {
                handleTogglePin(msgContextMenu.msg, msgContextMenu.isPinned);
                setMsgContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {msgContextMenu.isPinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span>{t('Открепить')}</span>
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span>{t('Закрепить')}</span>
                </>
              )}
            </button>
          )}

          {!isDirectPeerDeleted &&
            msgContextMenu.msg.senderId === currentUser.uid &&
            msgContextMenu.msg.text &&
            msgContextMenu.msg.attachmentType !== 'sticker' && (
              <>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
                <button
                  type="button"
                  onClick={() => {
                    handleStartEdit(msgContextMenu.msg);
                    setMsgContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  <span>{t('Редактировать')}</span>
                </button>
              </>
            )}

          <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
          <button
            type="button"
            onClick={() => {
              setDeleteModalTarget({
                msg: msgContextMenu.msg,
                isLatest: msgContextMenu.isLatest,
                prevMsg: msgContextMenu.prevMsg,
                isPinned: msgContextMenu.isPinned,
              });
              setDeleteForEveryone(chat.type === 'notes');
              setDeleteMsgError('');
              setMsgContextMenu(null);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('Удалить')}</span>
          </button>
            </>
          )}
        </div>
      )}

      {/* Separate Delete Confirmation Modal */}
      {deleteModalTarget && (() => {
        const canDeleteForEveryone =
          chat.type === 'notes' ||
          chat.type === 'direct' ||
          deleteModalTarget.msg.senderId === currentUser.uid ||
          canUserDeleteOthersMessages(chat, currentUser.uid);
        const peerName =
          (directPeer?.isDeleted ? t(directPeer.displayName) : directPeer?.displayName) ||
          (chat.createdBy === currentUser.uid ? chat.name : t('собеседника'));

        const confirmDelete = async () => {
          if (deletingMsg) return;
          setDeletingMsg(true);
          setDeleteMsgError('');
          try {
            if (canDeleteForEveryone && (deleteForEveryone || chat.type === 'notes')) {
              await onDeleteMessage(
                deleteModalTarget.msg.id,
                deleteModalTarget.isLatest,
                deleteModalTarget.prevMsg,
                deleteModalTarget.isPinned,
                deleteModalTarget.msg.attachmentId,
                deleteModalTarget.msg.attachmentType,
              );
            } else {
              await onHideMessage(deleteModalTarget.msg.id);
            }
            setDeleteModalTarget(null);
          } catch (err) {
            setDeleteMsgError(
              err instanceof Error ? err.message : t('Не удалось удалить сообщение'),
            );
          } finally {
            setDeletingMsg(false);
          }
        };

        return (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget && !deletingMsg) {
                setDeleteModalTarget(null);
                setDeleteMsgError('');
              }
            }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-msg-dialog-title"
              className="w-full max-w-[360px] rounded-2xl bg-white dark:bg-[#121215] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-5 animate-modal-pop"
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="delete-msg-dialog-title"
                  className="text-base font-semibold text-neutral-950 dark:text-neutral-50 leading-snug"
                >
                  {t(
                    canDeleteForEveryone
                      ? 'Удалить это сообщение?'
                      : 'Удалить это сообщение у себя?',
                  )}
                </h2>
                <button
                  type="button"
                  disabled={deletingMsg}
                  aria-label={t('Закрыть')}
                  onClick={() => {
                    setDeleteModalTarget(null);
                    setDeleteMsgError('');
                  }}
                  className="p-1 -m-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {canDeleteForEveryone && chat.type !== 'notes' && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={deleteForEveryone}
                  disabled={deletingMsg}
                  onClick={() => setDeleteForEveryone((v) => !v)}
                  className="mt-4 w-full flex items-center gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] text-left text-sm text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/80 dark:hover:bg-[#1C1C22] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                      deleteForEveryone
                        ? 'bg-neutral-950 border-neutral-950 text-white dark:bg-white dark:border-white dark:text-neutral-950'
                        : 'border-neutral-400 dark:border-neutral-600 bg-transparent'
                    }`}
                  >
                    {deleteForEveryone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </span>
                  <span className="truncate">
                    {chat.type === 'direct'
                      ? t('Также удалить для {name}', { name: peerName })
                      : t('Также удалить для всех участников')}
                  </span>
                </button>
              )}

              {deleteMsgError && (
                <p className="mt-3 text-xs text-red-600 dark:text-red-400">{deleteMsgError}</p>
              )}

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={() => {
                    setDeleteModalTarget(null);
                    setDeleteMsgError('');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-40"
                >
                  {t('Отмена')}
                </button>
                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={() => void confirmDelete()}
                  className="px-4 py-2 rounded-xl text-xs font-medium bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-40"
                >
                  {t(deletingMsg ? 'Удаление...' : 'Удалить')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label={t('Вниз')}
          className={`absolute right-5 w-10 h-10 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all cursor-pointer z-10 ${
            showMobileKeyboardPanel
              ? 'bottom-[calc(min(310px,42dvh)+76px)]'
              : 'bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5.25rem))] md:bottom-24'
          }`}
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}

      {panelError && (
        <div className="mx-3 sm:mx-5 mb-2 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2 shrink-0">
          <span className="truncate">{panelError}</span>
          <button
            type="button"
            onClick={() => setPanelError('')}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Composer */}
      <ChatComposer
        ref={composerRef}
        chatId={chat.id}
        chatType={chat.type}
        currentUserId={currentUser.uid}
        latestMessageId={latestMessageId}
        enterToSend={enterToSend}
        isPeerDeleted={isDirectPeerDeleted}
        isFrozen={Boolean(chat.type === 'group' && chat.frozen)}
        muteUntilMs={chat.type === 'group' ? getUserMuteExpiry(chat, currentUser.uid) : 0}
        allowText={
          chat.type !== 'group' ||
          isGroupAdmin(chat, currentUser.uid) ||
          getEffectiveMemberPermissions(chat).sendText
        }
        allowMedia={
          chat.type !== 'group' ||
          isGroupAdmin(chat, currentUser.uid) ||
          getEffectiveMemberPermissions(chat).sendMedia
        }
        allowLinks={
          chat.type !== 'group' ||
          isGroupAdmin(chat, currentUser.uid) ||
          getEffectiveMemberPermissions(chat).sendLinks
        }
        slowModeSec={
          chat.type === 'group' && !isGroupAdmin(chat, currentUser.uid)
            ? chat.slowModeSec || 0
            : 0
        }
        lastSentMs={chat.type === 'group' ? chat.lastSentAt?.[currentUser.uid] || 0 : 0}
        isDesktop={isDesktop}
        emojiPanelOpen={emojiPanelOpen}
        emojiPanelTab={emojiPanelTab}
        emojiPanelPinned={emojiPanelPinned}
        onToggleEmojiPanel={handleToggleEmojiPanel}
        onCloseEmojiPanel={handleCloseEmojiPanel}
        onEmojiPanelTabChange={setEmojiPanelTab}
        onToggleEmojiPanelPin={handleToggleEmojiPanelPin}
        onOpenAssetMenu={setPanelAssetMenu}
        hasAssetMenu={Boolean(panelAssetMenu)}
        replyTarget={replyTarget}
        editingTarget={editingTarget}
        pendingFileSignal={pendingFileSignal}
        focusTrigger={focusTrigger}
        customEmojis={customEmojis}
        emojiPacks={emojiPacks}
        savedEmojiPackIds={savedEmojiPackIds}
        savedEmojiIds={savedEmojiIds}
        stickerPacks={stickerPacks}
        customStickers={customStickers}
        savedStickerPackIds={savedStickerPackIds}
        onOpenCustomEmojiCreator={onOpenCustomEmojiCreator}
        onOpenPackManager={onOpenPackManager}
        onDeleteCustomEmoji={onDeleteCustomEmoji}
        onToggleSavedEmoji={onToggleSavedEmoji}
        onToggleSavedEmojiPack={onToggleSavedEmojiPack}
        onDeleteCustomSticker={onDeleteCustomSticker}
        onToggleSavedStickerPack={onToggleSavedStickerPack}
        onClearReply={handleClearReply}
        onClearEditing={handleClearEditing}
        onSendMessage={onSendMessage}
        onSendAttachment={onSendAttachment}
        onSendSticker={onSendSticker}
        onEditMessage={onEditMessage}
        onScrollToBottom={scrollToBottom}
        onOpenCreatePoll={onOpenCreatePoll}
        onTypingChange={onTypingChange}
      />

      {/* Mobile Keyboard-Replacement Emoji & Sticker Panel */}
      {showMobileKeyboardPanel && (
        <EmojiStickerPanel
          mode="mobile-keyboard"
          tab={emojiPanelTab}
          onTabChange={setEmojiPanelTab}
          disableStickers={Boolean(editingTarget)}
          onClose={handleCloseEmojiPanel}
          currentUserId={currentUser.uid}
          customEmojis={customEmojis}
          emojiPacks={emojiPacks}
          savedEmojiPackIds={savedEmojiPackIds}
          savedEmojiIds={savedEmojiIds}
          stickerPacks={stickerPacks}
          customStickers={customStickers}
          savedStickerPackIds={savedStickerPackIds}
          onInsertEmoji={(em) => composerRef.current?.insertEmoji(em, { focus: false })}
          onInsertCustomEmoji={(id) =>
            composerRef.current?.insertCustomEmoji(id, { focus: false })
          }
          onSendSticker={(id, label, thumb) =>
            void composerRef.current?.sendSticker(id, label, thumb)
          }
          onOpenCustomEmojiCreator={onOpenCustomEmojiCreator}
          onOpenPackManager={onOpenPackManager}
          onDeleteCustomEmoji={onDeleteCustomEmoji}
          onToggleSavedEmoji={onToggleSavedEmoji}
          onToggleSavedEmojiPack={onToggleSavedEmojiPack}
          onDeleteCustomSticker={onDeleteCustomSticker}
          onToggleSavedStickerPack={onToggleSavedStickerPack}
          onOpenAssetMenu={setPanelAssetMenu}
          onError={setPanelError}
        />
      )}

      <AssetActionMenu
        menu={panelAssetMenu}
        onClose={() => setPanelAssetMenu(null)}
        onError={(msg) => setPanelError(msg)}
      />

      <ImageLightbox
        items={lightbox?.items}
        initialIndex={lightbox?.index || 0}
        onClose={() => setLightbox(null)}
      />
      </div>
    </main>
  );
});
