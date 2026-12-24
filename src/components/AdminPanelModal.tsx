import {
  BadgeCheck,
  Ban,
  Check,
  ChevronDown,
  Flag,
  KeyRound,
  RefreshCw,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  ShieldOff,
  Snowflake,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdminLogDoc,
  Chat,
  PublicUser,
  ReportDoc,
  SUPER_ADMIN_HANDLE,
} from '../types';
import {
  AdminDashboardSnapshot,
  adminDeleteGroup,
  adminDeleteUserAccount,
  adminSetGroupFrozen,
  adminSetGroupVerified,
  fetchAdminDashboardData,
  resolveReport,
  revokeUserSessions,
  setUserAdminRole,
  setUserBanned,
  setUserStaffRole,
  setUserVerified,
} from '../services/messengerService';
import { getMillis } from '../utils/format';
import { UserAvatar } from './UserAvatar';
import { getLocale, useI18n } from '../i18n';
import { UserNameWithBadge } from './UserIdentity';

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: PublicUser;
  isSuperAdmin: boolean;
}

type AdminTab = 'dashboard' | 'users' | 'groups' | 'reports' | 'logs';

const ROLE_PRESETS = ['', 'админ', 'модер', 'саппорт', 'разраб'];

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

function formatShortTime(ts: unknown): string {
  const ms = getMillis(ts as Parameters<typeof getMillis>[0]);
  if (!ms) return '—';
  return new Date(ms).toLocaleString(getLocale(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminPanelModal = React.memo(function AdminPanelModal({
  open,
  onClose,
  currentUser,
  isSuperAdmin,
}: AdminPanelModalProps) {
  const { t, tp } = useI18n();
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminDashboardSnapshot>({
    users: [],
    emailsByUid: {},
    groups: [],
    adminUids: [],
    reports: [],
    logs: [],
  });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [userSearch, setUserSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<PublicUser | null>(null);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState<Chat | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const snap = await fetchAdminDashboardData();
      setData(snap);
      if (snap.warning) {
        setError(snap.warning);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Не удалось загрузить данные админ-панели. Проверьте права доступа.'),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    void loadData();
    setSelectedUserId(null);
    setConfirmDeleteUser(null);
    setConfirmDeleteGroup(null);
    setRoleMenuOpen(false);
  }, [open, loadData]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteUser) setConfirmDeleteUser(null);
        else if (confirmDeleteGroup) setConfirmDeleteGroup(null);
        else if (selectedUserId) setSelectedUserId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmDeleteUser, confirmDeleteGroup, selectedUserId, onClose]);

  const adminUidSet = useMemo(() => new Set(data.adminUids), [data.adminUids]);

  const kpis = useMemo(() => {
    const now = Date.now();
    const onlineCount = data.users.filter((u) => {
      if (u.isBanned || u.isDeleted) return false;
      const seenMs = getMillis(u.lastSeenAt);
      return Boolean(u.isOnline) && seenMs > 0 && now - seenMs < 120_000;
    }).length;
    const openReports = data.reports.filter((r) => r.status === 'open').length;
    return {
      totalUsers: data.users.length,
      onlineNow: onlineCount,
      totalGroups: data.groups.length,
      openReports,
    };
  }, [data]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase().replace(/^@+/, '');
    return data.users.filter((u) => {
      if (!q) return true;
      const email = (data.emailsByUid[u.uid] || '').toLowerCase();
      return (
        u.uid.toLowerCase().includes(q) ||
        (u.handle || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q) ||
        email.includes(q)
      );
    });
  }, [data.users, data.emailsByUid, userSearch]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase().replace(/^@+/, '');
    return data.groups.filter((g) => {
      if (!q) return true;
      return (
        g.id.toLowerCase().includes(q) ||
        (g.name || '').toLowerCase().includes(q) ||
        (g.handle || '').toLowerCase().includes(q)
      );
    });
  }, [data.groups, groupSearch]);

  const selectedUser = useMemo(
    () => data.users.find((u) => u.uid === selectedUserId) || null,
    [data.users, selectedUserId],
  );

  if (!open) return null;

  const flashNotice = (msg: string) => {
    setError('');
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 2500);
  };

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await loadData();
      flashNotice(okMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Ошибка выполнения действия'));
    } finally {
      setBusy(false);
    }
  };

  const handleResolveReportBan = async (rep: ReportDoc) => {
    setBusy(true);
    setError('');
    try {
      if (rep.targetType === 'user') {
        const u = data.users.find((x) => x.uid === rep.targetId);
        if (u) await setUserBanned(currentUser, u, true);
      } else {
        const g = data.groups.find((x) => x.id === rep.targetId);
        if (g) await adminSetGroupFrozen(currentUser, g, true);
      }
      await resolveReport(currentUser, rep, 'banned');
      await loadData();
      flashNotice(t('Выдан бан и жалоба закрыта'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Не удалось обработать жалобу'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-[920px] h-[90dvh] rounded-2xl bg-white dark:bg-[#111114] border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden animate-modal-pop">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-neutral-950 dark:text-neutral-50 truncate">
                {t('Админ-панель')}
              </h2>
              <p className="text-[11px] text-neutral-500 truncate">
                {isSuperAdmin ? t('Владелец (@{handle})', { handle: SUPER_ADMIN_HANDLE }) : t('Администратор')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={loading || busy}
              onClick={() => void loadData()}
              aria-label={t('Обновить')}
              title={t('Обновить')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Закрыть')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'dashboard' as const, label: t('Дашборд') },
            { id: 'users' as const, label: t('Пользователи ({count})', { count: data.users.length }) },
            { id: 'groups' as const, label: t('Группы ({count})', { count: data.groups.length }) },
            { id: 'reports' as const, label: t('Жалобы'), badge: kpis.openReports },
            { id: 'logs' as const, label: t('Логи') },
          ].map((tItem) => (
            <button
              key={tItem.id}
              type="button"
              onClick={() => {
                setTab(tItem.id);
                setError('');
                setRoleMenuOpen(false);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 ${
                tab === tItem.id
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <span>{tItem.label}</span>
              {typeof tItem.badge === 'number' && tItem.badge > 0 && (
                <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px]">
                  {tItem.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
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

          {/* 1. Дашборд */}
          {tab === 'dashboard' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: t('Всего юзеров'), value: kpis.totalUsers, icon: Users },
                  { label: t('Онлайн сейчас'), value: kpis.onlineNow, icon: Check },
                  { label: t('Всего групп'), value: kpis.totalGroups, icon: Shield },
                  { label: t('Открытые жалобы'), value: kpis.openReports, icon: Flag },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#16161B]"
                  >
                    <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 mb-2">
                      <span className="text-[11px] font-medium">{card.label}</span>
                      <card.icon className="w-4 h-4" />
                    </div>
                    <div className="text-2xl font-bold font-mono-tabular text-neutral-950 dark:text-white">
                      {card.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#141418] space-y-2">
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  {t('Последние действия администраторов')}
                </div>
                {data.logs.slice(0, 6).length === 0 ? (
                  <div className="text-xs text-neutral-500 py-3">{t('Пока нет записей в логах.')}</div>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {data.logs.slice(0, 6).map((l: AdminLogDoc) => (
                      <div key={l.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">@{l.adminHandle || 'admin'}</span>{' '}
                          <span className="text-neutral-500">· {l.action} ·</span>{' '}
                          <span>{l.targetName}</span>
                        </div>
                        <span className="text-[11px] text-neutral-400 font-mono-tabular shrink-0">
                          {formatShortTime(l.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Пользователи */}
          {tab === 'users' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  name="ishak_admin_user_search"
                  {...NO_AUTOFILL}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={t('Поиск по ID, @нику, имени или email...')}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
              </div>

              {selectedUser && (
                <div className="p-4 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#17171D] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={selectedUser.displayName}
                        src={selectedUser.photoURL}
                        color={selectedUser.avatarColor}
                        deleted={Boolean(selectedUser.isDeleted)}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          <UserNameWithBadge
                            name={selectedUser.displayName}
                            isVerified={selectedUser.isVerified}
                            staffRole={selectedUser.staffRole}
                            badgeSize={16}
                          />
                        </div>
                        <div className="text-xs text-neutral-500 font-mono-tabular truncate">
                          {selectedUser.handle ? `@${selectedUser.handle}` : t('без @ника')} ·{' '}
                          {data.emailsByUid[selectedUser.uid] || t('email скрыт')}
                        </div>
                        <div className="text-[11px] text-neutral-400 font-mono-tabular truncate">
                          ID: {selectedUser.uid}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserId(null);
                        setRoleMenuOpen(false);
                      }}
                      className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Status chips */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {selectedUser.handle === SUPER_ADMIN_HANDLE && (
                      <span className="px-2 py-0.5 rounded-md bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-semibold">
                        {t('Супер-админ')}
                      </span>
                    )}
                    {adminUidSet.has(selectedUser.uid) && (
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-400 font-medium">
                        {t('Админ панели')}
                      </span>
                    )}
                    {selectedUser.isBanned && (
                      <span className="px-2 py-0.5 rounded-md bg-red-500/15 text-red-600 dark:text-red-400 font-medium">
                        {t('Забанен')}
                      </span>
                    )}
                    {selectedUser.isDeleted && (
                      <span className="px-2 py-0.5 rounded-md bg-red-600 text-white font-medium">
                        {t('Удалён')}
                      </span>
                    )}
                  </div>

                  {/* 6 Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {isSuperAdmin && selectedUser.handle !== SUPER_ADMIN_HANDLE && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const has = adminUidSet.has(selectedUser.uid);
                          void runAction(
                            () => setUserAdminRole(currentUser, selectedUser, !has),
                            has ? t('Админка снята') : t('Админка выдана'),
                          );
                        }}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111115] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        {adminUidSet.has(selectedUser.uid) ? (
                          <ShieldOff className="w-3.5 h-3.5" />
                        ) : (
                          <Shield className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {adminUidSet.has(selectedUser.uid) ? t('Снять админку') : t('Выдать админку')}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy || selectedUser.handle === SUPER_ADMIN_HANDLE}
                      onClick={() =>
                        void runAction(
                          () => setUserBanned(currentUser, selectedUser, !selectedUser.isBanned),
                          selectedUser.isBanned ? t('Пользователь разбанен') : t('Пользователь забанен'),
                        )
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111115] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{selectedUser.isBanned ? t('Разбанить') : t('Забанить навсегда')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          () =>
                            setUserVerified(currentUser, selectedUser, !selectedUser.isVerified),
                          selectedUser.isVerified ? t('Галочка снята') : t('Галочка выдана'),
                        )
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111115] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      <BadgeCheck className="w-3.5 h-3.5 text-sky-500" />
                      <span>
                        {selectedUser.isVerified ? t('Снять галочку') : t('Выдать галочку')}
                      </span>
                    </button>

                    {/* Статус dropdown */}
                    <div className="relative">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRoleMenuOpen((v) => {
                            const next = !v;
                            if (next) {
                              setCustomRoleInput(selectedUser.staffRole || '');
                            }
                            return next;
                          });
                        }}
                        className="w-full flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111115] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <span className="truncate">
                          {t('Статус: {role}', { role: selectedUser.staffRole ? t(selectedUser.staffRole) : t('нет') })}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      </button>
                      {roleMenuOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-xl bg-white dark:bg-[#16161B] border border-neutral-200 dark:border-neutral-800 shadow-xl p-1.5 space-y-1">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const clean = customRoleInput.trim().slice(0, 24);
                              setRoleMenuOpen(false);
                              void runAction(
                                () => setUserStaffRole(currentUser, selectedUser, clean),
                                clean ? t('Статус «{role}» выдан', { role: t(clean) }) : t('Статус снят'),
                              );
                            }}
                            className="flex items-center gap-1 pb-1 border-b border-neutral-200/80 dark:border-neutral-800"
                          >
                            <input
                              type="text"
                              name="ishak_custom_staff_role"
                              {...NO_AUTOFILL}
                              maxLength={24}
                              value={customRoleInput}
                              onChange={(e) => setCustomRoleInput(e.target.value)}
                              placeholder={t('Свой статус...')}
                              className="min-w-0 flex-1 px-2 py-1 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0C0C0E] focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              aria-label={t('Сохранить статус')}
                              title={t('Сохранить статус')}
                              className="px-2 py-1 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-medium hover:opacity-90 cursor-pointer shrink-0"
                            >
                              {t('ОК')}
                            </button>
                          </form>
                          {ROLE_PRESETS.map((role) => (
                            <button
                              key={role || 'none'}
                              type="button"
                              onClick={() => {
                                setRoleMenuOpen(false);
                                void runAction(
                                  () => setUserStaffRole(currentUser, selectedUser, role),
                                  role ? t('Статус «{role}» выдан', { role: t(role) }) : t('Статус снят'),
                                );
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              {role ? t(role) : t('Без статуса')}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy || selectedUser.handle === SUPER_ADMIN_HANDLE}
                      onClick={() =>
                        void runAction(
                          () => revokeUserSessions(currentUser, selectedUser),
                          t('Все сессии пользователя сброшены'),
                        )
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111115] text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-40"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t('Сбросить сессии')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        busy ||
                        selectedUser.handle === SUPER_ADMIN_HANDLE ||
                        Boolean(selectedUser.isDeleted)
                      }
                      onClick={() => setConfirmDeleteUser(selectedUser)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{selectedUser.isDeleted ? t('Аккаунт удалён') : t('Удалить аккаунт')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Users table */}
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[560px]">
                  <thead className="bg-neutral-50 dark:bg-[#16161B] text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">{t('Пользователь')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('@ник')}</th>
                      <th className="px-3 py-2.5 font-medium">Email</th>
                      <th className="px-3 py-2.5 font-medium">{t('Статус')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {filteredUsers.map((u) => (
                      <tr
                        key={u.uid}
                        onClick={() => {
                          setSelectedUserId(u.uid);
                          setRoleMenuOpen(false);
                        }}
                        className={`cursor-pointer transition-colors ${
                          selectedUserId === u.uid
                            ? 'bg-neutral-100 dark:bg-[#1C1C23]'
                            : 'hover:bg-neutral-50 dark:hover:bg-[#16161B]'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              name={u.displayName}
                              src={u.photoURL}
                              color={u.avatarColor}
                              deleted={Boolean(u.isDeleted)}
                              size="sm"
                            />
                            <UserNameWithBadge
                              name={u.displayName}
                              isVerified={u.isVerified}
                              staffRole={u.staffRole}
                              badgeSize={14}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-neutral-500">
                          {u.handle ? `@${u.handle}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-neutral-500 truncate max-w-[180px]">
                          {data.emailsByUid[u.uid] || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          {u.isDeleted ? (
                            <span className="text-red-600 font-medium">{t('Удалён')}</span>
                          ) : u.isBanned ? (
                            <span className="text-red-500 font-medium">{t('Бан')}</span>
                          ) : adminUidSet.has(u.uid) || u.handle === SUPER_ADMIN_HANDLE ? (
                            <span className="text-sky-600 dark:text-sky-400 font-medium">{t('Админ')}</span>
                          ) : (
                            <span className="text-neutral-500">{t('Активен')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. Группы / Чаты */}
          {tab === 'groups' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  name="ishak_admin_group_search"
                  {...NO_AUTOFILL}
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder={t('Поиск группы по названию, @нику или ID...')}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0C0C0E] focus:outline-none focus:border-neutral-950 dark:focus:border-neutral-400"
                />
              </div>

              <div className="space-y-2">
                {filteredGroups.length === 0 ? (
                  <div className="py-8 text-center text-xs text-neutral-500">{t('Группы не найдены')}</div>
                ) : (
                  filteredGroups.map((g) => (
                    <div
                      key={g.id}
                      className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#16161B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          name={g.name}
                          src={g.avatarUrl}
                          color="#27272A"
                          kind="group"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            <UserNameWithBadge name={g.name} isVerified={g.verified} badgeSize={14} />
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono-tabular truncate">
                            {g.isPublic && g.handle ? `@${g.handle}` : t('Приватная')} ·{' '}
                            {tp('member', g.memberIds.length)}
                            {g.frozen ? ` · ${t('Заморожена')}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () => adminSetGroupVerified(currentUser, g, !g.verified),
                              g.verified ? t('Галочка снята с группы') : t('Группе выдана галочка'),
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-500" />
                          <span>{g.verified ? t('Снять галочку') : t('Галочка')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () => adminSetGroupFrozen(currentUser, g, !g.frozen),
                              g.frozen ? t('Группа разморожена') : t('Группа заморожена'),
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <Snowflake className="w-3.5 h-3.5" />
                          <span>{g.frozen ? t('Разморозить') : t('Заморозить')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteGroup(g)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-medium hover:bg-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('Удалить')}</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 4. Жалобы */}
          {tab === 'reports' && (
            <div className="space-y-2.5">
              {data.reports.length === 0 ? (
                <div className="py-10 text-center text-xs text-neutral-500">{t('Жалоб пока нет')}</div>
              ) : (
                data.reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#16161B] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
                          <span className="truncate">
                            {rep.targetType === 'user' ? t('Пользователь') : t('Группа')}: {rep.targetName}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          {t('От @{handle}', { handle: rep.reporterHandle || rep.reporterId })} · {formatShortTime(rep.createdAt)}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                          rep.status === 'open'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : rep.status === 'banned'
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {rep.status === 'open'
                          ? t('Открыта')
                          : rep.status === 'banned'
                            ? t('Выдан бан')
                            : t('Закрыта')}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-700 dark:text-neutral-300 bg-white dark:bg-[#0E0E12] rounded-lg px-3 py-2 border border-neutral-200 dark:border-neutral-800">
                      {rep.reason}
                    </p>

                    {rep.status === 'open' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleResolveReportBan(rep)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                        >
                          {t('В бан')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () => resolveReport(currentUser, rep, 'dismissed'),
                              t('Жалоба закрыта'),
                            )
                          }
                          className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          {t('Игнор / Закрыть')}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. Логи */}
          {tab === 'logs' && (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[560px]">
                <thead className="bg-neutral-50 dark:bg-[#16161B] text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">{t('Кто')}</th>
                    <th className="px-3 py-2.5 font-medium">{t('Над кем')}</th>
                    <th className="px-3 py-2.5 font-medium">{t('Действие')}</th>
                    <th className="px-3 py-2.5 font-medium">{t('Когда')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.logs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-neutral-500">
                        <ScrollText className="w-5 h-5 mx-auto mb-1 opacity-50" />
                        {t('Логов пока нет')}
                      </td>
                    </tr>
                  ) : (
                    data.logs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2.5 font-mono-tabular">@{l.adminHandle || 'admin'}</td>
                        <td className="px-3 py-2.5 font-medium">{l.targetName}</td>
                        <td className="px-3 py-2.5">
                          <div>{l.action}</div>
                          {l.details && (
                            <div className="text-[10px] text-neutral-500">{l.details}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono-tabular text-neutral-500 whitespace-nowrap">
                          {formatShortTime(l.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Confirm Delete User */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] rounded-2xl bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
            <h3 className="text-base font-semibold">{t('Удалить аккаунт?')}</h3>
            <p className="text-xs text-neutral-500">
              {confirmDeleteUser.handle
                ? t('Аккаунт @{handle} будет помечен удалённым, заблокирован и @ник освободится.', { handle: confirmDeleteUser.handle })
                : t('Этот аккаунт будет помечен удалённым, заблокирован и @ник освободится.')}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium cursor-pointer"
              >
                {t('Отмена')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const target = confirmDeleteUser;
                  setConfirmDeleteUser(null);
                  setSelectedUserId(null);
                  void runAction(
                    () => adminDeleteUserAccount(currentUser, target),
                    target.handle
                      ? t('Аккаунт @{handle} удалён', { handle: target.handle })
                      : t('Аккаунт удалён'),
                  );
                }}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t('Удалить')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Group */}
      {confirmDeleteGroup && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] rounded-2xl bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
            <h3 className="text-base font-semibold">{t('Удалить группу?')}</h3>
            <p className="text-xs text-neutral-500">
              {t('Группа «{name}» и вся история сообщений будут удалены навсегда.', { name: confirmDeleteGroup.name })}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteGroup(null)}
                className="flex-1 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium cursor-pointer"
              >
                {t('Отмена')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const target = confirmDeleteGroup;
                  setConfirmDeleteGroup(null);
                  void runAction(
                    () => adminDeleteGroup(currentUser, target),
                    t('Группа «{name}» удалена', { name: target.name }),
                  );
                }}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t('Удалить')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
