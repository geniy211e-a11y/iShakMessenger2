import {
  ArrowLeftRight,
  Ban,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Globe,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chat,
  Contact,
  GroupAdminPermissions,
  GroupJoinRequest,
  GroupMemberPermissions,
  MAX_CHAT_DESC_LENGTH,
  MAX_CHAT_NAME_LENGTH,
  PERMANENT_MUTE_TS,
  PublicUser,
  SLOW_MODE_OPTIONS,
  SlowModeSec,
  canUserAddAdmins,
  canUserBanKick,
  canUserEditGroupInfo,
  getEffectiveAdminPermissions,
  getEffectiveMemberPermissions,
  getUserMuteExpiry,
  isGroupAdmin,
  isGroupOwner,
} from '../types';
import {
  addGroupMember,
  banGroupMember,
  kickGroupMember,
  muteGroupMember,
  resetGroupInviteCode,
  respondGroupJoinRequest,
  setGroupMemberAdmin,
  subscribeGroupJoinRequests,
  transferGroupOwnership,
  unbanGroupMember,
  updateGroupAdminPermissions,
  updateGroupMemberPermissions,
  updateGroupProfileSettings,
} from '../services/messengerService';
import { maskDeletedUser } from '../utils/format';
import { compressAvatarToDataUrl } from '../utils/media';
import { UserAvatar } from './UserAvatar';
import { useI18n } from '../i18n';
import { UserNameWithBadge } from './UserIdentity';

interface GroupSettingsModalProps {
  open: boolean;
  onClose: () => void;
  chat: Chat | null;
  currentUser: PublicUser;
  contacts: Contact[];
  userDirectory: Record<string, PublicUser>;
  onLeaveOrDelete: (chat: Chat) => Promise<void>;
}

const NO_AUTOFILL = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'none',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
  'aria-autocomplete': 'none' as const,
};

type SettingsSection =
  | 'general'
  | 'invites'
  | 'members'
  | 'admins'
  | 'permissions'
  | 'blacklist';

const SECTION_TABS: { id: SettingsSection; label: string }[] = [
  { id: 'general', label: 'Основное' },
  { id: 'invites', label: 'Ссылки' },
  { id: 'members', label: 'Участники' },
  { id: 'admins', label: 'Админы' },
  { id: 'permissions', label: 'Права' },
  { id: 'blacklist', label: 'Чёрный список' },
];

function SwitchRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417] hover:bg-neutral-100/80 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer disabled:opacity-50"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">{label}</div>
        {description && (
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-snug">
            {description}
          </div>
        )}
      </div>
      <span
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-neutral-950 dark:bg-white justify-end' : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full shadow-sm ${
            checked ? 'bg-white dark:bg-neutral-950' : 'bg-white dark:bg-neutral-200'
          }`}
        />
      </span>
    </button>
  );
}

function CheckboxRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-2 px-3 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] transition-colors text-left cursor-pointer disabled:opacity-50"
    >
      <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">{label}</span>
      <span
        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
          checked
            ? 'bg-neutral-950 border-neutral-950 text-white dark:bg-white dark:border-white dark:text-neutral-950'
            : 'border-neutral-300 dark:border-neutral-700 bg-transparent'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5" />}
      </span>
    </button>
  );
}

export const GroupSettingsModal = React.memo(function GroupSettingsModal({
  open,
  onClose,
  chat,
  currentUser,
  contacts,
  userDirectory,
  onLeaveOrDelete,
}: GroupSettingsModalProps) {
  const { t, tp } = useI18n();
  const [section, setSection] = useState<SettingsSection>('general');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [groupHandle, setGroupHandle] = useState('');
  const [requireApproval, setRequireApproval] = useState(false);

  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [selectedAdminUid, setSelectedAdminUid] = useState<string | null>(null);
  const [showContactsPicker, setShowContactsPicker] = useState(false);
  const [slowMenuOpen, setSlowMenuOpen] = useState(false);
  const [showTransferPicker, setShowTransferPicker] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [joinRequests, setJoinRequests] = useState<GroupJoinRequest[]>([]);

  const [memberPerms, setMemberPerms] = useState<GroupMemberPermissions>(
    getEffectiveMemberPermissions(chat),
  );
  const [slowModeSec, setSlowModeSec] = useState<SlowModeSec>(chat?.slowModeSec || 0);

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isOwner = isGroupOwner(chat, currentUser.uid);
  const isAdmin = isGroupAdmin(chat, currentUser.uid);
  const canEditInfo = canUserEditGroupInfo(chat, currentUser.uid);
  const canBanKick = canUserBanKick(chat, currentUser.uid);
  const canAddAdmins = canUserAddAdmins(chat, currentUser.uid);

  useEffect(() => {
    if (!open || !chat) return;
    setName(chat.name);
    setDescription(chat.description);
    setAvatarUrl(chat.avatarUrl || '');
    setIsPublic(Boolean(chat.isPublic));
    setGroupHandle(chat.handle || '');
    setRequireApproval(Boolean(chat.requireApproval));
    setMemberPerms(getEffectiveMemberPermissions(chat));
    setSlowModeSec(chat.slowModeSec || 0);
    setError('');
    setNotice('');
    setSelectedMemberUid(null);
    setSelectedAdminUid(null);
    setShowContactsPicker(false);
    setSlowMenuOpen(false);
    setShowTransferPicker(false);
    setConfirmDeleteOpen(false);
    setConfirmLeaveOpen(false);
  }, [open, chat?.id]);

  useEffect(() => {
    if (!open || !chat || !isAdmin) {
      setJoinRequests([]);
      return;
    }
    return subscribeGroupJoinRequests(chat.id, setJoinRequests);
  }, [open, chat?.id, isAdmin]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteOpen) setConfirmDeleteOpen(false);
        else if (confirmLeaveOpen) setConfirmLeaveOpen(false);
        else if (selectedMemberUid) setSelectedMemberUid(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmDeleteOpen, confirmLeaveOpen, selectedMemberUid, onClose]);

  const inviteUrl = useMemo(() => {
    if (!chat) return '';
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    const code = chat.inviteCode || '';
    return `${base}/?join=${encodeURIComponent(chat.id)}&code=${encodeURIComponent(code)}`;
  }, [chat?.id, chat?.inviteCode]);

  const filteredMembers = useMemo(() => {
    if (!chat) return [];
    const q = memberSearch.trim().toLowerCase().replace(/^@+/, '');
    return chat.memberIds.filter((uid) => {
      if (!q) return true;
      const u = uid === currentUser.uid ? currentUser : userDirectory[uid];
      const nameStr = (u?.displayName || '').toLowerCase();
      const handleStr = (u?.handle || '').toLowerCase();
      return nameStr.includes(q) || handleStr.includes(q) || uid.toLowerCase().includes(q);
    });
  }, [chat, memberSearch, currentUser, userDirectory]);

  const adminList = useMemo(() => {
    if (!chat) return [];
    return Array.from(new Set([chat.createdBy, ...(chat.adminIds || [])])).filter((uid) =>
      chat.memberIds.includes(uid),
    );
  }, [chat]);

  const availableContacts = useMemo(() => {
    if (!chat) return [];
    return contacts.filter((c) => !chat.memberIds.includes(c.uid) && !(chat.bannedIds || []).includes(c.uid));
  }, [chat, contacts]);

  if (!open || !chat || chat.type !== 'group') return null;

  const flashNotice = (msg: string) => {
    setError('');
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 2500);
  };

  const handleAvatarPick = async (file: File) => {
    setError('');
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch {
      setError(t('Не удалось обработать изображение'));
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditInfo) return;
    setBusy(true);
    setError('');
    try {
      const res = await updateGroupProfileSettings(
        chat,
        {
          name,
          description,
          avatarUrl,
          isPublic,
          handle: groupHandle,
          requireApproval,
        },
        isAdmin,
      );
      if (!res.ok) {
        setError(res.error);
      } else {
        flashNotice(t('Профиль группы сохранён'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleApproval = async (next: boolean) => {
    if (!isAdmin) return;
    setRequireApproval(next);
    setBusy(true);
    try {
      const res = await updateGroupProfileSettings(
        chat,
        {
          name: chat.name,
          description: chat.description,
          avatarUrl: chat.avatarUrl || '',
          isPublic: chat.isPublic,
          handle: chat.handle,
          requireApproval: next,
        },
        true,
      );
      if (!res.ok) {
        setRequireApproval(!next);
        setError(res.error);
      } else {
        flashNotice(next ? t('Включено ручное одобрение заявок') : t('Ручное одобрение выключено'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      setError(t('Не удалось скопировать ссылку'));
    }
  };

  const handleResetInvite = async () => {
    setBusy(true);
    setError('');
    try {
      await resetGroupInviteCode(chat.id);
      flashNotice(t('Ссылка сброшена. Старая больше не работает.'));
    } catch {
      setError(t('Не удалось сбросить ссылку'));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePermissions = async () => {
    if (!isAdmin) return;
    setBusy(true);
    setError('');
    try {
      await updateGroupMemberPermissions(chat, memberPerms, slowModeSec);
      flashNotice(t('Права участников и медленный режим сохранены'));
    } catch {
      setError(t('Не удалось сохранить права участников'));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateAdminPerm = async (
    uid: string,
    key: keyof GroupAdminPermissions,
    val: boolean,
  ) => {
    const current = getEffectiveAdminPermissions(chat, uid);
    setBusy(true);
    setError('');
    try {
      await updateGroupAdminPermissions(chat, uid, { ...current, [key]: val });
      flashNotice(t('Права администратора обновлены'));
    } catch {
      setError(t('Не удалось обновить права администратора'));
    } finally {
      setBusy(false);
    }
  };

  const runMemberAction = async (fn: () => Promise<void>, okMsg: string) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      setSelectedMemberUid(null);
      flashNotice(okMsg);
    } catch {
      setError(t('Не удалось выполнить действие'));
    } finally {
      setBusy(false);
    }
  };

  const currentSlowLabel = t(
    SLOW_MODE_OPTIONS.find((opt) => opt.value === slowModeSec)?.label || 'Выключен',
  );

  const visibleTabs = SECTION_TABS.filter((t) => {
    if (t.id === 'blacklist') return isAdmin || (chat.bannedIds || []).length > 0;
    return true;
  });

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-[600px] max-h-[90dvh] rounded-2xl bg-white dark:bg-[#121215] border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden animate-modal-pop">
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-950 dark:text-neutral-50 truncate">
              {t('Настройки группы')}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
              {chat.name} · {tp('member', chat.memberIds.length)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть')}
            className="p-1.5 rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {visibleTabs.map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => {
                setSection(tabItem.id);
                setError('');
                setSlowMenuOpen(false);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                section === tabItem.id
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              {t(tabItem.label)}
              {tabItem.id === 'invites' && isAdmin && joinRequests.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px]">
                  {joinRequests.length}
                </span>
              )}
              {tabItem.id === 'blacklist' && (chat.bannedIds || []).length > 0 && (
                <span className="ml-1.5 opacity-70">{(chat.bannedIds || []).length}</span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          {notice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. Основное */}
          {section === 'general' && (
            <form onSubmit={(e) => void handleSaveGeneral(e)} className="space-y-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  name={name || chat.name}
                  src={avatarUrl}
                  color="#27272A"
                  kind="group"
                  size="lg"
                />
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleAvatarPick(f);
                    }}
                  />
                  {canEditInfo && (
                    <>
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{avatarUrl ? t('Изменить фото') : t('Загрузить фото')}</span>
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('Удалить')}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  {t('Название группы')}
                </label>
                <input
                  type="text"
                  name="ishak_group_name"
                  {...NO_AUTOFILL}
                  disabled={!canEditInfo}
                  maxLength={MAX_CHAT_NAME_LENGTH}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Название группы')}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  {t('Описание (био)')}
                </label>
                <textarea
                  name="ishak_group_bio"
                  {...NO_AUTOFILL}
                  disabled={!canEditInfo}
                  rows={3}
                  maxLength={MAX_CHAT_DESC_LENGTH}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('О чём эта группа...')}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400 resize-none disabled:opacity-60"
                />
              </div>

              {/* Тип группы */}
              <div className="space-y-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {t('Тип группы')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setIsPublic(false)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      !isPublic
                        ? 'border-neutral-950 dark:border-white bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F]'
                    }`}
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{t('Приватная')}</div>
                      <div className="text-[10px] opacity-75 truncate">{t('Только по ссылке')}</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setIsPublic(true)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      isPublic
                        ? 'border-neutral-950 dark:border-white bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F]'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{t('Публичная')}</div>
                      <div className="text-[10px] opacity-75 truncate">{t('Есть в поиске')}</div>
                    </div>
                  </button>
                </div>

                {isPublic && (
                  <div className="pt-1">
                    <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                      {t('Публичный адрес группы (@username)')}
                    </label>
                    <div className="flex items-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] px-3">
                      <span className="text-sm text-neutral-400 font-mono-tabular">@</span>
                      <input
                        type="text"
                        name="ishak_group_handle"
                        {...NO_AUTOFILL}
                        disabled={!isAdmin}
                        value={groupHandle}
                        onChange={(e) =>
                          setGroupHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 32))
                        }
                        placeholder="my_group"
                        className="flex-1 py-2.5 pl-1 bg-transparent text-sm font-mono-tabular text-neutral-950 dark:text-neutral-100 focus:outline-none disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}
              </div>

              {canEditInfo && (
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-xl t-accent-btn text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                >
                  {busy ? t('Сохранение...') : t('Сохранить изменения')}
                </button>
              )}
            </form>
          )}

          {/* 2. Ссылки и приглашения */}
          {section === 'invites' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  <Link2 className="w-4 h-4 text-neutral-500" />
                  <span>{t('Пригласительная ссылка')}</span>
                </div>
                <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0C0C0E] border border-neutral-200 dark:border-neutral-800 text-xs font-mono-tabular text-neutral-700 dark:text-neutral-300 break-all">
                  {inviteUrl}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl t-accent-btn text-xs font-medium cursor-pointer"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInvite ? t('Скопировано') : t('Копировать')}</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResetInvite()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t('Сбросить ссылку')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Добавить участника из контактов */}
              {canBanKick && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowContactsPicker((v) => !v)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{t('Добавить участника из контактов')}</span>
                  </button>

                  {showContactsPicker && (
                    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417] p-2 max-h-48 overflow-y-auto space-y-1">
                      {availableContacts.length === 0 ? (
                        <div className="py-4 text-center text-xs text-neutral-500">
                          {t('Нет контактов для добавления')}
                        </div>
                      ) : (
                        availableContacts.map((c) => (
                          <div
                            key={c.uid}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1A1A1F]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                name={c.displayName}
                                src={c.photoURL}
                                color={c.avatarColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{c.displayName}</div>
                                <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                                  @{c.handle}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runMemberAction(async () => {
                                  await addGroupMember(chat.id, chat.memberIds, c.uid);
                                }, t('Добавлен @{handle}', { handle: c.handle }))
                              }
                              className="px-2.5 py-1 rounded-lg t-accent-btn text-[11px] font-medium cursor-pointer shrink-0"
                            >
                              {t('Добавить')}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Заявки на вступление */}
              {isAdmin && (
                <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <SwitchRow
                    label={t('Одобрять вручную')}
                    description={t('Новые участники попадают в группу только после одобрения админом')}
                    checked={requireApproval}
                    disabled={busy}
                    onChange={(next) => void handleToggleApproval(next)}
                  />

                  <div className="space-y-2">
                    <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      {t('Заявки на вступление ({count})', { count: joinRequests.length })}
                    </div>
                    {joinRequests.length === 0 ? (
                      <div className="py-4 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl">
                        {t('Нет новых заявок')}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {joinRequests.map((req) => (
                          <div
                            key={req.uid}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                name={req.displayName}
                                src={req.photoURL}
                                color={req.avatarColor}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{req.displayName}</div>
                                <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                                  @{req.handle}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setBusy(true);
                                  void respondGroupJoinRequest(chat, req, true)
                                    .then((res) => {
                                      if (!res.ok) setError(res.error);
                                      else flashNotice(t('Принят @{handle}', { handle: req.handle }));
                                    })
                                    .finally(() => setBusy(false));
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-medium cursor-pointer"
                              >
                                {t('Принять')}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setBusy(true);
                                  void respondGroupJoinRequest(chat, req, false)
                                    .then(() => flashNotice(t('Отклонён @{handle}', { handle: req.handle })))
                                    .finally(() => setBusy(false));
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                              >
                                {t('Отклонить')}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Участники */}
          {section === 'members' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  name="ishak_member_search"
                  {...NO_AUTOFILL}
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder={t('Поиск по участникам...')}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
              </div>

              <div className="space-y-1.5">
                {filteredMembers.map((uid) => {
                  const rawUser = uid === currentUser.uid ? currentUser : userDirectory[uid];
                  const user = rawUser ? maskDeletedUser(rawUser) : undefined;
                  const isMemberOwner = uid === chat.createdBy;
                  const isMemberAdmin = !isMemberOwner && (chat.adminIds || []).includes(uid);
                  const muteUntil = getUserMuteExpiry(chat, uid);
                  const isMutedNow = muteUntil > Date.now();
                  const canManageTarget =
                    (isAdmin || isOwner) && !isMemberOwner && uid !== currentUser.uid;
                  const expanded = selectedMemberUid === uid;

                  return (
                    <div
                      key={uid}
                      className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#141417] overflow-hidden"
                    >
                      <button
                        type="button"
                        disabled={!canManageTarget}
                        onClick={() => setSelectedMemberUid(expanded ? null : uid)}
                        className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-neutral-100/70 dark:hover:bg-[#1A1A1F] transition-colors cursor-pointer disabled:cursor-default"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={user?.displayName || t('Пользователь')}
                            src={user?.photoURL}
                            color={user?.avatarColor || '#3F3F46'}
                            deleted={Boolean(user?.isDeleted)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                              <UserNameWithBadge
                                name={user?.isDeleted ? t(user.displayName) : user?.displayName || t('Пользователь')}
                                isVerified={user?.isVerified}
                                staffRole={user?.staffRole}
                                badgeSize={15}
                              />
                            </div>
                            <div className="text-[11px] text-neutral-500 font-mono-tabular truncate flex items-center gap-1.5">
                              <span>
                                {user?.isDeleted
                                  ? t('аккаунт удалён')
                                  : user?.handle
                                    ? `@${user.handle}`
                                    : uid}
                              </span>
                              {isMutedNow && (
                                <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                                  <VolumeX className="w-3 h-3" />
                                  {t('мут')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isMemberOwner && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                              <Crown className="w-3 h-3" />
                              {t('Владелец')}
                            </span>
                          )}
                          {isMemberAdmin && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300">
                              <Shield className="w-3 h-3" />
                              {t('Админ')}
                            </span>
                          )}
                          {canManageTarget && (
                            <ChevronDown
                              className={`w-4 h-4 text-neutral-400 transition-transform ${
                                expanded ? 'rotate-180' : ''
                              }`}
                            />
                          )}
                        </div>
                      </button>

                      {expanded && canManageTarget && (
                        <div className="px-3 pb-3 pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2 bg-white dark:bg-[#0F0F12]">
                          {canAddAdmins && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runMemberAction(
                                  () => setGroupMemberAdmin(chat, uid, !isMemberAdmin),
                                  isMemberAdmin ? t('Права админа сняты') : t('Назначен администратором'),
                                )
                              }
                              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-neutral-500" />
                              <span>{isMemberAdmin ? t('Снять админа') : t('Назначить админом')}</span>
                            </button>
                          )}

                          {canBanKick && (
                            <>
                              <div className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {t('Выдать мут')}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {[
                                  { label: t('15 мин'), until: Date.now() + 15 * 60_000 },
                                  { label: t('1 час'), until: Date.now() + 60 * 60_000 },
                                  { label: t('24 часа'), until: Date.now() + 24 * 60 * 60_000 },
                                  { label: t('Навсегда'), until: PERMANENT_MUTE_TS },
                                ].map((opt) => (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runMemberAction(
                                        () => muteGroupMember(chat, uid, opt.until),
                                        t('Выдан мут ({duration})', { duration: opt.label }),
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                                {isMutedNow && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void runMemberAction(
                                        () => muteGroupMember(chat, uid, 0),
                                        t('Мут снят'),
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium cursor-pointer"
                                  >
                                    {t('Снять мут')}
                                  </button>
                                )}
                              </div>

                              <div className="pt-1 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runMemberAction(
                                      () => kickGroupMember(chat, uid),
                                      t('Участник исключён'),
                                    )
                                  }
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                  <span>{t('Исключить (кик)')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runMemberAction(
                                      () => banGroupMember(chat, uid),
                                      t('Участник забанен и добавлен в чёрный список'),
                                    )
                                  }
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{t('Забанить')}</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Администраторы (Права) */}
          {section === 'admins' && (
            <div className="space-y-3">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {t('Администраторы группы ({count}). Нажмите на админа, чтобы настроить его права.', { count: adminList.length })}
              </div>
              {adminList.map((uid) => {
                const rawUser = uid === currentUser.uid ? currentUser : userDirectory[uid];
                const user = rawUser ? maskDeletedUser(rawUser) : undefined;
                const isThisOwner = uid === chat.createdBy;
                const perms = getEffectiveAdminPermissions(chat, uid);
                const openPerms = selectedAdminUid === uid;
                return (
                  <div
                    key={uid}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#141417] overflow-hidden"
                  >
                    <button
                      type="button"
                      disabled={isThisOwner}
                      onClick={() => setSelectedAdminUid(openPerms ? null : uid)}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left cursor-pointer disabled:cursor-default"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={user?.displayName || t('Администратор')}
                          src={user?.photoURL}
                          color={user?.avatarColor || '#3F3F46'}
                          deleted={Boolean(user?.isDeleted)}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {user?.isDeleted ? t(user.displayName) : user?.displayName || uid}
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                            {user?.isDeleted
                              ? t('аккаунт удалён')
                              : user?.handle
                                ? `@${user.handle}`
                                : uid}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-neutral-500 shrink-0">
                        {isThisOwner ? t('Владелец (все права)') : openPerms ? t('Скрыть') : t('Права')}
                      </span>
                    </button>

                    {!isThisOwner && openPerms && (
                      <div className="px-2 pb-2 pt-1 border-t border-neutral-200 dark:border-neutral-800 space-y-0.5 bg-white dark:bg-[#0F0F12]">
                        <CheckboxRow
                          label={t('Менять аватарку, название и описание')}
                          checked={perms.canEditInfo}
                          disabled={!canAddAdmins || busy}
                          onChange={(v) => void handleUpdateAdminPerm(uid, 'canEditInfo', v)}
                        />
                        <CheckboxRow
                          label={t('Удалять чужие сообщения')}
                          checked={perms.canDeleteMessages}
                          disabled={!canAddAdmins || busy}
                          onChange={(v) => void handleUpdateAdminPerm(uid, 'canDeleteMessages', v)}
                        />
                        <CheckboxRow
                          label={t('Банить и кикать участников')}
                          checked={perms.canBanKick}
                          disabled={!canAddAdmins || busy}
                          onChange={(v) => void handleUpdateAdminPerm(uid, 'canBanKick', v)}
                        />
                        <CheckboxRow
                          label={t('Закреплять сообщения')}
                          checked={perms.canPinMessages}
                          disabled={!canAddAdmins || busy}
                          onChange={(v) => void handleUpdateAdminPerm(uid, 'canPinMessages', v)}
                        />
                        <CheckboxRow
                          label={t('Добавлять новых админов')}
                          checked={perms.canAddAdmins}
                          disabled={!canAddAdmins || busy}
                          onChange={(v) => void handleUpdateAdminPerm(uid, 'canAddAdmins', v)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 5. Разрешения (Права обычных участников) + Slow Mode */}
          {section === 'permissions' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#141417] p-2 space-y-0.5">
                <CheckboxRow
                  label={t('Отправка текстовых сообщений')}
                  checked={memberPerms.sendText}
                  disabled={!isAdmin || busy}
                  onChange={(v) => setMemberPerms((p) => ({ ...p, sendText: v }))}
                />
                <CheckboxRow
                  label={t('Отправка медиа (фото, видео, файлы, голосовые)')}
                  checked={memberPerms.sendMedia}
                  disabled={!isAdmin || busy}
                  onChange={(v) => setMemberPerms((p) => ({ ...p, sendMedia: v }))}
                />
                <CheckboxRow
                  label={t('Отправка ссылок')}
                  checked={memberPerms.sendLinks}
                  disabled={!isAdmin || busy}
                  onChange={(v) => setMemberPerms((p) => ({ ...p, sendLinks: v }))}
                />
                <CheckboxRow
                  label={t('Закрепление сообщений')}
                  checked={memberPerms.pinMessages}
                  disabled={!isAdmin || busy}
                  onChange={(v) => setMemberPerms((p) => ({ ...p, pinMessages: v }))}
                />
                <CheckboxRow
                  label={t('Изменение инфо о группе (ава, название)')}
                  checked={memberPerms.editInfo}
                  disabled={!isAdmin || busy}
                  onChange={(v) => setMemberPerms((p) => ({ ...p, editInfo: v }))}
                />
              </div>

              {/* Slow Mode Custom Dropdown (no native select) */}
              <div className="space-y-1.5 relative">
                <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  {t('Медленный режим (Slow Mode)')}
                </div>
                <button
                  type="button"
                  disabled={!isAdmin || busy}
                  onClick={() => setSlowMenuOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] text-sm cursor-pointer disabled:opacity-60"
                >
                  <span>{currentSlowLabel}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-neutral-400 transition-transform ${
                      slowMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {slowMenuOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-xl bg-white dark:bg-[#16161B] border border-neutral-200 dark:border-neutral-800 shadow-xl p-1 space-y-0.5">
                    {SLOW_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSlowModeSec(opt.value);
                          setSlowMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                          slowModeSec === opt.value
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                            : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <span>{t(opt.label)}</span>
                        {slowModeSec === opt.value && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSavePermissions()}
                  className="w-full py-2.5 px-4 rounded-xl t-accent-btn text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {busy ? t('Сохранение...') : t('Сохранить разрешения')}
                </button>
              )}
            </div>
          )}

          {/* 6. Чёрный список */}
          {section === 'blacklist' && (
            <div className="space-y-2.5">
              {(chat.bannedIds || []).length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-xl">
                  {t('Чёрный список пуст')}
                </div>
              ) : (
                (chat.bannedIds || []).map((uid) => {
                  const rawUser = userDirectory[uid];
                  const user = rawUser ? maskDeletedUser(rawUser) : undefined;
                  return (
                    <div
                      key={uid}
                      className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={user?.displayName || t('Заблокированный')}
                          src={user?.photoURL}
                          color={user?.avatarColor || '#3F3F46'}
                          deleted={Boolean(user?.isDeleted)}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">
                            {user?.isDeleted ? t(user.displayName) : user?.displayName || uid}
                          </div>
                          {user?.isDeleted ? (
                            <div className="text-[11px] text-neutral-500 truncate">
                              {t('аккаунт удалён')}
                            </div>
                          ) : user?.handle ? (
                            <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                              @{user.handle}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      {canBanKick && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runMemberAction(
                              () => unbanGroupMember(chat, uid),
                              t('Пользователь разблокирован'),
                            )
                          }
                          className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                        >
                          {t('Разблокировать')}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">

            {isOwner ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || chat.memberIds.length <= 1}
                  onClick={() => setShowTransferPicker((v) => !v)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>{t('Передать права владельца')}</span>
                </button>

                {showTransferPicker && (
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#141417] p-2 space-y-1 max-h-40 overflow-y-auto">
                    {chat.memberIds
                      .filter((uid) => uid !== currentUser.uid)
                      .map((uid) => {
                        const rawU = userDirectory[uid];
                        const u = rawU ? maskDeletedUser(rawU) : undefined;
                        return (
                          <button
                            key={uid}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runMemberAction(
                                async () => {
                                  await transferGroupOwnership(chat, uid);
                                  setShowTransferPicker(false);
                                },
                                t('Права владельца переданы {name}', { name: u?.displayName || uid }),
                              )
                            }
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-left cursor-pointer"
                          >
                            <UserAvatar
                              name={u?.displayName || t('Участник')}
                              src={u?.photoURL}
                              color={u?.avatarColor || '#3F3F46'}
                              deleted={Boolean(u?.isDeleted)}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium truncate">
                                {u?.isDeleted ? t(u.displayName) : u?.displayName || uid}
                              </div>
                              {u?.isDeleted ? (
                                <div className="text-[11px] text-neutral-500 truncate">
                                  {t('аккаунт удалён')}
                                </div>
                              ) : u?.handle ? (
                                <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                                  @{u.handle}
                                </div>
                              ) : null}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}

                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t('Удалить группу')}</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2.5">
                    <p className="text-xs text-red-700 dark:text-red-300 font-medium">
                      {t('Удалить группу «{name}» и всю её историю навсегда?', { name: chat.name })}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="flex-1 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                      >
                        {t('Отмена')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onLeaveOrDelete(chat);
                            onClose();
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="flex-1 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('Да, удалить')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : !confirmLeaveOpen ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmLeaveOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-500/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('Покинуть группу')}</span>
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2.5">
                <p className="text-xs text-red-700 dark:text-red-300 font-medium">
                  {t('Вы уверены, что хотите покинуть «{name}»?', { name: chat.name })}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmLeaveOpen(false)}
                    className="flex-1 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                  >
                    {t('Отмена')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onLeaveOrDelete(chat);
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex-1 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t('Покинуть')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
