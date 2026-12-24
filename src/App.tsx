import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { Flag, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AuthScreen } from './components/AuthScreen';
import { ActiveCallViewModel, CallOverlay } from './components/CallOverlay';
import { ChatListSidebar } from './components/ChatListSidebar';
import { ChatWindow, clearChatScrollPosition } from './components/ChatWindow';
import { CustomEmojiCreatorModal } from './components/CustomEmojiCreatorModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupSettingsModal } from './components/GroupSettingsModal';
import {
  ChatInfoModal,
  CreateGroupModal,
  CreatePollModal,
  CustomEmojiInfoModal,
  ForwardMessageModal,
  ProfileModal,
  SettingsModal,
} from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PackManagerModal, PackManagerTab } from './components/PackManagerModal';
import {
  activeAccountSlot,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { useMobileBackNavigation } from './hooks/useMobileBackNavigation';
import { getLanguage, tr, useI18n } from './i18n';
import {
  acceptCallSessionDoc,
  createCallPeerConnection,
  createCallSessionDoc,
  deleteCallSessionDoc,
  parseSafeSdp,
  sendCallIceCandidate,
  startRingtone,
  subscribeCallCandidates,
  subscribeCallSession,
  updateCallStatus,
} from './services/callService';
import {
  clearAccountSnapshot,
  clearCachedChatMessages,
  hydrateAccountSnapshot,
  hydrateCachedMessages,
  patchAccountSnapshot,
  readAccountSnapshot,
  readCachedMessages,
  removeCachedChat,
  writeCachedMessages,
} from './services/instantCache';
import {
  addCustomStickerToPack,
  addGroupMember,
  clearChatHistory,
  clearMediaObjectUrlCache,
  createCustomEmoji,
  createEmojiPack,
  createGroupChat,
  createOrOpenDirectChat,
  createStickerPack,
  deleteCustomEmoji,
  deleteCustomSticker,
  deleteEmojiPack,
  deleteMessage,
  deleteStickerPack,
  editMessage,
  ensureUserAccount,
  fetchPublicUser,
  forwardMessageToChat,
  hideMessageForUser,
  joinPublicOrInvitedGroup,
  leaveOrDeleteChat,
  lookupHandle,
  markChatRead,
  pinMessage,
  renameChat,
  searchPublicGroups,
  searchUsersGlobally,
  sendAttachmentMessage,
  sendMessage,
  sendPollMessage,
  sendStickerMessage,
  submitReport,
  subscribeCustomEmojis,
  subscribeCustomStickers,
  subscribeEmojiPacks,
  subscribeMyAdminRole,
  subscribeStickerPacks,
  subscribeUserPrivate,
  toggleReaction,
  toggleSavedEmoji,
  toggleSavedEmojiPack,
  toggleSavedStickerPack,
  unpinMessage,
  updateChatTyping,
  updateUserPresence,
  updateUserProfile,
  updateUserTheme,
  votePoll,
} from './services/messengerService';
import {
  cancelAddAccount,
  clearPreviousAccountSlot,
  DEFAULT_SLOT_ID,
  getPreviousAccountSlot,
  listSavedAccounts,
  removeSavedAccount,
  SavedAccountEntry,
  startAddNewAccount,
  switchToAccountSlot,
  upsertSavedAccount,
} from './services/multiAccount';
import {
  AppPreferences,
  CallKind,
  CallSession,
  Chat,
  ChatFilter,
  Contact,
  CustomEmoji,
  CustomSticker,
  CustomStickerPack,
  CustomThemeConfig,
  EmojiPack,
  GroupHandleLookup,
  HandleLookup,
  Message,
  PublicUser,
  ReactionKey,
  ReportTargetType,
  SUPER_ADMIN_HANDLE,
  ThemeMode,
} from './types';
import {
  getCustomEmojiById,
  subscribeCustomEmojiInspector,
} from './utils/customEmojiRegistry';
import { getMillis, maskDeletedUser } from './utils/format';
import { formatDuration } from './utils/media';
import {
  ACTIVE_THEME_STORAGE_KEY,
  applyThemeToDocument,
  getDefaultThemeForMode,
  loadSavedCustomThemes,
  loadStoredActiveTheme,
  saveCustomThemesList,
  saveStoredActiveTheme,
} from './utils/theme';

const THEME_STORAGE_KEY = 'ishak_msgr_theme_v1';
const PREFS_STORAGE_KEY = 'ishak_msgr_prefs_v1';
const SESSION_STARTED_STORAGE_PREFIX = 'ishak_session_started_at_v1_';
const LEGACY_SESSION_STARTED_KEY = 'ishak_session_started_at_v1';

function getSessionBaselineMs(user: User | null): number {
  const uidKey = user?.uid ? `${SESSION_STARTED_STORAGE_PREFIX}${user.uid}` : '';
  let stored = 0;
  if (uidKey) {
    try {
      const raw = localStorage.getItem(uidKey);
      stored = raw ? Number(raw) : 0;
      if (!Number.isFinite(stored) || stored < 0) stored = 0;
    } catch {
      stored = 0;
    }
  }
  const lastSignInMs = user?.metadata?.lastSignInTime
    ? Date.parse(user.metadata.lastSignInTime)
    : 0;
  const validAuthMs = Number.isFinite(lastSignInMs) ? lastSignInMs : 0;
  const baseline = Math.max(stored, validAuthMs);
  if (baseline > 0) return baseline;
  const now = Date.now();
  if (uidKey) {
    try {
      localStorage.setItem(uidKey, String(now));
    } catch {
      // ignore
    }
  }
  return now;
}

function clearSessionStartedAt(targetUid?: string | null) {
  try {
    localStorage.removeItem(LEGACY_SESSION_STARTED_KEY);
    if (targetUid) {
      localStorage.removeItem(`${SESSION_STARTED_STORAGE_PREFIX}${targetUid}`);
    }
  } catch {
    // ignore
  }
}

const DEFAULT_PREFERENCES: AppPreferences = {
  enterToSend: true,
  soundEnabled: true,
  sharePresence: true,
};

function readInitialPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      enterToSend: typeof parsed.enterToSend === 'boolean' ? parsed.enterToSend : true,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      sharePresence: typeof parsed.sharePresence === 'boolean' ? parsed.sharePresence : true,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

function MessengerApp() {
  useI18n();
  const [customTheme, setCustomTheme] = useState<CustomThemeConfig>(() =>
    loadStoredActiveTheme(readInitialTheme()),
  );
  const [savedThemes, setSavedThemes] = useState<CustomThemeConfig[]>(loadSavedCustomThemes);
  const theme: ThemeMode = customTheme.baseMode;
  const [authReady, setAuthReady] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() =>
    listSavedAccounts(),
  );
  const [prevAccountSlot] = useState<string | null>(() => getPreviousAccountSlot());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [profileLoadState, setProfileLoadState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const [chats, setChats] = useState<Chat[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [pendingDirectPeer, setPendingDirectPeer] = useState<PublicUser | null>(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadedMessagesChatId, setLoadedMessagesChatId] = useState<string | null>(null);
  const pendingDeletedChatIdsRef = useRef<Set<string>>(new Set());
  const pendingClearedChatIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const root = document.documentElement;
    const applyViewport = () => {
      const vv = window.visualViewport;
      if (vv && window.innerWidth < 768) {
        root.style.setProperty('--app-vh', `${Math.round(vv.height)}px`);
        root.style.setProperty('--app-vtop', `${Math.max(0, Math.round(vv.offsetTop))}px`);
        root.dataset.kbOpen = window.innerHeight - vv.height > 120 ? 'true' : 'false';
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
      } else {
        root.style.removeProperty('--app-vh');
        root.style.removeProperty('--app-vtop');
        delete root.dataset.kbOpen;
      }
    };
    applyViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', applyViewport);
    vv?.addEventListener('scroll', applyViewport);
    window.addEventListener('resize', applyViewport);
    window.addEventListener('orientationchange', applyViewport);
    return () => {
      vv?.removeEventListener('resize', applyViewport);
      vv?.removeEventListener('scroll', applyViewport);
      window.removeEventListener('resize', applyViewport);
      window.removeEventListener('orientationchange', applyViewport);
      delete root.dataset.kbOpen;
    };
  }, []);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [userDirectory, setUserDirectory] = useState<Record<string, PublicUser>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [forwardTarget, setForwardTarget] = useState<{ chatId: string; message: Message } | null>(
    null,
  );
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>([]);
  const [savedEmojiPackIds, setSavedEmojiPackIds] = useState<string[]>([]);
  const [savedEmojiIds, setSavedEmojiIds] = useState<string[]>([]);
  const [savedStickerPackIds, setSavedStickerPackIds] = useState<string[]>([]);
  const [customEmojis, setCustomEmojis] = useState<CustomEmoji[]>([]);
  const [emojiPacks, setEmojiPacks] = useState<EmojiPack[]>([]);
  const [stickerPacks, setStickerPacks] = useState<CustomStickerPack[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomSticker[]>([]);
  const [customEmojiModalState, setCustomEmojiModalState] = useState<{
    open: boolean;
    initialPackId?: string;
  }>({ open: false });
  const [packManagerState, setPackManagerState] = useState<{
    open: boolean;
    tab: PackManagerTab;
    focusedPackId?: string;
  }>({ open: false, tab: 'emoji' });
  const [inspectedEmojiId, setInspectedEmojiId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatInfoOpen, setChatInfoOpen] = useState(false);
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [hasAdminRole, setHasAdminRole] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetName: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const [appBannerNotice, setAppBannerNotice] = useState('');
  const handledInviteRef = useRef(false);
  const forceSignOutMessageRef = useRef('');
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(readInitialPreferences);
  const [providerSyncTick, setProviderSyncTick] = useState(0);
  const lastMarkedReadRef = useRef<{ chatId: string; ts: number }>({ chatId: '', ts: 0 });

  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallViewModel | null>(null);
  const activeCallRef = useRef<ActiveCallViewModel | null>(null);
  activeCallRef.current = activeCall;
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callUnsubsRef = useRef<(() => void)[]>([]);
  const callTimerRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const callClosedRef = useRef<boolean>(false);

  const themeSaveTimerRef = useRef<number | null>(null);
  const remoteThemeTimerRef = useRef<number | null>(null);
  const loadingProfileUidRef = useRef<string | null>(null);
  const userDirectoryRef = useRef(userDirectory);
  userDirectoryRef.current = userDirectory;
  const fetchingUidsRef = useRef<Set<string>>(new Set());
  const refreshedPeerUidsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    applyThemeToDocument(customTheme);
    if (themeSaveTimerRef.current !== null) {
      window.clearTimeout(themeSaveTimerRef.current);
    }
    themeSaveTimerRef.current = window.setTimeout(() => {
      themeSaveTimerRef.current = null;
      saveStoredActiveTheme(customTheme);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, customTheme.baseMode);
      } catch {
        // ignore
      }
    }, 200);
    return () => {
      if (themeSaveTimerRef.current !== null) {
        window.clearTimeout(themeSaveTimerRef.current);
        themeSaveTimerRef.current = null;
        saveStoredActiveTheme(customTheme);
      }
    };
  }, [customTheme]);

  useEffect(() => {
    return () => {
      if (remoteThemeTimerRef.current !== null) {
        window.clearTimeout(remoteThemeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(appPrefs));
    } catch {
      // ignore
    }
  }, [appPrefs]);

  const handleUpdatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setAppPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeCustomTheme = useCallback(
    (next: CustomThemeConfig) => {
      setCustomTheme(next);
      if (firebaseUser && firebaseUser.emailVerified) {
        const targetUid = firebaseUser.uid;
        const targetMode = next.baseMode;
        if (remoteThemeTimerRef.current !== null) {
          window.clearTimeout(remoteThemeTimerRef.current);
        }
        remoteThemeTimerRef.current = window.setTimeout(() => {
          remoteThemeTimerRef.current = null;
          void updateUserTheme(targetUid, targetMode);
        }, 600);
      }
    },
    [firebaseUser],
  );

  const handleSaveCustomTheme = useCallback((themeToSave: CustomThemeConfig) => {
    setSavedThemes((prev) => {
      const next = [themeToSave, ...prev.filter((t) => t.id !== themeToSave.id)].slice(0, 20);
      saveCustomThemesList(next);
      return next;
    });
  }, []);

  const handleDeleteCustomTheme = useCallback((id: string) => {
    setSavedThemes((prev) => {
      const next = prev.filter((t) => t.id !== id);
      saveCustomThemesList(next);
      return next;
    });
  }, []);

  const handleResetTheme = useCallback(
    (mode: ThemeMode) => {
      const next = getDefaultThemeForMode(mode);
      setCustomTheme(next);
      if (firebaseUser && firebaseUser.emailVerified) {
        void updateUserTheme(firebaseUser.uid, mode);
      }
    },
    [firebaseUser],
  );

  const handleToggleTheme = useCallback(() => {
    setCustomTheme((prev) => {
      const nextMode: ThemeMode = prev.baseMode === 'dark' ? 'light' : 'dark';
      const next = getDefaultThemeForMode(nextMode);
      if (firebaseUser && firebaseUser.emailVerified) {
        void updateUserTheme(firebaseUser.uid, nextMode);
      }
      return next;
    });
  }, [firebaseUser]);

  const loadAccountProfile = useCallback(async (user: User) => {
    if (loadingProfileUidRef.current === user.uid) return;
    loadingProfileUidRef.current = user.uid;
    setAuthError('');

    let cached = readAccountSnapshot(user.uid);
    if (!cached) {
      setProfileLoadState('loading');
      setAuthLoading(true);
      cached = await hydrateAccountSnapshot(user.uid);
      if (auth.currentUser?.uid && auth.currentUser.uid !== user.uid) {
        if (loadingProfileUidRef.current === user.uid) {
          loadingProfileUidRef.current = null;
        }
        return;
      }
    }

    const hydratedFromCache = Boolean(cached?.profile);
    if (cached?.profile) {
      setCurrentUser(cached.profile);
      const normalizedCachedDir: Record<string, PublicUser> = {};
      if (cached.userDirectory) {
        for (const [k, v] of Object.entries(cached.userDirectory)) {
          normalizedCachedDir[k] = maskDeletedUser(v);
        }
      }
      setUserDirectory((prev) => ({
        ...prev,
        ...normalizedCachedDir,
        [cached.profile!.uid]: cached.profile!,
      }));
      if (cached.chats && cached.chats.length > 0) {
        setChats(cached.chats);
        setLoadingChats(false);
        const preferredChatId =
          cached.activeChatId && cached.chats.some((c) => c.id === cached.activeChatId)
            ? cached.activeChatId
            : cached.chats[0].id;
        setActiveChatId((prev) => prev || preferredChatId);
        const cachedMsgs =
          readCachedMessages(user.uid, preferredChatId) ||
          (await hydrateCachedMessages(user.uid, preferredChatId));
        if (cachedMsgs) {
          setMessages(cachedMsgs);
          setLoadedMessagesChatId(preferredChatId);
          setLoadingMessages(false);
        }
      }
      if (cached.contacts) setContacts(cached.contacts);
      if (cached.savedEmojiPackIds) setSavedEmojiPackIds(cached.savedEmojiPackIds);
      if (cached.savedEmojiIds) setSavedEmojiIds(cached.savedEmojiIds);
      if (cached.savedStickerPackIds) setSavedStickerPackIds(cached.savedStickerPackIds);
      setProfileLoadState('idle');
      setAuthLoading(false);
      setAuthReady(true);
    } else {
      setProfileLoadState('loading');
      setAuthLoading(true);
    }

    try {
      try {
        await user.getIdToken(false);
      } catch {
        // ignore transient refresh issues; ensureUserAccount retries with force refresh
      }
      const { privateData, publicData } = await ensureUserAccount(user, readInitialTheme());
      const baselineMs = getSessionBaselineMs(user);
      const revokedMs = publicData.sessionRevokedAt ? getMillis(publicData.sessionRevokedAt) : 0;
      if (publicData.isDeleted) {
        clearSessionStartedAt(publicData.uid);
        clearAccountSnapshot(publicData.uid);
        setSavedAccounts(removeSavedAccount(publicData.uid));
        forceSignOutMessageRef.current = tr('Этот аккаунт был удалён администратором.');
        await signOut(auth);
        return;
      }
      if (publicData.isBanned) {
        clearSessionStartedAt(publicData.uid);
        clearAccountSnapshot(publicData.uid);
        setSavedAccounts(removeSavedAccount(publicData.uid));
        forceSignOutMessageRef.current = tr('Этот аккаунт заблокирован администратором.');
        await signOut(auth);
        return;
      }
      if (revokedMs > 0 && revokedMs > baselineMs) {
        clearSessionStartedAt(publicData.uid);
        clearAccountSnapshot(publicData.uid);
        forceSignOutMessageRef.current = tr('Сессия была завершена администратором. Войдите снова.');
        await signOut(auth);
        return;
      }
      setCurrentUser(publicData);
      clearPreviousAccountSlot();
      setSavedAccounts(
        upsertSavedAccount(
          {
            uid: publicData.uid,
            email: user.email || '',
            displayName: publicData.displayName,
            handle: publicData.handle,
            photoURL: publicData.photoURL || '',
            avatarColor: publicData.avatarColor,
            nameColor: publicData.nameColor,
            nameFont: publicData.nameFont,
            badgeEmoji: publicData.badgeEmoji,
            isVerified: publicData.isVerified,
            staffRole: publicData.staffRole,
          },
          activeAccountSlot,
        ),
      );
      const nextEmojiPackIds = privateData.savedEmojiPackIds || [];
      const nextEmojiIds = privateData.savedEmojiIds || [];
      const nextStickerPackIds = privateData.savedStickerPackIds || [];
      setSavedEmojiPackIds(nextEmojiPackIds);
      setSavedEmojiIds(nextEmojiIds);
      setSavedStickerPackIds(nextStickerPackIds);
      patchAccountSnapshot(publicData.uid, {
        profile: publicData,
        savedEmojiPackIds: nextEmojiPackIds,
        savedEmojiIds: nextEmojiIds,
        savedStickerPackIds: nextStickerPackIds,
      });
      let hasStoredCustomTheme = false;
      try {
        hasStoredCustomTheme = Boolean(localStorage.getItem(ACTIVE_THEME_STORAGE_KEY));
      } catch {
        // ignore
      }
      if (!hasStoredCustomTheme) {
        setCustomTheme(getDefaultThemeForMode(privateData.theme));
      }
      setUserDirectory((prev) => ({ ...prev, [publicData.uid]: publicData }));
      setProfileLoadState('idle');
    } catch (error) {
      if (hydratedFromCache) {
        setProfileLoadState('idle');
        return;
      }
      const raw = error instanceof Error ? error.message : String(error);
      const lower = raw.toLowerCase();
      if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
        setAuthError(
          tr('Нет соединения с сервером. Проверьте интернет или VPN и попробуйте снова.'),
        );
      } else if (lower.includes('permission') || lower.includes('insufficient')) {
        setAuthError(
          tr('Сессия ещё обновляется. Нажмите «Повторить» через пару секунд.'),
        );
      } else {
        setAuthError(tr('Не удалось загрузить профиль. Попробуйте ещё раз.'));
      }
      setProfileLoadState('failed');
    } finally {
      if (loadingProfileUidRef.current === user.uid) {
        loadingProfileUidRef.current = null;
      }
      setAuthLoading(false);
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void auth.authStateReady().catch(() => {
      // ignore readiness probe error
    });
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) {
        setCurrentUser(null);
        setProfileLoadState('idle');
        setHasAdminRole(false);
        setGroupSettingsOpen(false);
        setAdminPanelOpen(false);
        setReportTarget(null);
        setSavedEmojiPackIds([]);
        setSavedEmojiIds([]);
        setSavedStickerPackIds([]);
        setChats([]);
        setMessages([]);
        setContacts([]);
        setActiveChatId(null);
        setMobileChatOpen(false);
        setLoadingChats(false);
        if (forceSignOutMessageRef.current) {
          setAuthError(forceSignOutMessageRef.current);
          forceSignOutMessageRef.current = '';
        }
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setCurrentUser(null);
        setProfileLoadState('idle');
        setAuthLoading(false);
        setAuthReady(true);
        return;
      }

      await loadAccountProfile(user);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadAccountProfile]);

  useEffect(() => {
    if (
      profileLoadState !== 'failed' ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      currentUser
    ) {
      return;
    }
    const handleOnline = () => {
      void loadAccountProfile(firebaseUser);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [profileLoadState, firebaseUser, currentUser, loadAccountProfile]);

  const uid = firebaseUser?.uid || null;
  const userReady = Boolean(authReady && uid && firebaseUser?.emailVerified && currentUser);

  useEffect(() => {
    if (!userReady || !uid) return;
    const path = `publicUsers/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'publicUsers', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PublicUser;
          const baselineMs = getSessionBaselineMs(auth.currentUser);
          const revokedMs = data.sessionRevokedAt ? getMillis(data.sessionRevokedAt) : 0;
          if (data.isDeleted) {
            clearSessionStartedAt(data.uid);
            clearAccountSnapshot(data.uid);
            setSavedAccounts(removeSavedAccount(data.uid));
            forceSignOutMessageRef.current = tr('Этот аккаунт был удалён администратором.');
            void signOut(auth);
            return;
          }
          if (data.isBanned) {
            clearSessionStartedAt(data.uid);
            clearAccountSnapshot(data.uid);
            setSavedAccounts(removeSavedAccount(data.uid));
            forceSignOutMessageRef.current = tr('Этот аккаунт заблокирован администратором.');
            void signOut(auth);
            return;
          }
          if (revokedMs > 0 && revokedMs > baselineMs) {
            clearSessionStartedAt(data.uid);
            forceSignOutMessageRef.current = tr(
              'Сессия была завершена администратором. Войдите снова.',
            );
            void signOut(auth);
            return;
          }
          setCurrentUser(data);
          patchAccountSnapshot(data.uid, { profile: data });
          setSavedAccounts(
            upsertSavedAccount(
              {
                uid: data.uid,
                email: auth.currentUser?.email || '',
                displayName: data.displayName,
                handle: data.handle,
                photoURL: data.photoURL || '',
                avatarColor: data.avatarColor,
                nameColor: data.nameColor,
                nameFont: data.nameFont,
                badgeEmoji: data.badgeEmoji,
                isVerified: data.isVerified,
                staffRole: data.staffRole,
              },
              activeAccountSlot,
            ),
          );
          setUserDirectory((prev) => ({ ...prev, [data.uid]: data }));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsub;
  }, [userReady, uid]);

  useEffect(() => {
    if (!userReady || !uid) {
      setHasAdminRole(false);
      return;
    }
    return subscribeMyAdminRole(uid, setHasAdminRole);
  }, [userReady, uid]);

  useEffect(() => {
    if (!appBannerNotice) return;
    const t = window.setTimeout(() => setAppBannerNotice(''), 5000);
    return () => window.clearTimeout(t);
  }, [appBannerNotice]);

  useEffect(() => {
    if (!userReady || !currentUser || handledInviteRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const joinChatId = params.get('join');
    if (!joinChatId) return;
    const inviteCode = params.get('code') || undefined;
    handledInviteRef.current = true;
    try {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`);
    } catch {
      // ignore
    }
    void joinPublicOrInvitedGroup(joinChatId, currentUser, inviteCode)
      .then((res) => {
        if (res.status === 'joined' || res.status === 'already') {
          setActiveChatId(joinChatId);
          setMobileChatOpen(true);
          if (res.status === 'joined') {
            setAppBannerNotice(
              tr('Вы вступили в группу «{name}».', { name: res.chatName || tr('Группа') }),
            );
          }
        } else if (res.status === 'requested') {
          setAppBannerNotice(tr('Заявка на вступление отправлена администраторам группы.'));
        } else if (res.status === 'banned') {
          setAppBannerNotice(tr('Вы заблокированы в этой группе.'));
        } else if (res.status === 'full') {
          setAppBannerNotice(tr('В группе достигнут лимит участников.'));
        } else {
          setAppBannerNotice(tr('Ссылка-приглашение недействительна или устарела.'));
        }
      })
      .catch(() => {
        setAppBannerNotice(tr('Не удалось перейти по пригласительной ссылке.'));
      });
  }, [userReady, currentUser]);

  const isSuperAdmin = currentUser?.handle === SUPER_ADMIN_HANDLE;
  const isAppAdmin = Boolean(isSuperAdmin || hasAdminRole);

  useEffect(() => {
    if (!userReady || !uid) return;
    const path = `usersPrivate/${uid}/contacts`;
    const q = query(collection(db, 'usersPrivate', uid, 'contacts'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Contact)
          .sort((a, b) => a.displayName.localeCompare(b.displayName, getLanguage()));
        setContacts(list);
        patchAccountSnapshot(uid, { contacts: list });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [userReady, uid]);

  useEffect(() => {
    if (!userReady || !uid) return;
    setLoadingChats((prev) => (readAccountSnapshot(uid)?.chats?.length ? false : prev));
    const path = 'chats';
    const q = query(
      collection(db, 'chats'),
      where('memberIds', 'array-contains', uid),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const liveIds = new Set(snap.docs.map((d) => d.id));
        pendingDeletedChatIdsRef.current.forEach((deletedId) => {
          if (!liveIds.has(deletedId)) {
            pendingDeletedChatIdsRef.current.delete(deletedId);
          }
        });
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Chat;
            if (pendingClearedChatIdsRef.current.has(raw.id)) {
              if (!raw.lastMessageText && !raw.pinnedMessageId) {
                pendingClearedChatIdsRef.current.delete(raw.id);
              } else {
                return {
                  ...raw,
                  lastMessageText: '',
                  lastMessageSenderId: '',
                  lastMessageSenderName: '',
                  pinnedMessageId: '',
                  pinnedMessageText: '',
                };
              }
            }
            return raw;
          })
          .filter((c) => !pendingDeletedChatIdsRef.current.has(c.id))
          .sort(
            (a, b) =>
              getMillis(b.lastMessageAt || b.updatedAt) -
              getMillis(a.lastMessageAt || a.updatedAt),
          );
        setChats(list);
        setLoadingChats(false);
        patchAccountSnapshot(uid, { chats: list });
        setActiveChatId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id || null;
        });
      },
      (error) => {
        setLoadingChats(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsub;
  }, [userReady, uid]);

  useEffect(() => {
    refreshedPeerUidsRef.current.clear();
  }, [uid]);

  useEffect(() => {
    if (!userReady || chats.length === 0) return;
    const neededUids = new Set<string>();
    for (const chat of chats) {
      for (const memberId of chat.memberIds) {
        if (memberId === uid) continue;
        const needsInitialFetch = !userDirectoryRef.current[memberId];
        const needsDirectRefresh =
          chat.type === 'direct' && !refreshedPeerUidsRef.current.has(memberId);
        if ((needsInitialFetch || needsDirectRefresh) && !fetchingUidsRef.current.has(memberId)) {
          neededUids.add(memberId);
          fetchingUidsRef.current.add(memberId);
        }
      }
    }
    if (neededUids.size === 0) return;

    let cancelled = false;
    void (async () => {
      const updates: Record<string, PublicUser> = {};
      await Promise.all(
        Array.from(neededUids).map(async (memberUid) => {
          try {
            const prof = await fetchPublicUser(memberUid);
            refreshedPeerUidsRef.current.add(memberUid);
            if (prof) updates[memberUid] = maskDeletedUser(prof);
          } catch {
            // ignore
          } finally {
            fetchingUidsRef.current.delete(memberUid);
          }
        }),
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setUserDirectory((prev) => {
          const next = { ...prev, ...updates };
          if (uid) patchAccountSnapshot(uid, { userDirectory: next });
          return next;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userReady, chats, uid]);

  useEffect(() => {
    if (!userReady || !uid || !activeChatId) {
      setMessages([]);
      setLoadedMessagesChatId(null);
      setLoadingMessages(false);
      return;
    }

    let cancelled = false;
    let liveLoaded = false;
    patchAccountSnapshot(uid, { activeChatId });
    const cachedMsgs = readCachedMessages(uid, activeChatId);
    if (cachedMsgs) {
      setMessages(cachedMsgs);
      setLoadedMessagesChatId(activeChatId);
      setLoadingMessages(false);
    } else {
      setLoadingMessages(true);
      void hydrateCachedMessages(uid, activeChatId).then((hydrated) => {
        if (cancelled || liveLoaded || !hydrated) return;
        setMessages(hydrated);
        setLoadedMessagesChatId(activeChatId);
        setLoadingMessages(false);
      });
    }
    const path = `chats/${activeChatId}/messages`;
    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(200),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        liveLoaded = true;
        const nextMsgs = snap.docs.map((d) => d.data() as Message);
        setMessages(nextMsgs);
        setLoadedMessagesChatId(activeChatId);
        setLoadingMessages(false);
        writeCachedMessages(uid, activeChatId, nextMsgs);
      },
      (error) => {
        const code = (error as { code?: string } | null)?.code;
        if (code === 'permission-denied' || code === 'not-found') {
          setMessages([]);
          setLoadedMessagesChatId(null);
          setLoadingMessages(false);
          return;
        }
        setLoadedMessagesChatId(activeChatId);
        setLoadingMessages(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [userReady, uid, activeChatId]);

  const activeChat = useMemo<Chat | null>(() => {
    if (activeChatId) {
      return chats.find((c) => c.id === activeChatId) || null;
    }
    if (pendingDirectPeer && currentUser) {
      return {
        id: `draft_${pendingDirectPeer.uid}`,
        type: 'direct',
        name: pendingDirectPeer.displayName,
        description: '',
        avatarUrl: '',
        createdBy: currentUser.uid,
        memberIds: [currentUser.uid, pendingDirectPeer.uid],
        lastMessageText: '',
        lastMessageSenderId: '',
        lastMessageSenderName: '',
        pinnedMessageId: '',
        pinnedMessageText: '',
      };
    }
    return null;
  }, [chats, activeChatId, pendingDirectPeer, currentUser]);

  const activeDirectPeerId = useMemo(() => {
    if (!activeChat || activeChat.type !== 'direct' || !uid) return '';
    return activeChat.memberIds.find((id) => id !== uid) || '';
  }, [activeChat, uid]);

  useEffect(() => {
    if (!uid) {
      setPinnedChatIds([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`ishak_pinned_chats_${uid}`);
      if (!raw) {
        setPinnedChatIds([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setPinnedChatIds(
        Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [],
      );
    } catch {
      setPinnedChatIds([]);
    }
  }, [uid]);

  useEffect(() => {
    if (
      !userReady ||
      !uid ||
      !activeChat ||
      activeChat.type === 'notes' ||
      activeChat.id.startsWith('draft_')
    ) {
      return;
    }
    const syncRead = () => {
      if (document.visibilityState !== 'visible') return;
      const lastMsgMs = activeChat.lastMessageAt ? getMillis(activeChat.lastMessageAt) : 0;
      if (!lastMsgMs || activeChat.lastMessageSenderId === uid) return;
      const alreadyReadMs = activeChat.readAt?.[uid] || 0;
      if (lastMsgMs <= alreadyReadMs) return;
      if (
        lastMarkedReadRef.current.chatId === activeChat.id &&
        lastMarkedReadRef.current.ts >= lastMsgMs
      ) {
        return;
      }
      const markTs = Math.max(Date.now(), lastMsgMs);
      lastMarkedReadRef.current = { chatId: activeChat.id, ts: lastMsgMs };
      void markChatRead(activeChat.id, uid, markTs);
    };

    syncRead();
    document.addEventListener('visibilitychange', syncRead);
    return () => document.removeEventListener('visibilitychange', syncRead);
  }, [userReady, uid, activeChat]);

  useEffect(() => {
    if (!userReady || !activeDirectPeerId) return;
    const unsub = onSnapshot(
      doc(db, 'publicUsers', activeDirectPeerId),
      (snap) => {
        if (snap.exists()) {
          const data = maskDeletedUser(snap.data() as PublicUser);
          setUserDirectory((prev) => {
            const next = { ...prev, [data.uid]: data };
            if (uid) patchAccountSnapshot(uid, { userDirectory: next });
            return next;
          });
        }
      },
      () => {
        // Non-fatal
      },
    );
    return unsub;
  }, [userReady, activeDirectPeerId, uid]);

  useEffect(() => {
    if (!userReady || !uid) {
      setCustomEmojis([]);
      setEmojiPacks([]);
      setStickerPacks([]);
      setCustomStickers([]);
      return;
    }
    const unsubPriv = subscribeUserPrivate(
      uid,
      (priv) => {
        setSavedEmojiPackIds(priv.savedEmojiPackIds || []);
        setSavedEmojiIds(priv.savedEmojiIds || []);
        setSavedStickerPackIds(priv.savedStickerPackIds || []);
      },
      console.error,
    );
    const unsubEmojis = subscribeCustomEmojis(uid, setCustomEmojis, console.error);
    const unsubEmojiPacks = subscribeEmojiPacks(uid, setEmojiPacks, console.error);
    const unsubStickerPacks = subscribeStickerPacks(uid, setStickerPacks, console.error);
    const unsubStickers = subscribeCustomStickers(uid, setCustomStickers, console.error);
    return () => {
      unsubPriv();
      unsubEmojis();
      unsubEmojiPacks();
      unsubStickerPacks();
      unsubStickers();
    };
  }, [userReady, uid]);

  useEffect(() => {
    if (!userReady || !uid) return;
    if (!appPrefs.sharePresence) {
      void updateUserPresence(uid, false);
      return;
    }

    const pushOnline = () => {
      if (document.visibilityState !== 'hidden') {
        void updateUserPresence(uid, true);
      }
    };
    const pushOffline = () => {
      void updateUserPresence(uid, false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pushOnline();
      } else {
        pushOffline();
      }
    };

    pushOnline();
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void updateUserPresence(uid, true);
      }
    }, 45_000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', pushOffline);
    window.addEventListener('beforeunload', pushOffline);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', pushOffline);
      window.removeEventListener('beforeunload', pushOffline);
      void updateUserPresence(uid, false);
    };
  }, [userReady, uid, appPrefs.sharePresence]);

  const cleanupCallResources = useCallback(() => {
    callUnsubsRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
    callUnsubsRef.current = [];
    if (callTimerRef.current !== null) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingIceRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      cleanupCallResources();
    };
  }, [cleanupCallResources]);

  useEffect(() => {
    if (!userReady || !uid) {
      setIncomingCall(null);
      return;
    }
    const q = query(
      collection(db, 'calls'),
      where('participantIds', 'array-contains', uid),
      limit(100),
    );
    const cleanedIds = new Set<string>();
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nowMs = Date.now();
        const ringing: CallSession[] = [];
        for (const d of snap.docs) {
          const c = d.data() as CallSession;
          const createdMs = getMillis(c.createdAt);
          if (c.status !== 'ringing' && c.status !== 'active') {
            if (createdMs > 0 && nowMs - createdMs > 120000 && !cleanedIds.has(c.id)) {
              cleanedIds.add(c.id);
              void deleteCallSessionDoc(c.id);
            }
            continue;
          }
          if (c.calleeId !== uid || c.status !== 'ringing') continue;
          if (activeCallRef.current?.session.id === c.id) continue;
          if (!createdMs || createdMs > nowMs || nowMs - createdMs < 180000) {
            ringing.push(c);
          }
        }
        ringing.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
        setIncomingCall(ringing[0] || null);
      },
      (err) => {
        console.error('Incoming call listener error:', err);
      },
    );
    return unsub;
  }, [userReady, uid]);

  useEffect(() => {
    if (!incomingCall || activeCall || !appPrefs.soundEnabled) return;
    return startRingtone();
  }, [incomingCall, activeCall, appPrefs.soundEnabled]);

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore stale ICE
      }
    }
  }, []);

  const attachRemoteIce = useCallback(async (pc: RTCPeerConnection, candidate: RTCIceCandidateInit) => {
    if (!pc.remoteDescription) {
      pendingIceRef.current.push(candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore stale ICE
    }
  }, []);

  const finishCallSession = useCallback(
    async (newStatus: 'ended' | 'declined' | 'missed', logCallInChat: boolean) => {
      if (callClosedRef.current) return;
      callClosedRef.current = true;
      const snapshot = activeCallRef.current;
      cleanupCallResources();
      setActiveCall(null);

      if (!snapshot) return;
      if (snapshot.session.id !== 'pending' && snapshot.session.id !== 'err') {
        await updateCallStatus(snapshot.session.id, newStatus);
      }

      if (logCallInChat && currentUser && snapshot.role === 'caller') {
        const prefix =
          snapshot.session.kind === 'video' ? tr('Видеозвонок') : tr('Аудиозвонок');
        const label =
          newStatus === 'missed'
            ? snapshot.session.kind === 'video'
              ? tr('Пропущенный видеозвонок')
              : tr('Пропущенный аудиозвонок')
            : newStatus === 'declined'
              ? snapshot.session.kind === 'video'
                ? tr('Отклонённый видеозвонок')
                : tr('Отклонённый аудиозвонок')
              : snapshot.elapsedSec > 0
                ? `${prefix} · ${formatDuration(snapshot.elapsedSec)}`
                : tr('{prefix} завершён', { prefix });
        try {
          await sendMessage(snapshot.session.chatId, currentUser, label);
        } catch {
          // ignore if chat was deleted
        }
      }
    },
    [cleanupCallResources, currentUser],
  );

  const handleStartCall = useCallback(
    async (kind: CallKind, peer: PublicUser) => {
      if (!currentUser || !activeChat || activeCallRef.current || incomingCall) return;
      if (peer.isDeleted || userDirectoryRef.current[peer.uid]?.isDeleted) return;
      callClosedRef.current = false;

      const showCallError = (msg: string) => {
        const placeholder: CallSession = {
          id: 'err',
          chatId: activeChat.id,
          callerId: currentUser.uid,
          callerName: currentUser.displayName,
          callerPhotoURL: currentUser.photoURL,
          callerColor: currentUser.avatarColor,
          calleeId: peer.uid,
          calleeName: peer.displayName,
          calleePhotoURL: peer.photoURL,
          calleeColor: peer.avatarColor,
          participantIds: [currentUser.uid, peer.uid],
          kind,
          status: 'ended',
          offer: '',
          answer: '',
        };
        setActiveCall({
          session: placeholder,
          role: 'caller',
          localStream: null,
          remoteStream: null,
          micMuted: false,
          cameraOff: kind !== 'video',
          elapsedSec: 0,
          minimized: false,
          error: msg,
        });
        window.setTimeout(() => {
          setActiveCall((prev) => (prev?.session.id === 'err' ? null : prev));
        }, 4000);
      };

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        showCallError(tr('Браузер не поддерживает звонки (нужен HTTPS)'));
        return;
      }

      let localStream: MediaStream;
      let effectiveKind: CallKind = kind;
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: kind === 'video',
        });
      } catch (mediaErr) {
        const errName = mediaErr instanceof Error ? mediaErr.name : '';
        if (
          kind === 'video' &&
          (errName === 'NotFoundError' ||
            errName === 'DevicesNotFoundError' ||
            errName === 'OverconstrainedError')
        ) {
          try {
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            effectiveKind = 'audio';
          } catch {
            showCallError(tr('Нет доступа к микрофону'));
            return;
          }
        } else {
          showCallError(
            kind === 'video'
              ? errName === 'NotAllowedError'
                ? tr('Разрешите доступ к камере и микрофону')
                : tr('Нет доступа к камере или микрофону')
              : errName === 'NotAllowedError'
                ? tr('Разрешите доступ к микрофону')
                : tr('Нет доступа к микрофону'),
          );
          return;
        }
      }

      localStreamRef.current = localStream;
      const pc = createCallPeerConnection();
      pcRef.current = pc;
      const remoteStream = new MediaStream();

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => {
          if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
            remoteStream.addTrack(t);
          }
        });
        if (!event.streams[0] && event.track) {
          if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
            remoteStream.addTrack(event.track);
          }
        }
        const snapshot = new MediaStream(remoteStream.getTracks());
        setActiveCall((prev) => (prev ? { ...prev, remoteStream: snapshot } : prev));
      };

      let targetChatId = activeChat.id;
      if (targetChatId.startsWith('draft_')) {
        try {
          targetChatId = await createOrOpenDirectChat(currentUser, peer);
          setActiveChatId(targetChatId);
        } catch (chatErr) {
          console.error('Failed to initialize direct chat for call:', chatErr);
          cleanupCallResources();
          showCallError(tr('Не удалось открыть чат для звонка'));
          return;
        }
      }

      let iceRestartTried = false;
      pc.oniceconnectionstatechange = () => {
        const st = pc.iceConnectionState;
        if (st === 'connected' || st === 'completed') {
          iceRestartTried = false;
          setActiveCall((prev) => (prev && prev.error ? { ...prev, error: '' } : prev));
        } else if (st === 'disconnected') {
          setActiveCall((prev) => (prev ? { ...prev, error: tr('Переподключение...') } : prev));
        } else if (st === 'failed') {
          if (!iceRestartTried && typeof pc.restartIce === 'function') {
            iceRestartTried = true;
            pc.restartIce();
            setActiveCall((prev) => (prev ? { ...prev, error: tr('Переподключение...') } : prev));
          } else {
            setActiveCall((prev) =>
              prev ? { ...prev, error: tr('Не удалось установить соединение') } : prev,
            );
          }
        }
      };

      const bufferedLocalIce: RTCIceCandidate[] = [];
      let createdCallId = '';

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (createdCallId) {
          void sendCallIceCandidate(createdCallId, 'caller', currentUser.uid, event.candidate);
        } else {
          bufferedLocalIce.push(event.candidate);
        }
      };

      const tempSession: CallSession = {
        id: 'pending',
        chatId: targetChatId,
        callerId: currentUser.uid,
        callerName: currentUser.displayName,
        callerPhotoURL: currentUser.photoURL,
        callerColor: currentUser.avatarColor,
        calleeId: peer.uid,
        calleeName: peer.displayName,
        calleePhotoURL: peer.photoURL,
        calleeColor: peer.avatarColor,
        participantIds: [currentUser.uid, peer.uid],
        kind: effectiveKind,
        status: 'ringing',
        offer: '',
        answer: '',
      };

      const initialCallVm: ActiveCallViewModel = {
        session: tempSession,
        role: 'caller',
        localStream,
        remoteStream: null,
        micMuted: false,
        cameraOff: effectiveKind !== 'video',
        elapsedSec: 0,
        minimized: false,
        error: '',
      };
      activeCallRef.current = initialCallVm;
      setActiveCall(initialCallVm);

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        createdCallId = await createCallSessionDoc({
          chatId: targetChatId,
          caller: currentUser,
          callee: peer,
          kind: effectiveKind,
          offer,
        });

        if (callClosedRef.current) {
          await updateCallStatus(createdCallId, 'missed');
          return;
        }

        setActiveCall((prev) =>
          prev ? { ...prev, session: { ...prev.session, id: createdCallId } } : prev,
        );

        for (const cand of bufferedLocalIce) {
          void sendCallIceCandidate(createdCallId, 'caller', currentUser.uid, cand);
        }

        let settingRemoteAnswer = false;
        const unsubDoc = subscribeCallSession(createdCallId, (updated) => {
          if (!updated) {
            void finishCallSession('ended', false);
            return;
          }
          setActiveCall((prev) => (prev ? { ...prev, session: updated } : prev));

          if (updated.answer && !pc.currentRemoteDescription && !settingRemoteAnswer) {
            const desc = parseSafeSdp(updated.answer);
            if (desc) {
              settingRemoteAnswer = true;
              void pc
                .setRemoteDescription(new RTCSessionDescription(desc))
                .then(() => {
                  void flushPendingCandidates(pc);
                })
                .catch(() => {
                  settingRemoteAnswer = false;
                });
            }
          }

          if (updated.status === 'active') {
            if (ringTimeoutRef.current !== null) {
              window.clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
            if (callTimerRef.current === null) {
              callTimerRef.current = window.setInterval(() => {
                setActiveCall((prev) =>
                  prev ? { ...prev, elapsedSec: prev.elapsedSec + 1 } : prev,
                );
              }, 1000);
            }
          }

          if (
            updated.status === 'declined' ||
            updated.status === 'ended' ||
            updated.status === 'missed'
          ) {
            void finishCallSession(updated.status, updated.status === 'declined');
          }
        });

        const unsubIce = subscribeCallCandidates(createdCallId, 'callee', (cand) => {
          void attachRemoteIce(pc, cand);
        });

        callUnsubsRef.current.push(unsubDoc, unsubIce);

        ringTimeoutRef.current = window.setTimeout(() => {
          if (activeCallRef.current?.session.status === 'ringing') {
            void finishCallSession('missed', true);
          }
        }, 45000);
      } catch (err) {
        console.error('Failed to start call:', err);
        cleanupCallResources();
        const errMsg = err instanceof Error ? err.message : '';
        showCallError(
          errMsg.toLowerCase().includes('permission') || errMsg.toLowerCase().includes('insufficient')
            ? tr('Недостаточно прав для звонка')
            : tr('Не удалось начать звонок. Проверьте связь.'),
        );
      }
    },
    [
      activeChat,
      attachRemoteIce,
      cleanupCallResources,
      currentUser,
      finishCallSession,
      flushPendingCandidates,
      incomingCall,
    ],
  );

  const handleAcceptIncoming = useCallback(
    async (call: CallSession) => {
      if (!currentUser || activeCallRef.current) return;
      callClosedRef.current = false;
      setIncomingCall(null);

      const showIncomingErr = (msg: string) => {
        setActiveCall({
          session: { ...call, id: 'err', status: 'ended' },
          role: 'callee',
          localStream: null,
          remoteStream: null,
          micMuted: false,
          cameraOff: call.kind !== 'video',
          elapsedSec: 0,
          minimized: false,
          error: msg,
        });
        window.setTimeout(() => {
          setActiveCall((prev) => (prev?.session.id === 'err' ? null : prev));
        }, 4000);
      };

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        await updateCallStatus(call.id, 'declined');
        showIncomingErr(tr('Браузер не поддерживает звонки (нужен HTTPS)'));
        return;
      }

      let localStream: MediaStream;
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.kind === 'video',
        });
      } catch (mediaErr) {
        const errName = mediaErr instanceof Error ? mediaErr.name : '';
        if (
          call.kind === 'video' &&
          (errName === 'NotFoundError' ||
            errName === 'DevicesNotFoundError' ||
            errName === 'OverconstrainedError')
        ) {
          try {
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          } catch {
            await updateCallStatus(call.id, 'declined');
            showIncomingErr(tr('Нет доступа к микрофону'));
            return;
          }
        } else {
          await updateCallStatus(call.id, 'declined');
          showIncomingErr(
            call.kind === 'video'
              ? tr('Нет доступа к камере или микрофону')
              : tr('Нет доступа к микрофону'),
          );
          return;
        }
      }

      localStreamRef.current = localStream;
      const pc = createCallPeerConnection();
      pcRef.current = pc;
      const remoteStream = new MediaStream();

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => {
          if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
            remoteStream.addTrack(t);
          }
        });
        if (!event.streams[0] && event.track) {
          if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
            remoteStream.addTrack(event.track);
          }
        }
        const snapshot = new MediaStream(remoteStream.getTracks());
        setActiveCall((prev) => (prev ? { ...prev, remoteStream: snapshot } : prev));
      };

      let iceRestartTried = false;
      pc.oniceconnectionstatechange = () => {
        const st = pc.iceConnectionState;
        if (st === 'connected' || st === 'completed') {
          iceRestartTried = false;
          setActiveCall((prev) => (prev && prev.error ? { ...prev, error: '' } : prev));
        } else if (st === 'disconnected') {
          setActiveCall((prev) => (prev ? { ...prev, error: tr('Переподключение...') } : prev));
        } else if (st === 'failed') {
          if (!iceRestartTried && typeof pc.restartIce === 'function') {
            iceRestartTried = true;
            pc.restartIce();
            setActiveCall((prev) => (prev ? { ...prev, error: tr('Переподключение...') } : prev));
          } else {
            setActiveCall((prev) =>
              prev ? { ...prev, error: tr('Не удалось установить соединение') } : prev,
            );
          }
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendCallIceCandidate(call.id, 'callee', currentUser.uid, event.candidate);
        }
      };

      const initialIncomingVm: ActiveCallViewModel = {
        session: { ...call, status: 'active' },
        role: 'callee',
        localStream,
        remoteStream: null,
        micMuted: false,
        cameraOff: call.kind !== 'video',
        elapsedSec: 0,
        minimized: false,
        error: '',
      };
      activeCallRef.current = initialIncomingVm;
      setActiveCall(initialIncomingVm);

      try {
        const offerDesc = parseSafeSdp(call.offer);
        if (!offerDesc) {
          throw new Error('Malformed SDP offer');
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
        await flushPendingCandidates(pc);

        const unsubIce = subscribeCallCandidates(call.id, 'caller', (cand) => {
          void attachRemoteIce(pc, cand);
        });

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await acceptCallSessionDoc(call.id, answer);

        callTimerRef.current = window.setInterval(() => {
          setActiveCall((prev) => (prev ? { ...prev, elapsedSec: prev.elapsedSec + 1 } : prev));
        }, 1000);

        const unsubDoc = subscribeCallSession(call.id, (updated) => {
          if (!updated || updated.status === 'ended' || updated.status === 'missed') {
            void finishCallSession('ended', false);
          } else {
            setActiveCall((prev) => (prev ? { ...prev, session: updated } : prev));
          }
        });

        callUnsubsRef.current.push(unsubDoc, unsubIce);
      } catch (err) {
        console.error('Failed to accept call:', err);
        cleanupCallResources();
        await updateCallStatus(call.id, 'ended');
        showIncomingErr(tr('Ошибка при подключении к звонку'));
      }
    },
    [attachRemoteIce, cleanupCallResources, currentUser, finishCallSession, flushPendingCandidates],
  );

  const handleDeclineIncoming = useCallback(async (call: CallSession) => {
    setIncomingCall(null);
    await updateCallStatus(call.id, 'declined');
  }, []);

  const handleEndActiveCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    if (current.session.id === 'err') {
      setActiveCall(null);
      return;
    }
    const status =
      current.session.status === 'ringing' && current.role === 'caller' ? 'missed' : 'ended';
    await finishCallSession(status, true);
  }, [finishCallSession]);

  const handleToggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextMuted = !prev.micMuted;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      return { ...prev, micMuted: nextMuted };
    });
  }, []);

  const handleToggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextOff = !prev.cameraOff;
      stream.getVideoTracks().forEach((t) => {
        t.enabled = !nextOff;
      });
      return { ...prev, cameraOff: nextOff };
    });
  }, []);

  const mapAuthError = (error: unknown, fallback: string): string => {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
      return tr('Неверный email или пароль');
    }
    if (msg.includes('auth/email-already-in-use')) {
      return tr('Аккаунт с этим email уже зарегистрирован');
    }
    if (msg.includes('auth/weak-password')) {
      return tr('Пароль должен содержать минимум 6 символов');
    }
    if (msg.includes('auth/invalid-email')) {
      return tr('Введите корректный email');
    }
    if (msg.includes('auth/too-many-requests')) {
      return tr('Слишком много попыток. Попробуйте позже');
    }
    if (msg.includes('auth/operation-not-allowed')) {
      return tr('Вход по email и паролю сейчас недоступен. Попробуйте войти через Google');
    }
    if (msg.includes('auth/popup-blocked')) {
      return tr('Разрешите всплывающие окна в браузере');
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return tr('Подтверждение входа отменено');
    }
    if (msg.includes('auth/requires-recent-login')) {
      return tr('Для этого действия требуется повторный вход в аккаунт');
    }
    if (msg.includes('auth/provider-already-linked') || msg.includes('auth/credential-already-in-use')) {
      return tr('Этот способ входа уже привязан');
    }
    return fallback;
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    let succeeded = false;
    try {
      await signInWithPopup(auth, googleProvider);
      succeeded = true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(mapAuthError(error, tr('Не удалось войти через Google')));
      }
    } finally {
      if (!succeeded || !auth.currentUser?.emailVerified) {
        setAuthLoading(false);
      }
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    let succeeded = false;
    try {
      await signInWithEmailAndPassword(auth, email, password);
      succeeded = true;
    } catch (error) {
      setAuthError(mapAuthError(error, tr('Не удалось войти')));
    } finally {
      if (!succeeded || !auth.currentUser?.emailVerified) {
        setAuthLoading(false);
      }
    }
  };

  const handleEmailSignUp = async (displayName: string, email: string, password: string) => {
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 60) });
      }
      await sendEmailVerification(cred.user);
      setAuthNotice(tr('Письмо для подтверждения отправлено на вашу почту.'));
    } catch (error) {
      setAuthError(mapAuthError(error, tr('Не удалось создать аккаунт')));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (email: string): Promise<boolean> => {
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(tr('Письмо для сброса пароля отправлено на {email}', { email }));
      return true;
    } catch (error) {
      setAuthError(mapAuthError(error, tr('Не удалось отправить письмо для сброса')));
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    let verified = false;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const updatedUser = auth.currentUser;
      setFirebaseUser(updatedUser);
      if (updatedUser.emailVerified) {
        verified = true;
        await loadAccountProfile(updatedUser);
      } else {
        setAuthError(tr('Email ещё не подтверждён. Откройте письмо и перейдите по ссылке.'));
      }
    } catch (error) {
      setAuthError(mapAuthError(error, tr('Не удалось проверить статус подтверждения')));
    } finally {
      if (!verified) {
        setAuthLoading(false);
      }
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice(tr('Письмо отправлено повторно. Проверьте «Входящие» и «Спам».'));
    } catch (error) {
      setAuthError(mapAuthError(error, tr('Не удалось отправить письмо')));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = useCallback(async () => {
    setAuthError('');
    setAuthNotice('');
    setPendingDirectPeer(null);
    setHasAdminRole(false);
    setGroupSettingsOpen(false);
    setAdminPanelOpen(false);
    setReportTarget(null);
    const logoutUid = firebaseUser?.uid || currentUser?.uid || '';
    clearSessionStartedAt(logoutUid);
    if (logoutUid) {
      try {
        await updateUserPresence(logoutUid, false);
      } catch {
        // non-fatal
      }
    }
    const remaining = logoutUid ? removeSavedAccount(logoutUid) : listSavedAccounts();
    setSavedAccounts(remaining);
    await signOut(auth);
    if (remaining.length > 0) {
      switchToAccountSlot(remaining[0].slotId);
      return;
    }
    if (activeAccountSlot !== DEFAULT_SLOT_ID) {
      switchToAccountSlot(DEFAULT_SLOT_ID);
    }
  }, [firebaseUser?.uid, currentUser?.uid]);

  const reauthenticateCurrentUser = async (password?: string) => {
    const user = auth.currentUser;
    if (!user) throw new Error(tr('Пользователь не авторизован'));
    const hasPass = user.providerData.some((p) => p.providerId === 'password');
    if (hasPass && user.email && password) {
      const cred = EmailAuthProvider.credential(user.email, password);
      await reauthenticateWithCredential(user, cred);
    } else if (user.providerData.some((p) => p.providerId === 'google.com')) {
      await reauthenticateWithPopup(user, googleProvider);
    }
  };

  const handleChangeEmail = async (
    newEmail: string,
    currentPassword: string,
  ): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
    const user = auth.currentUser;
    if (!user) return { ok: false, error: tr('Сессия не найдена') };
    try {
      await reauthenticateCurrentUser(currentPassword);
      await verifyBeforeUpdateEmail(user, newEmail);
      return {
        ok: true,
        message: tr('Письмо подтверждения отправлено на {email}. Перейдите по ссылке из письма.', {
          email: newEmail,
        }),
      };
    } catch (error) {
      return {
        ok: false,
        error: mapAuthError(error, tr('Не удалось отправить запрос на смену почты')),
      };
    }
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
    const user = auth.currentUser;
    if (!user || !user.email) return { ok: false, error: tr('Сессия не найдена') };
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
      return { ok: true, message: tr('Пароль успешно обновлён') };
    } catch (error) {
      return { ok: false, error: mapAuthError(error, tr('Не удалось обновить пароль')) };
    }
  };

  const handleSetPassword = async (
    newPassword: string,
  ): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
    const user = auth.currentUser;
    if (!user || !user.email) return { ok: false, error: tr('Сессия не найдена') };
    const cred = EmailAuthProvider.credential(user.email, newPassword);
    try {
      await linkWithCredential(user, cred);
      await user.reload();
      setProviderSyncTick((v) => v + 1);
      return { ok: true, message: tr('Пароль установлен. Теперь можно входить и по email.') };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('auth/requires-recent-login')) {
        try {
          await reauthenticateWithPopup(user, googleProvider);
          await linkWithCredential(user, cred);
          await user.reload();
          setProviderSyncTick((v) => v + 1);
          return { ok: true, message: tr('Пароль установлен. Теперь можно входить и по email.') };
        } catch (retryErr) {
          return { ok: false, error: mapAuthError(retryErr, tr('Не удалось установить пароль')) };
        }
      }
      return { ok: false, error: mapAuthError(error, tr('Не удалось установить пароль')) };
    }
  };

  const handleSendAccountPasswordReset = async (): Promise<
    { ok: true; message: string } | { ok: false; error: string }
  > => {
    const email = auth.currentUser?.email;
    if (!email) return { ok: false, error: tr('У аккаунта не указана почта') };
    try {
      await sendPasswordResetEmail(auth, email);
      return { ok: true, message: tr('Письмо для сброса отправлено на {email}', { email }) };
    } catch (error) {
      return { ok: false, error: mapAuthError(error, tr('Не удалось отправить письмо')) };
    }
  };

  const handleSelectChat = useCallback((id: string) => {
    setPendingDirectPeer(null);
    setActiveChatId(id);
    setMobileChatOpen(true);
  }, []);

  const handleSearchUsers = useCallback(
    (q: string) => searchUsersGlobally(q, currentUser?.uid || ''),
    [currentUser?.uid],
  );

  const handleSelectGlobalUser = useCallback(
    async (target: HandleLookup) => {
      if (!currentUser) return;
      const peer: PublicUser = userDirectory[target.uid] || {
        uid: target.uid,
        displayName: target.displayName,
        handle: target.handle,
        bio: '',
        statusText: '',
        avatarColor: target.avatarColor,
        photoURL: target.photoURL || '',
        nameColor: target.nameColor || '',
        nameFont: target.nameFont || '',
        badgeEmoji: target.badgeEmoji || '',
        bannerColor: '',
        bannerURL: '',
        createdAt: target.updatedAt,
        updatedAt: target.updatedAt,
      };
      setUserDirectory((prev) => ({
        ...prev,
        [target.uid]: prev[target.uid] || peer,
      }));
      const existing = chats.find(
        (c) =>
          c.type === 'direct' &&
          c.memberIds.includes(currentUser.uid) &&
          c.memberIds.includes(target.uid),
      );
      if (existing) {
        setPendingDirectPeer(null);
        setActiveChatId(existing.id);
      } else {
        setActiveChatId(null);
        setPendingDirectPeer(peer);
      }
      setMobileChatOpen(true);
    },
    [currentUser, chats, userDirectory],
  );

  const ensureActiveChatId = useCallback(async (): Promise<string | null> => {
    if (!currentUser) return null;
    if (activeChat && !activeChat.id.startsWith('draft_')) {
      return activeChat.id;
    }
    if (!pendingDirectPeer) return null;
    const realId = await createOrOpenDirectChat(currentUser, {
      uid: pendingDirectPeer.uid,
      handle: pendingDirectPeer.handle,
      displayName: pendingDirectPeer.displayName,
      avatarColor: pendingDirectPeer.avatarColor,
      photoURL: pendingDirectPeer.photoURL || '',
      nameColor: pendingDirectPeer.nameColor || '',
      nameFont: pendingDirectPeer.nameFont || '',
      badgeEmoji: pendingDirectPeer.badgeEmoji || '',
      updatedAt: pendingDirectPeer.updatedAt,
    });
    setPendingDirectPeer(null);
    setActiveChatId(realId);
    return realId;
  }, [activeChat, currentUser, pendingDirectPeer]);

  const handleOpenCreateGroup = useCallback(() => setCreateGroupOpen(true), []);
  const handleOpenProfile = useCallback(() => setProfileOpen(true), []);
  const handleOpenSettings = useCallback(() => setSettingsOpen(true), []);
  const handleBackMobile = useCallback(() => setMobileChatOpen(false), []);
  const handleOpenChatInfo = useCallback(() => setChatInfoOpen(true), []);

  const isActiveDirectPeerDeleted = Boolean(
    activeChat?.type === 'direct' &&
      activeDirectPeerId &&
      userDirectory[activeDirectPeerId]?.isDeleted,
  );

  const handleSendMessageProp = useCallback(
    async (text: string, replyTo?: Message | null) => {
      if (!currentUser || isActiveDirectPeerDeleted) return;
      const targetChatId = await ensureActiveChatId();
      if (!targetChatId) return;
      const recordSlowMode = Boolean(
        activeChat?.type === 'group' && (activeChat.slowModeSec || 0) > 0,
      );
      await sendMessage(targetChatId, currentUser, text, replyTo, undefined, recordSlowMode);
    },
    [ensureActiveChatId, currentUser, activeChat, isActiveDirectPeerDeleted],
  );

  const handleSelectPublicGroup = useCallback(
    async (group: GroupHandleLookup) => {
      if (!currentUser) return;
      const res = await joinPublicOrInvitedGroup(group.chatId, currentUser);
      if (res.status === 'joined' || res.status === 'already') {
        setPendingDirectPeer(null);
        setActiveChatId(group.chatId);
        setMobileChatOpen(true);
        if (res.status === 'joined') {
          setAppBannerNotice(tr('Вы вступили в группу «{name}».', { name: group.name }));
        }
      } else if (res.status === 'requested') {
        setAppBannerNotice(tr('Заявка в «{name}» отправлена на рассмотрение.', { name: group.name }));
      } else if (res.status === 'banned') {
        setAppBannerNotice(tr('Вы заблокированы в этой группе.'));
      } else if (res.status === 'full') {
        setAppBannerNotice(tr('В группе достигнут лимит участников.'));
      } else {
        setAppBannerNotice(tr('Не удалось присоединиться к группе.'));
      }
    },
    [currentUser],
  );

  const handleOpenReport = useCallback(
    (targetType: ReportTargetType, targetId: string, targetName: string) => {
      setReportReason('');
      setReportError('');
      setReportTarget({ targetType, targetId, targetName });
    },
    [],
  );

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !reportTarget) return;
    setReportError('');
    setReportBusy(true);
    try {
      await submitReport(
        currentUser,
        reportTarget.targetType,
        reportTarget.targetId,
        reportTarget.targetName,
        reportReason,
      );
      setReportTarget(null);
      setReportReason('');
      setAppBannerNotice(tr('Жалоба отправлена администраторам.'));
    } catch (err) {
      setReportError(err instanceof Error ? err.message : tr('Не удалось отправить жалобу'));
    } finally {
      setReportBusy(false);
    }
  };

  const handleSendAttachmentProp = useCallback(
    async (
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
    ) => {
      if (!currentUser || isActiveDirectPeerDeleted) return;
      const targetChatId = await ensureActiveChatId();
      if (!targetChatId) return;
      await sendAttachmentMessage(targetChatId, currentUser, params, replyTo);
    },
    [ensureActiveChatId, currentUser, isActiveDirectPeerDeleted],
  );

  const handleSendStickerProp = useCallback(
    async (
      stickerId: string,
      stickerLabel: string,
      replyTo?: Message | null,
      thumbDataUrl?: string,
    ) => {
      if (!currentUser || isActiveDirectPeerDeleted) return;
      const targetChatId = await ensureActiveChatId();
      if (!targetChatId) return;
      await sendStickerMessage(
        targetChatId,
        currentUser,
        stickerId,
        stickerLabel,
        replyTo,
        undefined,
        thumbDataUrl,
      );
    },
    [ensureActiveChatId, currentUser, isActiveDirectPeerDeleted],
  );

  const handleEditMessageProp = useCallback(
    async (msgId: string, text: string, isLatest: boolean) => {
      if (!activeChat || !currentUser) return;
      await editMessage(activeChat.id, msgId, text, isLatest, currentUser);
    },
    [activeChat, currentUser],
  );

  const handleDeleteMessageProp = useCallback(
    async (
      msgId: string,
      isLatest: boolean,
      prevMsg: Message | null,
      isPinned: boolean,
      attachmentId?: string,
      attachmentType?: Message['attachmentType'],
    ) => {
      if (!activeChat) return;
      await deleteMessage(
        activeChat.id,
        msgId,
        isLatest,
        prevMsg,
        isPinned,
        attachmentId,
        attachmentType,
      );
    },
    [activeChat],
  );

  const handleHideMessageProp = useCallback(
    async (msgId: string) => {
      if (!activeChat || !currentUser) return;
      await hideMessageForUser(activeChat.id, msgId, currentUser.uid);
    },
    [activeChat, currentUser],
  );

  const visibleMessages = useMemo(() => {
    if (!activeChatId) return [];
    return uid ? messages.filter((m) => !(m.hiddenFor || []).includes(uid)) : messages;
  }, [activeChatId, messages, uid]);

  const handleToggleReactionProp = useCallback(
    async (msg: Message, key: ReactionKey) => {
      if (!activeChat || !currentUser) return;
      try {
        await toggleReaction(activeChat.id, msg, key, currentUser.uid);
      } catch {
        // Non-fatal reaction failure
      }
    },
    [activeChat, currentUser],
  );

  const handlePinMessageProp = useCallback(
    async (msgId: string, text: string) => {
      if (!activeChat) return;
      await pinMessage(activeChat.id, msgId, text);
    },
    [activeChat],
  );

  const handleUnpinMessageProp = useCallback(async () => {
    if (!activeChat) return;
    await unpinMessage(activeChat.id);
  }, [activeChat]);

  const handleTogglePinChat = useCallback(
    (chatId: string) => {
      if (!uid) return;
      setPinnedChatIds((prev) => {
        const exists = prev.includes(chatId);
        const next = exists ? prev.filter((id) => id !== chatId) : [chatId, ...prev];
        try {
          localStorage.setItem(`ishak_pinned_chats_${uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [uid],
  );

  const handleLeaveOrDeleteChat = useCallback(
    async (chatToClose: Chat) => {
      if (!currentUser) return;
      pendingDeletedChatIdsRef.current.add(chatToClose.id);
      if (activeChatId === chatToClose.id) {
        setChatInfoOpen(false);
        setActiveChatId(null);
        setMobileChatOpen(false);
        setMessages([]);
        setLoadedMessagesChatId(null);
      }
      clearChatScrollPosition(chatToClose.id);
      setPinnedChatIds((prev) => {
        if (!prev.includes(chatToClose.id)) return prev;
        const next = prev.filter((id) => id !== chatToClose.id);
        try {
          localStorage.setItem(`ishak_pinned_chats_${currentUser.uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setChats((prev) => prev.filter((c) => c.id !== chatToClose.id));
      removeCachedChat(currentUser.uid, chatToClose.id);
      void leaveOrDeleteChat(chatToClose, currentUser.uid).catch((err) => {
        pendingDeletedChatIdsRef.current.delete(chatToClose.id);
        console.error('Background chat delete failed:', err);
      });
    },
    [activeChatId, currentUser],
  );

  const handleClearChatHistory = useCallback(
    async (chatToClear: Chat) => {
      pendingClearedChatIdsRef.current.add(chatToClear.id);
      clearChatScrollPosition(chatToClear.id);
      if (uid) clearCachedChatMessages(uid, chatToClear.id);
      if (activeChatId === chatToClear.id) {
        setMessages([]);
      }
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatToClear.id
            ? {
                ...c,
                lastMessageText: '',
                lastMessageSenderId: '',
                lastMessageSenderName: '',
                pinnedMessageId: '',
                pinnedMessageText: '',
              }
            : c,
        ),
      );
      void clearChatHistory(chatToClear).catch((err) => {
        pendingClearedChatIdsRef.current.delete(chatToClear.id);
        console.error('Background chat clear failed:', err);
      });
    },
    [activeChatId, uid],
  );

  const handleMarkChatRead = useCallback(
    async (chatToMark: Chat) => {
      if (!uid || chatToMark.type === 'notes') return;
      const lastMsgMs = chatToMark.lastMessageAt ? getMillis(chatToMark.lastMessageAt) : 0;
      const markTs = Math.max(Date.now(), lastMsgMs);
      lastMarkedReadRef.current = { chatId: chatToMark.id, ts: markTs };
      await markChatRead(chatToMark.id, uid, markTs);
    },
    [uid],
  );

  const handleForwardMessageProp = useCallback(
    (msg: Message) => {
      if (!activeChat) return;
      setForwardTarget({ chatId: activeChat.id, message: msg });
    },
    [activeChat],
  );

  const handleVotePollProp = useCallback(
    async (messageId: string, optionId: string) => {
      if (!activeChat || !currentUser) return;
      await votePoll(activeChat.id, messageId, optionId, currentUser.uid);
    },
    [activeChat, currentUser],
  );

  const handleOpenCreatePoll = useCallback(() => {
    if (!activeChat || activeChat.type === 'direct') return;
    setPollModalOpen(true);
  }, [activeChat]);

  const handleTypingChange = useCallback(
    (chatId: string, active: boolean) => {
      if (!uid || chatId.startsWith('draft_')) return;
      void updateChatTyping(chatId, uid, active);
    },
    [uid],
  );

  const handleStartCallProp = useCallback(
    (kind: CallKind, peer: PublicUser) => {
      void handleStartCall(kind, peer);
    },
    [handleStartCall],
  );

  const handleToggleMinimizeCall = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, minimized: !prev.minimized } : prev));
  }, []);

  const ownEmojiPacks = useMemo(
    () => (currentUser ? emojiPacks.filter((p) => p.creatorId === currentUser.uid) : []),
    [emojiPacks, currentUser],
  );

  const handleOpenCustomEmojiCreator = useCallback((packId?: string) => {
    setCustomEmojiModalState({ open: true, initialPackId: packId || '' });
  }, []);

  const handleOpenPackManager = useCallback(
    (tab: PackManagerTab, focusedPackId?: string) => {
      setPackManagerState({ open: true, tab, focusedPackId: focusedPackId || '' });
    },
    [],
  );

  const handleCreateCustomEmoji = useCallback(
    async (name: string, imageUrl: string, pack?: EmojiPack | null) => {
      if (!currentUser) return;
      await createCustomEmoji(currentUser, name, imageUrl, pack);
    },
    [currentUser],
  );

  const handleCreateEmojiPack = useCallback(
    async (title: string, items: { name: string; imageUrl: string }[]) => {
      if (!currentUser) return;
      await createEmojiPack(currentUser, title, items);
    },
    [currentUser],
  );

  const handleDeleteCustomEmoji = useCallback(
    async (emoji: CustomEmoji) => {
      const packCount = emoji.packId
        ? customEmojis.filter((e) => e.packId === emoji.packId).length
        : 0;
      await deleteCustomEmoji(emoji, packCount);
    },
    [customEmojis],
  );

  const handleToggleSavedEmojiPack = useCallback(
    async (packId: string, save: boolean) => {
      if (!uid) return;
      await toggleSavedEmojiPack(uid, packId, save);
    },
    [uid],
  );

  const handleToggleSavedEmoji = useCallback(
    async (emojiId: string, save: boolean) => {
      if (!uid) return;
      await toggleSavedEmoji(uid, emojiId, save);
    },
    [uid],
  );

  const activeCustomEmojis = useMemo(
    () => customEmojis.filter((ce) => !ce.archived),
    [customEmojis],
  );

  const activeCustomStickers = useMemo(
    () => customStickers.filter((stk) => !stk.archived),
    [customStickers],
  );

  const myCustomEmojis = useMemo(() => {
    if (!uid) return [];
    const savedSet = new Set(savedEmojiIds);
    const savedPackSet = new Set(savedEmojiPackIds);
    const ownPackSet = new Set(
      emojiPacks.filter((p) => p.creatorId === uid).map((p) => p.id),
    );
    return activeCustomEmojis.filter(
      (ce) =>
        ce.creatorId === uid ||
        savedSet.has(ce.id) ||
        (ce.packId ? savedPackSet.has(ce.packId) || ownPackSet.has(ce.packId) : false),
    );
  }, [uid, activeCustomEmojis, emojiPacks, savedEmojiIds, savedEmojiPackIds]);

  const handleCloseTopLayer = useCallback(() => {
    if (reportTarget) {
      if (!reportBusy) {
        setReportTarget(null);
        setReportError('');
      }
      return;
    }
    if (adminPanelOpen) {
      setAdminPanelOpen(false);
      return;
    }
    if (groupSettingsOpen) {
      setGroupSettingsOpen(false);
      return;
    }
    if (inspectedEmojiId) {
      setInspectedEmojiId(null);
      return;
    }
    if (customEmojiModalState.open) {
      setCustomEmojiModalState({ open: false });
      return;
    }
    if (packManagerState.open) {
      setPackManagerState((prev) => ({ ...prev, open: false }));
      return;
    }
    if (forwardTarget) {
      setForwardTarget(null);
      return;
    }
    if (pollModalOpen) {
      setPollModalOpen(false);
      return;
    }
    if (chatInfoOpen) {
      setChatInfoOpen(false);
      return;
    }
    if (createGroupOpen) {
      setCreateGroupOpen(false);
      return;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (profileOpen) {
      setProfileOpen(false);
      return;
    }
    if (mobileChatOpen) {
      setMobileChatOpen(false);
    }
  }, [
    reportTarget,
    reportBusy,
    adminPanelOpen,
    groupSettingsOpen,
    inspectedEmojiId,
    customEmojiModalState.open,
    packManagerState.open,
    forwardTarget,
    pollModalOpen,
    chatInfoOpen,
    createGroupOpen,
    settingsOpen,
    profileOpen,
    mobileChatOpen,
  ]);

  const navDepth =
    (mobileChatOpen ? 1 : 0) +
    (profileOpen ? 1 : 0) +
    (settingsOpen ? 1 : 0) +
    (createGroupOpen ? 1 : 0) +
    (chatInfoOpen ? 1 : 0) +
    (groupSettingsOpen ? 1 : 0) +
    (adminPanelOpen ? 1 : 0) +
    (reportTarget ? 1 : 0) +
    (pollModalOpen ? 1 : 0) +
    (forwardTarget ? 1 : 0) +
    (packManagerState.open ? 1 : 0) +
    (customEmojiModalState.open ? 1 : 0) +
    (inspectedEmojiId ? 1 : 0);

  useMobileBackNavigation(navDepth, handleCloseTopLayer);

  useEffect(() => subscribeCustomEmojiInspector((id) => setInspectedEmojiId(id)), []);

  const handleSetEmojiAsBadge = useCallback(
    async (emojiId: string) => {
      if (!currentUser) return;
      const emoji = customEmojis.find((e) => e.id === emojiId);
      if (emoji && emoji.creatorId !== currentUser.uid && !savedEmojiIds.includes(emojiId)) {
        try {
          await toggleSavedEmoji(currentUser.uid, emojiId, true);
        } catch {
          // non-fatal, still proceed to set badge
        }
      }
      const res = await updateUserProfile(currentUser.uid, currentUser.handle, {
        displayName: currentUser.displayName,
        handle: currentUser.handle,
        bio: currentUser.bio,
        statusText: currentUser.statusText || '',
        avatarColor: currentUser.avatarColor,
        photoURL: currentUser.photoURL,
        nameColor: currentUser.nameColor || '',
        nameFont: currentUser.nameFont || '',
        badgeEmoji: emojiId,
        bannerColor: '',
        bannerURL: currentUser.bannerURL || '',
      });
      if (!res.ok) {
        throw new Error(res.error);
      }
    },
    [currentUser, customEmojis, savedEmojiIds],
  );

  const inspectedEmoji = useMemo(() => {
    if (!inspectedEmojiId) return null;
    return customEmojis.find((e) => e.id === inspectedEmojiId) || getCustomEmojiById(inspectedEmojiId) || null;
  }, [inspectedEmojiId, customEmojis]);

  const inspectedEmojiPack = useMemo(() => {
    if (!inspectedEmoji?.packId) return null;
    return emojiPacks.find((p) => p.id === inspectedEmoji.packId) || null;
  }, [inspectedEmoji, emojiPacks]);

  const handleDeleteEmojiPack = useCallback(
    async (packId: string) => {
      if (!uid) return;
      const inPack = customEmojis.filter((e) => e.packId === packId);
      await deleteEmojiPack(packId, inPack, uid);
    },
    [uid, customEmojis],
  );

  const handleToggleSavedStickerPack = useCallback(
    async (packId: string, save: boolean) => {
      if (!uid) return;
      await toggleSavedStickerPack(uid, packId, save);
    },
    [uid],
  );

  const handleCreateStickerPack = useCallback(
    async (title: string, items: { label: string; imageUrl: string }[]) => {
      if (!currentUser) return;
      await createStickerPack(currentUser, title, items);
    },
    [currentUser],
  );

  const handleAddStickerToPack = useCallback(
    async (pack: CustomStickerPack, label: string, imageUrl: string) => {
      if (!currentUser) return;
      await addCustomStickerToPack(currentUser, pack, label, imageUrl);
    },
    [currentUser],
  );

  const handleDeleteCustomSticker = useCallback(
    async (sticker: CustomSticker, packCount: number) => {
      await deleteCustomSticker(sticker, packCount);
    },
    [],
  );

  const handleDeleteStickerPack = useCallback(
    async (packId: string) => {
      if (!uid) return;
      const inPack = customStickers.filter((s) => s.packId === packId);
      await deleteStickerPack(packId, inPack, uid);
    },
    [uid, customStickers],
  );

  if (
    !authReady ||
    (firebaseUser &&
      firebaseUser.emailVerified &&
      !currentUser &&
      profileLoadState !== 'failed')
  ) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white dark:bg-[#0C0C0E] text-neutral-500 dark:text-neutral-400 text-sm">
        {tr('Загрузка...')}
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !currentUser) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onResetPassword={handleResetPassword}
        pendingVerificationEmail={
          firebaseUser && !firebaseUser.emailVerified ? firebaseUser.email || '' : null
        }
        pendingRetryEmail={
          firebaseUser &&
          firebaseUser.emailVerified &&
          !currentUser &&
          profileLoadState === 'failed'
            ? firebaseUser.email || ''
            : null
        }
        onRetryProfileLoad={
          firebaseUser ? () => loadAccountProfile(firebaseUser) : undefined
        }
        onCheckVerification={handleCheckVerification}
        onResendVerification={handleResendVerification}
        onCancelVerification={handleLogout}
        loading={authLoading}
        error={authError}
        notice={authNotice}
        onClearAlerts={() => {
          setAuthError('');
          setAuthNotice('');
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        canReturnToAccount={Boolean(prevAccountSlot && savedAccounts.length > 0)}
        onReturnToAccount={() => {
          cancelAddAccount();
        }}
        savedAccounts={savedAccounts}
        onSwitchSavedAccount={(acc) => switchToAccountSlot(acc.slotId)}
        onRemoveSavedAccount={(acc) => setSavedAccounts(removeSavedAccount(acc.uid))}
      />
    );
  }

  return (
    <div className="fixed inset-x-0 top-[var(--app-vtop,0px)] h-[var(--app-vh,100dvh)] md:static md:inset-auto md:h-dvh w-full overflow-hidden t-sidebar-surface t-text-primary grid grid-cols-1 md:grid-cols-[290px_minmax(0,1fr)] lg:grid-cols-[330px_minmax(0,1fr)]">
      <div className={`h-full min-h-0 min-w-0 overflow-hidden ${mobileChatOpen ? 'hidden md:block' : 'block'}`}>
        <ChatListSidebar
          currentUser={currentUser}
          chats={chats}
          activeChatId={activeChatId}
          userDirectory={userDirectory}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filter={filter}
          onFilterChange={setFilter}
          onSelectChat={handleSelectChat}
          onSearchUsers={handleSearchUsers}
          onSelectGlobalUser={handleSelectGlobalUser}
          onOpenCreateGroup={handleOpenCreateGroup}
          onOpenProfile={handleOpenProfile}
          onOpenSettings={handleOpenSettings}
          onLogout={handleLogout}
          loadingChats={loadingChats}
          pinnedChatIds={pinnedChatIds}
          onTogglePinChat={handleTogglePinChat}
          onClearChatHistory={handleClearChatHistory}
          onLeaveOrDeleteChat={handleLeaveOrDeleteChat}
          onMarkChatRead={handleMarkChatRead}
          isAppAdmin={isAppAdmin}
          onOpenAdminPanel={() => setAdminPanelOpen(true)}
          onSearchPublicGroups={searchPublicGroups}
          onSelectPublicGroup={handleSelectPublicGroup}
          savedAccounts={savedAccounts}
          onSwitchAccount={(acc) => switchToAccountSlot(acc.slotId)}
          onAddAccount={startAddNewAccount}
        />
      </div>

      <div
        className={`h-full min-h-0 min-w-0 overflow-hidden ${
          mobileChatOpen ? 'block animate-panel-slide md:animate-none' : 'hidden md:block'
        }`}
      >
        <ChatWindow
          chat={activeChat}
          messages={visibleMessages}
          loadingMessages={
            Boolean(activeChatId) &&
            (loadingMessages || loadedMessagesChatId !== activeChatId)
          }
          currentUser={currentUser}
          userDirectory={userDirectory}
          onBackMobile={handleBackMobile}
          onOpenChatInfo={handleOpenChatInfo}
          onSendMessage={handleSendMessageProp}
          onSendAttachment={handleSendAttachmentProp}
          onSendSticker={handleSendStickerProp}
          onEditMessage={handleEditMessageProp}
          onDeleteMessage={handleDeleteMessageProp}
          onHideMessage={handleHideMessageProp}
          onToggleReaction={handleToggleReactionProp}
          onPinMessage={handlePinMessageProp}
          onUnpinMessage={handleUnpinMessageProp}
          onForwardMessage={handleForwardMessageProp}
          onVotePoll={handleVotePollProp}
          onOpenCreatePoll={handleOpenCreatePoll}
          onTypingChange={handleTypingChange}
          onStartCall={handleStartCallProp}
          callBusy={Boolean(activeCall || incomingCall)}
          enterToSend={appPrefs.enterToSend}
          customEmojis={activeCustomEmojis}
          emojiPacks={emojiPacks}
          savedEmojiPackIds={savedEmojiPackIds}
          savedEmojiIds={savedEmojiIds}
          stickerPacks={stickerPacks}
          customStickers={activeCustomStickers}
          savedStickerPackIds={savedStickerPackIds}
          onOpenCustomEmojiCreator={handleOpenCustomEmojiCreator}
          onOpenPackManager={handleOpenPackManager}
          onDeleteCustomEmoji={handleDeleteCustomEmoji}
          onToggleSavedEmoji={handleToggleSavedEmoji}
          onToggleSavedEmojiPack={handleToggleSavedEmojiPack}
          onDeleteCustomSticker={handleDeleteCustomSticker}
          onToggleSavedStickerPack={handleToggleSavedStickerPack}
        />
      </div>

      {createGroupOpen && (
        <CreateGroupModal
          open={createGroupOpen}
          onClose={() => setCreateGroupOpen(false)}
          contacts={contacts}
          onSearchUsers={handleSearchUsers}
          onCreateGroup={async (name, desc, memberIds, avatarUrl) => {
            const id = await createGroupChat(currentUser, name, desc, memberIds, avatarUrl);
            setActiveChatId(id);
            setMobileChatOpen(true);
          }}
        />
      )}

      {pollModalOpen && activeChat && activeChat.type !== 'direct' && (
        <CreatePollModal
          open={pollModalOpen}
          onClose={() => setPollModalOpen(false)}
          onCreatePoll={async (question, options, multiple) => {
            const targetChatId = await ensureActiveChatId();
            if (!targetChatId) return;
            await sendPollMessage(targetChatId, currentUser, question, options, multiple);
          }}
        />
      )}

      {forwardTarget && (
        <ForwardMessageModal
          open={Boolean(forwardTarget)}
          message={forwardTarget.message}
          chats={chats}
          currentUserId={currentUser.uid}
          userDirectory={userDirectory}
          onClose={() => setForwardTarget(null)}
          onForwardToChat={async (targetChatId) => {
            const targetChat = chats.find((c) => c.id === targetChatId);
            if (targetChat?.type === 'direct') {
              const targetPeerId = targetChat.memberIds.find((id) => id !== currentUser.uid);
              if (targetPeerId && userDirectory[targetPeerId]?.isDeleted) {
                throw new Error(tr('Нельзя переслать сообщение удалённому аккаунту'));
              }
            }
            await forwardMessageToChat(
              targetChatId,
              currentUser,
              forwardTarget.chatId,
              forwardTarget.message,
            );
            setActiveChatId(targetChatId);
            setMobileChatOpen(true);
          }}
        />
      )}

      {profileOpen && (
        <ProfileModal
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          currentUser={currentUser}
          email={firebaseUser.email || ''}
          customEmojis={myCustomEmojis}
          savedEmojiIds={savedEmojiIds}
          savedEmojiPackIds={savedEmojiPackIds}
          onOpenCustomEmojiCreator={handleOpenCustomEmojiCreator}
          onDeleteCustomEmoji={handleDeleteCustomEmoji}
          onToggleSavedEmoji={handleToggleSavedEmoji}
          onToggleSavedEmojiPack={handleToggleSavedEmojiPack}
          onSaveProfile={(updates) =>
            updateUserProfile(currentUser.uid, currentUser.handle, updates)
          }
        />
      )}

      {settingsOpen && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          email={firebaseUser.email || ''}
          hasPasswordProvider={firebaseUser.providerData.some((p) => p.providerId === 'password')}
          hasGoogleProvider={firebaseUser.providerData.some((p) => p.providerId === 'google.com')}
          customTheme={customTheme}
          savedThemes={savedThemes}
          onChangeCustomTheme={handleChangeCustomTheme}
          onSaveCustomTheme={handleSaveCustomTheme}
          onDeleteCustomTheme={handleDeleteCustomTheme}
          onResetTheme={handleResetTheme}
          preferences={appPrefs}
          onUpdatePreferences={handleUpdatePreferences}
          onClearMediaCache={clearMediaObjectUrlCache}
          onChangeEmail={handleChangeEmail}
          onChangePassword={handleChangePassword}
          onSetPassword={handleSetPassword}
          onSendPasswordReset={handleSendAccountPasswordReset}
        />
      )}

      {chatInfoOpen && (
        <ChatInfoModal
          open={chatInfoOpen}
          onClose={() => setChatInfoOpen(false)}
          chat={activeChat}
          chats={chats}
          messages={visibleMessages}
          currentUser={currentUser}
          userDirectory={userDirectory}
          onLookupHandle={lookupHandle}
          onRenameChat={renameChat}
          onAddMember={addGroupMember}
          onStartCall={handleStartCallProp}
          callBusy={Boolean(activeCall || incomingCall)}
          onSelectChat={handleSelectChat}
          onLeaveOrDelete={handleLeaveOrDeleteChat}
          onOpenGroupSettings={() => {
            setChatInfoOpen(false);
            setGroupSettingsOpen(true);
          }}
          onReportTarget={handleOpenReport}
        />
      )}

      {groupSettingsOpen && activeChat?.type === 'group' && (
        <GroupSettingsModal
          open={groupSettingsOpen}
          onClose={() => setGroupSettingsOpen(false)}
          chat={activeChat}
          currentUser={currentUser}
          contacts={contacts}
          userDirectory={userDirectory}
          onLeaveOrDelete={handleLeaveOrDeleteChat}
        />
      )}

      {adminPanelOpen && isAppAdmin && (
        <AdminPanelModal
          open={adminPanelOpen}
          onClose={() => setAdminPanelOpen(false)}
          currentUser={currentUser}
          isSuperAdmin={isSuperAdmin}
        />
      )}

      {reportTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            if (!reportBusy) {
              setReportTarget(null);
              setReportError('');
            }
          }}
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] shadow-2xl p-5 space-y-4 animate-modal-pop"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Flag className="w-4 h-4 text-neutral-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                    {tr('Пожаловаться')}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    {reportTarget.targetName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => {
                  setReportTarget(null);
                  setReportError('');
                }}
                aria-label={tr('Закрыть')}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {tr('Причина жалобы')}
              </label>
              <textarea
                rows={4}
                name="ishak_report_reason"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                maxLength={500}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder={tr('Опишите нарушение: спам, оскорбления, мошенничество...')}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400 resize-none"
              />
              {reportError && (
                <p className="text-xs text-red-600 dark:text-red-400">{reportError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => {
                  setReportTarget(null);
                  setReportError('');
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                {tr('Отмена')}
              </button>
              <button
                type="submit"
                disabled={reportBusy || reportReason.trim().length < 3}
                className="px-4 py-2 text-xs font-medium rounded-xl t-accent-btn cursor-pointer disabled:opacity-50"
              >
                {reportBusy ? tr('Отправка...') : tr('Отправить')}
              </button>
            </div>
          </form>
        </div>
      )}

      {customEmojiModalState.open && (
        <CustomEmojiCreatorModal
          open={customEmojiModalState.open}
          onClose={() => setCustomEmojiModalState({ open: false })}
          creatorHandle={currentUser.handle}
          ownPacks={ownEmojiPacks}
          initialPackId={customEmojiModalState.initialPackId}
          onCreateEmoji={handleCreateCustomEmoji}
          onCreateEmojiPack={handleCreateEmojiPack}
        />
      )}

      {packManagerState.open && (
        <PackManagerModal
          open={packManagerState.open}
          initialTab={packManagerState.tab}
          focusedPackId={packManagerState.focusedPackId}
          currentUid={currentUser.uid}
          creatorHandle={currentUser.handle}
          userDirectory={userDirectory}
          emojiPacks={emojiPacks}
          customEmojis={activeCustomEmojis}
          savedEmojiPackIds={savedEmojiPackIds}
          stickerPacks={stickerPacks}
          customStickers={activeCustomStickers}
          savedStickerPackIds={savedStickerPackIds}
          onClose={() => setPackManagerState((prev) => ({ ...prev, open: false }))}
          onToggleSavedEmojiPack={handleToggleSavedEmojiPack}
          onDeleteCustomEmoji={handleDeleteCustomEmoji}
          onDeleteEmojiPack={handleDeleteEmojiPack}
          onOpenCustomEmojiCreator={handleOpenCustomEmojiCreator}
          onToggleSavedStickerPack={handleToggleSavedStickerPack}
          onCreateStickerPack={handleCreateStickerPack}
          onAddStickerToPack={handleAddStickerToPack}
          onDeleteCustomSticker={handleDeleteCustomSticker}
          onDeleteStickerPack={handleDeleteStickerPack}
        />
      )}

      {inspectedEmoji && (
        <CustomEmojiInfoModal
          open={Boolean(inspectedEmoji)}
          emoji={inspectedEmoji}
          creatorHandle={userDirectory[inspectedEmoji.creatorId]?.handle}
          pack={inspectedEmojiPack}
          isOwnEmoji={inspectedEmoji.creatorId === currentUser.uid}
          isEmojiSaved={savedEmojiIds.includes(inspectedEmoji.id)}
          isPackSaved={Boolean(
            inspectedEmojiPack && savedEmojiPackIds.includes(inspectedEmojiPack.id),
          )}
          isCurrentBadge={currentUser.badgeEmoji === inspectedEmoji.id}
          onClose={() => setInspectedEmojiId(null)}
          onToggleSavedEmoji={handleToggleSavedEmoji}
          onToggleSavedEmojiPack={handleToggleSavedEmojiPack}
          onSetAsBadge={handleSetEmojiAsBadge}
          onOpenPackManager={handleOpenPackManager}
          onOpenCustomEmojiCreator={handleOpenCustomEmojiCreator}
        />
      )}

      <CallOverlay
        incomingCall={incomingCall}
        activeCall={activeCall}
        onAcceptIncoming={handleAcceptIncoming}
        onDeclineIncoming={handleDeclineIncoming}
        onEndActiveCall={handleEndActiveCall}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onToggleMinimize={handleToggleMinimizeCall}
      />
      <OfflineIndicator />
      {appBannerNotice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[80] max-w-[92vw] px-4 py-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#17171B] text-neutral-950 dark:text-neutral-100 text-xs font-medium shadow-xl flex items-center gap-2.5 animate-modal-pop">
          <span>{appBannerNotice}</span>
          <button
            type="button"
            onClick={() => setAppBannerNotice('')}
            aria-label={tr('Закрыть уведомление')}
            className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MessengerApp />
    </ErrorBoundary>
  );
}
