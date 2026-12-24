import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart2,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eye,
  FileText,
  Flag,
  Forward,
  Image as ImageIcon,
  Keyboard,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  Mic,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../firebase';
import {
  AppPreferences,
  BubbleRadiusStyle,
  CallKind,
  Chat,
  ChatFontScale,
  Contact,
  CustomEmoji,
  CustomThemeConfig,
  EmojiPack,
  HandleLookup,
  MAX_BIO_LENGTH,
  MAX_CHAT_DESC_LENGTH,
  MAX_CHAT_NAME_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_GROUP_MEMBERS,
  MAX_HANDLE_LENGTH,
  MAX_STATUS_LENGTH,
  Message,
  NAME_FONT_OPTIONS,
  PublicUser,
  ReportTargetType,
  ThemeMode,
  WallpaperPattern,
} from '../types';
import {
  cleanHandleForQuery,
  isReadableHandleFormat,
  loadMediaObjectUrl,
  validateHandle,
} from '../services/messengerService';
import { useI18n } from '../i18n';
import {
  formatAuthorHandle,
  formatCustomEmojiDisplayName,
} from '../utils/customEmojiRegistry';
import {
  formatChatListTime,
  formatMessageTime,
  formatUserPresence,
  maskDeletedUser,
} from '../utils/format';
import {
  formatFileSize,
  sanitizeExternalHttpUrl,
  sanitizeFileName,
  sanitizeRenderImageSrc,
} from '../utils/media';
import {
  buildWallpaperStyle,
  getBubbleRadiusPx,
  getChatFontPx,
  getContrastText,
  hexToRgb,
  normalizeHex,
  THEME_PRESETS,
} from '../utils/theme';
import { AssetActionMenu, AssetActionMenuState, useLongPressHandlers } from './AssetActionSheet';
import { ColorPickerModal } from './ColorPickerModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { renderTextWithAppleEmojis } from './AppleEmoji';
import { ImageLightbox, LightboxItem, LightboxVariant, VoiceMessagePlayer } from './MediaWidgets';
import { UserAvatar } from './UserAvatar';
import {
  BadgeEmojiIcon,
  formatGradientNameColor,
  parseGradientNameColor,
  UserBanner,
  UserNameWithBadge,
} from './UserIdentity';
import { ImageCropModal } from './ImageCropModal';

function rgbNumbersToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Number.isFinite(n) ? Math.round(n) : 0));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/* -------------------- Create Group Modal -------------------- */

interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  contacts: Contact[];
  onSearchUsers: (query: string) => Promise<HandleLookup[]>;
  onCreateGroup: (
    name: string,
    description: string,
    memberIds: string[],
    avatarUrl?: string,
  ) => Promise<void>;
}

export const CreateGroupModal = React.memo(function CreateGroupModal({
  open,
  onClose,
  contacts,
  onSearchUsers,
  onCreateGroup,
}: CreateGroupModalProps) {
  const { t } = useI18n();
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [searchResults, setSearchResults] = useState<HandleLookup[]>([]);
  const [searching, setSearching] = useState(false);
  const [groupMembers, setGroupMembers] = useState<HandleLookup[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const cropOpenRef = useRef(false);
  cropOpenRef.current = Boolean(cropFile);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setGroupName('');
    setGroupDesc('');
    setAvatarUrl('');
    setRawAvatarFile(null);
    setCropFile(null);
    setGroupMembers([]);
    setFormError('');
    setMemberQuery('');
    setSearchResults([]);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cropOpenRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = memberQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void onSearchUsers(trimmed)
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [memberQuery, open, onSearchUsers]);

  if (!open) return null;

  const toggleMember = (user: HandleLookup) => {
    setFormError('');
    const exists = groupMembers.some((m) => m.uid === user.uid);
    if (exists) {
      setGroupMembers((prev) => prev.filter((m) => m.uid !== user.uid));
    } else if (groupMembers.length + 1 >= MAX_GROUP_MEMBERS) {
      setFormError(t('Максимум {max} участников', { max: MAX_GROUP_MEMBERS }));
    } else {
      setGroupMembers((prev) => [...prev, user]);
    }
  };

  const handleGroupAvatarUpload = (file: File) => {
    setFormError('');
    if (!file.type.startsWith('image/')) {
      setFormError(t('Выберите файл изображения'));
      return;
    }
    setRawAvatarFile(file);
    setCropFile(file);
  };

  const submitGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const name = groupName.trim();
    if (!name) {
      setFormError(t('Введите название группы'));
      return;
    }
    setSubmitting(true);
    try {
      await onCreateGroup(
        name,
        groupDesc.trim(),
        groupMembers.map((m) => m.uid),
        avatarUrl,
      );
      setGroupName('');
      setGroupDesc('');
      setAvatarUrl('');
      setGroupMembers([]);
      onClose();
    } catch {
      setFormError(t('Не удалось создать группу. Попробуйте ещё раз.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-group-title"
        className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-6 animate-modal-pop max-h-[88dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <h2
            id="create-group-title"
            className="text-base font-semibold text-neutral-950 dark:text-neutral-50"
          >
            {t('Создать группу')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleGroupAvatarUpload(f);
          }}
        />

        <form onSubmit={(e) => void submitGroup(e)} className="space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <UserAvatar
                name={groupName || t('Группа')}
                src={avatarUrl}
                color="#27272A"
                kind="group"
                size="lg"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label={t('Загрузить фото группы')}
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border border-white dark:border-neutral-900 flex items-center justify-center cursor-pointer"
              >
                <Camera className="w-3 h-3" />
              </button>
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <input
                type="text"
                name="ishak_group_label"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                maxLength={MAX_CHAT_NAME_LENGTH}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t('Название группы')}
                autoFocus
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
              {rawAvatarFile && avatarUrl && (
                <button
                  type="button"
                  onClick={() => setCropFile(rawAvatarFile)}
                  className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <Crop className="w-3 h-3" />
                  <span>{t('Изменить кадр фото')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Описание')}
            </label>
            <input
              type="text"
              name="ishak_group_about"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              maxLength={MAX_CHAT_DESC_LENGTH}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder={t('О чём этот чат (необязательно)')}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Участники ({count})', { count: groupMembers.length + 1 })}
            </label>
            <div role="search" className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                name="ishak_member_lookup"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder={t('Поиск людей по имени или @user...')}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>

            {memberQuery.trim() && (
              <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {searching ? (
                  <div className="px-3 py-2.5 text-xs text-neutral-500">{t('Поиск...')}</div>
                ) : searchResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-neutral-500">{t('Никого не найдено')}</div>
                ) : (
                  searchResults.map((u) => {
                    const selected = groupMembers.some((m) => m.uid === u.uid);
                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => toggleMember(u)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={u.displayName}
                            src={u.photoURL}
                            color={u.avatarColor}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100">
                              <UserNameWithBadge
                                name={u.displayName}
                                nameColor={u.nameColor}
                                nameFont={u.nameFont}
                                badgeEmoji={u.badgeEmoji}
                                badgeSize={16}
                              />
                            </div>
                            <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                              @{u.handle}
                            </div>
                          </div>
                        </div>
                        {selected && (
                          <Check className="w-4 h-4 text-neutral-950 dark:text-white shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {groupMembers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {groupMembers.map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  onClick={() => toggleMember(m)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950 cursor-pointer"
                >
                  <span>{m.displayName}</span>
                  <X className="w-3 h-3 opacity-75" />
                </button>
              ))}
            </div>
          )}

          {contacts.length > 0 && !memberQuery.trim() && (
            <div>
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                {t('Недавние контакты')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {contacts.map((c) => {
                  const selected = groupMembers.some((m) => m.uid === c.uid);
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => toggleMember(c)}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                        selected
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                          : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {c.displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? t('Создание...') : t('Создать группу')}
            </button>
          </div>
        </form>
      </div>

      <ImageCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        title={t('Обрезка аватара группы')}
        aspect={1}
        cropShape="circle"
        outputWidth={192}
        outputHeight={192}
        maxDataUrlLength={62000}
        onCancel={() => setCropFile(null)}
        onConfirm={(dataUrl) => {
          setAvatarUrl(dataUrl);
          setCropFile(null);
        }}
      />
    </div>
  );
});

/* -------------------- Profile Settings Modal -------------------- */

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: PublicUser;
  email: string;
  customEmojis: CustomEmoji[];
  savedEmojiIds?: string[];
  savedEmojiPackIds?: string[];
  onOpenCustomEmojiCreator: () => void;
  onDeleteCustomEmoji: (emoji: CustomEmoji) => Promise<void>;
  onToggleSavedEmoji?: (emojiId: string, save: boolean) => Promise<void>;
  onToggleSavedEmojiPack?: (packId: string, save: boolean) => Promise<void>;
  onSaveProfile: (updates: {
    displayName: string;
    handle: string;
    bio: string;
    statusText: string;
    avatarColor: string;
    photoURL: string;
    nameColor: string;
    nameFont: string;
    badgeEmoji: string;
    bannerColor: string;
    bannerURL: string;
  }) => Promise<{ ok: true; handle: string } | { ok: false; error: string }>;
}

export const ProfileModal = React.memo(function ProfileModal({
  open,
  onClose,
  currentUser,
  email,
  customEmojis,
  savedEmojiIds = [],
  savedEmojiPackIds = [],
  onOpenCustomEmojiCreator,
  onDeleteCustomEmoji,
  onToggleSavedEmoji,
  onToggleSavedEmojiPack,
  onSaveProfile,
}: ProfileModalProps) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [handle, setHandle] = useState(currentUser.handle);
  const [bio, setBio] = useState(currentUser.bio);
  const [statusText, setStatusText] = useState(currentUser.statusText || '');
  const [avatarColor, setAvatarColor] = useState(currentUser.avatarColor);
  const [photoURL, setPhotoURL] = useState(currentUser.photoURL);
  const [nameColor, setNameColor] = useState(currentUser.nameColor || '');
  const [nameFont, setNameFont] = useState(currentUser.nameFont || '');
  const [badgeEmoji, setBadgeEmoji] = useState(currentUser.badgeEmoji || '');
  const [bannerURL, setBannerURL] = useState(currentUser.bannerURL || '');
  const [rgbDraft, setRgbDraft] = useState('#3B82F6');
  const [gradStart, setGradStart] = useState('#3B82F6');
  const [gradEnd, setGradEnd] = useState('#EC4899');
  const [gradAngle, setGradAngle] = useState(135);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [assetMenu, setAssetMenu] = useState<AssetActionMenuState | null>(null);
  const assetMenuOpenRef = useRef(false);
  assetMenuOpenRef.current = Boolean(assetMenu);
  const bindLongPress = useLongPressHandlers();
  const [copied, setCopied] = useState(false);
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [rawBannerFile, setRawBannerFile] = useState<File | null>(null);
  const [cropState, setCropState] = useState<{ target: 'avatar' | 'banner'; file: File } | null>(
    null,
  );
  const [lightbox, setLightbox] = useState<{
    src: string;
    name: string;
    variant: LightboxVariant;
  } | null>(null);
  const lightboxOpenRef = useRef(false);
  lightboxOpenRef.current = Boolean(lightbox);
  const cropOpenRef = useRef(false);
  cropOpenRef.current = Boolean(cropState);
  const [colorPicker, setColorPicker] = useState<{
    target: 'rgb' | 'gradStart' | 'gradEnd';
    title: string;
    color: string;
  } | null>(null);
  const colorPickerOpenRef = useRef(false);
  colorPickerOpenRef.current = Boolean(colorPicker);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const waitingForCreatedBadgeRef = useRef(false);
  const prevEmojiIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      waitingForCreatedBadgeRef.current = false;
      return;
    }
    const u = currentUserRef.current;
    const rawColor = u.nameColor || '';
    const parsedGrad = parseGradientNameColor(rawColor);
    setDisplayName(u.displayName);
    setHandle(u.handle);
    setBio(u.bio);
    setStatusText(u.statusText || '');
    setAvatarColor(u.avatarColor);
    setPhotoURL(u.photoURL);
    setNameColor(rawColor);
    setNameFont(u.nameFont || '');
    if (parsedGrad) {
      setGradAngle(parsedGrad.angle);
      setGradStart(parsedGrad.startHex);
      setGradEnd(parsedGrad.endHex);
      setRgbDraft(parsedGrad.startHex);
    } else if (/^#[0-9a-fA-F]{6}$/.test(rawColor)) {
      setRgbDraft(rawColor.toUpperCase());
    } else {
      setRgbDraft('#3B82F6');
      setGradStart('#3B82F6');
      setGradEnd('#EC4899');
      setGradAngle(135);
    }
    setBadgeEmoji(u.badgeEmoji || '');
    setBannerURL(u.bannerURL || '');
    setRawAvatarFile(null);
    setRawBannerFile(null);
    setCropState(null);
    setLightbox(null);
    setColorPicker(null);
    setError('');
    waitingForCreatedBadgeRef.current = false;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !cropOpenRef.current &&
        !lightboxOpenRef.current &&
        !assetMenuOpenRef.current &&
        !colorPickerOpenRef.current
      ) {
        onCloseRef.current();
      }
    };
    const onAppBack = (e: Event) => {
      if (
        e.defaultPrevented ||
        cropOpenRef.current ||
        lightboxOpenRef.current ||
        assetMenuOpenRef.current ||
        colorPickerOpenRef.current
      ) {
        return;
      }
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onAppBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onAppBack);
    };
  }, [open]);

  useEffect(() => {
    const prevIds = prevEmojiIdsRef.current;
    const nextIds = new Set(customEmojis.map((e) => e.id));
    if (open && waitingForCreatedBadgeRef.current) {
      const newlyAdded = customEmojis.find(
        (e) => e.creatorId === currentUser.uid && !prevIds.has(e.id),
      );
      if (newlyAdded) {
        setBadgeEmoji(newlyAdded.id);
        waitingForCreatedBadgeRef.current = false;
      }
    }
    prevEmojiIdsRef.current = nextIds;
  }, [customEmojis, open, currentUser.uid]);

  if (!open) return null;

  const handleAvatarUpload = (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) {
      setError(t('Выберите файл изображения'));
      return;
    }
    setRawAvatarFile(file);
    setCropState({ target: 'avatar', file });
  };

  const handleBannerUpload = (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) {
      setError(t('Выберите файл изображения'));
      return;
    }
    setRawBannerFile(file);
    setCropState({ target: 'banner', file });
  };

  const handleUsernameInputChange = (rawValue: string) => {
    setError('');
    const cleaned = rawValue
      .replace(/^@+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_.]/g, '')
      .slice(0, MAX_HANDLE_LENGTH);
    setHandle(cleaned);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const check = validateHandle(handle);
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setSaving(true);
    try {
      const res = await onSaveProfile({
        displayName,
        handle: check.handle,
        bio,
        statusText,
        avatarColor,
        photoURL,
        nameColor,
        nameFont,
        badgeEmoji,
        bannerColor: '',
        bannerURL,
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        onClose();
      }
    } catch {
      setError(t('Не удалось сохранить профиль. Попробуйте ещё раз.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-6 animate-modal-pop max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="profile-modal-title" className="text-base font-semibold text-neutral-950 dark:text-neutral-50">
            {t('Профиль')}
          </h2>
          <button
            type="button"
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
            if (f) handleAvatarUpload(f);
          }}
        />
        <input
          ref={bannerFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleBannerUpload(f);
          }}
        />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Banner + Avatar Live Card */}
          <div>
            <UserBanner
              bannerURL={bannerURL}
              fallbackColor={avatarColor}
              onClick={
                bannerURL
                  ? () =>
                      setLightbox({
                        src: bannerURL,
                        name: displayName || currentUser.displayName || t('Баннер профиля'),
                        variant: 'banner',
                      })
                  : undefined
              }
              className="h-24 rounded-xl border border-neutral-200 dark:border-neutral-800"
            >
              <div className="relative z-10 flex items-center gap-1.5 justify-end p-2 pointer-events-none">
                {rawBannerFile && bannerURL && (
                  <button
                    type="button"
                    onClick={() => setCropState({ target: 'banner', file: rawBannerFile })}
                    aria-label={t('Кадрировать баннер')}
                    title={t('Изменить кадр баннера')}
                    className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[11px] font-medium backdrop-blur-sm active:scale-95 transition-transform cursor-pointer touch-manipulation"
                  >
                    <Crop className="w-3 h-3" />
                    <span>{t('Кадр')}</span>
                  </button>
                )}
                {bannerURL && (
                  <button
                    type="button"
                    onClick={() => {
                      setBannerURL('');
                      setRawBannerFile(null);
                    }}
                    aria-label={t('Удалить фото баннера')}
                    title={t('Убрать фото баннера')}
                    className="pointer-events-auto px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[11px] font-medium backdrop-blur-sm active:scale-95 transition-transform cursor-pointer touch-manipulation"
                  >
                    {t('Убрать фото')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => bannerFileRef.current?.click()}
                  aria-label={t('Загрузить баннер')}
                  title={t('Загрузить картинку баннера')}
                  className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white text-[11px] font-medium backdrop-blur-sm active:scale-95 transition-transform cursor-pointer touch-manipulation"
                >
                  <Camera className="w-3 h-3" />
                  <span>{t('Баннер')}</span>
                </button>
              </div>
            </UserBanner>

            <div className="px-2 -mt-9 relative z-10 flex items-end justify-between gap-3">
              <div className="relative shrink-0 rounded-full ring-4 ring-white dark:ring-[#121215]">
                {sanitizeRenderImageSrc(photoURL) ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        src: sanitizeRenderImageSrc(photoURL),
                        name: displayName || currentUser.displayName || t('Аватар'),
                        variant: 'avatar',
                      })
                    }
                    aria-label={t('Открыть фото профиля')}
                    className="block rounded-full cursor-pointer active:scale-95 transition-transform touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 dark:focus-visible:ring-white"
                  >
                    <UserAvatar
                      name={displayName || currentUser.displayName}
                      src={photoURL}
                      color={avatarColor}
                      size="xl"
                    />
                  </button>
                ) : (
                  <UserAvatar
                    name={displayName || currentUser.displayName}
                    src={photoURL}
                    color={avatarColor}
                    size="xl"
                  />
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  aria-label={t('Изменить фото')}
                  title={t('Загрузить фото')}
                  className="absolute -bottom-0.5 -right-0.5 z-10 w-8 h-8 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border border-white dark:border-neutral-900 flex items-center justify-center active:scale-95 transition-transform cursor-pointer touch-manipulation"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-3 mb-1">
                {rawAvatarFile && photoURL && (
                  <button
                    type="button"
                    onClick={() => setCropState({ target: 'avatar', file: rawAvatarFile })}
                    className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                  >
                    <Crop className="w-3 h-3" />
                    <span>{t('Кадр')}</span>
                  </button>
                )}
                {photoURL && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoURL('');
                      setRawAvatarFile(null);
                    }}
                    className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 underline cursor-pointer"
                  >
                    {t('Удалить фото')}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2.5 px-1">
              <div className="text-base font-semibold text-neutral-950 dark:text-neutral-50">
                <UserNameWithBadge
                  name={displayName.trim() || currentUser.displayName}
                  nameColor={nameColor}
                  nameFont={nameFont}
                  badgeEmoji={badgeEmoji}
                  badgeSize={20}
                  badgeInteractive={true}
                />
              </div>
              <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(`@${currentUser.handle}`);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-mono-tabular text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
                >
                  <span>@{currentUser.handle}</span>
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
                <span className="text-xs text-neutral-400 truncate">{email}</span>
              </div>
            </div>
          </div>

          {/* Nickname Color: RGB + Gradient Only */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {t('Цвет ника')}
              </span>
              <span className="text-[11px] font-mono text-neutral-400">
                {nameColor
                  ? parseGradientNameColor(nameColor)
                    ? t('Градиент')
                    : nameColor
                  : t('Обычный')}
              </span>
            </div>

            {(() => {
              const isGradientMode = Boolean(parseGradientNameColor(nameColor));
              const isRgbMode = Boolean(nameColor) && !isGradientMode;
              const colorMode = isGradientMode ? 'gradient' : isRgbMode ? 'rgb' : 'default';
              const rgbValues = hexToRgb(isRgbMode ? nameColor : rgbDraft);

              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
                    <button
                      type="button"
                      onClick={() => setNameColor('')}
                      className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        colorMode === 'default'
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {t('Обычный')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNameColor(rgbDraft)}
                      className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        colorMode === 'rgb'
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      RGB
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNameColor(formatGradientNameColor(gradAngle, gradStart, gradEnd))
                      }
                      className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        colorMode === 'gradient'
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {t('Градиент')}
                    </button>
                  </div>

                  {colorMode === 'rgb' && (
                    <div className="p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161B] flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-label={t('Выбрать цвет ника')}
                        onClick={() =>
                          setColorPicker({
                            target: 'rgb',
                            title: t('Цвет ника'),
                            color: normalizeHex(rgbDraft),
                          })
                        }
                        className="w-9 h-9 rounded-lg border border-black/15 dark:border-white/20 overflow-hidden shrink-0 cursor-pointer active:scale-95 transition-transform"
                        style={{ backgroundColor: normalizeHex(rgbDraft) }}
                      />
                      <div className="grid grid-cols-3 gap-1.5 flex-1">
                        {(
                          [
                            ['R', rgbValues.r, 'r'],
                            ['G', rgbValues.g, 'g'],
                            ['B', rgbValues.b, 'b'],
                          ] as const
                        ).map(([label, val, channel]) => (
                          <label
                            key={channel}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0C0C0E] text-[11px]"
                          >
                            <span className="font-mono font-semibold text-neutral-400">
                              {label}
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              name={`ishak_name_rgb_${channel}`}
                              autoComplete="off"
                              autoCorrect="off"
                              spellCheck={false}
                              data-lpignore="true"
                              data-1p-ignore="true"
                              data-form-type="other"
                              aria-autocomplete="none"
                              maxLength={3}
                              value={val}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '');
                                const n = digits ? Math.min(255, Number(digits)) : 0;
                                const nextHex = rgbNumbersToHex(
                                  channel === 'r' ? n : rgbValues.r,
                                  channel === 'g' ? n : rgbValues.g,
                                  channel === 'b' ? n : rgbValues.b,
                                );
                                setRgbDraft(nextHex);
                                setNameColor(nextHex);
                              }}
                              className="w-full bg-transparent text-neutral-900 dark:text-neutral-100 font-mono focus:outline-none"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {colorMode === 'gradient' && (
                    <div className="p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161B] space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setColorPicker({
                              target: 'gradStart',
                              title: t('Градиент — цвет 1'),
                              color: gradStart,
                            })
                          }
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0C0C0E] cursor-pointer text-left active:scale-[0.98] transition-transform"
                        >
                          <span
                            className="w-5 h-5 rounded-md border border-black/15 dark:border-white/20 shrink-0"
                            style={{ backgroundColor: gradStart }}
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] text-neutral-400">{t('Цвет 1')}</div>
                            <div className="text-[11px] font-mono text-neutral-800 dark:text-neutral-200">
                              {gradStart}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setColorPicker({
                              target: 'gradEnd',
                              title: t('Градиент — цвет 2'),
                              color: gradEnd,
                            })
                          }
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0C0C0E] cursor-pointer text-left active:scale-[0.98] transition-transform"
                        >
                          <span
                            className="w-5 h-5 rounded-md border border-black/15 dark:border-white/20 shrink-0"
                            style={{ backgroundColor: gradEnd }}
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] text-neutral-400">{t('Цвет 2')}</div>
                            <div className="text-[11px] font-mono text-neutral-800 dark:text-neutral-200">
                              {gradEnd}
                            </div>
                          </div>
                        </button>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] text-neutral-500 shrink-0">
                          {t('Угол {angle}°', { angle: gradAngle })}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          value={gradAngle}
                          onChange={(e) => {
                            const nextAngle = Number(e.target.value);
                            setGradAngle(nextAngle);
                            setNameColor(
                              formatGradientNameColor(nextAngle, gradStart, gradEnd),
                            );
                          }}
                          className="flex-1 accent-neutral-900 dark:accent-white cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Nickname Font */}
          <div>
            <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
              {t('Шрифт ника')}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {NAME_FONT_OPTIONS.map((font) => {
                const selected = nameFont === font.id;
                return (
                  <button
                    key={font.id || 'default'}
                    type="button"
                    onClick={() => setNameFont(font.id)}
                    style={{ fontFamily: font.fontFamily }}
                    className={`px-2 py-1.5 rounded-lg text-xs border transition-colors truncate cursor-pointer ${
                      selected
                        ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nickname Badge — Custom Emojis Only */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                {t('Кастом-значок возле ника')}
              </span>
              <button
                type="button"
                onClick={() => {
                  waitingForCreatedBadgeRef.current = true;
                  onOpenCustomEmojiCreator();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{t('Создать свой')}</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setBadgeEmoji('')}
                className={`h-10 px-3 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                  !badgeEmoji
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                {t('Нет')}
              </button>
              {customEmojis.length === 0 && (
                <span className="text-[11px] text-neutral-400 pl-1">
                  {t('Создайте свой эмодзи или нажмите на чужой, чтобы добавить себе')}
                </span>
              )}
              {customEmojis.map((ce) => {
                const selected = badgeEmoji === ce.id;
                const isOwn = ce.creatorId === currentUser.uid;
                const isSavedEmoji = savedEmojiIds.includes(ce.id);
                const isSavedPack = Boolean(ce.packId && savedEmojiPackIds.includes(ce.packId));
                const canRemove =
                  isOwn ||
                  (isSavedEmoji && Boolean(onToggleSavedEmoji)) ||
                  (isSavedPack && Boolean(onToggleSavedEmojiPack));
                const label = formatCustomEmojiDisplayName(ce);
                const lp = canRemove
                  ? bindLongPress((x, y) => {
                      setError('');
                      const removePackOnly = !isOwn && !isSavedEmoji && isSavedPack;
                      setAssetMenu({
                        x,
                        y,
                        imageUrl: ce.imageUrl,
                        title: label,
                        subtitle: isOwn
                          ? t('Ваш эмодзи')
                          : removePackOnly
                            ? t('Из добавленного набора')
                            : t('Из вашей коллекции'),
                        actionLabel: removePackOnly ? t('Убрать набор') : t('Удалить'),
                        onConfirm: async () => {
                          if (isOwn) {
                            await onDeleteCustomEmoji(ce);
                            if (isSavedEmoji && onToggleSavedEmoji) {
                              await onToggleSavedEmoji(ce.id, false);
                            }
                            if (badgeEmoji === ce.id) setBadgeEmoji('');
                          } else if (isSavedEmoji && onToggleSavedEmoji) {
                            await onToggleSavedEmoji(ce.id, false);
                            if (badgeEmoji === ce.id) setBadgeEmoji('');
                          } else if (isSavedPack && ce.packId && onToggleSavedEmojiPack) {
                            await onToggleSavedEmojiPack(ce.packId, false);
                            if (badgeEmoji === ce.id) setBadgeEmoji('');
                          }
                        },
                      });
                    })
                  : {};
                return (
                  <button
                    key={ce.id}
                    type="button"
                    title={canRemove ? t('{label} (удерживайте для удаления)', { label }) : label}
                    onClick={() => setBadgeEmoji(selected ? '' : ce.id)}
                    {...lp}
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center cursor-pointer transition-colors select-none touch-manipulation ${
                      selected
                        ? 'border-neutral-950 bg-neutral-950/10 dark:border-white dark:bg-white/15'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <span className="pointer-events-none select-none flex items-center justify-center">
                      <BadgeEmojiIcon badge={ce.id} size={26} />
                    </span>
                  </button>
                );
              })}
            </div>
            {customEmojis.length > 0 && (
              <p className="mt-1.5 text-[10px] text-neutral-400">
                {t('Зажмите эмодзи, чтобы удалить его')}
              </p>
            )}
          </div>
          <AssetActionMenu
            menu={assetMenu}
            onClose={() => setAssetMenu(null)}
            onError={(msg) => setError(msg)}
          />

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Имя')}
            </label>
            <input
              type="text"
              name="ishak_profile_label"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              @user
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono-tabular text-neutral-400 pointer-events-none">
                @
              </span>
              <input
                type="text"
                name="ishak_profile_tag"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                maxLength={MAX_HANDLE_LENGTH}
                value={handle}
                onChange={(e) => handleUsernameInputChange(e.target.value)}
                placeholder="username"
                required
                className="w-full pl-8 pr-3.5 py-2 text-sm font-mono-tabular rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('Статус')}
            </label>
            <input
              type="text"
              name="ishak_profile_mood"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              maxLength={MAX_STATUS_LENGTH}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder={t('Например: на работе, в сети...')}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {t('О себе')}
            </label>
            <input
              type="text"
              name="ishak_profile_note"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              maxLength={MAX_BIO_LENGTH}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t('Коротко о себе')}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
            />
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? t('Сохранение...') : t('Сохранить')}
            </button>
          </div>
        </form>
      </div>

      <ImageCropModal
        open={Boolean(cropState)}
        file={cropState?.file || null}
        title={cropState?.target === 'banner' ? t('Обрезка баннера') : t('Обрезка фото профиля')}
        aspect={cropState?.target === 'banner' ? 3 : 1}
        cropShape={cropState?.target === 'banner' ? 'rect' : 'circle'}
        outputWidth={cropState?.target === 'banner' ? 600 : 192}
        outputHeight={cropState?.target === 'banner' ? 200 : 192}
        maxDataUrlLength={cropState?.target === 'banner' ? 64000 : 62000}
        onCancel={() => setCropState(null)}
        onConfirm={(dataUrl) => {
          if (cropState?.target === 'banner') {
            setBannerURL(dataUrl);
          } else {
            setPhotoURL(dataUrl);
          }
          setCropState(null);
        }}
      />

      <ImageLightbox
        src={lightbox?.src || null}
        name={lightbox?.name || ''}
        variant={lightbox?.variant}
        onClose={() => setLightbox(null)}
      />

      <ColorPickerModal
        open={Boolean(colorPicker)}
        title={colorPicker?.title}
        initialColor={colorPicker?.color || '#3B82F6'}
        onClose={() => setColorPicker(null)}
        onApply={(hex) => {
          if (!colorPicker) return;
          if (colorPicker.target === 'rgb') {
            setRgbDraft(hex);
            setNameColor(hex);
          } else if (colorPicker.target === 'gradStart') {
            setGradStart(hex);
            setNameColor(formatGradientNameColor(gradAngle, hex, gradEnd));
          } else {
            setGradEnd(hex);
            setNameColor(formatGradientNameColor(gradAngle, gradStart, hex));
          }
        }}
      />
    </div>
  );
});

/* -------------------- App & Account Settings + Theme Studio Modal -------------------- */

type SettingsTab = 'general' | 'account' | 'theme';
type ThemeStudioTab = 'presets' | 'custom';
type PresetFilter = 'all' | 'light' | 'dark';
type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const PATTERN_OPTIONS: { id: WallpaperPattern; label: string }[] = [
  { id: 'solid', label: 'Ровный' },
  { id: 'gradient', label: 'Градиент' },
  { id: 'dots', label: 'Точки' },
  { id: 'grid', label: 'Сетка' },
  { id: 'diagonal', label: 'Полосы' },
];

const RADIUS_OPTIONS: { id: BubbleRadiusStyle; label: string }[] = [
  { id: 'sharp', label: 'Острые' },
  { id: 'balanced', label: 'Обычные' },
  { id: 'round', label: 'Мягкие' },
];

const FONT_SCALE_OPTIONS: { id: ChatFontScale; label: string }[] = [
  { id: 'sm', label: 'Мелкий' },
  { id: 'md', label: 'Обычный' },
  { id: 'lg', label: 'Крупный' },
];

const QUICK_ACCENTS = [
  '#0A0A0A',
  '#2AABEE',
  '#059669',
  '#7C3AED',
  '#E11D48',
  '#EA580C',
  '#D97706',
  '#00E5FF',
];

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  email: string;
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  customTheme: CustomThemeConfig;
  savedThemes: CustomThemeConfig[];
  onChangeCustomTheme: (next: CustomThemeConfig) => void;
  onSaveCustomTheme: (theme: CustomThemeConfig) => void;
  onDeleteCustomTheme: (id: string) => void;
  onResetTheme: (mode: ThemeMode) => void;
  preferences: AppPreferences;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onClearMediaCache: () => number;
  onChangeEmail: (newEmail: string, currentPassword: string) => Promise<ActionResult>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  onSetPassword: (newPassword: string) => Promise<ActionResult>;
  onSendPasswordReset: () => Promise<ActionResult>;
}

export const SettingsModal = React.memo(function SettingsModal({
  open,
  onClose,
  email,
  hasPasswordProvider,
  hasGoogleProvider,
  customTheme,
  savedThemes,
  onChangeCustomTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onResetTheme,
  preferences,
  onUpdatePreferences,
  onClearMediaCache,
  onChangeEmail,
  onChangePassword,
  onSetPassword,
  onSendPasswordReset,
}: SettingsModalProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<SettingsTab>('general');
  const [themeTab, setThemeTab] = useState<ThemeStudioTab>('presets');
  const [presetFilter, setPresetFilter] = useState<PresetFilter>('all');
  const [saveThemeName, setSaveThemeName] = useState('');
  const [themeNotice, setThemeNotice] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passFeedback, setPassFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const [cacheNotice, setCacheNotice] = useState('');
  const [resetCooldownSec, setResetCooldownSec] = useState(0);
  const [resetSent, setResetSent] = useState(false);
  const [colorPicker, setColorPicker] = useState<{
    title: string;
    color: string;
    onApply: (hex: string) => void;
  } | null>(null);
  const colorPickerOpenRef = useRef(false);
  colorPickerOpenRef.current = Boolean(colorPicker);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const themeRafRef = useRef<number | null>(null);
  const pendingThemePatchRef = useRef<Partial<CustomThemeConfig> | null>(null);
  const customThemeRef = useRef(customTheme);
  customThemeRef.current = customTheme;

  useEffect(() => {
    if (resetCooldownSec <= 0) return;
    const t = window.setTimeout(() => setResetCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resetCooldownSec]);

  useEffect(() => {
    if (!open) return;
    setTab('general');
    setThemeTab('presets');
    setPresetFilter('all');
    setSaveThemeName('');
    setThemeNotice('');
    setNewEmail('');
    setEmailPassword('');
    setEmailFeedback(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPassFeedback(null);
    setCacheNotice('');
    setResetSent(false);
    setColorPicker(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !colorPickerOpenRef.current) onCloseRef.current();
    };
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented || colorPickerOpenRef.current) return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onAppBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onAppBack);
      if (themeRafRef.current !== null) {
        window.cancelAnimationFrame(themeRafRef.current);
        themeRafRef.current = null;
      }
      pendingThemePatchRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const providerSummary =
    hasPasswordProvider && hasGoogleProvider
      ? t('Email и Google')
      : hasGoogleProvider
        ? 'Google'
        : t('Email и пароль');

  const patchTheme = (patch: Partial<CustomThemeConfig>) => {
    const base = customThemeRef.current;
    onChangeCustomTheme({
      ...base,
      id: patch.id ?? (base.id.startsWith('draft_') ? base.id : `draft_${Date.now()}`),
      name: patch.name ?? (base.id.startsWith('draft_') ? base.name : t('Своя тема')),
      ...patch,
    });
  };

  const schedulePatchTheme = (patch: Partial<CustomThemeConfig>) => {
    pendingThemePatchRef.current = { ...(pendingThemePatchRef.current || {}), ...patch };
    if (themeRafRef.current !== null) return;
    themeRafRef.current = window.requestAnimationFrame(() => {
      themeRafRef.current = null;
      const merged = pendingThemePatchRef.current;
      pendingThemePatchRef.current = null;
      if (merged) {
        patchTheme(merged);
      }
    });
  };

  const applyBaseModePatch = (mode: ThemeMode) => {
    if (mode === 'dark') {
      patchTheme({
        baseMode: 'dark',
        sidebarBg: '#0C0C0E',
        chatBg: '#0F1115',
        textColor: '#F4F4F5',
        mutedTextColor: '#A1A1AA',
        borderColor: '#27272A',
        incomingBg: '#18181B',
        incomingText: '#F4F4F5',
      });
    } else {
      patchTheme({
        baseMode: 'light',
        sidebarBg: '#FFFFFF',
        chatBg: '#F8FAFC',
        textColor: '#0A0A0A',
        mutedTextColor: '#71717A',
        borderColor: '#E4E4E7',
        incomingBg: '#FFFFFF',
        incomingText: '#0A0A0A',
      });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);
    const trimmed = newEmail.trim();
    if (!trimmed) {
      setEmailFeedback({ type: 'err', text: t('Введите новый email') });
      return;
    }
    if (trimmed.toLowerCase() === email.toLowerCase()) {
      setEmailFeedback({ type: 'err', text: t('Этот email уже привязан к аккаунту') });
      return;
    }
    if (hasPasswordProvider && !emailPassword) {
      setEmailFeedback({ type: 'err', text: t('Введите текущий пароль для подтверждения') });
      return;
    }

    setEmailBusy(true);
    try {
      const res = await onChangeEmail(trimmed, emailPassword);
      if (res.ok) {
        setEmailFeedback({ type: 'ok', text: res.message });
        setNewEmail('');
        setEmailPassword('');
      } else {
        setEmailFeedback({ type: 'err', text: res.error });
      }
    } finally {
      setEmailBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassFeedback(null);
    if (hasPasswordProvider && !currentPassword) {
      setPassFeedback({ type: 'err', text: t('Введите текущий пароль') });
      return;
    }
    if (newPassword.length < 6) {
      setPassFeedback({ type: 'err', text: t('Новый пароль должен быть не короче 6 символов') });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassFeedback({ type: 'err', text: t('Пароли не совпадают') });
      return;
    }

    setPassBusy(true);
    try {
      const res = hasPasswordProvider
        ? await onChangePassword(currentPassword, newPassword)
        : await onSetPassword(newPassword);
      if (res.ok) {
        setPassFeedback({ type: 'ok', text: res.message });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPassFeedback({ type: 'err', text: res.error });
      }
    } finally {
      setPassBusy(false);
    }
  };

  const handleResetEmailClick = async () => {
    if (resetCooldownSec > 0 || passBusy) return;
    setPassFeedback(null);
    setPassBusy(true);
    try {
      const res = await onSendPasswordReset();
      if (res.ok) {
        setResetSent(true);
        setResetCooldownSec(60);
        setPassFeedback({
          type: 'ok',
          text:
            res.message ||
            t('Письмо для сброса пароля отправлено. Проверьте «Входящие», «Спам» и «Промоакции».'),
        });
      } else {
        setPassFeedback({ type: 'err', text: res.error });
      }
    } finally {
      setPassBusy(false);
    }
  };

  const renderSwitchRow = (params: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    checked: boolean;
    onToggle: () => void;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={params.checked}
      onClick={params.onToggle}
      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-[#1E1E24] transition-colors text-left cursor-pointer"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="mt-0.5 text-neutral-500 dark:text-neutral-400 shrink-0">{params.icon}</div>
        <div className="min-w-0">
          <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
            {params.title}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {params.subtitle}
          </div>
        </div>
      </div>
      <span
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          params.checked ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full transition-transform ${
            params.checked
              ? 'translate-x-4 bg-white dark:bg-neutral-950'
              : 'translate-x-0 bg-white dark:bg-neutral-200'
          }`}
        />
      </span>
    </button>
  );

  const renderColorField = (
    label: string,
    hint: string,
    key: keyof CustomThemeConfig,
    value: string,
  ) => (
    <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
      <div className="min-w-0">
        <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
          {label}
        </div>
        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">{hint}</div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="text"
          name={`ishak_theme_${String(key)}`}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          aria-autocomplete="none"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) {
              if (v.length === 7) {
                patchTheme({ [key]: normalizeHex(v, value) } as Partial<CustomThemeConfig>);
              } else {
                patchTheme({ [key]: v } as Partial<CustomThemeConfig>);
              }
            }
          }}
          onBlur={() => {
            patchTheme({ [key]: normalizeHex(value, '#000000') } as Partial<CustomThemeConfig>);
          }}
          maxLength={7}
          aria-label={label}
          className="w-[70px] px-2 py-1 text-[11px] font-mono-tabular uppercase rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0C0C0E] text-neutral-900 dark:text-neutral-100 focus:outline-none"
        />
        <button
          type="button"
          title={t('Выбрать цвет')}
          aria-label={t('Выбрать цвет: {label}', { label })}
          onClick={() =>
            setColorPicker({
              title: label,
              color: normalizeHex(value, '#000000'),
              onApply: (hex) =>
                schedulePatchTheme({
                  [key]: hex.toUpperCase(),
                } as Partial<CustomThemeConfig>),
            })
          }
          className="w-8 h-8 rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden cursor-pointer shrink-0 shadow-xs active:scale-95 transition-transform"
          style={{ backgroundColor: normalizeHex(value, '#000000') }}
        />
      </div>
    </div>
  );

  const previewWallpaper = buildWallpaperStyle(customTheme);
  const previewRadius = getBubbleRadiusPx(customTheme.bubbleRadius);
  const previewFontSize = getChatFontPx(customTheme.fontScale);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className={`w-full ${
          tab === 'theme' ? 'max-w-lg' : 'max-w-md'
        } rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-6 animate-modal-pop max-h-[90dvh] overflow-y-auto transition-all`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 min-w-0">
            {tab === 'theme' && (
              <button
                type="button"
                onClick={() => setTab('general')}
                aria-label={t('Назад к настройкам')}
                className="p-1.5 -ml-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-neutral-950 dark:text-neutral-50 truncate"
            >
              {tab === 'theme' ? t('Конструктор темы') : t('Настройки')}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {tab === 'theme' && (
              <button
                type="button"
                onClick={() => {
                  onResetTheme(customTheme.baseMode);
                  setThemeNotice(t('Сброшено к стандартной теме'));
                }}
                title={t('Сбросить тему')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('Сбросить')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Закрыть')}
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section Tabs (hidden inside Theme Studio) */}
        {tab !== 'theme' && (
          <div className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
            <button
              type="button"
              onClick={() => setTab('general')}
              className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                tab === 'general'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {t('Приложение')}
            </button>
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                tab === 'account'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {t('Почта и пароль')}
            </button>
          </div>
        )}

        {tab === 'theme' ? (
          <div className="space-y-4">
            {/* Live Split Mini-Messenger Preview */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5">
                <span>{t('Предпросмотр изменений (применяется сразу)')}</span>
                <span className="font-medium text-neutral-700 dark:text-neutral-300 truncate max-w-[160px]">
                  {t(customTheme.name)}
                </span>
              </div>
              <div
                className="rounded-xl border overflow-hidden grid grid-cols-[112px_minmax(0,1fr)] sm:grid-cols-[138px_minmax(0,1fr)]"
                style={{ borderColor: customTheme.borderColor }}
              >
                {/* Mini Sidebar */}
                <div
                  className="border-r flex flex-col"
                  style={{
                    backgroundColor: customTheme.sidebarBg,
                    borderColor: customTheme.borderColor,
                    color: customTheme.textColor,
                  }}
                >
                  <div
                    className="px-2.5 py-2 border-b text-[11px] font-semibold truncate"
                    style={{ borderColor: customTheme.borderColor }}
                  >
                    {t('Чаты')}
                  </div>
                  <div className="p-1.5 space-y-1 flex-1">
                    <div
                      className="px-2 py-1.5 rounded-lg flex items-center gap-1.5"
                      style={{
                        backgroundColor:
                          customTheme.baseMode === 'dark'
                            ? 'rgba(255,255,255,0.11)'
                            : 'rgba(0,0,0,0.07)',
                      }}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold"
                        style={{
                          backgroundColor: customTheme.accentColor,
                          color: getContrastText(customTheme.accentColor),
                        }}
                      >
                        {t('Алексей').charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold truncate">{t('Алексей')}</div>
                        <div
                          className="text-[9px] truncate"
                          style={{ color: customTheme.mutedTextColor }}
                        >
                          {t('Привет!')}
                        </div>
                      </div>
                    </div>
                    <div className="px-2 py-1.5 rounded-lg flex items-center gap-1.5 opacity-80">
                      <span
                        className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold"
                        style={{
                          backgroundColor: customTheme.borderColor,
                          color: customTheme.textColor,
                        }}
                      >
                        {t('Заметки').charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium truncate">{t('Заметки')}</div>
                        <div
                          className="text-[9px] truncate"
                          style={{ color: customTheme.mutedTextColor }}
                        >
                          {t('Идеи...')}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mini Chat Pane */}
                <div className="flex flex-col min-w-0">
                  <div
                    className="px-3 py-1.5 flex items-center justify-between border-b"
                    style={{
                      backgroundColor: customTheme.sidebarBg,
                      borderColor: customTheme.borderColor,
                      color: customTheme.textColor,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold truncate">{t('Алексей')}</div>
                      <div
                        className="text-[9px] truncate"
                        style={{ color: customTheme.mutedTextColor }}
                      >
                        {t('был недавно')}
                      </div>
                    </div>
                    <span
                      className="px-1.5 py-0.5 rounded-md text-[9px] font-medium shrink-0"
                      style={{
                        backgroundColor: customTheme.accentColor,
                        color: getContrastText(customTheme.accentColor),
                      }}
                    >
                      {t('Акцент')}
                    </span>
                  </div>

                  <div
                    className="p-2.5 space-y-1.5 flex-1"
                    style={{
                      backgroundColor: previewWallpaper.backgroundColor,
                      backgroundImage: previewWallpaper.backgroundImage,
                      backgroundSize: previewWallpaper.backgroundSize,
                    }}
                  >
                    <div className="flex justify-start">
                      <div
                        className="px-2.5 py-1.5 max-w-[85%] border leading-snug"
                        style={{
                          backgroundColor: customTheme.incomingBg,
                          color: customTheme.incomingText,
                          borderColor: customTheme.borderColor,
                          borderTopLeftRadius: previewRadius,
                          borderTopRightRadius: previewRadius,
                          borderBottomRightRadius: previewRadius,
                          borderBottomLeftRadius: '4px',
                          fontSize: previewFontSize,
                        }}
                      >
                        {t('Входящее сообщение')}
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <div
                        className="px-2.5 py-1.5 max-w-[85%] leading-snug"
                        style={{
                          backgroundColor: customTheme.outgoingBg,
                          color: customTheme.outgoingText,
                          borderTopLeftRadius: previewRadius,
                          borderTopRightRadius: previewRadius,
                          borderBottomLeftRadius: previewRadius,
                          borderBottomRightRadius: '4px',
                          fontSize: previewFontSize,
                        }}
                      >
                        {t('Моё сообщение!')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Studio Sub-tabs (Just 2 simple tabs) */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
              {(
                [
                  { id: 'presets', label: t('Готовые темы ({count})', { count: THEME_PRESETS.length }) },
                  { id: 'custom', label: t('Своя настройка') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setThemeTab(item.id)}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    themeTab === item.id
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {themeTab === 'presets' && (
              <div className="space-y-3">
                {/* Light / Dark filter */}
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: t('Все ({count})', { count: THEME_PRESETS.length }) },
                      {
                        id: 'light',
                        label: t('Светлые ({count})', {
                          count: THEME_PRESETS.filter((p) => p.baseMode === 'light').length,
                        }),
                      },
                      {
                        id: 'dark',
                        label: t('Тёмные ({count})', {
                          count: THEME_PRESETS.filter((p) => p.baseMode === 'dark').length,
                        }),
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPresetFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                        presetFilter === f.id
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                          : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESETS.filter(
                    (p) => presetFilter === 'all' || p.baseMode === presetFilter,
                  ).map((preset) => {
                    const active = customTheme.id === preset.id;
                    const wp = buildWallpaperStyle(preset);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChangeCustomTheme({ ...preset });
                          setThemeNotice('');
                        }}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-800/80'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-[#1E1E24]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg border border-black/15 dark:border-white/15 shrink-0 flex items-center justify-center relative overflow-hidden"
                            style={{
                              backgroundColor: wp.backgroundColor,
                              backgroundImage: wp.backgroundImage,
                              backgroundSize: wp.backgroundSize,
                            }}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/40"
                              style={{ backgroundColor: preset.outgoingBg }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100 truncate">
                              {t(preset.name)}
                            </div>
                            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                              {preset.baseMode === 'dark' ? t('Тёмная') : t('Светлая')}
                            </div>
                          </div>
                        </div>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-neutral-950 dark:text-white shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {savedThemes.length > 0 && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                    <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {t('Мои сохранённые темы')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {savedThemes.map((saved) => (
                        <div
                          key={saved.id}
                          className={`flex items-center justify-between gap-2 p-2 rounded-xl border ${
                            customTheme.id === saved.id
                              ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-800/80'
                              : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onChangeCustomTheme({ ...saved });
                              setThemeNotice('');
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span
                              className="w-5 h-5 rounded-md border border-black/15 shrink-0"
                              style={{ backgroundColor: saved.outgoingBg }}
                            />
                            <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                              {saved.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomTheme(saved.id)}
                            aria-label={t('Удалить тему')}
                            className="p-1 rounded-lg text-neutral-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {themeTab === 'custom' && (
              <div className="space-y-4">
                {/* Base Light/Dark */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
                  {(['light', 'dark'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyBaseModePatch(m)}
                      className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        customTheme.baseMode === m
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {m === 'light' ? t('Светлая основа') : t('Тёмная основа')}
                    </button>
                  ))}
                </div>

                {/* Quick Accent */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    {t('Цвет акцента')}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {QUICK_ACCENTS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          patchTheme({
                            accentColor: hex,
                            outgoingBg: hex,
                            outgoingText: getContrastText(hex),
                          })
                        }
                        aria-label={t('Акцент {hex}', { hex })}
                        className={`w-5 h-5 rounded-full border border-black/20 dark:border-white/25 transition-transform cursor-pointer ${
                          customTheme.accentColor.toUpperCase() === hex
                            ? 'scale-125 ring-2 ring-neutral-500'
                            : 'hover:scale-110'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Just 4 simple color pickers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {t('Мои сообщения')}
                      </div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        {t('Кнопки и мои пузыри')}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={t('Выбрать цвет: Мои сообщения')}
                      onClick={() =>
                        setColorPicker({
                          title: t('Мои сообщения'),
                          color: normalizeHex(customTheme.outgoingBg, '#0A0A0A'),
                          onApply: (hex) => {
                            const upper = hex.toUpperCase();
                            schedulePatchTheme({
                              accentColor: upper,
                              outgoingBg: upper,
                              outgoingText: getContrastText(upper),
                            });
                          },
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden cursor-pointer shrink-0 active:scale-95 transition-transform"
                      style={{ backgroundColor: customTheme.outgoingBg }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {t('Фон переписки')}
                      </div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        {t('Цвет за сообщениями')}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={t('Выбрать цвет: Фон переписки')}
                      onClick={() =>
                        setColorPicker({
                          title: t('Фон переписки'),
                          color: normalizeHex(customTheme.chatBg, '#FFFFFF'),
                          onApply: (hex) =>
                            schedulePatchTheme({ chatBg: hex.toUpperCase() }),
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden cursor-pointer shrink-0 active:scale-95 transition-transform"
                      style={{ backgroundColor: customTheme.chatBg }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {t('Панель и шапка')}
                      </div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        {t('Список чатов и верх')}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={t('Выбрать цвет: Панель и шапка')}
                      onClick={() =>
                        setColorPicker({
                          title: t('Панель и шапка'),
                          color: normalizeHex(customTheme.sidebarBg, '#FFFFFF'),
                          onApply: (hex) => {
                            const upper = hex.toUpperCase();
                            const text = getContrastText(upper);
                            schedulePatchTheme({
                              sidebarBg: upper,
                              textColor: text,
                              mutedTextColor: text === '#FFFFFF' ? '#A1A1AA' : '#71717A',
                            });
                          },
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-neutral-300 dark:border-neutral-600 overflow-hidden cursor-pointer shrink-0 active:scale-95 transition-transform"
                      style={{ backgroundColor: customTheme.sidebarBg }}
                    />
                  </div>

                  {renderColorField(
                    t('Узор / градиент'),
                    t('Второй цвет фона'),
                    'chatBgSecondary',
                    customTheme.chatBgSecondary,
                  )}
                </div>

                {/* Pattern */}
                <div>
                  <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                    {t('Узор фона')}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PATTERN_OPTIONS.map((opt) => {
                      const wp = buildWallpaperStyle({
                        ...customTheme,
                        wallpaperPattern: opt.id,
                      });
                      const active = customTheme.wallpaperPattern === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchTheme({ wallpaperPattern: opt.id })}
                          className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                            active
                              ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <span
                            className="w-full h-5 rounded-md border border-black/15 dark:border-white/20"
                            style={{
                              backgroundColor: wp.backgroundColor,
                              backgroundImage: wp.backgroundImage,
                              backgroundSize: wp.backgroundSize,
                            }}
                          />
                          <span className="text-[10px] font-medium">{t(opt.label)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Corners & Font size */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                      {t('Углы сообщений')}
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
                      {RADIUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchTheme({ bubbleRadius: opt.id })}
                          className={`py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                            customTheme.bubbleRadius === opt.id
                              ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {t(opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                      {t('Размер текста')}
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#1B1B1F]">
                      {FONT_SCALE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchTheme({ fontScale: opt.id })}
                          className={`py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                            customTheme.fontScale === opt.id
                              ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-neutral-50'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {t(opt.label)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Simple Save Row */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex gap-2">
                  <input
                    type="text"
                    name="ishak_theme_label"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    aria-autocomplete="none"
                    maxLength={32}
                    value={saveThemeName}
                    onChange={(e) => setSaveThemeName(e.target.value)}
                    placeholder={t('Сохранить тему как...')}
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const name =
                        saveThemeName.trim() ||
                        t('Моя тема {num}', { num: savedThemes.length + 1 });
                      const saved: CustomThemeConfig = {
                        ...customTheme,
                        id: `custom_${Date.now()}`,
                        name,
                      };
                      onSaveCustomTheme(saved);
                      onChangeCustomTheme(saved);
                      setSaveThemeName('');
                      setThemeNotice(t('Тема «{name}» сохранена', { name }));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{t('Сохранить')}</span>
                  </button>
                </div>
              </div>
            )}

            {themeNotice && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">{themeNotice}</p>
            )}
          </div>
        ) : tab === 'general' ? (
          <div className="space-y-2.5">
            <LanguageSwitcher variant="settings" />
            {/* Theme Studio Entry (NO toggle slider) */}
            <button
              type="button"
              onClick={() => setTab('theme')}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-[#1E1E24] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="text-neutral-500 dark:text-neutral-400 shrink-0">
                  <Palette className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                    {t('Тема и оформление')}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                    {t('{name} · настроить цвета и фон', { name: t(customTheme.name) })}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center -space-x-1">
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: customTheme.chatBg }}
                  />
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: customTheme.outgoingBg }}
                  />
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: customTheme.accentColor }}
                  />
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>

            {renderSwitchRow({
              icon: <Keyboard className="w-4 h-4" />,
              title: t('Отправка по Enter'),
              subtitle: preferences.enterToSend
                ? t('Enter — отправить, Shift+Enter — перенос')
                : t('Enter — перенос, Ctrl+Enter — отправить'),
              checked: preferences.enterToSend,
              onToggle: () => onUpdatePreferences({ enterToSend: !preferences.enterToSend }),
            })}

            {renderSwitchRow({
              icon: <Bell className="w-4 h-4" />,
              title: t('Звук входящих звонков'),
              subtitle: t('Рингтон при входящем аудио- и видеовызове'),
              checked: preferences.soundEnabled,
              onToggle: () => onUpdatePreferences({ soundEnabled: !preferences.soundEnabled }),
            })}

            {renderSwitchRow({
              icon: <Eye className="w-4 h-4" />,
              title: t('Показывать статус «в сети»'),
              subtitle: t('Видимость вашей активности для собеседников'),
              checked: preferences.sharePresence,
              onToggle: () => onUpdatePreferences({ sharePresence: !preferences.sharePresence }),
            })}

            <div className="pt-2 space-y-2.5">
              <PWAInstallButton variant="settings-row" />
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B]">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                    {t('Кэш медиафайлов')}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {cacheNotice || t('Временные копии фото и аудио в памяти')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cleared = onClearMediaCache();
                    setCacheNotice(
                      cleared > 0
                        ? t('Освобождено объектов: {count}', { count: cleared })
                        : t('Кэш уже пуст'),
                    );
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 shrink-0 cursor-pointer"
                >
                  {t('Очистить')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Current account info */}
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#17171B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  {t('Текущая почта')}
                </div>
                <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                  {email || t('Не указана')}
                </div>
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
                {providerSummary}
              </span>
            </div>

            {/* Change Email */}
            <form
              onSubmit={(e) => void handleEmailSubmit(e)}
              className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-neutral-800"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                <Mail className="w-3.5 h-3.5 text-neutral-500" />
                <span>{t('Изменить почту')}</span>
              </div>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder={t('Новый email')}
                required
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
              {hasPasswordProvider ? (
                <input
                  type="password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  placeholder={t('Текущий пароль')}
                  required
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
              ) : (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {t('Для смены почты потребуется подтвердить вход через Google')}
                </p>
              )}

              {emailFeedback && (
                <p
                  className={`text-xs ${
                    emailFeedback.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {emailFeedback.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={emailBusy}
                  className="px-3.5 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {emailBusy ? t('Отправка...') : t('Обновить почту')}
                </button>
              </div>
            </form>

            {/* Change or Set Password */}
            <form
              onSubmit={(e) => void handlePasswordSubmit(e)}
              className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-neutral-800"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  <KeyRound className="w-3.5 h-3.5 text-neutral-500" />
                  <span>{hasPasswordProvider ? t('Изменить пароль') : t('Установить пароль')}</span>
                </div>
                {hasPasswordProvider && (
                  <button
                    type="button"
                    disabled={passBusy || resetCooldownSec > 0}
                    onClick={() => void handleResetEmailClick()}
                    className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                  >
                    {resetCooldownSec > 0
                      ? t('Повторить через {sec} сек', { sec: resetCooldownSec })
                      : t('Сбросить по почте')}
                  </button>
                )}
              </div>

              {resetSent && (
                <div className="p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] text-[11px] text-neutral-600 dark:text-neutral-300 space-y-1 animate-fade-in">
                  <div className="font-medium text-neutral-900 dark:text-neutral-100">
                    {t('Как сбросить пароль:')}
                  </div>
                  <ol className="list-decimal list-inside space-y-0.5">
                    <li>
                      {t('Откройте почту')}{' '}
                      {email ? <span className="font-mono">{email}</span> : t('из аккаунта')}.
                    </li>
                    <li>{t('Если письма нет во «Входящих», проверьте «Спам» и «Промоакции».')}</li>
                    <li>{t('Нажмите на ссылку в письме и придумайте новый пароль.')}</li>
                  </ol>
                </div>
              )}

              {!hasPasswordProvider && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {t('Вы вошли через Google. Можно задать пароль, чтобы также входить по email.')}
                </p>
              )}

              {hasPasswordProvider && (
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t('Текущий пароль')}
                  required
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
              )}

              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('Новый пароль (минимум 6 символов)')}
                minLength={6}
                required
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />

              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t('Повторите новый пароль')}
                minLength={6}
                required
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />

              {passFeedback && (
                <p
                  className={`text-xs ${
                    passFeedback.type === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {passFeedback.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={passBusy}
                  className="px-3.5 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {passBusy
                    ? t('Сохранение...')
                    : hasPasswordProvider
                      ? t('Сохранить пароль')
                      : t('Установить пароль')}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      <ColorPickerModal
        open={Boolean(colorPicker)}
        title={colorPicker?.title}
        initialColor={colorPicker?.color || '#0A0A0A'}
        onClose={() => setColorPicker(null)}
        onApply={(hex) => {
          colorPicker?.onApply(hex);
        }}
      />
    </div>
  );
});

/* -------------------- Chat Info & Management Modal -------------------- */

type PeerMediaTab = 'images' | 'files' | 'voices' | 'links' | 'groups';

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<]+[^\s<.,:;"')\]!?]/g;

interface ChatInfoModalProps {
  open: boolean;
  onClose: () => void;
  chat: Chat | null;
  chats?: Chat[];
  messages?: Message[];
  currentUser: PublicUser;
  userDirectory: Record<string, PublicUser>;
  onLookupHandle: (handle: string) => Promise<HandleLookup | null>;
  onRenameChat: (
    chatId: string,
    name: string,
    description: string,
    avatarUrl?: string,
  ) => Promise<void>;
  onAddMember: (chatId: string, currentMemberIds: string[], newUid: string) => Promise<boolean>;
  onLeaveOrDelete: (chat: Chat) => Promise<void>;
  onStartCall?: (kind: CallKind, peer: PublicUser) => void;
  callBusy?: boolean;
  onSelectChat?: (chatId: string) => void;
  onOpenGroupSettings?: () => void;
  onReportTarget?: (targetType: ReportTargetType, targetId: string, targetName: string) => void;
}

export const ChatInfoModal = React.memo(function ChatInfoModal({
  open,
  onClose,
  chat,
  chats = [],
  messages = [],
  currentUser,
  userDirectory,
  onLookupHandle,
  onRenameChat,
  onAddMember,
  onLeaveOrDelete,
  onStartCall,
  callBusy = false,
  onSelectChat,
  onOpenGroupSettings,
  onReportTarget,
}: ChatInfoModalProps) {
  const { t, tp } = useI18n();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [addHandle, setAddHandle] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [freshPeer, setFreshPeer] = useState<PublicUser | null>(null);
  const [lightbox, setLightbox] = useState<{ items: LightboxItem[]; initialIndex: number } | null>(
    null,
  );
  const [openingMediaId, setOpeningMediaId] = useState<string | null>(null);
  const [activeMediaTab, setActiveMediaTab] = useState<PeerMediaTab | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rawAvatarFile, setRawAvatarFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const groupPhotoRef = useRef<HTMLInputElement | null>(null);
  const lightboxOpenRef = useRef(false);
  lightboxOpenRef.current = Boolean(lightbox);
  const cropOpenRef = useRef(false);
  cropOpenRef.current = Boolean(cropFile);
  const mediaTabRef = useRef<PeerMediaTab | null>(null);
  mediaTabRef.current = activeMediaTab;
  const chatRef = useRef(chat);
  chatRef.current = chat;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const activeChatId = chat?.id || '';

  const directPeerId =
    chat?.type === 'direct'
      ? chat.memberIds.find((id) => id !== currentUser.uid) || currentUser.uid
      : '';

  useEffect(() => {
    const currentChat = chatRef.current;
    if (!open || !currentChat) return;
    setName(currentChat.name);
    setDescription(currentChat.description);
    setAvatarUrl(currentChat.avatarUrl || '');
    setRawAvatarFile(null);
    setCropFile(null);
    setAddHandle('');
    setStatusMsg('');
    setConfirmDelete(false);
    setCopiedHandle(false);
    setLightbox(null);
    setActiveMediaTab(null);
    setNowMs(Date.now());
    const ticker = window.setInterval(() => setNowMs(Date.now()), 30_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || lightboxOpenRef.current || cropOpenRef.current) return;
      if (mediaTabRef.current) {
        setActiveMediaTab(null);
      } else {
        onCloseRef.current();
      }
    };
    const onAppBack = (e: Event) => {
      if (e.defaultPrevented || lightboxOpenRef.current || cropOpenRef.current) return;
      e.preventDefault();
      if (mediaTabRef.current) {
        setActiveMediaTab(null);
      } else {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('ishak:back', onAppBack);
    return () => {
      window.clearInterval(ticker);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ishak:back', onAppBack);
    };
  }, [open, activeChatId]);

  useEffect(() => {
    if (!open || chat?.type !== 'direct' || !directPeerId) {
      setFreshPeer(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'publicUsers', directPeerId),
      (snap) => {
        if (snap.exists()) {
          setFreshPeer(maskDeletedUser(snap.data() as PublicUser));
        }
      },
      () => {
        // Fallback cleanly to userDirectory
      },
    );
    return unsub;
  }, [open, chat?.type, directPeerId]);

  const chatMedia = useMemo(() => {
    const images: Message[] = [];
    const files: Message[] = [];
    const voices: Message[] = [];
    const links: { id: string; url: string; msg: Message }[] = [];

    for (const msg of messages) {
      if (msg.attachmentType === 'image') images.push(msg);
      else if (msg.attachmentType === 'file') files.push(msg);
      else if (msg.attachmentType === 'voice') voices.push(msg);

      if (msg.text) {
        const matches = msg.text.match(URL_EXTRACT_REGEX);
        if (matches) {
          matches.forEach((rawUrl, idx) => {
            const safeUrl = sanitizeExternalHttpUrl(rawUrl);
            if (safeUrl) {
              links.push({ id: `${msg.id}_${idx}`, url: safeUrl, msg });
            }
          });
        }
      }
    }

    return {
      totalMessages: messages.length,
      images: images.reverse(),
      files: files.reverse(),
      voices: voices.reverse(),
      links: links.reverse(),
    };
  }, [messages]);

  const sharedGroups = useMemo(() => {
    if (!directPeerId || chat?.type !== 'direct') return [];
    return chats.filter((c) => c.type === 'group' && c.memberIds.includes(directPeerId));
  }, [chats, directPeerId, chat?.type]);

  if (!open || !chat) return null;

  const isCreator = chat.createdBy === currentUser.uid;
  const canEditMeta = isCreator && chat.type === 'notes';
  const canAddMembers = isCreator && chat.type === 'group';
  const rawPeerUser =
    chat.type === 'direct' ? freshPeer || (directPeerId ? userDirectory[directPeerId] : null) : null;
  const peerUser = rawPeerUser ? maskDeletedUser(rawPeerUser) : null;
  const isPeerDeleted = Boolean(peerUser?.isDeleted);
  const peerPresence = chat.type === 'direct' ? formatUserPresence(peerUser, nowMs) : null;

  const handleGroupAvatarUpload = (file: File) => {
    setStatusMsg('');
    if (!file.type.startsWith('image/')) {
      setStatusMsg(t('Выберите файл изображения'));
      return;
    }
    setRawAvatarFile(file);
    setCropFile(file);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setStatusMsg('');
    setBusy(true);
    try {
      await onRenameChat(chat.id, name, description, avatarUrl);
      setStatusMsg(t('Сохранено'));
    } catch {
      setStatusMsg(t('Не удалось сохранить изменения'));
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    const clean = cleanHandleForQuery(addHandle);
    if (!isReadableHandleFormat(clean)) {
      setStatusMsg(t('Введите корректный @user'));
      return;
    }
    setBusy(true);
    try {
      const found = await onLookupHandle(clean);
      if (!found) {
        setStatusMsg(t('Пользователь @{handle} не найден', { handle: clean }));
        return;
      }
      const added = await onAddMember(chat.id, chat.memberIds, found.uid);
      if (!added) {
        setStatusMsg(t('Уже в группе или достигнут лимит (20)'));
      } else {
        setAddHandle('');
        setStatusMsg(t('Добавлен @{handle}', { handle: found.handle }));
      }
    } catch {
      setStatusMsg(t('Не удалось добавить участника'));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPeerHandle = async () => {
    if (!peerUser?.handle) return;
    try {
      await navigator.clipboard.writeText(`@${peerUser.handle}`);
      setCopiedHandle(true);
      window.setTimeout(() => setCopiedHandle(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleOpenSharedImage = async (msg: Message) => {
    if (openingMediaId) return;
    setOpeningMediaId(msg.id);
    const safeThumb = sanitizeRenderImageSrc(msg.attachmentThumb);
    const safeName = sanitizeFileName(msg.attachmentName, t('Фото'));
    const targetIdx = chatMedia.images.findIndex((m) => m.id === msg.id);
    const items: LightboxItem[] = chatMedia.images.map((m) => ({
      id: m.id,
      src: sanitizeRenderImageSrc(m.attachmentThumb) || '',
      fallbackSrc: sanitizeRenderImageSrc(m.attachmentThumb) || '',
      name: sanitizeFileName(m.attachmentName, t('Фото')),
      variant: 'image',
      loadSrc: m.attachmentId
        ? () =>
            loadMediaObjectUrl(
              chat.id,
              m.attachmentId,
              m.attachmentMime || 'image/webp',
              'image',
            )
        : undefined,
    }));
    if (items.length > 0) {
      setLightbox({ items, initialIndex: Math.max(0, targetIdx) });
    }
    setOpeningMediaId(null);
  };

  const handleDownloadSharedFile = async (msg: Message) => {
    if (openingMediaId) return;
    setOpeningMediaId(msg.id);
    setStatusMsg('');
    try {
      const url = await loadMediaObjectUrl(
        chat.id,
        msg.attachmentId,
        msg.attachmentMime || 'application/octet-stream',
        'file',
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = sanitizeFileName(msg.attachmentName, 'file');
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setStatusMsg(t('Не удалось скачать файл'));
    } finally {
      setOpeningMediaId(null);
    }
  };

  const mediaTabTitle =
    activeMediaTab === 'images'
      ? t('Фотографии')
      : activeMediaTab === 'files'
        ? t('Файлы')
        : activeMediaTab === 'voices'
          ? t('Голосовые сообщения')
          : activeMediaTab === 'links'
            ? t('Ссылки')
            : activeMediaTab === 'groups'
              ? t('Общие группы')
              : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !lightbox) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-info-title"
        className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-6 animate-modal-pop max-h-[88dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 min-w-0">
            {chat.type === 'direct' && activeMediaTab && (
              <button
                type="button"
                onClick={() => setActiveMediaTab(null)}
                aria-label={t('Назад')}
                className="p-1.5 -ml-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 id="chat-info-title" className="text-base font-semibold text-neutral-950 dark:text-neutral-50 truncate">
              {chat.type === 'notes'
                ? t('Заметки')
                : chat.type === 'direct'
                  ? activeMediaTab
                    ? mediaTabTitle
                    : t('О собеседнике')
                  : t('О группе')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={groupPhotoRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleGroupAvatarUpload(f);
          }}
        />

        {canEditMeta ? (
          <form onSubmit={(e) => void handleSaveMeta(e)} className="space-y-3 mb-5">
            {chat.type === 'group' && (
              <div className="flex items-center gap-3 pb-2">
                <div className="relative">
                  {sanitizeRenderImageSrc(avatarUrl) ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          items: [
                            {
                              id: 'group-avatar',
                              src: sanitizeRenderImageSrc(avatarUrl),
                              name: name || chat.name || t('Фото группы'),
                              variant: 'avatar',
                            },
                          ],
                          initialIndex: 0,
                        })
                      }
                      aria-label={t('Открыть фото группы')}
                      className="block rounded-full active:scale-95 transition-transform cursor-pointer touch-manipulation"
                    >
                      <UserAvatar
                        name={name || chat.name}
                        src={avatarUrl}
                        color="#27272A"
                        kind="group"
                        size="lg"
                      />
                    </button>
                  ) : (
                    <UserAvatar
                      name={name || chat.name}
                      src={avatarUrl}
                      color="#27272A"
                      kind="group"
                      size="lg"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => groupPhotoRef.current?.click()}
                    aria-label={t('Изменить фото группы')}
                    className="absolute -bottom-1 -right-1 z-10 w-7 h-7 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border border-white dark:border-neutral-900 flex items-center justify-center active:scale-95 transition-transform cursor-pointer touch-manipulation"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-col items-start gap-1">
                  {rawAvatarFile && avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setCropFile(rawAvatarFile)}
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                    >
                      <Crop className="w-3 h-3" />
                      <span>{t('Изменить кадр')}</span>
                    </button>
                  )}
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        setRawAvatarFile(null);
                      }}
                      className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 underline cursor-pointer"
                    >
                      {t('Удалить фото')}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                {t('Название')}
              </label>
              <input
                type="text"
                name="ishak_chat_title"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                maxLength={MAX_CHAT_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                {t('Описание')}
              </label>
              <input
                type="text"
                name="ishak_chat_about"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                maxLength={MAX_CHAT_DESC_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
            >
              {t('Сохранить')}
            </button>
          </form>
        ) : chat.type === 'direct' ? (
          activeMediaTab ? (
            /* Drill-down Shared Media/Files/Voices/Links/Groups View */
            <div className="mb-5 min-h-[180px]">
              {activeMediaTab === 'images' && (
                chatMedia.images.length === 0 ? (
                  <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    {t('Фотографий пока нет')}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {chatMedia.images.map((imgMsg) => (
                      <button
                        key={imgMsg.id}
                        type="button"
                        onClick={() => void handleOpenSharedImage(imgMsg)}
                        aria-label={imgMsg.attachmentName || t('Открыть фото')}
                        className="relative aspect-square rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:opacity-85 transition-opacity cursor-pointer"
                      >
                        {sanitizeRenderImageSrc(imgMsg.attachmentThumb) ? (
                          <img
                            src={sanitizeRenderImageSrc(imgMsg.attachmentThumb)}
                            alt={imgMsg.attachmentName || t('Фото')}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] text-neutral-500">{t('Фото')}</span>
                        )}
                        {openingMediaId === imgMsg.id && (
                          <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white">
                            <Loader2 className="w-4 h-4 animate-spin" />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )
              )}

              {activeMediaTab === 'files' && (
                chatMedia.files.length === 0 ? (
                  <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    {t('Файлов пока нет')}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {chatMedia.files.map((fileMsg) => (
                      <button
                        key={fileMsg.id}
                        type="button"
                        onClick={() => void handleDownloadSharedFile(fileMsg)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                          {openingMediaId === fileMsg.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            {fileMsg.attachmentName || t('Файл')}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                            {formatFileSize(fileMsg.attachmentSize)} · {formatChatListTime(fileMsg.createdAt)}
                          </div>
                        </div>
                        <Download className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )
              )}

              {activeMediaTab === 'voices' && (
                chatMedia.voices.length === 0 ? (
                  <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    {t('Голосовых сообщений пока нет')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {chatMedia.voices.map((voiceMsg) => (
                      <div
                        key={voiceMsg.id}
                        className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <span className="font-medium truncate">
                            {voiceMsg.senderId === currentUser.uid ? t('Вы') : voiceMsg.senderName}
                          </span>
                          <span className="font-mono-tabular shrink-0">
                            {formatChatListTime(voiceMsg.createdAt)} {formatMessageTime(voiceMsg.createdAt)}
                          </span>
                        </div>
                        <VoiceMessagePlayer
                          chatId={chat.id}
                          message={voiceMsg}
                          isOutgoing={false}
                        />
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeMediaTab === 'links' && (
                chatMedia.links.length === 0 ? (
                  <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    {t('Ссылок пока нет')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {chatMedia.links.map((item) => (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block p-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors"
                      >
                        <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 underline underline-offset-2 break-all">
                          {item.url}
                        </div>
                        <div className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {item.msg.senderId === currentUser.uid ? t('Вы') : item.msg.senderName} ·{' '}
                          {formatChatListTime(item.msg.createdAt)}
                        </div>
                      </a>
                    ))}
                  </div>
                )
              )}

              {activeMediaTab === 'groups' && (
                sharedGroups.length === 0 ? (
                  <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    {t('Общих групп пока нет')}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {sharedGroups.map((grp) => (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => {
                          onSelectChat?.(grp.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                      >
                        <UserAvatar
                          name={grp.name}
                          src={grp.avatarUrl}
                          color="#27272A"
                          kind="group"
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            {grp.name}
                          </div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">
                            {tp('member', grp.memberIds.length)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          ) : (
            <div className="space-y-5 mb-5">
              {/* Banner & Centered Identity Header */}
              <div className="flex flex-col items-center text-center">
                <UserBanner
                  bannerURL={isPeerDeleted ? '' : peerUser?.bannerURL}
                  fallbackColor={isPeerDeleted ? '#71717A' : peerUser?.avatarColor || '#27272A'}
                  onClick={
                    !isPeerDeleted && peerUser && sanitizeRenderImageSrc(peerUser.bannerURL)
                      ? () =>
                          setLightbox({
                            items: [
                              {
                                id: 'peer-banner',
                                src: sanitizeRenderImageSrc(peerUser.bannerURL),
                                name: t('{name} — баннер', { name: peerUser.displayName || t('Профиль') }),
                                variant: 'banner',
                              },
                            ],
                            initialIndex: 0,
                          })
                      : undefined
                  }
                  previewLabel={t('Открыть баннер профиля')}
                  className="h-24 w-full rounded-xl border border-neutral-200 dark:border-neutral-800"
                />

                <div className="-mt-10 relative z-10 rounded-full ring-4 ring-white dark:ring-[#121215]">
                  {!isPeerDeleted && peerUser && sanitizeRenderImageSrc(peerUser.photoURL) ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          items: [
                            {
                              id: 'peer-avatar',
                              src: sanitizeRenderImageSrc(peerUser.photoURL),
                              name: peerUser.displayName || t('Фото профиля'),
                              variant: 'avatar',
                            },
                          ],
                          initialIndex: 0,
                        })
                      }
                      aria-label={t('Открыть фото профиля')}
                      className="block rounded-full transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 dark:focus-visible:ring-white"
                    >
                      <UserAvatar
                        name={peerUser.displayName || t('Собеседник')}
                        src={peerUser.photoURL}
                        color={peerUser.avatarColor || '#27272A'}
                        kind="user"
                        size="2xl"
                      />
                    </button>
                  ) : (
                    <UserAvatar
                      name={isPeerDeleted ? t('Удаленный аккаунт') : peerUser?.displayName || t('Собеседник')}
                      color={peerUser?.avatarColor || '#27272A'}
                      kind="user"
                      deleted={isPeerDeleted}
                      size="2xl"
                    />
                  )}
                </div>

                <h3 className="mt-2.5 text-lg font-semibold text-neutral-950 dark:text-neutral-50 break-words max-w-full flex items-center justify-center">
                  <UserNameWithBadge
                    name={isPeerDeleted ? t('Удаленный аккаунт') : peerUser?.displayName || t('Собеседник')}
                    nameColor={isPeerDeleted ? undefined : peerUser?.nameColor}
                    nameFont={isPeerDeleted ? undefined : peerUser?.nameFont}
                    badgeEmoji={isPeerDeleted ? undefined : peerUser?.badgeEmoji}
                    isVerified={isPeerDeleted ? false : peerUser?.isVerified}
                    staffRole={isPeerDeleted ? undefined : peerUser?.staffRole}
                    badgeSize={20}
                    badgeInteractive={!isPeerDeleted}
                  />
                </h3>

                {peerPresence?.label && (
                  <p
                    className={`mt-0.5 text-xs ${
                      peerPresence.restricted
                        ? 'font-medium text-red-500 dark:text-red-400'
                        : peerPresence.online
                          ? 'font-medium text-emerald-600 dark:text-emerald-400'
                          : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {peerPresence.label}
                  </p>
                )}

                {!isPeerDeleted && peerUser?.statusText && (
                  <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300 max-w-full break-words">
                    {renderTextWithAppleEmojis(peerUser.statusText, 14)}
                  </p>
                )}
              </div>

              {/* Call Action Strip (Audio + Video) */}
              {peerUser && !peerUser.isBanned && !peerUser.isDeleted && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!onStartCall || callBusy}
                    onClick={() => {
                      onStartCall?.('audio', peerUser);
                      onClose();
                    }}
                    className="py-2.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-950 dark:text-neutral-100 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="whitespace-nowrap">{t('Звонок')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!onStartCall || callBusy}
                    onClick={() => {
                      onStartCall?.('video', peerUser);
                      onClose();
                    }}
                    className="py-2.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-950 dark:text-neutral-100 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Video className="w-4 h-4" />
                    <span className="whitespace-nowrap">{t('Видео')}</span>
                  </button>
                </div>
              )}

              {/* Bio, Status & @user moved down together */}
              {!isPeerDeleted && (
                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3 text-sm">
                  <div>
                    <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-0.5">
                      {t('О себе')}
                    </div>
                    {peerUser?.bio ? (
                      <p className="text-sm text-neutral-900 dark:text-neutral-100 whitespace-pre-wrap break-words leading-relaxed">
                        {peerUser.bio}
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-400 dark:text-neutral-500">{t('Не указано')}</p>
                    )}
                  </div>

                  {peerUser?.handle && (
                    <div>
                      <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-0.5">
                        {t('Имя пользователя')}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPeerHandle()}
                        className="inline-flex items-center gap-1.5 text-sm font-mono-tabular text-neutral-900 dark:text-neutral-100 hover:opacity-75 transition-opacity cursor-pointer"
                      >
                        <span>@{peerUser.handle}</span>
                        {copiedHandle ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-neutral-400" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Telegram-style Clickable Media / Files / Voices / Links / Groups List */}
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-0.5">
                <button
                  type="button"
                  onClick={() => setActiveMediaTab('images')}
                  className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                  <span
                    className={`text-sm ${
                      chatMedia.images.length > 0
                        ? 'text-neutral-900 dark:text-neutral-100'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {t('{count} фото', { count: chatMedia.images.length })}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMediaTab('files')}
                  className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                >
                  <FileText className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                  <span
                    className={`text-sm ${
                      chatMedia.files.length > 0
                        ? 'text-neutral-900 dark:text-neutral-100'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {tp('file', chatMedia.files.length)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMediaTab('voices')}
                  className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                >
                  <Mic className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                  <span
                    className={`text-sm ${
                      chatMedia.voices.length > 0
                        ? 'text-neutral-900 dark:text-neutral-100'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {t('{count} голосовых', { count: chatMedia.voices.length })}
                  </span>
                </button>

                {chatMedia.links.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveMediaTab('links')}
                    className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                  >
                    <Link2 className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                    <span className="text-sm text-neutral-900 dark:text-neutral-100">
                      {t('{count} ссылок', { count: chatMedia.links.length })}
                    </span>
                  </button>
                )}

                {sharedGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveMediaTab('groups')}
                    className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer"
                  >
                    <Users className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                    <span className="text-sm text-neutral-900 dark:text-neutral-100">
                      {t('{count} общих групп', { count: sharedGroups.length })}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )
        ) : (
          <div className="mb-5 flex items-center gap-3.5">
            {chat.type === 'group' && sanitizeRenderImageSrc(chat.avatarUrl) ? (
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    items: [
                      {
                        id: 'group-avatar-view',
                        src: sanitizeRenderImageSrc(chat.avatarUrl),
                        name: chat.name || t('Фото группы'),
                        variant: 'avatar',
                      },
                    ],
                    initialIndex: 0,
                  })
                }
                aria-label={t('Открыть фото группы')}
                className="block rounded-full active:scale-95 transition-transform cursor-pointer touch-manipulation shrink-0"
              >
                <UserAvatar
                  name={chat.name}
                  src={chat.avatarUrl}
                  color="#27272A"
                  kind="group"
                  size="lg"
                />
              </button>
            ) : (
              <UserAvatar
                name={chat.name}
                src={chat.avatarUrl}
                color="#27272A"
                kind={chat.type === 'group' ? 'group' : 'notes'}
                size="lg"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                <UserNameWithBadge
                  name={chat.name}
                  isVerified={chat.type === 'group' ? chat.verified : undefined}
                  badgeSize={17}
                />
              </div>
              {chat.type === 'group' && chat.handle && (
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular mt-0.5 truncate">
                  @{chat.handle}
                </div>
              )}
              {chat.description && (
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  {chat.description}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Group Settings button */}
        {chat.type === 'group' && onOpenGroupSettings && (
          <div className="mb-5">
            <button
              type="button"
              onClick={onOpenGroupSettings}
              className="w-full py-2.5 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#17171B] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-950 dark:text-neutral-100 flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>{t('Настройки группы')}</span>
            </button>
          </div>
        )}

        {/* Members — ONLY for group chats */}
        {chat.type === 'group' && (
          <div className="mb-5 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2.5">
              {t('Участники ({count})', { count: chat.memberIds.length })}
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {chat.memberIds.map((uid) => {
                const rawUser = uid === currentUser.uid ? currentUser : userDirectory[uid];
                const user = rawUser ? maskDeletedUser(rawUser) : undefined;
                const displayNameLabel = user?.isDeleted
                  ? t('Удаленный аккаунт')
                  : user?.displayName || t('Пользователь');
                return (
                  <div key={uid} className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar
                        name={displayNameLabel}
                        src={user?.photoURL}
                        color={user?.avatarColor || '#3F3F46'}
                        deleted={Boolean(user?.isDeleted)}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                          <UserNameWithBadge
                            name={displayNameLabel}
                            nameColor={user?.nameColor}
                            nameFont={user?.nameFont}
                            badgeEmoji={user?.badgeEmoji}
                            isVerified={user?.isVerified}
                            staffRole={user?.staffRole}
                            badgeSize={17}
                            suffix={
                              uid === currentUser.uid ? (
                                <span className="text-neutral-400 shrink-0">({t('Вы')})</span>
                              ) : undefined
                            }
                          />
                        </div>
                        {user?.isDeleted ? (
                          <div className="text-[11px] text-neutral-500 truncate">
                            {t('аккаунт удалён')}
                          </div>
                        ) : user?.handle ? (
                          <div className="text-xs text-neutral-500 font-mono-tabular truncate">
                            @{user.handle}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {uid === chat.createdBy && (
                      <span className="text-[11px] text-neutral-500 shrink-0">{t('Создатель')}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Invite to Group */}
        {canAddMembers && (
          <form
            onSubmit={(e) => void handleInvite(e)}
            className="mb-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2"
          >
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              {t('Пригласить по @user')}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                name="ishak_invite_handle"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                aria-autocomplete="none"
                value={addHandle}
                onChange={(e) => setAddHandle(e.target.value)}
                placeholder="@user"
                className="flex-1 px-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t('Добавить')}</span>
              </button>
            </div>
          </form>
        )}

        {statusMsg && (
          <p className="text-xs text-neutral-700 dark:text-neutral-300 mb-3">{statusMsg}</p>
        )}

        {chat.type !== 'notes' && (
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-red-600 dark:text-red-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {chat.type === 'direct'
                    ? t('Удалить чат')
                    : isCreator
                      ? t('Удалить группу')
                      : t('Покинуть группу')}
                </span>
              </button>

              {onReportTarget &&
                ((chat.type === 'direct' && peerUser && peerUser.uid !== currentUser.uid) ||
                  chat.type === 'group') && (
                  <button
                    type="button"
                    onClick={() => {
                      if (chat.type === 'direct' && peerUser) {
                        onReportTarget('user', peerUser.uid, peerUser.displayName || peerUser.handle);
                      } else if (chat.type === 'group') {
                        onReportTarget('group', chat.id, chat.name);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{t('Пожаловаться')}</span>
                  </button>
                )}
            </div>

            {chat.type === 'direct' && (
              <span className="text-[11px] text-neutral-400/70 dark:text-neutral-600 font-mono-tabular select-none">
                {tp('message', chatMedia.totalMessages)}
              </span>
            )}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={confirmDelete}
        title={
          chat.type === 'group'
            ? isCreator
              ? t('Удалить группу?')
              : t('Покинуть группу?')
            : t('Удалить чат?')
        }
        description={
          chat.type === 'group' && !isCreator
            ? t('Вы выйдете из группы «{name}».', { name: chat.name })
            : t('Чат «{name}» и его история будут удалены.', {
                name: chat.type === 'direct' ? peerUser?.displayName || chat.name : chat.name,
              })
        }
        confirmLabel={chat.type === 'group' && !isCreator ? t('Покинуть') : t('Удалить')}
        busy={busy}
        error={statusMsg}
        onCancel={() => {
          if (!busy) setConfirmDelete(false);
        }}
        onConfirm={async () => {
          setBusy(true);
          setStatusMsg('');
          try {
            await onLeaveOrDelete(chat);
            setConfirmDelete(false);
            onClose();
          } catch {
            setStatusMsg(t('Не удалось выполнить действие'));
          } finally {
            setBusy(false);
          }
        }}
      />

      <ImageLightbox
        items={lightbox?.items}
        initialIndex={lightbox?.initialIndex || 0}
        onClose={() => setLightbox(null)}
      />

      <ImageCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        title={t('Обрезка аватара группы')}
        aspect={1}
        cropShape="circle"
        outputWidth={192}
        outputHeight={192}
        maxDataUrlLength={62000}
        onCancel={() => setCropFile(null)}
        onConfirm={(dataUrl) => {
          setAvatarUrl(dataUrl);
          setCropFile(null);
        }}
      />
    </div>
  );
});

/* -------------------- Create Poll Modal -------------------- */

interface CreatePollModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePoll: (question: string, options: string[], multiple: boolean) => Promise<void>;
}

interface DraftPollOption {
  id: string;
  text: string;
}

function createDraftPollOptions(): DraftPollOption[] {
  return [
    { id: `dopt_${Date.now()}_1`, text: '' },
    { id: `dopt_${Date.now()}_2`, text: '' },
  ];
}

export const CreatePollModal = React.memo(function CreatePollModal({
  open,
  onClose,
  onCreatePoll,
}: CreatePollModalProps) {
  const { t } = useI18n();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<DraftPollOption[]>(createDraftPollOptions);
  const [multiple, setMultiple] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setQuestion('');
    setOptions(createDraftPollOptions());
    setMultiple(false);
    setSubmitting(false);
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const q = question.trim();
    const cleaned = options.map((o) => o.text.trim()).filter(Boolean);
    if (!q) {
      setError(t('Введите вопрос опроса'));
      return;
    }
    if (cleaned.length < 2) {
      setError(t('Добавьте минимум 2 варианта ответа'));
      return;
    }
    const lowerSet = new Set(cleaned.map((c) => c.toLowerCase()));
    if (lowerSet.size !== cleaned.length) {
      setError(t('Варианты ответа не должны повторяться'));
      return;
    }
    setSubmitting(true);
    try {
      await onCreatePoll(q, cleaned, multiple);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось создать опрос'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-poll-title"
        className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-6 animate-modal-pop max-h-[88dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
            <h2
              id="create-poll-title"
              className="text-base font-semibold text-neutral-950 dark:text-neutral-50"
            >
              {t('Создать опрос')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
              {t('Вопрос')}
            </label>
            <input
              type="text"
              name="ishak_poll_prompt"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              aria-autocomplete="none"
              value={question}
              maxLength={200}
              autoFocus
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('Например: Во сколько созваниваемся?')}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
              {t('Варианты ответа ({count}/6)', { count: options.length })}
            </label>
            {options.map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-2">
                <input
                  type="text"
                  name={`ishak_poll_opt_${idx}`}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  aria-autocomplete="none"
                  value={opt.text}
                  maxLength={80}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && idx === options.length - 1 && options.length < 6 && opt.text.trim()) {
                      e.preventDefault();
                      setOptions((prev) => [
                        ...prev,
                        { id: `dopt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: '' },
                      ]);
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOptions((prev) =>
                      prev.map((item) => (item.id === opt.id ? { ...item, text: val } : item)),
                    );
                  }}
                  placeholder={t('Вариант {num}', { num: idx + 1 })}
                  className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((item) => item.id !== opt.id))}
                    aria-label={t('Удалить вариант')}
                    className="p-2 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            {options.length < 6 && (
              <button
                type="button"
                onClick={() =>
                  setOptions((prev) => [
                    ...prev,
                    { id: `dopt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: '' },
                  ])
                }
                className="w-full py-2 px-3 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Добавить вариант')}</span>
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] cursor-pointer">
            <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
              {t('Можно выбрать несколько вариантов')}
            </span>
            <input
              type="checkbox"
              checked={multiple}
              onChange={(e) => setMultiple(e.target.checked)}
              className="w-4 h-4 accent-neutral-900 dark:accent-white cursor-pointer"
            />
          </label>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-xl t-accent-btn disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t('Отправить опрос')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
});

/* -------------------- Forward Message Modal -------------------- */

interface ForwardMessageModalProps {
  open: boolean;
  message: Message | null;
  chats: Chat[];
  currentUserId: string;
  userDirectory: Record<string, PublicUser>;
  onClose: () => void;
  onForwardToChat: (targetChatId: string) => Promise<void>;
}

export const ForwardMessageModal = React.memo(function ForwardMessageModal({
  open,
  message,
  chats,
  currentUserId,
  userDirectory,
  onClose,
  onForwardToChat,
}: ForwardMessageModalProps) {
  const { t, tp } = useI18n();
  const [search, setSearch] = useState('');
  const [sendingChatId, setSendingChatId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSendingChatId(null);
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const resolvedChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats
      .filter((chat) => {
        if (chat.type === 'direct') {
          const peerId = chat.memberIds.find((id) => id !== currentUserId) || currentUserId;
          if (userDirectory[peerId]?.isDeleted) return false;
        }
        return true;
      })
      .map((chat) => {
        if (chat.type === 'direct') {
          const peerId = chat.memberIds.find((id) => id !== currentUserId) || currentUserId;
          const peer = userDirectory[peerId];
          const title = peer?.displayName || (chat.createdBy === currentUserId ? chat.name : t('Собеседник'));
          return {
            chat,
            title,
            subtitle: peer?.handle ? `@${peer.handle}` : t('Личный чат'),
            avatarSrc: peer?.photoURL || '',
            avatarColor: peer?.avatarColor || '#27272A',
            nameColor: peer?.nameColor || '',
            nameFont: peer?.nameFont || '',
            badgeEmoji: peer?.badgeEmoji || '',
            kind: 'user' as const,
          };
        }
        return {
          chat,
          title: chat.type === 'notes' ? t('Заметки') : chat.name,
          subtitle: chat.type === 'notes' ? t('Личные заметки') : tp('member', chat.memberIds.length),
          avatarSrc: chat.avatarUrl || '',
          avatarColor: '#27272A',
          nameColor: '',
          nameFont: '',
          badgeEmoji: '',
          kind: chat.type === 'notes' ? ('notes' as const) : ('group' as const),
        };
      })
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q),
      );
  }, [chats, currentUserId, userDirectory, search, t, tp]);

  if (!open || !message) return null;

  const handlePick = async (targetChatId: string) => {
    if (sendingChatId) return;
    setSendingChatId(targetChatId);
    setError('');
    try {
      await onForwardToChat(targetChatId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось переслать сообщение'));
      setSendingChatId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="forward-msg-title"
        className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-5 animate-modal-pop max-h-[82dvh] flex flex-col"
      >
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
            <h2
              id="forward-msg-title"
              className="text-base font-semibold text-neutral-950 dark:text-neutral-50"
            >
              {t('Переслать сообщение')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-3 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-[#18181C] text-xs text-neutral-600 dark:text-neutral-300 truncate shrink-0">
          {message.attachmentType === 'poll' && message.poll
            ? `📊 ${message.poll.question}`
            : message.attachmentType === 'sticker'
              ? `🎭 ${message.attachmentName || t('Стикер')}`
              : message.text
                ? renderTextWithAppleEmojis(message.text, 14, false)
                : message.attachmentName || t('Вложение')}
        </div>

        <div role="search" className="relative mb-3 shrink-0">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            name="ishak_forward_lookup"
            inputMode="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            aria-autocomplete="none"
            value={search}
            autoFocus
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Выберите чат...')}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
          />
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400 mb-2 shrink-0">{error}</p>}

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
          {resolvedChats.length === 0 ? (
            <p className="text-xs text-neutral-500 text-center py-8">{t('Чаты не найдены')}</p>
          ) : (
            resolvedChats.map((item) => (
              <button
                key={item.chat.id}
                type="button"
                disabled={Boolean(sendingChatId)}
                onClick={() => void handlePick(item.chat.id)}
                className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors text-left cursor-pointer disabled:opacity-60"
              >
                <UserAvatar
                  name={item.title}
                  src={item.avatarSrc}
                  color={item.avatarColor}
                  kind={item.kind}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                    <UserNameWithBadge
                      name={item.title}
                      nameColor={item.nameColor}
                      nameFont={item.nameFont}
                      badgeEmoji={item.badgeEmoji}
                      badgeSize={17}
                    />
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate">{item.subtitle}</div>
                </div>
                {sendingChatId === item.chat.id && (
                  <Loader2 className="w-4 h-4 animate-spin text-neutral-400 shrink-0" />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
});

/* -------------------- Custom Emoji Inspector Modal -------------------- */

interface CustomEmojiInfoModalProps {
  open: boolean;
  emoji: CustomEmoji | null;
  creatorHandle?: string;
  pack?: EmojiPack | null;
  isOwnEmoji?: boolean;
  isEmojiSaved?: boolean;
  isPackSaved?: boolean;
  isCurrentBadge?: boolean;
  onClose: () => void;
  onToggleSavedEmoji?: (emojiId: string, save: boolean) => Promise<void>;
  onToggleSavedEmojiPack?: (packId: string, save: boolean) => Promise<void>;
  onSetAsBadge?: (emojiId: string) => Promise<void>;
  onOpenPackManager?: (tab: 'emoji' | 'sticker', focusedPackId?: string) => void;
  onOpenCustomEmojiCreator?: (packId?: string) => void;
}

export const CustomEmojiInfoModal = React.memo(function CustomEmojiInfoModal({
  open,
  emoji,
  creatorHandle,
  pack,
  isOwnEmoji = false,
  isEmojiSaved = false,
  isPackSaved = false,
  isCurrentBadge = false,
  onClose,
  onToggleSavedEmoji,
  onToggleSavedEmojiPack,
  onSetAsBadge,
  onOpenPackManager,
  onOpenCustomEmojiCreator,
}: CustomEmojiInfoModalProps) {
  const { t, tp } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setBusy(false);
    setError('');
    setNotice('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, emoji?.id]);

  if (!open || !emoji) return null;

  const safeSrc = sanitizeRenderImageSrc(emoji.imageUrl);
  const authorHandle = formatAuthorHandle(emoji.creatorName, creatorHandle);
  const displayName = formatCustomEmojiDisplayName(emoji, creatorHandle);

  const handleToggleEmoji = async () => {
    if (!onToggleSavedEmoji || busy || (isOwnEmoji && !emoji?.archived)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onToggleSavedEmoji(emoji.id, !isEmojiSaved);
      setNotice(
        !isEmojiSaved
          ? t('Эмодзи добавлен в вашу коллекцию')
          : t('Эмодзи убран из вашей коллекции'),
      );
    } catch {
      setError(t('Не удалось обновить коллекцию эмодзи'));
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePack = async () => {
    if (!pack || !onToggleSavedEmojiPack || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onToggleSavedEmojiPack(pack.id, !isPackSaved);
      setNotice(!isPackSaved ? t('Набор добавлен в ваши эмодзи') : t('Набор убран'));
    } catch {
      setError(t('Не удалось обновить набор'));
    } finally {
      setBusy(false);
    }
  };

  const handleSetBadge = async () => {
    if (!onSetAsBadge || busy || isCurrentBadge) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onSetAsBadge(emoji.id);
      setNotice(t('Эмодзи установлен возле вашего ника'));
    } catch {
      setError(t('Не удалось обновить значок профиля'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ce-info-title"
        className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121215] p-5 shadow-2xl animate-modal-pop"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 id="ce-info-title" className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
            {t('Кастомный эмодзи')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center py-3">
          <div className="w-28 h-28 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100/80 dark:bg-neutral-900 flex items-center justify-center p-3 mb-3">
            {safeSrc ? (
              <img
                src={safeSrc}
                alt={displayName}
                draggable={false}
                className="w-24 h-24 object-contain rounded-xl select-none"
              />
            ) : (
              <span className="text-xs text-neutral-400">{displayName}</span>
            )}
          </div>

          <div className="text-base font-semibold text-neutral-950 dark:text-neutral-50 max-w-full truncate">
            {displayName}
          </div>
          {emoji.archived ? (
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {t('Автор удалил оригинал — сохранена копия')}
            </p>
          ) : (
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
              {t('Добавил(а):')} <span className="font-semibold font-mono">{authorHandle}</span>
            </p>
          )}
          <p className="mt-2.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-[280px]">
            {t('Это пользовательский эмодзи. Добавьте его себе, чтобы использовать в сообщениях и ставить значком возле ника.')}
          </p>
        </div>

        {pack && (
          <div className="mt-2 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {pack.iconUrl && sanitizeRenderImageSrc(pack.iconUrl) ? (
                <img
                  src={sanitizeRenderImageSrc(pack.iconUrl)}
                  alt=""
                  className="w-8 h-8 rounded-lg object-contain shrink-0"
                />
              ) : (
                <BadgeEmojiIcon badge={emoji.id} size={26} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                  {pack.title}
                </div>
                <div className="text-[11px] text-neutral-400">
                  {tp('emoji', pack.emojiCount)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenPackManager && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPackManager('emoji', pack.id);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  {t('Открыть')}
                </button>
              )}
              {onToggleSavedEmojiPack && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTogglePack()}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50 ${
                    isPackSaved
                      ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                      : 't-accent-btn'
                  }`}
                >
                  {isPackSaved ? t('Добавлен') : t('Добавить')}
                </button>
              )}
            </div>
          </div>
        )}

        {error && <p className="mt-2.5 text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
        {notice && (
          <p className="mt-2.5 text-xs text-emerald-600 dark:text-emerald-400 text-center">{notice}</p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {(!isOwnEmoji || emoji.archived) && onToggleSavedEmoji && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleEmoji()}
              className={`w-full py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                isEmojiSaved
                  ? 'border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  : 't-accent-btn hover:opacity-90'
              }`}
            >
              {isEmojiSaved ? t('Убрать из моих эмодзи') : t('Добавить себе')}
            </button>
          )}
          {onSetAsBadge && (
            <button
              type="button"
              disabled={busy || isCurrentBadge}
              onClick={() => void handleSetBadge()}
              className={`w-full py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                isCurrentBadge
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400'
                  : !isOwnEmoji && onToggleSavedEmoji
                    ? 'border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    : 't-accent-btn hover:opacity-90'
              }`}
            >
              {isCurrentBadge ? t('Уже стоит возле вашего ника') : t('Поставить возле моего ника')}
            </button>
          )}
          {onOpenCustomEmojiCreator && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomEmojiCreator(pack?.id);
              }}
              className="w-full py-2 rounded-xl text-xs font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {t('Создать свой эмодзи')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
