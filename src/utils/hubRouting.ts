import type { NavTab } from '../types';

export interface ParsedRoute {
  tab: NavTab;
  courseId: string | null;
  pageSlug: string | null;
  noticeId: string | null;
}

const VALID_TABS: NavTab[] = [
  'home',
  'courses',
  'notices',
  'chat',
  'notes',
  'questions',
  'recordings',
  'docbox',
  'photos',
  'teachers',
  'tools',
  'files',
  'share',
  'tips',
  'links',
  'storage',
  'activity',
  'notifications',
  'trash',
  'about',
  'settings',
  'page',
  'notice',
];

/**
 * Parses a URL hash (e.g. "#/notices", "#/courses/crs-soil-2207", "#/page/lab-rules", "#/notice/ntc-1")
 * into an active app tab and optional selected course ID, custom page slug, or notice ID.
 * Hash routing works on AI Studio, local dev, and InfinityFree subfolders without server rewrites.
 */
export function parseRouteHash(hash: string): ParsedRoute {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { tab: 'home', courseId: null, pageSlug: null, noticeId: null };

  const segments = cleaned.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  const head = segments[0]?.toLowerCase() as NavTab;

  if (!VALID_TABS.includes(head)) {
    return { tab: 'home', courseId: null, pageSlug: null, noticeId: null };
  }

  if (head === 'courses' && segments[1]) {
    return { tab: 'courses', courseId: segments[1], pageSlug: null, noticeId: null };
  }

  if (head === 'page' && segments[1]) {
    return { tab: 'page', courseId: null, pageSlug: segments[1].toLowerCase(), noticeId: null };
  }

  if (head === 'page') {
    return { tab: 'home', courseId: null, pageSlug: null, noticeId: null };
  }

  if (head === 'notice' && segments[1]) {
    return { tab: 'notice', courseId: null, pageSlug: null, noticeId: segments[1] };
  }

  if (head === 'notice') {
    return { tab: 'notices', courseId: null, pageSlug: null, noticeId: null };
  }

  return { tab: head, courseId: null, pageSlug: null, noticeId: null };
}

/**
 * Builds a canonical URL hash string for a given tab and optional course ID, custom page slug, or notice ID.
 */
export function buildRouteHash(
  tab: NavTab,
  courseId?: string | null,
  pageSlug?: string | null,
  noticeId?: string | null
): string {
  if (tab === 'home') return '#/';
  if (tab === 'courses' && courseId) {
    return `#/courses/${encodeURIComponent(courseId)}`;
  }
  if (tab === 'page' && pageSlug) {
    return `#/page/${encodeURIComponent(pageSlug)}`;
  }
  if (tab === 'notice' && noticeId) {
    return `#/notice/${encodeURIComponent(noticeId)}`;
  }
  return `#/${tab}`;
}

/** Builds a full shareable absolute URL for a notice or route hash. */
export function buildShareableUrl(hash: string): string {
  if (typeof window === 'undefined') return hash;
  const base = `${window.location.origin}${window.location.pathname}`;
  const cleanHash = hash.startsWith('#') ? hash : `#/${hash.replace(/^\/+/, '')}`;
  return `${base}${cleanHash}`;
}
