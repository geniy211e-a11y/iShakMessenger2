import { purgeLegacyLocalStorageCache } from './instantCache';

export const DEFAULT_SLOT_ID = '[DEFAULT]';
const ACTIVE_SLOT_KEY = 'ishak_active_account_slot_v1';
const PREV_SLOT_KEY = 'ishak_prev_account_slot_v1';
const SAVED_ACCOUNTS_KEY = 'ishak_saved_accounts_v1';
const MAX_SAVED_PHOTO_DATA_URL_LEN = 32000;

export interface SavedAccountEntry {
  slotId: string;
  uid: string;
  email: string;
  displayName: string;
  handle: string;
  photoURL: string;
  avatarColor: string;
  nameColor?: string;
  nameFont?: string;
  badgeEmoji?: string;
  isVerified?: boolean;
  staffRole?: string;
  lastUsedAt: number;
}

function reclaimLocalStorageSpace(): void {
  purgeLegacyLocalStorageCache();
  try {
    // If an older emoji catalog cache filled localStorage, free it so account state always persists
    localStorage.removeItem('ishak_apple_emoji_cache_v2');
  } catch {
    // ignore
  }
}

function safeSetLocalStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    reclaimLocalStorageSpace();
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

export function getActiveAccountSlot(): string {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    if (raw && raw.trim()) return raw.trim();
  } catch {
    // ignore
  }
  return DEFAULT_SLOT_ID;
}

export function getPreviousAccountSlot(): string | null {
  try {
    const raw = localStorage.getItem(PREV_SLOT_KEY);
    if (raw && raw.trim()) return raw.trim();
  } catch {
    // ignore
  }
  return null;
}

export function clearPreviousAccountSlot(): void {
  try {
    localStorage.removeItem(PREV_SLOT_KEY);
  } catch {
    // ignore
  }
}

export function listSavedAccounts(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenUids = new Set<string>();
    const valid: SavedAccountEntry[] = [];
    for (const item of parsed) {
      if (
        !item ||
        typeof item.slotId !== 'string' ||
        !item.slotId.trim() ||
        typeof item.uid !== 'string' ||
        !item.uid.trim() ||
        typeof item.displayName !== 'string' ||
        typeof item.handle !== 'string'
      ) {
        continue;
      }
      if (seenUids.has(item.uid)) continue;
      seenUids.add(item.uid);
      valid.push({
        ...item,
        photoURL: typeof item.photoURL === 'string' ? item.photoURL : '',
      });
    }
    return valid.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  } catch {
    return [];
  }
}

function compactSavedEntry(item: SavedAccountEntry, maxDataUrlLen: number): SavedAccountEntry {
  if (
    typeof item.photoURL === 'string' &&
    item.photoURL.startsWith('data:') &&
    item.photoURL.length > maxDataUrlLen
  ) {
    return { ...item, photoURL: '' };
  }
  return item;
}

function writeSavedAccounts(list: SavedAccountEntry[]): void {
  const limited = list.slice(0, 10);
  const softCompacted = limited.map((item) => compactSavedEntry(item, MAX_SAVED_PHOTO_DATA_URL_LEN));
  if (safeSetLocalStorage(SAVED_ACCOUNTS_KEY, JSON.stringify(softCompacted))) {
    return;
  }
  const tightCompacted = limited.map((item) => compactSavedEntry(item, 4096));
  if (safeSetLocalStorage(SAVED_ACCOUNTS_KEY, JSON.stringify(tightCompacted))) {
    return;
  }
  const minimalCompacted = limited.map((item) => compactSavedEntry(item, 0));
  safeSetLocalStorage(SAVED_ACCOUNTS_KEY, JSON.stringify(minimalCompacted));
}

export function upsertSavedAccount(
  entry: Omit<SavedAccountEntry, 'slotId' | 'lastUsedAt'>,
  boundSlotId?: string,
): SavedAccountEntry[] {
  const slotId = (boundSlotId && boundSlotId.trim()) || getActiveAccountSlot();
  const existing = listSavedAccounts();
  const previousForUid = existing.find((item) => item.uid === entry.uid);
  const nextEntry: SavedAccountEntry = {
    ...previousForUid,
    ...entry,
    email: entry.email || previousForUid?.email || '',
    photoURL: entry.photoURL || previousForUid?.photoURL || '',
    slotId,
    lastUsedAt: Date.now(),
  };
  const filtered = existing.filter(
    (item) => item.uid !== entry.uid && item.slotId !== slotId,
  );
  const next = [nextEntry, ...filtered].slice(0, 10);
  writeSavedAccounts(next);
  return next;
}

export function removeSavedAccount(uid: string): SavedAccountEntry[] {
  const existing = listSavedAccounts();
  const next = existing.filter((item) => item.uid !== uid);
  writeSavedAccounts(next);
  return next;
}

export function setActiveAccountSlotRaw(slotId: string): boolean {
  return safeSetLocalStorage(ACTIVE_SLOT_KEY, slotId);
}

export function allocateFreshSlotId(existing: SavedAccountEntry[]): string {
  const used = new Set(existing.map((a) => a.slotId));
  let candidate = `acct_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  while (used.has(candidate) || candidate === DEFAULT_SLOT_ID) {
    candidate = `acct_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  return candidate;
}

export function switchToAccountSlot(slotId: string): void {
  const target = slotId && slotId.trim() ? slotId.trim() : DEFAULT_SLOT_ID;
  clearPreviousAccountSlot();
  setActiveAccountSlotRaw(target);
  window.location.reload();
}

export function startAddNewAccount(): void {
  const current = getActiveAccountSlot();
  safeSetLocalStorage(PREV_SLOT_KEY, current);
  const newSlot = allocateFreshSlotId(listSavedAccounts());
  setActiveAccountSlotRaw(newSlot);
  window.location.reload();
}

export function cancelAddAccount(): boolean {
  const prev = getPreviousAccountSlot();
  if (!prev) return false;
  clearPreviousAccountSlot();
  setActiveAccountSlotRaw(prev);
  window.location.reload();
  return true;
}
