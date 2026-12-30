'use client';

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'mezmur-lyrics:pinned-queue:v1';
const CHANGE_EVENT = 'mezmur-lyrics:pinned-queue-change';
const EMPTY_IDS: string[] = [];

let cachedRaw: string | null | undefined = undefined;
let cachedIds: string[] = EMPTY_IDS;

function normalizeIdList(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of input) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function parseQueueParam(param: string | string[] | undefined): string[] {
  if (!param) return [];
  const raw = Array.isArray(param) ? param.join(',') : param;
  return normalizeIdList(raw.split(','));
}

export function readPinnedIds(): string[] {
  if (typeof window === 'undefined') {
    return EMPTY_IDS;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedIds;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedIds = EMPTY_IDS;
      return cachedIds;
    }
    const parsed = normalizeIdList(JSON.parse(raw));
    cachedIds = parsed.length > 0 ? parsed : EMPTY_IDS;
    return cachedIds;
  } catch {
    cachedRaw = null;
    cachedIds = EMPTY_IDS;
    return EMPTY_IDS;
  }
}

export function writePinnedIds(ids: string[]): void {
  if (typeof window === 'undefined') {
    return;
  }

  const normalized = normalizeIdList(ids);
  const serialized = JSON.stringify(normalized);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
  cachedRaw = serialized;
  cachedIds = normalized.length > 0 ? normalized : EMPTY_IDS;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function togglePinnedId(id: string): boolean {
  const current = readPinnedIds();
  if (current.includes(id)) {
    writePinnedIds(current.filter((item) => item !== id));
    return false;
  }
  writePinnedIds([...current, id]);
  return true;
}

export function removePinnedId(id: string): void {
  const current = readPinnedIds();
  if (!current.includes(id)) return;
  writePinnedIds(current.filter((item) => item !== id));
}

export function movePinnedId(id: string, direction: 'up' | 'down'): void {
  const current = [...readPinnedIds()];
  const index = current.indexOf(id);
  if (index === -1) return;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= current.length) return;

  [current[index], current[targetIndex]] = [current[targetIndex], current[index]];
  writePinnedIds(current);
}

export function clearPinnedIds(): void {
  writePinnedIds([]);
}

export function buildQueueShareUrl(ids: string[], origin?: string): string {
  const cleanIds = normalizeIdList(ids);
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  if (cleanIds.length === 0) {
    return `${base}/`;
  }
  const params = new URLSearchParams({ queue: cleanIds.join(',') });
  return `${base}/?${params.toString()}`;
}

export function buildPresentUrl(ids: string[]): string {
  const cleanIds = normalizeIdList(ids);
  if (cleanIds.length === 0) {
    return '/present';
  }
  const params = new URLSearchParams({ ids: cleanIds.join(',') });
  return `/present?${params.toString()}`;
}

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      cachedRaw = undefined;
      callback();
    }
  };

  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener('storage', handleStorage);
  };
}

function getServerSnapshot(): string[] {
  return EMPTY_IDS;
}

export function usePinnedQueue(): string[] {
  return useSyncExternalStore(subscribe, readPinnedIds, getServerSnapshot);
}
