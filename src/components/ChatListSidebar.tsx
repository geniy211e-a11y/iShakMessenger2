import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Eraser,
  Globe,
  Loader2,
  LogOut,
  Pin,
  PinOff,
  Search,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SavedAccountEntry } from '../services/multiAccount';
import { Chat, ChatFilter, GroupHandleLookup, HandleLookup, PublicUser } from '../types';
import {
  DELETED_ACCOUNT_AVATAR_COLOR,
  DELETED_ACCOUNT_NAME,
  formatChatListTime,
  getMillis,
  maskDeletedUser,
} from '../utils/format';
import { renderTextWithAppleEmojis } from './AppleEmoji';
import { ConfirmActionModal } from './ConfirmActionModal';
import { LogoMark } from './LogoMark';
import { PWAInstallButton } from './PWAInstallButton';
import { UserAvatar } from './UserAvatar';
import { useI18n } from '../i18n';
import { UserNameWithBadge } from './UserIdentity';

interface ChatListSidebarProps {
  currentUser: PublicUser;
  chats: Chat[];
  activeChatId: string | null;
  userDirectory: Record<string, PublicUser>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  filter: ChatFilter;
  onFilterChange: (f: ChatFilter) => void;
  onSelectChat: (chatId: string) => void;
  onSearchUsers: (query: string) => Promise<HandleLookup[]>;
  onSelectGlobalUser: (user: HandleLookup) => Promise<void>;
  onOpenCreateGroup: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => Promise<void>;
  loadingChats: boolean;
  pinnedChatIds: string[];
  onTogglePinChat: (chatId: string) => void;
  onClearChatHistory: (chat: Chat) => Promise<void>;
  onLeaveOrDeleteChat: (chat: Chat) => Promise<void>;
  onMarkChatRead: (chat: Chat) => Promise<void>;
  isAppAdmin?: boolean;
  onOpenAdminPanel?: () => void;
  onSearchPublicGroups?: (query: string) => Promise<GroupHandleLookup[]>;
  onSelectPublicGroup?: (group: GroupHandleLookup) => Promise<void>;
  savedAccounts?: SavedAccountEntry[];
  onSwitchAccount?: (account: SavedAccountEntry) => void;
  onAddAccount?: () => void;
}

const FILTER_TABS: { id: ChatFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'direct', label: 'Личные' },
  { id: 'group', label: 'Группы' },
  { id: 'notes', label: 'Заметки' },
];

interface ResolvedChatRowMeta {
  peerId: string;
  title: string;
  subtitle: string;
  avatarColor: string;
  avatarSrc: string;
  nameColor?: string;
  nameFont?: string;
  badgeEmoji?: string;
  isVerified?: boolean;
  staffRole?: string;
  isDeleted?: boolean;
  kind: 'user' | 'group' | 'notes';
}

interface ChatContextMenuState {
  chat: Chat;
  title: string;
  x: number;
  y: number;
  isPinned: boolean;
  hasUnread: boolean;
  canClearHistory: boolean;
}

interface ChatListRowProps {
  chat: Chat;
  meta: ResolvedChatRowMeta;
  isActive: boolean;
  isPinned: boolean;
  isTyping: boolean;
  hasUnread: boolean;
  isOutgoingRead: boolean;
  currentUserId: string;
  onSelectChat: (chatId: string) => void;
  onOpenChatMenu: (
    chat: Chat,
    title: string,
    x: number,
    y: number,
    isPinned: boolean,
    hasUnread: boolean,
  ) => void;
}

const ChatListRow = React.memo(function ChatListRow({
  chat,
  meta,
  isActive,
  isPinned,
  isTyping,
  hasUnread,
  isOutgoingRead,
  currentUserId,
  onSelectChat,
  onOpenChatMenu,
}: ChatListRowProps) {
  const { t } = useI18n();
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const isOutgoingLast =
    chat.type !== 'notes' &&
    Boolean(chat.lastMessageText) &&
    chat.lastMessageSenderId === currentUserId;

  const previewSender =
    chat.type === 'notes'
      ? ''
      : isOutgoingLast
        ? `${t('Вы')}: `
        : chat.type === 'group' && chat.lastMessageSenderName && chat.lastMessageText
          ? `${chat.lastMessageSenderName}: `
          : '';

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (longPressFiredRef.current) {
          longPressFiredRef.current = false;
          return;
        }
        onSelectChat(chat.id);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpenChatMenu(chat, meta.title, e.clientX, e.clientY, isPinned, hasUnread);
      }}
      onTouchStart={(e) => {
        if (e.touches.length !== 1) {
          clearLongPress();
          return;
        }
        const t = e.touches[0];
        longPressFiredRef.current = false;
        touchStartPosRef.current = { x: t.clientX, y: t.clientY };
        clearLongPress();
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          longPressFiredRef.current = true;
          try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(15);
            }
          } catch {
            // ignore
          }
          onOpenChatMenu(chat, meta.title, t.clientX, t.clientY, isPinned, hasUnread);
        }, 460);
      }}
      onTouchMove={(e) => {
        const start = touchStartPosRef.current;
        const t = e.touches[0];
        if (!start || !t || e.touches.length !== 1) {
          clearLongPress();
          return;
        }
        if (Math.abs(t.clientX - start.x) > 12 || Math.abs(t.clientY - start.y) > 12) {
          clearLongPress();
        }
      }}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectChat(chat.id);
        }
      }}
      className={`group w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-all duration-150 active:scale-[0.988] cursor-pointer select-none touch-manipulation ${
        isActive ? 't-chat-row-active' : 't-chat-row'
      }`}
    >
      <UserAvatar
        name={meta.title}
        src={meta.avatarSrc}
        color={meta.avatarColor}
        kind={meta.kind}
        deleted={meta.isDeleted}
        size="md"
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <div className="flex items-center gap-1 min-w-0">
            <UserNameWithBadge
              name={meta.title}
              nameColor={meta.nameColor}
              nameFont={meta.nameFont}
              badgeEmoji={meta.badgeEmoji}
              isVerified={meta.isVerified}
              staffRole={meta.staffRole}
              badgeSize={17}
              className="text-sm font-medium t-text-primary"
            />
            {isPinned && (
              <Pin className="w-3 h-3 t-text-muted shrink-0 opacity-75" />
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isOutgoingLast && chat.type === 'direct' && (
              isOutgoingRead ? (
                <CheckCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Check className="w-3.5 h-3.5 t-text-muted opacity-70 shrink-0" />
              )
            )}
            <span className="text-[11px] t-text-muted font-mono-tabular">
              {formatChatListTime(chat.lastMessageAt || chat.updatedAt)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="text-xs t-text-muted truncate flex-1 min-w-0">
            {isTyping ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                {t('печатает...')}
              </span>
            ) : chat.lastMessageText ? (
              <>
                {previewSender && (
                  <span className="t-text-primary font-medium opacity-85">{previewSender}</span>
                )}
                {renderTextWithAppleEmojis(chat.lastMessageText, 14, false)}
              </>
            ) : (
              <span className="opacity-70">{t('Нет сообщений')}</span>
            )}
          </div>

          {hasUnread && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: 'var(--t-accent)' }}
              title={t('Новое сообщение')}
            />
          )}
        </div>
      </div>
    </div>
  );
});

export const ChatListSidebar = React.memo(function ChatListSidebar({
  currentUser,
  chats,
  activeChatId,
  userDirectory,
  searchQuery,
  onSearchChange,
  filter,
  onFilterChange,
  onSelectChat,
  onSearchUsers,
  onSelectGlobalUser,
  onOpenCreateGroup,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  loadingChats,
  pinnedChatIds,
  onTogglePinChat,
  onClearChatHistory,
  onLeaveOrDeleteChat,
  onMarkChatRead,
  isAppAdmin = false,
  onOpenAdminPanel,
  onSearchPublicGroups,
  onSelectPublicGroup,
  savedAccounts = [],
  onSwitchAccount,
  onAddAccount,
}: ChatListSidebarProps) {
  const { t, tp } = useI18n();
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [globalUsers, setGlobalUsers] = useState<HandleLookup[]>([]);
  const [publicGroups, setPublicGroups] = useState<GroupHandleLookup[]>([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [openingUid, setOpeningUid] = useState<string | null>(null);
  const [openingGroupId, setOpeningGroupId] = useState<string | null>(null);
  const [openError, setOpenError] = useState('');

  const [chatMenu, setChatMenu] = useState<ChatContextMenuState | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    action: 'clear' | 'delete';
    chat: Chat;
    title: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const chatMenuBackdropStartedRef = useRef(false);
  const chatMenuOpenedAtRef = useRef(0);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setGlobalUsers([]);
      setPublicGroups([]);
      setSearchingGlobal(false);
      return;
    }

    let cancelled = false;
    setSearchingGlobal(true);
    const timer = window.setTimeout(() => {
      const cleanForGroups = trimmed.replace(/^@+/, '');
      const userPromise = onSearchUsers(trimmed).catch(() => [] as HandleLookup[]);
      const groupPromise =
        onSearchPublicGroups && cleanForGroups.length >= 2
          ? onSearchPublicGroups(cleanForGroups).catch(() => [] as GroupHandleLookup[])
          : Promise.resolve([] as GroupHandleLookup[]);

      void Promise.all([userPromise, groupPromise])
        .then(([users, groups]) => {
          if (!cancelled) {
            setGlobalUsers(users);
            setPublicGroups(groups);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchingGlobal(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, onSearchUsers, onSearchPublicGroups]);

  useEffect(() => {
    chatMenuBackdropStartedRef.current = false;
    if (chatMenu) {
      chatMenuOpenedAtRef.current = Date.now();
    }
    if (!chatMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setChatMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatMenu]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (logoutConfirmOpen) {
        e.preventDefault();
        if (!logoutBusy) {
          setLogoutConfirmOpen(false);
          setLogoutError('');
        }
        return;
      }
      if (accountMenuOpen) {
        e.preventDefault();
        setAccountMenuOpen(false);
        return;
      }
      if (confirmModal) {
        e.preventDefault();
        if (!confirmBusy) {
          setConfirmModal(null);
          setConfirmError('');
        }
        return;
      }
      if (chatMenu) {
        e.preventDefault();
        setChatMenu(null);
      }
    };
    window.addEventListener('ishak:back', onAppBack);
    return () => window.removeEventListener('ishak:back', onAppBack);
  }, [logoutConfirmOpen, logoutBusy, accountMenuOpen, confirmModal, confirmBusy, chatMenu]);

  const resolveChatMeta = useCallback(
    (chat: Chat): ResolvedChatRowMeta => {
      if (chat.type === 'direct') {
        const peerId = chat.memberIds.find((id) => id !== currentUser.uid) || currentUser.uid;
        const rawPeer = userDirectory[peerId];
        const peer = rawPeer ? maskDeletedUser(rawPeer) : undefined;
        const fallbackTitle = chat.createdBy === currentUser.uid ? chat.name : t('Собеседник');
        return {
          peerId,
          title: peer?.isDeleted ? t(DELETED_ACCOUNT_NAME) : peer?.displayName || fallbackTitle,
          subtitle: peer?.isDeleted ? '' : peer?.handle ? `@${peer.handle}` : '',
          avatarColor: peer?.isDeleted
            ? DELETED_ACCOUNT_AVATAR_COLOR
            : peer?.avatarColor || '#27272A',
          avatarSrc: peer?.isDeleted ? '' : peer?.photoURL || '',
          nameColor: peer?.isDeleted ? '' : peer?.nameColor || '',
          nameFont: peer?.isDeleted ? '' : peer?.nameFont || '',
          badgeEmoji: peer?.isDeleted ? '' : peer?.badgeEmoji || '',
          isVerified: peer?.isDeleted ? false : peer?.isVerified,
          staffRole: peer?.isDeleted ? '' : peer?.staffRole,
          isDeleted: Boolean(peer?.isDeleted),
          kind: 'user',
        };
      }
      return {
        peerId: '',
        title: chat.type === 'notes' ? t(chat.name) : chat.name,
        subtitle: chat.type === 'group' ? tp('member', chat.memberIds.length) : t('Заметки'),
        avatarColor: '#27272A',
        avatarSrc: chat.avatarUrl || '',
        isVerified: chat.type === 'group' ? chat.verified : undefined,
        kind: chat.type === 'notes' ? 'notes' : 'group',
      };
    },
    [currentUser.uid, userDirectory, t, tp],
  );

  const [typingNowMs, setTypingNowMs] = useState(() => Date.now());

  const hasAnyRecentTyping = useMemo(() => {
    const cutoff = Date.now() - 6000;
    return chats.some((c) => {
      if (!c.typingAt) return false;
      return Object.entries(c.typingAt).some(
        ([uid, ts]) => uid !== currentUser.uid && typeof ts === 'number' && ts > cutoff,
      );
    });
  }, [chats, currentUser.uid]);

  useEffect(() => {
    if (!hasAnyRecentTyping) return;
    setTypingNowMs(Date.now());
    const id = window.setInterval(() => setTypingNowMs(Date.now()), 1200);
    return () => window.clearInterval(id);
  }, [hasAnyRecentTyping]);

  const pinnedSet = useMemo(() => new Set(pinnedChatIds), [pinnedChatIds]);

  const trimmedQuery = searchQuery.trim();
  const qLower = trimmedQuery.toLowerCase();

  const filteredChats = useMemo(() => {
    const out: { chat: Chat; meta: ResolvedChatRowMeta; pinned: boolean }[] = [];
    for (const chat of chats) {
      const pinned = pinnedSet.has(chat.id);
      if (filter !== 'all' && chat.type !== filter) continue;
      const meta = resolveChatMeta(chat);
      if (
        qLower &&
        !meta.title.toLowerCase().includes(qLower) &&
        !meta.subtitle.toLowerCase().includes(qLower) &&
        !chat.lastMessageText.toLowerCase().includes(qLower)
      ) {
        continue;
      }
      out.push({ chat, meta, pinned });
    }
    out.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return 0;
    });
    return out;
  }, [chats, filter, qLower, resolveChatMeta, pinnedSet]);

  const existingDirectPeerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const { chat } of filteredChats) {
      if (chat.type === 'direct') {
        const peerId = chat.memberIds.find((id) => id !== currentUser.uid);
        if (peerId) ids.add(peerId);
      }
    }
    return ids;
  }, [filteredChats, currentUser.uid]);

  const existingGroupIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of chats) {
      if (c.type === 'group') ids.add(c.id);
    }
    return ids;
  }, [chats]);

  const visibleGlobalUsers = useMemo(
    () =>
      trimmedQuery
        ? globalUsers.filter((u) => Boolean(u.handle) && !existingDirectPeerIds.has(u.uid))
        : [],
    [trimmedQuery, globalUsers, existingDirectPeerIds],
  );

  const visiblePublicGroups = useMemo(
    () =>
      trimmedQuery ? publicGroups.filter((g) => !existingGroupIds.has(g.chatId)) : [],
    [trimmedQuery, publicGroups, existingGroupIds],
  );

  const handleOpenChatMenu = useCallback(
    (
      chat: Chat,
      title: string,
      clientX: number,
      clientY: number,
      isPinned: boolean,
      hasUnread: boolean,
    ) => {
      const canClearHistory =
        chat.type === 'notes' || chat.type === 'direct' || chat.createdBy === currentUser.uid;
      const menuWidth = 224;
      const menuHeight = 230;
      const x = Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8));
      const y = Math.max(8, Math.min(clientY, window.innerHeight - menuHeight - 8));
      setChatMenu({
        chat,
        title,
        x,
        y,
        isPinned,
        hasUnread,
        canClearHistory,
      });
    },
    [currentUser.uid],
  );

  const handleCopyMyHandle = async () => {
    try {
      await navigator.clipboard.writeText(`@${currentUser.handle}`);
      setCopiedHandle(true);
      setTimeout(() => setCopiedHandle(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handlePickGlobalUser = async (user: HandleLookup) => {
    if (openingUid) return;
    setOpeningUid(user.uid);
    setOpenError('');
    try {
      await onSelectGlobalUser(user);
      onSearchChange('');
      if (filter !== 'all' && filter !== 'direct') {
        onFilterChange('all');
      }
    } catch {
      setOpenError(t('Не удалось открыть чат'));
    } finally {
      setOpeningUid(null);
    }
  };

  const handlePickPublicGroup = async (group: GroupHandleLookup) => {
    if (!onSelectPublicGroup || openingGroupId) return;
    setOpeningGroupId(group.chatId);
    setOpenError('');
    try {
      await onSelectPublicGroup(group);
      onSearchChange('');
      if (filter !== 'all' && filter !== 'group') {
        onFilterChange('all');
      }
    } catch {
      setOpenError(t('Не удалось открыть группу'));
    } finally {
      setOpeningGroupId(null);
    }
  };

  const closeChatMenu = () => {
    setChatMenu(null);
  };

  return (
    <aside className="flex flex-col h-full w-full min-h-0 min-w-0 overflow-hidden border-r t-border t-sidebar-surface select-none">
      {/* Top Bar */}
      <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:py-3 border-b t-border flex items-center justify-between gap-2 shrink-0 min-h-[64px]">
        <LogoMark size="sm" imgClassName="w-[177px] h-[37px]" />
        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton variant="icon" />
          <button
            type="button"
            onClick={onOpenCreateGroup}
            aria-label={t('Создать группу')}
            title={t('Создать группу')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer shrink-0"
          >
            <Users className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="px-3.5 py-3 border-b t-border space-y-2.5 shrink-0">
        <div role="search" className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            name="ishak_chat_lookup"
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
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('Поиск людей и чатов...')}
            aria-label={t('Поиск людей и чатов')}
            className="w-full pl-9 pr-8 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#141417] text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t('Очистить поиск')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-neutral-100 dark:bg-[#141417] rounded-xl">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`py-1.5 px-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap truncate ${
                  active
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                }`}
              >
                {t(tab.label)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat List + Global Search */}
      <div
        className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5"
        onScroll={() => {
          if (chatMenu) closeChatMenu();
        }}
      >
        {loadingChats ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-15 rounded-xl bg-neutral-100 dark:bg-neutral-900 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            {trimmedQuery && filteredChats.length > 0 && (visibleGlobalUsers.length > 0 || visiblePublicGroups.length > 0) && (
              <div className="px-3 pt-1 pb-1 text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                {t('Чаты')}
              </div>
            )}

            {filteredChats.map(({ chat, meta, pinned }) => {
              const isTyping = Boolean(
                chat.typingAt &&
                  Object.entries(chat.typingAt).some(
                    ([uid, ts]) =>
                      uid !== currentUser.uid &&
                      typeof ts === 'number' &&
                      typingNowMs - ts < 5000,
                  ),
              );
              const lastMsgMs = chat.lastMessageAt ? getMillis(chat.lastMessageAt) : 0;
              const myReadMs = chat.readAt?.[currentUser.uid] || 0;
              const hasUnread =
                chat.id !== activeChatId &&
                chat.type !== 'notes' &&
                Boolean(chat.lastMessageSenderId) &&
                chat.lastMessageSenderId !== currentUser.uid &&
                lastMsgMs > myReadMs;
              const peerReadMs = meta.peerId ? chat.readAt?.[meta.peerId] || 0 : 0;
              const isOutgoingRead =
                chat.type === 'direct' &&
                lastMsgMs > 0 &&
                peerReadMs >= lastMsgMs;

              return (
                <ChatListRow
                  key={chat.id}
                  chat={chat}
                  meta={meta}
                  isActive={chat.id === activeChatId}
                  isPinned={pinned}
                  isTyping={isTyping}
                  hasUnread={hasUnread}
                  isOutgoingRead={isOutgoingRead}
                  currentUserId={currentUser.uid}
                  onSelectChat={onSelectChat}
                  onOpenChatMenu={handleOpenChatMenu}
                />
              );
            })}

            {trimmedQuery && (
              <div className="pt-2">
                {(visibleGlobalUsers.length > 0 || searchingGlobal) && (
                  <div className="px-3 pb-1 flex items-center justify-between text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                    <span>{t('Глобальный поиск')}</span>
                    {searchingGlobal && <Loader2 className="w-3 h-3 animate-spin" />}
                  </div>
                )}

                {openError && (
                  <div className="px-3 pb-1 text-xs text-red-600 dark:text-red-400">
                    {openError}
                  </div>
                )}

                {visibleGlobalUsers.map((user) => (
                  <button
                    key={user.uid}
                    type="button"
                    disabled={openingUid === user.uid}
                    onClick={() => void handlePickGlobalUser(user)}
                    className="w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 hover:bg-neutral-50 dark:hover:bg-[#141417] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <UserAvatar
                      name={user.displayName}
                      src={user.photoURL}
                      color={user.avatarColor}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                        <UserNameWithBadge
                          name={user.displayName}
                          nameColor={user.nameColor}
                          nameFont={user.nameFont}
                          badgeEmoji={user.badgeEmoji}
                          isVerified={user.isVerified}
                          staffRole={user.staffRole}
                          badgeSize={17}
                        />
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular truncate">
                        @{user.handle}
                      </div>
                    </div>
                    {openingUid === user.uid && (
                      <Loader2 className="w-4 h-4 animate-spin text-neutral-400 shrink-0" />
                    )}
                  </button>
                ))}

                {visiblePublicGroups.length > 0 && (
                  <div className="pt-2">
                    <div className="px-3 pb-1 flex items-center gap-1.5 text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                      <Globe className="w-3 h-3" />
                      <span>{t('Публичные группы')}</span>
                    </div>
                    {visiblePublicGroups.map((group) => (
                      <button
                        key={group.chatId}
                        type="button"
                        disabled={openingGroupId === group.chatId}
                        onClick={() => void handlePickPublicGroup(group)}
                        className="w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 hover:bg-neutral-50 dark:hover:bg-[#141417] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <UserAvatar
                          name={group.name}
                          src={group.avatarUrl}
                          color="#27272A"
                          kind="group"
                          size="md"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                            <UserNameWithBadge
                              name={group.name}
                              isVerified={group.verified}
                              badgeSize={16}
                            />
                          </div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular truncate">
                            @{group.handle} · {tp('member', group.memberCount)}
                          </div>
                        </div>
                        {openingGroupId === group.chatId && (
                          <Loader2 className="w-4 h-4 animate-spin text-neutral-400 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {filteredChats.length === 0 &&
              !searchingGlobal &&
              visibleGlobalUsers.length === 0 &&
              visiblePublicGroups.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
                <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  {trimmedQuery || filter !== 'all' ? t('Ничего не найдено') : t('Чатов пока нет')}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
                  {trimmedQuery || filter !== 'all'
                    ? t('Попробуйте ввести другое имя или @user')
                    : t('Найдите человека через поиск выше или создайте группу')}
                </p>
                {trimmedQuery || filter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      onFilterChange('all');
                    }}
                    className="px-3.5 py-2 text-xs font-medium rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    {t('Сбросить')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenCreateGroup}
                    className="px-4 py-2 text-xs font-medium rounded-xl t-accent-btn cursor-pointer"
                  >
                    {t('Создать группу')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Chat List Right-Click Context Menu */}
      {chatMenu && (
        <div
          className="fixed inset-0 z-50 touch-manipulation"
          onPointerDown={(e) => {
            chatMenuBackdropStartedRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const shouldClose =
              chatMenuBackdropStartedRef.current && e.target === e.currentTarget;
            chatMenuBackdropStartedRef.current = false;
            if (shouldClose) closeChatMenu();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (Date.now() - chatMenuOpenedAtRef.current < 750) return;
            closeChatMenu();
          }}
        >
          <div
            role="menu"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ left: chatMenu.x, top: chatMenu.y }}
            className="fixed w-56 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-xl p-1.5 space-y-0.5 animate-modal-pop"
          >
            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 truncate border-b border-neutral-100 dark:border-neutral-800/80 mb-1">
              {chatMenu.title}
            </div>

            <button
              type="button"
              onClick={() => {
                onTogglePinChat(chatMenu.chat.id);
                setChatMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
            >
              {chatMenu.isPinned ? (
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

            {chatMenu.hasUnread && (
              <button
                type="button"
                onClick={() => {
                  const target = chatMenu.chat;
                  setChatMenu(null);
                  void onMarkChatRead(target);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <CheckCheck className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span>{t('Пометить прочитанным')}</span>
              </button>
            )}

            {chatMenu.canClearHistory && (
              <button
                type="button"
                onClick={() => {
                  setConfirmError('');
                  setConfirmModal({
                    action: 'clear',
                    chat: chatMenu.chat,
                    title: chatMenu.title,
                  });
                  setChatMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <Eraser className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span>{t('Очистить историю')}</span>
              </button>
            )}

            {chatMenu.chat.type !== 'notes' && (
              <button
                type="button"
                onClick={() => {
                  setConfirmError('');
                  setConfirmModal({
                    action: 'delete',
                    chat: chatMenu.chat,
                    title: chatMenu.title,
                  });
                  setChatMenu(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer text-left"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {chatMenu.chat.type === 'direct'
                    ? t('Удалить чат')
                    : chatMenu.chat.createdBy === currentUser.uid
                      ? t('Удалить группу')
                      : t('Покинуть группу')}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmModal)}
        title={
          confirmModal?.action === 'clear'
            ? t('Очистить историю?')
            : confirmModal?.chat.type === 'group'
              ? confirmModal.chat.createdBy === currentUser.uid
                ? t('Удалить группу?')
                : t('Покинуть группу?')
              : t('Удалить чат?')
        }
        description={
          confirmModal?.action === 'clear'
            ? t('Все сообщения и медиафайлы в чате «{title}» будут удалены без возможности восстановления.', { title: confirmModal.title })
            : confirmModal?.chat.type === 'group' && confirmModal.chat.createdBy !== currentUser.uid
              ? t('Вы выйдете из группы «{title}».', { title: confirmModal.title })
              : t('Чат «{title}» и его история будут удалены.', { title: confirmModal?.title || '' })
        }
        confirmLabel={
          confirmModal?.action === 'clear'
            ? t('Очистить')
            : confirmModal?.chat.type === 'group' && confirmModal.chat.createdBy !== currentUser.uid
              ? t('Покинуть')
              : t('Удалить')
        }
        busy={confirmBusy}
        error={confirmError}
        onCancel={() => {
          if (confirmBusy) return;
          setConfirmModal(null);
          setConfirmError('');
        }}
        onConfirm={async () => {
          if (!confirmModal) return;
          setConfirmBusy(true);
          setConfirmError('');
          try {
            if (confirmModal.action === 'clear') {
              await onClearChatHistory(confirmModal.chat);
            } else {
              await onLeaveOrDeleteChat(confirmModal.chat);
            }
            setConfirmModal(null);
          } catch {
            setConfirmError(
              confirmModal.action === 'clear'
                ? t('Не удалось очистить историю. Попробуйте ещё раз.')
                : t('Не удалось удалить чат. Попробуйте ещё раз.'),
            );
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      {/* User Footer */}
      <div className="px-3.5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:py-3 ios-kb-hide-safe border-t t-border flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={t('Открыть профиль')}
          title={t('Профиль')}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl p-1 -ml-1 t-chat-row transition-colors cursor-pointer"
        >
          <UserAvatar
            name={currentUser.displayName}
            src={currentUser.photoURL}
            color={currentUser.avatarColor}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium t-text-primary">
              <UserNameWithBadge
                name={currentUser.displayName}
                nameColor={currentUser.nameColor}
                nameFont={currentUser.nameFont}
                badgeEmoji={currentUser.badgeEmoji}
                isVerified={currentUser.isVerified}
                staffRole={currentUser.staffRole}
                badgeSize={17}
              />
            </div>
            <div className="text-xs t-text-muted font-mono-tabular truncate">
              @{currentUser.handle}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          {isAppAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              aria-label={t('Админ-панель')}
              title={t('Админ-панель')}
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl t-text-muted t-chat-row transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyMyHandle()}
            aria-label={t('Скопировать @user')}
            title={t('Скопировать @user')}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl t-text-muted t-chat-row transition-colors cursor-pointer"
          >
            {copiedHandle ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t('Настройки')}
            title={t('Настройки')}
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl t-text-muted t-chat-row transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              aria-label={t('Аккаунты и выход')}
              aria-expanded={accountMenuOpen}
              title={t('Аккаунты и выход')}
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl t-text-muted t-chat-row transition-colors cursor-pointer"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  accountMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 bottom-11 z-50 w-64 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141417] shadow-2xl p-1.5 space-y-0.5 animate-modal-pop"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  {t('Аккаунты')}
                </div>

                <div className="max-h-52 overflow-y-auto space-y-0.5">
                  {(savedAccounts.length > 0
                    ? savedAccounts
                    : [
                        {
                          slotId: '[DEFAULT]',
                          uid: currentUser.uid,
                          email: '',
                          displayName: currentUser.displayName,
                          handle: currentUser.handle,
                          photoURL: currentUser.photoURL || '',
                          avatarColor: currentUser.avatarColor,
                          nameColor: currentUser.nameColor,
                          nameFont: currentUser.nameFont,
                          badgeEmoji: currentUser.badgeEmoji,
                          isVerified: currentUser.isVerified,
                          staffRole: currentUser.staffRole,
                          lastUsedAt: 0,
                        } satisfies SavedAccountEntry,
                      ]
                  ).map((acc) => {
                    const isCurrent = acc.uid === currentUser.uid;
                    return (
                      <button
                        key={acc.uid}
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          if (!isCurrent && onSwitchAccount) {
                            onSwitchAccount(acc);
                          }
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-neutral-100 dark:bg-neutral-800/90'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                        }`}
                      >
                        <UserAvatar
                          name={acc.displayName}
                          src={acc.photoURL}
                          color={acc.avatarColor}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            <UserNameWithBadge
                              name={acc.displayName}
                              nameColor={acc.nameColor}
                              nameFont={acc.nameFont}
                              badgeEmoji={acc.badgeEmoji}
                              isVerified={acc.isVerified}
                              staffRole={acc.staffRole}
                              badgeSize={14}
                            />
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-tabular truncate">
                            @{acc.handle}
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="my-1 border-t border-neutral-100 dark:border-neutral-800/80" />

                {onAddAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onAddAccount();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer text-left"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                    <span>{t('Добавить аккаунт')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setLogoutError('');
                    setLogoutConfirmOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer text-left"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('Выйти из аккаунта')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmActionModal
        open={logoutConfirmOpen}
        title={t('Выйти из аккаунта?')}
        description={
          savedAccounts.some((acc) => acc.uid !== currentUser.uid)
            ? t('Вы выйдете из @{handle} и автоматически переключитесь на другой сохранённый аккаунт.', { handle: currentUser.handle })
            : t('Вы выйдете из @{handle} и вернётесь на экран входа.', { handle: currentUser.handle })
        }
        confirmLabel={t('Выйти')}
        busy={logoutBusy}
        error={logoutError}
        onCancel={() => {
          if (logoutBusy) return;
          setLogoutConfirmOpen(false);
          setLogoutError('');
        }}
        onConfirm={async () => {
          setLogoutBusy(true);
          setLogoutError('');
          try {
            await onLogout();
            setLogoutConfirmOpen(false);
          } catch {
            setLogoutError(t('Не удалось выйти из аккаунта. Попробуйте ещё раз.'));
          } finally {
            setLogoutBusy(false);
          }
        }}
      />
    </aside>
  );
});
