import type { FieldValue } from 'firebase/firestore';

export type ThemeMode = 'light' | 'dark';
export type ChatType = 'notes' | 'direct' | 'group';
export type ChatFilter = 'all' | ChatType;
export type AttachmentType = '' | 'image' | 'voice' | 'file' | 'poll' | 'sticker';
export type ReactionKey = string;

export interface PollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface PollData {
  question: string;
  multiple: boolean;
  options: PollOption[];
}

export const TELEGRAM_REACTION_EMOJIS: string[] = [
  '❤️', '🤭', '🖕', '❤️‍🔥', '🥰', '👍', '👎', '🔥',
  '👏', '😁', '🤔', '🤯', '😱', '🤬', '😢', '🎉',
  '🤩', '🤮', '💩', '🙏', '👌', '🕊️', '🤡', '🥴',
  '😍', '🐳', '🌚', '🌭', '💯', '🤣', '⚡', '🍌',
  '🏆', '💔', '🤨', '😐', '🍓', '🍾', '💋', '😈',
  '😴', '😭', '🤓', '👻', '👨‍💻', '👀', '🎃', '🙈',
  '😇', '😨', '🤝', '✍️', '🤗', '🫡', '🎅', '🎄',
  '☃️', '💅', '🤪', '🗿', '🆒', '💘', '🙉', '🦄',
  '😘', '💊', '🙊', '😎', '👾', '🤷‍♂️', '🤷', '🤷‍♀️',
  '😡', '😏', '🥱', '😂', '👋', '🐶', '✅',
];

export const QUICK_REACTIONS: string[] = [
  '❤️', '👍', '👎', '🔥', '👏', '🤣', '😍',
];

export const CUSTOM_REACTION_PREFIX = 'ce_';

export function makeCustomReactionKey(emojiId: string): string {
  return `${CUSTOM_REACTION_PREFIX}${emojiId}`;
}

export function parseCustomReactionId(key: string): string | null {
  return key.startsWith(CUSTOM_REACTION_PREFIX) && key.length > CUSTOM_REACTION_PREFIX.length
    ? key.slice(CUSTOM_REACTION_PREFIX.length)
    : null;
}

export const LEGACY_REACTION_KEY_MAP: Record<string, string> = {
  like: '👍',
  heart: '❤️',
  laugh: '😂',
  fire: '🔥',
  cry: '😭',
  clap: '👏',
  eyes: '👀',
  check: '✅',
};

export const REACTION_OPTIONS: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: '❤️', emoji: '❤️', label: 'Сердце' },
  { key: '👍', emoji: '👍', label: 'Нравится' },
  { key: '👎', emoji: '👎', label: 'Не нравится' },
  { key: '🔥', emoji: '🔥', label: 'Огонь' },
  { key: '👏', emoji: '👏', label: 'Аплодисменты' },
  { key: '🤣', emoji: '🤣', label: 'Смех' },
  { key: '😍', emoji: '😍', label: 'В восторге' },
];

export const AVATAR_COLORS = [
  '#111111',
  '#27272A',
  '#3F3F46',
  '#52525B',
  '#71717A',
  '#1F2937',
  '#374151',
  '#4B5563',
];

export type NameFontId =
  | ''
  | 'montserrat'
  | 'playfair'
  | 'jetbrains'
  | 'oswald'
  | 'caveat'
  | 'rubik';

export const NAME_FONT_OPTIONS: {
  id: NameFontId;
  label: string;
  fontFamily: string;
}[] = [
  { id: '', label: 'Стандарт', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { id: 'montserrat', label: 'Montserrat', fontFamily: "'Montserrat', system-ui, sans-serif" },
  { id: 'playfair', label: 'Playfair', fontFamily: "'Playfair Display', Georgia, serif" },
  { id: 'jetbrains', label: 'Mono', fontFamily: "'JetBrains Mono', monospace" },
  { id: 'oswald', label: 'Oswald', fontFamily: "'Oswald', system-ui, sans-serif" },
  { id: 'caveat', label: 'Почерк', fontFamily: "'Caveat', cursive" },
  { id: 'rubik', label: 'Rubik', fontFamily: "'Rubik', system-ui, sans-serif" },
];

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_CHAT_NAME_LENGTH = 80;
export const MAX_CHAT_DESC_LENGTH = 200;
export const MAX_DISPLAY_NAME_LENGTH = 60;
export const MAX_BIO_LENGTH = 160;
export const MAX_STATUS_LENGTH = 60;
export const MAX_HANDLE_LENGTH = 32;
export const MIN_HANDLE_LENGTH = 3;
export const MAX_CUSTOM_EMOJI_NAME = 24;
export const MAX_PACK_TITLE_LENGTH = 40;
export const MAX_STICKER_LABEL_LENGTH = 40;
export const MAX_GROUP_MEMBERS = 20;
export const MAX_UPLOAD_BYTES = 3_500_000; // ~3.5 MB raw (~4.6 MB base64 <= 15 chunks)
export const MEDIA_CHUNK_CHARS = 320_000;
export const HANDLE_REGEX = /^[a-z0-9_.]{3,32}$/;
export const LEGACY_HANDLE_REGEX = HANDLE_REGEX;

export type TimestampLike =
  | FieldValue
  | {
      toDate?: () => Date;
      toMillis?: () => number;
      seconds?: number;
    };

export interface CustomEmoji {
  id: string;
  name: string;
  imageUrl: string;
  packId?: string;
  isPublic?: boolean;
  creatorId: string;
  creatorName: string;
  archived?: boolean;
  createdAt?: TimestampLike | null;
}

export interface EmojiPack {
  id: string;
  title: string;
  iconUrl: string;
  emojiCount: number;
  isPublic: boolean;
  creatorId: string;
  creatorName: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface CustomStickerPack {
  id: string;
  title: string;
  iconUrl: string;
  stickerCount: number;
  isPublic: boolean;
  creatorId: string;
  creatorName: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface CustomSticker {
  id: string;
  packId: string;
  label: string;
  imageUrl: string;
  isPublic: boolean;
  creatorId: string;
  archived?: boolean;
  createdAt?: TimestampLike | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  theme: ThemeMode;
  seededNotes: boolean;
  savedEmojiPackIds?: string[];
  savedStickerPackIds?: string[];
  savedEmojiIds?: string[];
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface PublicUser {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  statusText: string;
  avatarColor: string;
  photoURL: string;
  nameColor?: string;
  nameFont?: string;
  badgeEmoji?: string;
  bannerColor?: string;
  bannerURL?: string;
  isOnline?: boolean;
  isVerified?: boolean;
  staffRole?: string;
  isBanned?: boolean;
  isDeleted?: boolean;
  sessionRevokedAt?: TimestampLike | null;
  lastSeenAt?: TimestampLike | null;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface HandleLookup {
  uid: string;
  handle: string;
  displayName: string;
  avatarColor: string;
  photoURL: string;
  nameColor?: string;
  nameFont?: string;
  badgeEmoji?: string;
  isVerified?: boolean;
  staffRole?: string;
  updatedAt?: TimestampLike | null;
}

export interface Contact {
  uid: string;
  displayName: string;
  handle: string;
  avatarColor: string;
  photoURL: string;
  addedAt?: TimestampLike | null;
}

export type SlowModeSec = 0 | 10 | 30 | 60 | 300;

export const SLOW_MODE_OPTIONS: { value: SlowModeSec; label: string }[] = [
  { value: 0, label: 'Выключен' },
  { value: 10, label: '10 секунд' },
  { value: 30, label: '30 секунд' },
  { value: 60, label: '1 минута' },
  { value: 300, label: '5 минут' },
];

export const SUPER_ADMIN_HANDLE = 'ishakmessenger';

export interface GroupAdminPermissions {
  canEditInfo: boolean;
  canDeleteMessages: boolean;
  canBanKick: boolean;
  canPinMessages: boolean;
  canAddAdmins: boolean;
}

export interface GroupMemberPermissions {
  sendText: boolean;
  sendMedia: boolean;
  sendLinks: boolean;
  pinMessages: boolean;
  editInfo: boolean;
}

export const DEFAULT_GROUP_ADMIN_PERMISSIONS: GroupAdminPermissions = {
  canEditInfo: true,
  canDeleteMessages: true,
  canBanKick: true,
  canPinMessages: true,
  canAddAdmins: false,
};

export const DEFAULT_GROUP_MEMBER_PERMISSIONS: GroupMemberPermissions = {
  sendText: true,
  sendMedia: true,
  sendLinks: true,
  pinMessages: false,
  editInfo: false,
};

export const PERMANENT_MUTE_TS = 4_102_444_800_000; // 2100-01-01

export interface Chat {
  id: string;
  type: ChatType;
  name: string;
  description: string;
  avatarUrl: string;
  createdBy: string;
  memberIds: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  lastMessageAt?: TimestampLike | null;
  pinnedMessageId: string;
  pinnedMessageText: string;
  typingAt?: Record<string, number>;
  readAt?: Record<string, number>;
  isPublic?: boolean;
  handle?: string;
  inviteCode?: string;
  requireApproval?: boolean;
  verified?: boolean;
  frozen?: boolean;
  adminIds?: string[];
  adminPermissions?: Record<string, GroupAdminPermissions>;
  memberPermissions?: GroupMemberPermissions;
  slowModeSec?: SlowModeSec;
  mutedUsers?: Record<string, number>;
  bannedIds?: string[];
  lastSentAt?: Record<string, number>;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface GroupJoinRequest {
  uid: string;
  displayName: string;
  handle: string;
  avatarColor: string;
  photoURL: string;
  requestedAt?: TimestampLike | null;
}

export interface GroupHandleLookup {
  chatId: string;
  handle: string;
  name: string;
  description: string;
  avatarUrl: string;
  memberCount: number;
  requireApproval: boolean;
  verified?: boolean;
  frozen?: boolean;
  updatedAt?: TimestampLike | null;
}

export interface AdminRoleDoc {
  uid: string;
  grantedBy: string;
  grantedAt?: TimestampLike | null;
}

export type ReportTargetType = 'user' | 'group';
export type ReportStatus = 'open' | 'banned' | 'dismissed';

export interface ReportDoc {
  id: string;
  reporterId: string;
  reporterHandle: string;
  targetType: ReportTargetType;
  targetId: string;
  targetName: string;
  reason: string;
  status: ReportStatus;
  resolvedBy?: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface AdminLogDoc {
  id: string;
  adminId: string;
  adminHandle: string;
  action: string;
  targetType: 'user' | 'group' | 'report';
  targetId: string;
  targetName: string;
  details: string;
  createdAt?: TimestampLike | null;
}

export function isGroupOwner(chat: Chat | null | undefined, uid: string): boolean {
  return Boolean(chat && chat.type === 'group' && uid && chat.createdBy === uid);
}

export function isGroupAdmin(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || chat.type !== 'group' || !uid) return false;
  if (chat.createdBy === uid) return true;
  return Boolean(chat.adminIds?.includes(uid));
}

export function getEffectiveAdminPermissions(
  chat: Chat | null | undefined,
  uid: string,
): GroupAdminPermissions {
  if (!chat || chat.type !== 'group' || !uid) {
    return {
      canEditInfo: false,
      canDeleteMessages: false,
      canBanKick: false,
      canPinMessages: false,
      canAddAdmins: false,
    };
  }
  if (chat.createdBy === uid) {
    return {
      canEditInfo: true,
      canDeleteMessages: true,
      canBanKick: true,
      canPinMessages: true,
      canAddAdmins: true,
    };
  }
  if (!chat.adminIds?.includes(uid)) {
    return {
      canEditInfo: false,
      canDeleteMessages: false,
      canBanKick: false,
      canPinMessages: false,
      canAddAdmins: false,
    };
  }
  const saved = chat.adminPermissions?.[uid];
  return {
    canEditInfo: saved?.canEditInfo ?? DEFAULT_GROUP_ADMIN_PERMISSIONS.canEditInfo,
    canDeleteMessages:
      saved?.canDeleteMessages ?? DEFAULT_GROUP_ADMIN_PERMISSIONS.canDeleteMessages,
    canBanKick: saved?.canBanKick ?? DEFAULT_GROUP_ADMIN_PERMISSIONS.canBanKick,
    canPinMessages: saved?.canPinMessages ?? DEFAULT_GROUP_ADMIN_PERMISSIONS.canPinMessages,
    canAddAdmins: saved?.canAddAdmins ?? DEFAULT_GROUP_ADMIN_PERMISSIONS.canAddAdmins,
  };
}

export function getEffectiveMemberPermissions(
  chat: Chat | null | undefined,
): GroupMemberPermissions {
  const saved = chat?.memberPermissions;
  return {
    sendText: saved?.sendText ?? DEFAULT_GROUP_MEMBER_PERMISSIONS.sendText,
    sendMedia: saved?.sendMedia ?? DEFAULT_GROUP_MEMBER_PERMISSIONS.sendMedia,
    sendLinks: saved?.sendLinks ?? DEFAULT_GROUP_MEMBER_PERMISSIONS.sendLinks,
    pinMessages: saved?.pinMessages ?? DEFAULT_GROUP_MEMBER_PERMISSIONS.pinMessages,
    editInfo: saved?.editInfo ?? DEFAULT_GROUP_MEMBER_PERMISSIONS.editInfo,
  };
}

export function getUserMuteExpiry(chat: Chat | null | undefined, uid: string): number {
  if (!chat || chat.type !== 'group' || !uid || isGroupAdmin(chat, uid)) return 0;
  const until = chat.mutedUsers?.[uid];
  return typeof until === 'number' && Number.isFinite(until) ? until : 0;
}

export function isUserMutedInGroup(
  chat: Chat | null | undefined,
  uid: string,
  nowMs = Date.now(),
): boolean {
  const until = getUserMuteExpiry(chat, uid);
  return until > nowMs;
}

export function canUserEditGroupInfo(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || !uid) return false;
  if (chat.type === 'notes') return chat.createdBy === uid;
  if (chat.type !== 'group') return false;
  if (isGroupOwner(chat, uid)) return true;
  if (isGroupAdmin(chat, uid)) return getEffectiveAdminPermissions(chat, uid).canEditInfo;
  return getEffectiveMemberPermissions(chat).editInfo;
}

export function canUserDeleteOthersMessages(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || !uid) return false;
  if (chat.type === 'direct' || chat.type === 'notes') return chat.memberIds.includes(uid);
  if (isGroupOwner(chat, uid)) return true;
  return isGroupAdmin(chat, uid) && getEffectiveAdminPermissions(chat, uid).canDeleteMessages;
}

export function canUserBanKick(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || chat.type !== 'group' || !uid) return false;
  if (isGroupOwner(chat, uid)) return true;
  return isGroupAdmin(chat, uid) && getEffectiveAdminPermissions(chat, uid).canBanKick;
}

export function canUserPinMessages(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || !uid) return false;
  if (chat.type !== 'group') return chat.memberIds.includes(uid);
  if (isGroupOwner(chat, uid)) return true;
  if (isGroupAdmin(chat, uid)) return getEffectiveAdminPermissions(chat, uid).canPinMessages;
  return getEffectiveMemberPermissions(chat).pinMessages;
}

export function canUserAddAdmins(chat: Chat | null | undefined, uid: string): boolean {
  if (!chat || chat.type !== 'group' || !uid) return false;
  if (isGroupOwner(chat, uid)) return true;
  return isGroupAdmin(chat, uid) && getEffectiveAdminPermissions(chat, uid).canAddAdmins;
}

export function canAccessGroupSettings(chat: Chat | null | undefined, uid: string): boolean {
  return Boolean(chat && chat.type === 'group' && chat.memberIds.includes(uid));
}

export type ReactionsMap = Partial<Record<ReactionKey, string[]>>;

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  text: string;
  replyToId: string;
  replyToSender: string;
  replyToText: string;
  forwardedFrom?: string;
  attachmentType: AttachmentType;
  attachmentId: string;
  attachmentName: string;
  attachmentMime: string;
  attachmentSize: number;
  attachmentDuration: number;
  attachmentWaveform: number[];
  attachmentThumb: string;
  poll?: PollData | null;
  reactions: ReactionsMap;
  hiddenFor?: string[];
  edited: boolean;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface ChatMedia {
  id: string;
  chatId: string;
  senderId: string;
  kind: 'image' | 'voice' | 'file';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  chunkCount: number;
  createdAt?: TimestampLike | null;
}

export interface MediaChunk {
  index: number;
  data: string;
}

export type CallKind = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface CallSession {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  callerPhotoURL: string;
  callerColor: string;
  calleeId: string;
  calleeName: string;
  calleePhotoURL: string;
  calleeColor: string;
  participantIds: string[];
  kind: CallKind;
  status: CallStatus;
  offer: string;
  answer: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface AppPreferences {
  enterToSend: boolean;
  soundEnabled: boolean;
  sharePresence: boolean;
}

export type WallpaperPattern = 'solid' | 'gradient' | 'dots' | 'grid' | 'diagonal';
export type BubbleRadiusStyle = 'sharp' | 'balanced' | 'round';
export type ChatFontScale = 'sm' | 'md' | 'lg';

export interface CustomThemeConfig {
  id: string;
  name: string;
  baseMode: ThemeMode;
  sidebarBg: string;
  chatBg: string;
  chatBgSecondary: string;
  gradientAngle: number;
  wallpaperPattern: WallpaperPattern;
  patternOpacity: number;
  accentColor: string;
  textColor: string;
  mutedTextColor: string;
  borderColor: string;
  outgoingBg: string;
  outgoingText: string;
  incomingBg: string;
  incomingText: string;
  bubbleRadius: BubbleRadiusStyle;
  fontScale: ChatFontScale;
}


