import { PublicUser, TimestampLike } from '../types';
import { getLocale, tr, trCount } from '../i18n';

export function getMillis(ts?: TimestampLike | null): number {
  if (!ts) return Date.now();
  if ('toMillis' in ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if ('toDate' in ts && typeof ts.toDate === 'function') return ts.toDate().getTime();
  if ('seconds' in ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return Date.now();
}

export function formatMessageTime(ts?: TimestampLike | null): string {
  const date = new Date(getMillis(ts));
  return date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
}

export function getDateKey(ts?: TimestampLike | null): string {
  const d = new Date(getMillis(ts));
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatChatListTime(ts?: TimestampLike | null): string {
  if (!ts) return '';
  const date = new Date(getMillis(ts));
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

  if (key === todayKey) {
    return date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
  }
  if (key === yesterdayKey) {
    return tr('Вчера');
  }
  return date.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
}

export function formatDateDivider(ts?: TimestampLike | null): string {
  const date = new Date(getMillis(ts));
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

  if (key === todayKey) return tr('Сегодня');
  if (key === yesterdayKey) return tr('Вчера');

  return date.toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'I';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatCountRu(count: number, forms: [string, string, string]): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} ${forms[0]}`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} ${forms[1]}`;
  return `${count} ${forms[2]}`;
}

export const DELETED_ACCOUNT_NAME = 'Удаленный аккаунт';
export const DELETED_ACCOUNT_AVATAR_COLOR = '#71717A';

export function maskDeletedUser<T extends Partial<PublicUser>>(user: T): T {
  if (!user || !user.isDeleted) return user;
  return {
    ...user,
    displayName: DELETED_ACCOUNT_NAME,
    handle: '',
    bio: '',
    statusText: '',
    avatarColor: DELETED_ACCOUNT_AVATAR_COLOR,
    photoURL: '',
    nameColor: '',
    nameFont: '',
    badgeEmoji: '',
    bannerColor: '',
    bannerURL: '',
    isOnline: false,
    isVerified: false,
    staffRole: '',
  };
}

export function formatUserPresence(
  user?: PublicUser | null,
  nowMs = Date.now(),
): { online: boolean; label: string; restricted?: boolean } {
  if (!user) return { online: false, label: '' };
  if (user.isDeleted) {
    return { online: false, label: tr('аккаунт удалён'), restricted: true };
  }
  if (user.isBanned) {
    return { online: false, label: tr('аккаунт заблокирован'), restricted: true };
  }

  const lastSeenSource = user.lastSeenAt || user.updatedAt;
  if (!lastSeenSource) {
    return user.isOnline
      ? { online: true, label: tr('в сети') }
      : { online: false, label: tr('был(а) недавно') };
  }

  const lastSeenMs = getMillis(lastSeenSource);
  const diffMs = Math.max(0, nowMs - lastSeenMs);

  if (user.isOnline && diffMs < 95_000) {
    return { online: true, label: tr('в сети') };
  }

  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return { online: false, label: tr('был(а) только что') };
  }
  if (diffMin < 60) {
    return {
      online: false,
      label: tr('был(а) {duration} назад', { duration: trCount('minute', diffMin) }),
    };
  }

  const date = new Date(lastSeenMs);
  const now = new Date(nowMs);
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const timeStr = date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });

  if (dateKey === todayKey) {
    return { online: false, label: tr('был(а) сегодня в {time}', { time: timeStr }) };
  }
  if (dateKey === yesterdayKey) {
    return { online: false, label: tr('был(а) вчера в {time}', { time: timeStr }) };
  }
  if (date.getFullYear() === now.getFullYear()) {
    const dayMonth = date.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
    return { online: false, label: tr('был(а) {date} в {time}', { date: dayMonth, time: timeStr }) };
  }
  const fullDate = date.toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return { online: false, label: tr('был(а) {date}', { date: fullDate }) };
}
