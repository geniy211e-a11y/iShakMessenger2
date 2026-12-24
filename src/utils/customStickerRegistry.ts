import { useEffect, useState } from 'react';
import { CustomSticker } from '../types';

const registryMap = new Map<string, CustomSticker>();
let orderedList: CustomSticker[] = [];
const listeners = new Set<() => void>();
let snapshotVersion = 0;

function notify(): void {
  snapshotVersion += 1;
  listeners.forEach((cb) => cb());
}

export function isCustomStickerId(val?: string | null): boolean {
  return typeof val === 'string' && /^cstk_[a-zA-Z0-9_-]{1,60}$/.test(val);
}

export function setCustomStickerRegistry(list: CustomSticker[]): void {
  registryMap.clear();
  for (const item of list) {
    if (item && item.id) {
      registryMap.set(item.id, item);
    }
  }
  orderedList = list;
  notify();
}

export function upsertCustomStickerInRegistry(item: CustomSticker): void {
  if (!item?.id) return;
  registryMap.set(item.id, item);
  const existsIdx = orderedList.findIndex((s) => s.id === item.id);
  if (existsIdx >= 0) {
    orderedList = [...orderedList.slice(0, existsIdx), item, ...orderedList.slice(existsIdx + 1)];
  } else {
    orderedList = [item, ...orderedList];
  }
  notify();
}

export function removeCustomStickerFromRegistry(id: string): void {
  if (!id) return;
  const existed = registryMap.delete(id);
  if (existed) {
    orderedList = orderedList.filter((s) => s.id !== id);
    notify();
  }
}

export function getCustomStickerById(id: string): CustomSticker | undefined {
  return registryMap.get(id);
}

export function getAllCustomStickers(): CustomSticker[] {
  return orderedList;
}

export function useCustomStickerVersion(): number {
  const [ver, setVer] = useState(snapshotVersion);
  useEffect(() => {
    const cb = () => setVer(snapshotVersion);
    listeners.add(cb);
    setVer(snapshotVersion);
    return () => {
      listeners.delete(cb);
    };
  }, []);
  return ver;
}

export function useCustomSticker(id: string | undefined): CustomSticker | undefined {
  useCustomStickerVersion();
  return id ? registryMap.get(id) : undefined;
}
