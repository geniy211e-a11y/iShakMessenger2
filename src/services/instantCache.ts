import { Chat, Contact, Message, PublicUser } from '../types';

const LEGACY_CACHE_PREFIX = 'ishak_instant_cache_v1_';
const IDB_NAME = 'ishak_instant_cache_db_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'snapshots';

const MAX_CHATS = 50;
const MAX_CONTACTS = 50;
const MAX_CACHED_CHAT_THREADS = 10;
const MAX_MESSAGES_PER_THREAD = 80;
const MAX_DIR_ENTRIES = 160;
const MAX_INLINE_DATA_URL_LEN = 24000;

export interface AccountInstantSnapshot {
  uid: string;
  profile?: PublicUser;
  chats?: Chat[];
  contacts?: Contact[];
  userDirectory?: Record<string, PublicUser>;
  savedEmojiPackIds?: string[];
  savedEmojiIds?: string[];
  savedStickerPackIds?: string[];
  activeChatId?: string | null;
  messagesByChat?: Record<string, Message[]>;
  updatedAt: number;
}

const memorySnapshots = new Map<string, AccountInstantSnapshot>();
const messagesMemoryCache = new Map<string, Message[]>();
const pendingWrites = new Map<string, number>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let legacyPurged = false;

export function purgeLegacyLocalStorageCache(): void {
  if (legacyPurged || typeof localStorage === 'undefined') return;
  legacyPurged = true;
  try {
    const toDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LEGACY_CACHE_PREFIX)) {
        toDelete.push(key);
      }
    }
    for (const key of toDelete) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage access issues
  }
}

purgeLegacyLocalStorageCache();

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'uid' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGetSnapshot(uid: string): Promise<AccountInstantSnapshot | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise<AccountInstantSnapshot | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(uid);
      req.onsuccess = () => {
        const res = req.result as AccountInstantSnapshot | undefined;
        if (res && typeof res === 'object' && res.uid === uid) {
          resolve(res);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutSnapshot(snapshot: AccountInstantSnapshot): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteSnapshot(uid: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

function scheduleWrite(uid: string): void {
  const prevTimer = pendingWrites.get(uid);
  if (prevTimer !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(prevTimer);
  }
  const flush = () => {
    pendingWrites.delete(uid);
    const snap = memorySnapshots.get(uid);
    if (snap) {
      void idbPutSnapshot(snap);
    }
  };
  if (typeof window === 'undefined') {
    flush();
    return;
  }
  const timer = window.setTimeout(flush, 60);
  pendingWrites.set(uid, timer);
}

if (typeof window !== 'undefined') {
  const flushAll = () => {
    pendingWrites.forEach((timer, uid) => {
      window.clearTimeout(timer);
      pendingWrites.delete(uid);
      const snap = memorySnapshots.get(uid);
      if (snap) {
        void idbPutSnapshot(snap);
      }
    });
  };
  window.addEventListener('pagehide', flushAll);
}

function compactUser(user: PublicUser): PublicUser {
  const next: PublicUser = { ...user };
  if (typeof next.bannerURL === 'string' && next.bannerURL.length > MAX_INLINE_DATA_URL_LEN) {
    next.bannerURL = '';
  }
  if (typeof next.photoURL === 'string' && next.photoURL.length > MAX_INLINE_DATA_URL_LEN) {
    next.photoURL = '';
  }
  return next;
}

function compactMessage(msg: Message): Message {
  if (typeof msg.attachmentThumb === 'string' && msg.attachmentThumb.length > 24000) {
    return { ...msg, attachmentThumb: '' };
  }
  return msg;
}

function populateMessagesMemory(uid: string, snapshot: AccountInstantSnapshot): void {
  if (!snapshot.messagesByChat) return;
  Object.entries(snapshot.messagesByChat).forEach(([cid, msgs]) => {
    if (Array.isArray(msgs) && !messagesMemoryCache.has(`${uid}:${cid}`)) {
      messagesMemoryCache.set(`${uid}:${cid}`, msgs);
    }
  });
}

export function readAccountSnapshot(uid: string): AccountInstantSnapshot | null {
  if (!uid) return null;
  return memorySnapshots.get(uid) || null;
}

export async function hydrateAccountSnapshot(uid: string): Promise<AccountInstantSnapshot | null> {
  if (!uid) return null;
  const mem = memorySnapshots.get(uid);
  if (mem) return mem;

  const stored = await idbGetSnapshot(uid);
  if (!stored) return null;

  // Avoid overwriting newer in-memory mutations made while awaiting IDB
  const existingMem = memorySnapshots.get(uid);
  if (existingMem) {
    const merged: AccountInstantSnapshot = {
      ...stored,
      ...existingMem,
      uid,
      messagesByChat: {
        ...(stored.messagesByChat || {}),
        ...(existingMem.messagesByChat || {}),
      },
      updatedAt: Math.max(stored.updatedAt || 0, existingMem.updatedAt || 0),
    };
    memorySnapshots.set(uid, merged);
    populateMessagesMemory(uid, merged);
    return merged;
  }

  memorySnapshots.set(uid, stored);
  populateMessagesMemory(uid, stored);
  return stored;
}

export function patchAccountSnapshot(
  uid: string,
  patch: Partial<Omit<AccountInstantSnapshot, 'uid' | 'updatedAt'>>,
): void {
  if (!uid) return;
  const current = memorySnapshots.get(uid) || { uid, updatedAt: 0 };
  const next: AccountInstantSnapshot = {
    ...current,
    ...patch,
    uid,
    updatedAt: Date.now(),
  };

  if (patch.profile) {
    next.profile = compactUser(patch.profile);
  }
  if (patch.chats) {
    next.chats = patch.chats.slice(0, MAX_CHATS).map((c) =>
      typeof c.avatarUrl === 'string' && c.avatarUrl.length > MAX_INLINE_DATA_URL_LEN
        ? { ...c, avatarUrl: '' }
        : c,
    );
  }
  if (patch.contacts) {
    next.contacts = patch.contacts.slice(0, MAX_CONTACTS).map((c) =>
      typeof c.photoURL === 'string' && c.photoURL.length > MAX_INLINE_DATA_URL_LEN
        ? { ...c, photoURL: '' }
        : c,
    );
  }
  if (patch.userDirectory) {
    const entries = Object.entries(patch.userDirectory).slice(-MAX_DIR_ENTRIES);
    const compactDir: Record<string, PublicUser> = {};
    for (const [id, u] of entries) {
      if (u && typeof u === 'object') {
        compactDir[id] = compactUser(u);
      }
    }
    next.userDirectory = compactDir;
  }

  memorySnapshots.set(uid, next);
  scheduleWrite(uid);
}

export function readCachedMessages(uid: string, chatId: string): Message[] | null {
  if (!uid || !chatId) return null;
  const mem = messagesMemoryCache.get(`${uid}:${chatId}`);
  if (mem) return mem;
  const snap = memorySnapshots.get(uid);
  const stored = snap?.messagesByChat?.[chatId];
  if (Array.isArray(stored)) {
    messagesMemoryCache.set(`${uid}:${chatId}`, stored);
    return stored;
  }
  return null;
}

export async function hydrateCachedMessages(
  uid: string,
  chatId: string,
): Promise<Message[] | null> {
  const mem = readCachedMessages(uid, chatId);
  if (mem) return mem;
  const snap = await hydrateAccountSnapshot(uid);
  const stored = snap?.messagesByChat?.[chatId];
  if (Array.isArray(stored)) {
    messagesMemoryCache.set(`${uid}:${chatId}`, stored);
    return stored;
  }
  return null;
}

export function writeCachedMessages(uid: string, chatId: string, messages: Message[]): void {
  if (!uid || !chatId || chatId.startsWith('draft_')) return;
  const key = `${uid}:${chatId}`;
  messagesMemoryCache.set(key, messages);

  const current = memorySnapshots.get(uid) || { uid, updatedAt: 0 };
  const existingMap: Record<string, Message[]> = { ...(current.messagesByChat || {}) };
  delete existingMap[chatId];
  existingMap[chatId] = messages.slice(-MAX_MESSAGES_PER_THREAD).map(compactMessage);

  const keys = Object.keys(existingMap);
  if (keys.length > MAX_CACHED_CHAT_THREADS) {
    keys.slice(0, keys.length - MAX_CACHED_CHAT_THREADS).forEach((oldKey) => {
      delete existingMap[oldKey];
    });
  }

  memorySnapshots.set(uid, {
    ...current,
    uid,
    messagesByChat: existingMap,
    updatedAt: Date.now(),
  });
  scheduleWrite(uid);
}

export function removeCachedChat(uid: string, chatId: string): void {
  if (!uid || !chatId) return;
  messagesMemoryCache.delete(`${uid}:${chatId}`);
  const current = memorySnapshots.get(uid);
  if (!current) return;
  const nextChats = current.chats?.filter((c) => c.id !== chatId);
  const nextMsgs = current.messagesByChat ? { ...current.messagesByChat } : undefined;
  if (nextMsgs) {
    delete nextMsgs[chatId];
  }
  memorySnapshots.set(uid, {
    ...current,
    chats: nextChats,
    messagesByChat: nextMsgs,
    updatedAt: Date.now(),
  });
  scheduleWrite(uid);
}

export function clearCachedChatMessages(uid: string, chatId: string): void {
  if (!uid || !chatId) return;
  messagesMemoryCache.set(`${uid}:${chatId}`, []);
  const current = memorySnapshots.get(uid);
  if (!current) return;
  const nextChats = current.chats?.map((c) =>
    c.id === chatId
      ? {
          ...c,
          lastMessageText: '',
          lastMessageSenderId: '',
          lastMessageSenderName: '',
          pinnedMessageId: '',
          pinnedMessageText: '',
        }
      : c,
  );
  const nextMsgs = current.messagesByChat ? { ...current.messagesByChat, [chatId]: [] } : undefined;
  memorySnapshots.set(uid, {
    ...current,
    chats: nextChats,
    messagesByChat: nextMsgs,
    updatedAt: Date.now(),
  });
  scheduleWrite(uid);
}

export function clearAccountSnapshot(uid: string): void {
  if (!uid) return;
  const timer = pendingWrites.get(uid);
  if (timer !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(timer);
    pendingWrites.delete(uid);
  }
  memorySnapshots.delete(uid);
  const prefix = `${uid}:`;
  Array.from(messagesMemoryCache.keys()).forEach((k) => {
    if (k.startsWith(prefix)) messagesMemoryCache.delete(k);
  });
  void idbDeleteSnapshot(uid);
  try {
    localStorage.removeItem(`${LEGACY_CACHE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}
