import type { RecentlyViewedItem } from '../types';

const MAX_RECENT_ITEMS = 24;
const GUEST_KEY = 'ag251_recently_viewed_guest';

function getStorage(uid?: string | null): { store: Storage | null; key: string } {
  if (typeof window === 'undefined') return { store: null, key: GUEST_KEY };
  if (uid) {
    return { store: window.localStorage, key: `ag251_recently_viewed_${uid}` };
  }
  return { store: window.sessionStorage, key: GUEST_KEY };
}

export function loadRecentlyViewed(uid?: string | null): RecentlyViewedItem[] {
  const { store, key } = getStorage(uid);
  if (!store) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is RecentlyViewedItem =>
          Boolean(it && typeof it.id === 'string' && typeof it.title === 'string' && typeof it.routeHash === 'string')
      )
      .slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

export function saveRecentlyViewed(items: RecentlyViewedItem[], uid?: string | null): void {
  const { store, key } = getStorage(uid);
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(items.slice(0, MAX_RECENT_ITEMS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function pushRecentlyViewed(
  current: RecentlyViewedItem[],
  next: Omit<RecentlyViewedItem, 'viewedAt'>,
  nowIso = new Date().toISOString()
): RecentlyViewedItem[] {
  const entry: RecentlyViewedItem = {
    id: next.id,
    kind: next.kind,
    title: next.title.trim().slice(0, 140),
    subtitle: next.subtitle ? next.subtitle.trim().slice(0, 120) : undefined,
    routeHash: next.routeHash,
    tone: next.tone,
    viewedAt: nowIso,
  };
  const deduped = current.filter((it) => !(it.kind === entry.kind && it.id === entry.id));
  return [entry, ...deduped].slice(0, MAX_RECENT_ITEMS);
}

export function clearRecentlyViewedStorage(uid?: string | null): void {
  const { store, key } = getStorage(uid);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // Ignore
  }
}
