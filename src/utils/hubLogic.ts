import type {
  AccentColorId,
  CardRadius,
  ChatMessage,
  Course,
  FontOptionId,
  FontSizePresetId,
  HubState,
  Notice,
  NoticeViewMode,
  PastelTone,
  ResourceFileType,
  ReviewItem,
  ThemeMode,
  UiStyle,
  UsefulLink,
} from '../types';

export interface FontSizePreset {
  id: FontSizePresetId;
  shortLabel: string;
  label: string;
  scale: number;
  percentLabel: string;
}

export const FONT_SIZE_PRESETS: FontSizePreset[] = [
  { id: 'small', shortLabel: 'S', label: 'Small', scale: 0.94, percentLabel: '94%' },
  { id: 'default', shortLabel: 'M', label: 'Default', scale: 1, percentLabel: '100%' },
  { id: 'large', shortLabel: 'L', label: 'Larger', scale: 1.08, percentLabel: '108%' },
  { id: 'xlarge', shortLabel: 'XL', label: 'Extra Large', scale: 1.16, percentLabel: '116%' },
];

export function resolveFontSizePreset(id: string | undefined): FontSizePreset {
  return FONT_SIZE_PRESETS.find((p) => p.id === id) || FONT_SIZE_PRESETS[1];
}

export function resolveThemeMode(mode: string | undefined): ThemeMode {
  if (mode === 'dark' || mode === 'system') return mode;
  return 'light';
}

export function getEffectiveThemeMode(
  mode: ThemeMode | string | undefined,
  systemPrefersDark: boolean
): 'light' | 'dark' {
  const resolved = resolveThemeMode(mode);
  if (resolved === 'system') return systemPrefersDark ? 'dark' : 'light';
  return resolved;
}

export const UI_SCALE_MIN = 70;
export const UI_SCALE_MAX = 125;

export interface UiStyleOption {
  id: UiStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const UI_STYLE_OPTIONS: UiStyleOption[] = [
  {
    id: 'google',
    label: 'Google Material 3',
    shortLabel: 'Material 3',
    description: 'Clean tonal surfaces, soft elevation & crisp geometry',
  },
  {
    id: 'apple',
    label: 'Apple Liquid Glass',
    shortLabel: 'Liquid Glass',
    description: 'Translucent frosted glass & ambient light depth',
  },
  {
    id: 'minimal',
    label: 'Minimal Crisp',
    shortLabel: 'Minimal',
    description: 'Flat editorial cards, sharp hairlines & calm whitespace',
  },
  {
    id: 'soft',
    label: 'Soft Bento',
    shortLabel: 'Soft Bento',
    description: 'Gentle rounded cards, warm muted tones & subtle shadows',
  },
];

export const DEFAULT_UI_SETTINGS = {
  uiStyle: 'google' as UiStyle,
  themeMode: 'light' as ThemeMode,
  uiScale: 90,
  fontFamily: 'system' as FontOptionId,
  accentColor: 'blue' as AccentColorId,
  density: 'compact' as const,
  glassOpacity: 62,
  glassBlur: 22,
  glassBorderStrength: 100,
  ambientGlow: 72,
  cardRadius: 'rounded' as CardRadius,
  defaultNoticeView: 'list' as NoticeViewMode,
  showCourseCodeOnNotices: false,
  showRecentlyViewed: true,
  recentlyViewedTitle: 'Recently Viewed',
  recentlyViewedPosition: 'middle' as const,
  trashRetentionDays: 30,
  storageLimitMb: 15360,
};

export function resolveUiStyle(style: string | undefined): UiStyle {
  if (style === 'apple' || style === 'minimal' || style === 'soft' || style === 'google') {
    return style;
  }
  return 'google';
}

export function resolveUiScale(scale: number | undefined): number {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return 90;
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, Math.round(scale)));
}

export function resolveGlassOpacity(val: number | undefined): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 62;
  return Math.min(100, Math.max(40, Math.round(val)));
}

export function resolveGlassBlur(val: number | undefined): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 22;
  return Math.min(36, Math.max(0, Math.round(val)));
}

export function resolveGlassBorderStrength(val: number | undefined): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 100;
  return Math.min(100, Math.max(0, Math.round(val)));
}

export function resolveAmbientGlow(val: number | undefined): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 72;
  return Math.min(100, Math.max(0, Math.round(val)));
}

export function resolveCardRadius(val: string | undefined): CardRadius {
  if (val === 'sharp' || val === 'pill') return val;
  return 'rounded';
}

export function resolveCardRadiusPx(val: string | undefined): number {
  const mode = resolveCardRadius(val);
  if (mode === 'sharp') return 14;
  if (mode === 'pill') return 32;
  return 26;
}

export function resolveDefaultNoticeView(val: string | undefined): NoticeViewMode {
  return val === 'timeline' ? 'timeline' : 'list';
}

export function canEditNotice(
  notice: Notice,
  userUid: string | null | undefined,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  if (notice.deleted) return false;
  return Boolean(userUid);
}

export function canSoftDeleteNotice(
  notice: Notice,
  userUid: string | null | undefined,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  if (notice.deleted) return false;
  return Boolean(userUid);
}

export function formatNoticeCourseLabel(
  notice: Notice,
  courses: Course[],
  showCourseCode = false
): string {
  if (notice.scope !== 'course' || !notice.courseId) return notice.badgeLabel;
  const crs = courses.find((c) => c.id === notice.courseId);
  if (!crs) return notice.badgeLabel;
  return showCourseCode ? `${crs.name} (${crs.code})` : crs.name;
}

export function computeGlassCssVars(
  settings: {
    glassOpacity?: number;
    glassBlur?: number;
    glassBorderStrength?: number;
    ambientGlow?: number;
    cardRadius?: string;
  },
  themeMode: ThemeMode,
  uiStyle: UiStyle
): Record<string, string> {
  const opacityPct = resolveGlassOpacity(settings.glassOpacity);
  const blurPx = resolveGlassBlur(settings.glassBlur);
  const borderPct = resolveGlassBorderStrength(settings.glassBorderStrength);
  const glowPct = resolveAmbientGlow(settings.ambientGlow);
  const radiusPx = resolveCardRadiusPx(settings.cardRadius);

  const vars: Record<string, string> = {
    '--hub-card-radius': `${radiusPx}px`,
  };

  if (uiStyle !== 'apple') {
    vars['--hub-glass-blur'] = '0px';
    vars['--hub-glow-opacity'] = uiStyle === 'soft' ? '0.35' : '0';
    return vars;
  }

  const alpha = opacityPct / 100;
  const strongAlpha = Math.min(0.96, alpha + 0.16);
  const softAlpha = Math.max(0.14, alpha - 0.16);
  const popoverAlpha = Math.min(0.98, alpha + 0.24);
  const borderFactor = borderPct / 100;

  vars['--hub-glass-blur'] = `${blurPx}px`;
  vars['--hub-glow-opacity'] = (glowPct / 100).toFixed(2);

  if (themeMode === 'dark') {
    // Pure AMOLED black base — zero tinted navy/greyish dark glass
    vars['--hub-surface'] = `rgba(0, 0, 0, ${Math.max(0.86, alpha).toFixed(2)})`;
    vars['--hub-surface-strong'] = '#000000';
    vars['--hub-surface-soft'] = 'rgba(255, 255, 255, 0.05)';
    vars['--hub-popover-bg'] = '#050505';
    vars['--hub-border'] = `rgba(255, 255, 255, ${(0.16 * borderFactor).toFixed(3)})`;
    vars['--hub-border-subtle'] = `rgba(255, 255, 255, ${(0.1 * borderFactor).toFixed(3)})`;
    vars['--hub-glow-opacity'] = '0';
  } else {
    vars['--hub-surface'] = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    vars['--hub-surface-strong'] = `rgba(255, 255, 255, ${strongAlpha.toFixed(2)})`;
    vars['--hub-surface-soft'] = `rgba(255, 255, 255, ${softAlpha.toFixed(2)})`;
    vars['--hub-popover-bg'] = `rgba(255, 255, 255, ${popoverAlpha.toFixed(2)})`;
    vars['--hub-border'] = `rgba(15, 23, 42, ${(0.12 * borderFactor).toFixed(3)})`;
    vars['--hub-border-subtle'] = `rgba(15, 23, 42, ${(0.08 * borderFactor).toFixed(3)})`;
  }

  return vars;
}

export const FONT_STACKS: Record<FontOptionId, { label: string; stack: string }> = {
  system: {
    label: 'Apple Sans',
    stack: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif',
  },
  'tw-cen': {
    label: 'Tw Cen MT',
    stack: '"Tw Cen MT", "Century Gothic", "Avenir Next", "Trebuchet MS", Arial, sans-serif',
  },
  'century-gothic': {
    label: 'Century Gothic',
    stack: '"Century Gothic", "Tw Cen MT", "Avenir Next", Arial, sans-serif',
  },
  arial: {
    label: 'Arial',
    stack: 'Arial, Helvetica, "Trebuchet MS", sans-serif',
  },
  georgia: {
    label: 'Georgia',
    stack: 'Georgia, "Times New Roman", serif',
  },
};

export const ACCENT_SWATCHES: Record<
  AccentColorId,
  {
    label: string;
    main: string;
    hover: string;
    soft: string;
    mainDark: string;
    hoverDark: string;
    softDark: string;
  }
> = {
  blue: {
    label: 'Apple Blue',
    main: '#007aff',
    hover: '#0062d1',
    soft: 'rgba(0, 122, 255, 0.13)',
    mainDark: '#3b9cff',
    hoverDark: '#5caeff',
    softDark: 'rgba(59, 156, 255, 0.2)',
  },
  green: {
    label: 'Agri Green',
    main: '#16a34a',
    hover: '#13853c',
    soft: 'rgba(22, 163, 74, 0.13)',
    mainDark: '#4ade80',
    hoverDark: '#6ee7a0',
    softDark: 'rgba(74, 222, 128, 0.18)',
  },
  purple: {
    label: 'Iris Purple',
    main: '#6b52e8',
    hover: '#563fd0',
    soft: 'rgba(107, 82, 232, 0.13)',
    mainDark: '#a78bfa',
    hoverDark: '#c4b5fd',
    softDark: 'rgba(167, 139, 250, 0.2)',
  },
  amber: {
    label: 'Harvest Amber',
    main: '#d4940d',
    hover: '#b57c08',
    soft: 'rgba(217, 119, 6, 0.14)',
    mainDark: '#fbbf24',
    hoverDark: '#fcd34d',
    softDark: 'rgba(251, 191, 36, 0.18)',
  },
  rose: {
    label: 'Terracotta Rose',
    main: '#dc4242',
    hover: '#bf3232',
    soft: 'rgba(220, 66, 66, 0.13)',
    mainDark: '#f87171',
    hoverDark: '#fca5a5',
    softDark: 'rgba(248, 113, 113, 0.2)',
  },
};

const TONE_CYCLE: PastelTone[] = ['green', 'amber', 'blue', 'purple', 'red'];

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface CountdownInfo {
  expired: boolean;
  label: string;
  urgent: boolean;
  remainingMs: number;
}

export function formatCountdown(expiresAt: string | undefined, nowMs: number): CountdownInfo | null {
  if (!expiresAt) return null;
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - nowMs;
  if (diff <= 0) {
    return { expired: true, label: 'Expired', urgent: true, remainingMs: 0 };
  }

  const totalSec = Math.ceil(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  let label: string;
  if (days > 0) {
    label = `${days}d ${hours}h left`;
  } else if (hours > 0) {
    label = `${hours}h ${String(minutes).padStart(2, '0')}m left`;
  } else {
    label = `${minutes}:${String(seconds).padStart(2, '0')} left`;
  }

  return {
    expired: false,
    label,
    urgent: diff <= 1000 * 60 * 60, // <= 1 hour
    remainingMs: diff,
  };
}

/**
 * Returns the unified Due timestamp for a notice (merged deadline & auto-expire time).
 */
export function getNoticeDueAt(notice: Notice): string | undefined {
  return notice.deadlineAt || notice.expiresAt || undefined;
}

/**
 * Pure transition that moves any active notice whose due time (deadlineAt/expiresAt) <= nowMs into History.
 * Returns original array reference if nothing changed to avoid redundant renders.
 */
export function expireDueNotices(
  notices: Notice[],
  nowMs: number
): { notices: Notice[]; newlyExpired: Notice[] } {
  let changed = false;
  const newlyExpired: Notice[] = [];
  const next = notices.map((n) => {
    const dueAt = getNoticeDueAt(n);
    if (n.archived || !dueAt) return n;
    const target = new Date(dueAt).getTime();
    if (!Number.isNaN(target) && target <= nowMs) {
      changed = true;
      const updated: Notice = {
        ...n,
        archived: true,
        archivedAt: new Date(nowMs).toISOString(),
        archivedReason: 'expired',
      };
      newlyExpired.push(updated);
      return updated;
    }
    return n;
  });
  return { notices: changed ? next : notices, newlyExpired };
}

/**
 * Parses lines like "Soil Science II, 0813-2207" or "Agronomy - 0811-2101" into Course objects.
 */
export function parseBatchCourses(
  rawText: string,
  semesterId: string,
  existingCount = 0
): Course[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines
    .map((line, index) => {
      const match = line.split(/[,|–—]|(?:\s-\s)/).map((p) => p.trim());
      const name = match[0] || '';
      const code = match[1] || `0811-${2100 + existingCount + index + 1}`;
      if (!name) return null;
      const words = name.split(/\s+/).filter(Boolean);
      const shortLabel = words.length > 2 ? words.slice(0, 2).join(' ') : name;
      const tone = TONE_CYCLE[(existingCount + index) % TONE_CYCLE.length];
      return {
        id: generateId('crs'),
        semesterId,
        name,
        code,
        shortLabel,
        tone,
        instructor: 'Department Faculty',
        credits: 3,
        description: `Course materials, notices, lab sheets, and study guides for ${name}.`,
      } satisfies Course;
    })
    .filter((c): c is Course => c !== null);
}

export function inferFileType(fileNameOrUrl: string): ResourceFileType {
  const clean = fileNameOrUrl.toLowerCase().split('?')[0];
  if (clean.endsWith('.pdf')) return 'PDF';
  if (clean.endsWith('.ppt') || clean.endsWith('.pptx')) return 'PPTX';
  if (clean.endsWith('.doc') || clean.endsWith('.docx') || clean.endsWith('.txt') || clean.endsWith('.md'))
    return 'DOCX';
  if (
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg') ||
    clean.endsWith('.png') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.gif') ||
    clean.endsWith('.heic')
  )
    return 'IMG';
  if (
    clean.endsWith('.mp4') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.webm') ||
    clean.endsWith('.mkv')
  )
    return 'VIDEO';
  return 'LINK';
}

export function isItemExpired(expiresAt: string | undefined, nowMs: number): boolean {
  if (!expiresAt) return false;
  const ts = new Date(expiresAt).getTime();
  return Number.isFinite(ts) && ts <= nowMs;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Extracts the first non-empty line of a notice body to use as the notice title.
 */
export function extractFirstLineTitle(body: string, maxLen = 140): string {
  const firstLine = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return '';
  if (firstLine.length <= maxLen) return firstLine;
  return `${firstLine.slice(0, maxLen - 1).trimEnd()}…`;
}

export type FileSortOption =
  | 'newest'
  | 'oldest'
  | 'name-asc'
  | 'name-desc'
  | 'size-desc'
  | 'type-asc';

export const FILE_SORT_OPTIONS: ReadonlyArray<{ id: FileSortOption; label: string }> = [
  { id: 'newest', label: 'Newest first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'name-asc', label: 'Name (A–Z)' },
  { id: 'name-desc', label: 'Name (Z–A)' },
  { id: 'size-desc', label: 'Largest size' },
  { id: 'type-asc', label: 'File type' },
];

export function parseSizeToBytes(sizeLabel?: string): number {
  if (!sizeLabel) return 0;
  const match = sizeLabel.trim().match(/^([\d.,]+)\s*(b|bytes?|kb|mb|gb)$/i);
  if (!match) return 0;
  const num = Number.parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  const unit = match[2].toLowerCase();
  if (unit.startsWith('g')) return num * 1024 * 1024 * 1024;
  if (unit.startsWith('m')) return num * 1024 * 1024;
  if (unit.startsWith('k')) return num * 1024;
  return num;
}

export function sortFiles<
  T extends {
    title: string;
    fileType: string;
    sizeLabel?: string;
    createdAt?: string;
    uploadedAt?: string;
  }
>(items: T[], sortBy: FileSortOption): T[] {
  const getTime = (it: T) => {
    const raw = it.createdAt || it.uploadedAt || '';
    const ts = new Date(raw).getTime();
    return Number.isFinite(ts) ? ts : 0;
  };

  return [...items].sort((a, b) => {
    switch (sortBy) {
      case 'oldest':
        return getTime(a) - getTime(b);
      case 'name-asc':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      case 'name-desc':
        return b.title.localeCompare(a.title, undefined, { sensitivity: 'base' });
      case 'size-desc': {
        const diff = parseSizeToBytes(b.sizeLabel) - parseSizeToBytes(a.sizeLabel);
        return diff !== 0 ? diff : getTime(b) - getTime(a);
      }
      case 'type-asc': {
        const diff = a.fileType.localeCompare(b.fileType);
        return diff !== 0 ? diff : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      }
      case 'newest':
      default:
        return getTime(b) - getTime(a);
    }
  });
}

export interface SearchResults {
  courses: Course[];
  notices: Notice[];
  resources: HubState['resources'];
  tips: HubState['tips'];
  links: UsefulLink[];
  total: number;
}

export function searchHub(state: HubState, rawQuery: string): SearchResults {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return { courses: [], notices: [], resources: [], tips: [], links: [], total: 0 };
  }

  const courses = state.courses.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      c.instructor.toLowerCase().includes(q)
  );
  const notices = state.notices.filter(
    (n) =>
      !n.deleted &&
      (n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.badgeLabel.toLowerCase().includes(q) ||
        n.sourceLabel.toLowerCase().includes(q) ||
        (n.authorName || '').toLowerCase().includes(q) ||
        (n.attachments || []).some(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            (a.fileName || '').toLowerCase().includes(q)
        ))
  );
  const resources = state.resources.filter(
    (r) =>
      !r.deleted &&
      (r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.fileType.toLowerCase().includes(q) ||
        (r.fileName || '').toLowerCase().includes(q))
  );
  const tips = state.tips.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.summary.toLowerCase().includes(q) ||
      t.content.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
  );
  const links = state.links.filter(
    (l) =>
      l.name.toLowerCase().includes(q) ||
      l.category.toLowerCase().includes(q) ||
      (l.description || '').toLowerCase().includes(q)
  );

  return {
    courses,
    notices,
    resources,
    tips,
    links,
    total: courses.length + notices.length + resources.length + tips.length + links.length,
  };
}

export type HomeNoticeFilter = 'all' | 'general' | 'course';

export function sortNoticesPinnedFirst(notices: Notice[]): Notice[] {
  return [...notices].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });
}

export function filterHomeNotices(notices: Notice[], filter: HomeNoticeFilter): Notice[] {
  if (filter === 'general') return notices.filter((n) => n.scope === 'general');
  if (filter === 'course') return notices.filter((n) => n.scope === 'course');
  return notices;
}

export function filterHomeResources(
  resources: HubState['resources'],
  courseFilter: string
): HubState['resources'] {
  const ordered = [
    ...resources.filter((r) => r.featured),
    ...resources.filter((r) => !r.featured),
  ];
  if (courseFilter === 'all') return ordered;
  if (courseFilter === 'general') return ordered.filter((r) => !r.courseId);
  return ordered.filter((r) => r.courseId === courseFilter);
}

/**
 * Non-destructively migrates older saved localStorage states (version < 2) so
 * returning users automatically see seeded PDF/DOCX/PPTX notice attachments
 * and extra Fall 2026 sample resources without losing custom edits, pins, or theme.
 */
export function migrateHubState(loaded: HubState, seed: HubState): HubState {
  if ((loaded.version || 1) >= 2) return loaded;

  const seedNoticeMap = new Map(seed.notices.map((n) => [n.id, n]));
  const migratedNotices = loaded.notices.map((notice) => {
    const seedNotice = seedNoticeMap.get(notice.id);
    if (!seedNotice?.attachments || seedNotice.attachments.length === 0) return notice;

    const currentAttachments = notice.attachments || [];
    const existingAttIds = new Set(currentAttachments.map((a) => a.id));
    const missingSeedAttachments = seedNotice.attachments.filter(
      (a) => !existingAttIds.has(a.id)
    );
    if (missingSeedAttachments.length === 0) return notice;

    return {
      ...notice,
      attachments: [...currentAttachments, ...missingSeedAttachments],
    };
  });

  const existingResIds = new Set(loaded.resources.map((r) => r.id));
  const extraSeedResources = seed.resources.filter(
    (r) =>
      (r.id === 'res-soil-lab-manual' || r.id === 'res-agro-rotation') &&
      !existingResIds.has(r.id)
  );

  return {
    ...loaded,
    version: 2,
    notices: migratedNotices,
    resources: extraSeedResources.length > 0 ? [...loaded.resources, ...extraSeedResources] : loaded.resources,
  };
}

export function slugifyPageTitle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || `page-${Date.now().toString(36)}`;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript):/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed, 'https://example.com');
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('data:') || trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  return `https://${trimmed}`;
}

export function applyApprovedReview(state: HubState, reviewId: string): HubState {
  const review = state.reviews.find((r) => r.id === reviewId);
  if (!review || review.status !== 'pending') return state;

  const reviews: ReviewItem[] = state.reviews.map((r) =>
    r.id === reviewId ? { ...r, status: 'approved' } : r
  );

  let notices = state.notices;
  let resources = state.resources;
  let tips = state.tips;
  let links = state.links;
  let pages = state.pages || [];
  const nowIso = new Date().toISOString();
  const submitterLabel = review.studentId
    ? `${review.submittedBy} (${review.studentId})`
    : review.submittedBy;

  if (review.kind === 'edit_request' && review.targetId) {
    if (review.entityType === 'notice') {
      notices = notices.map((n) =>
        n.id === review.targetId
          ? {
              ...n,
              title: review.payload.title || n.title,
              body: review.payload.body || n.body,
            }
          : n
      );
    } else if (review.entityType === 'resource') {
      resources = resources.map((res) =>
        res.id === review.targetId
          ? {
              ...res,
              title: review.payload.title || res.title,
              description: review.payload.description || res.description,
              url: review.payload.url ? normalizeUrl(review.payload.url) : res.url,
            }
          : res
      );
    } else if (review.entityType === 'tip') {
      tips = tips.map((t) =>
        t.id === review.targetId
          ? {
              ...t,
              title: review.payload.title || t.title,
              content: review.payload.content || t.content,
              summary: review.payload.summary || t.summary,
            }
          : t
      );
    } else if (review.entityType === 'page') {
      pages = pages.map((p) =>
        p.id === review.targetId
          ? {
              ...p,
              title: review.payload.title || p.title,
              body: review.payload.body || p.body,
              updatedAt: nowIso,
            }
          : p
      );
    }
  } else if (review.kind === 'contribution') {
    const courseId = review.payload.courseId || undefined;
    const course = courseId ? state.courses.find((c) => c.id === courseId) : undefined;
    const fileUrl = review.payload.url ? normalizeUrl(review.payload.url) : '';
    const hasInline = Boolean(review.payload.dataContent);
    const hasDrive = Boolean(review.payload.driveFileId);
    const inferredType =
      (review.payload.fileType as ResourceFileType | undefined) ||
      inferFileType(review.payload.fileName || fileUrl);

    if (review.entityType === 'notice') {
      const attachments =
        fileUrl || hasInline
          ? [
              {
                id: generateId('att'),
                title: review.payload.fileName
                  ? review.payload.fileName.replace(/\.[^.]+$/, '')
                  : review.payload.title || review.title,
                fileType: inferredType,
                sizeLabel: review.payload.sizeLabel || (hasInline || hasDrive ? 'Uploaded File' : 'External Link'),
                url: fileUrl,
                downloadUrl: review.payload.downloadUrl || undefined,
                driveFileId: review.payload.driveFileId || undefined,
                storageProvider: hasDrive ? ('drive' as const) : hasInline ? ('inline' as const) : ('link' as const),
                dataContent: review.payload.dataContent || undefined,
                fileName: review.payload.fileName || undefined,
                mimeType: review.payload.mimeType || undefined,
              },
            ]
          : undefined;
      notices = [
        {
          id: generateId('ntc'),
          semesterId: state.currentSemesterId,
          title: review.payload.title || review.title,
          body: review.payload.body || review.payload.description || review.summary,
          scope: course ? 'course' : 'general',
          courseId: course?.id,
          badgeLabel: course ? course.shortLabel : 'Student Post',
          tone: course ? course.tone : 'green',
          sourceLabel: submitterLabel,
          publishedAt: nowIso,
          archived: false,
          attachments,
        },
        ...notices,
      ];
    } else if (review.entityType === 'resource') {
      const finalUrl = fileUrl || (hasInline ? '' : 'https://diu.edu.bd');
      resources = [
        {
          id: generateId('res'),
          semesterId: state.currentSemesterId,
          courseId,
          title: review.payload.title || review.title,
          description: review.payload.description || review.summary,
          fileType: inferredType,
          sizeLabel:
            review.payload.sizeLabel ||
            (inferredType === 'LINK' ? 'External Link' : hasDrive ? 'Google Drive' : 'Shared File'),
          url: finalUrl,
          downloadUrl: review.payload.downloadUrl || undefined,
          driveFileId: review.payload.driveFileId || undefined,
          storageProvider: hasDrive ? 'drive' : hasInline ? 'inline' : 'link',
          dataContent: review.payload.dataContent || undefined,
          fileName: review.payload.fileName || undefined,
          mimeType: review.payload.mimeType || undefined,
          uploadedBy: submitterLabel,
          uploadedAt: nowIso,
          featured: false,
        },
        ...resources,
      ];
    } else if (review.entityType === 'tip') {
      tips = [
        {
          id: generateId('tip'),
          semesterId: state.currentSemesterId,
          courseId,
          title: review.payload.title || review.title,
          summary: review.payload.summary || review.summary,
          content: review.payload.content || review.summary,
          category: (review.payload.category as HubState['tips'][number]['category']) || 'Study Tip',
          tone: 'green',
          author: submitterLabel,
          createdAt: nowIso,
        },
        ...tips,
      ];
    } else if (review.entityType === 'link') {
      links = [
        {
          id: generateId('lnk'),
          name: review.payload.title || review.title,
          url: normalizeUrl(review.payload.url || 'https://diu.edu.bd'),
          category: (review.payload.category as UsefulLink['category']) || 'Research',
          tone: 'blue',
          iconKey: 'globe',
          courseId,
          description: review.payload.description || review.summary,
          showOnHome: false,
        },
        ...links,
      ];
    } else if (review.entityType === 'page') {
      const pageTitle = review.payload.title || review.title;
      const baseSlug = slugifyPageTitle(review.payload.slug || pageTitle);
      const uniqueSlug = pages.some((p) => p.slug === baseSlug)
        ? `${baseSlug}-${Math.random().toString(36).slice(2, 5)}`
        : baseSlug;
      const attachments =
        fileUrl || hasInline
          ? [
              {
                id: generateId('att'),
                title: review.payload.fileName
                  ? review.payload.fileName.replace(/\.[^.]+$/, '')
                  : pageTitle,
                fileType: inferredType,
                sizeLabel: review.payload.sizeLabel || (hasInline || hasDrive ? 'Uploaded File' : 'External Link'),
                url: fileUrl,
                downloadUrl: review.payload.downloadUrl || undefined,
                driveFileId: review.payload.driveFileId || undefined,
                storageProvider: hasDrive ? ('drive' as const) : hasInline ? ('inline' as const) : ('link' as const),
                dataContent: review.payload.dataContent || undefined,
                fileName: review.payload.fileName || undefined,
                mimeType: review.payload.mimeType || undefined,
              },
            ]
          : undefined;
      pages = [
        ...pages,
        {
          id: generateId('pg'),
          slug: uniqueSlug,
          title: pageTitle,
          subtitle: review.payload.subtitle || review.summary.slice(0, 140),
          body: review.payload.body || review.payload.content || review.summary,
          category: review.payload.category || 'Community',
          iconKey: 'file',
          tone: 'blue',
          showInNav: true,
          published: true,
          order: pages.length,
          attachments,
          createdBy: submitterLabel,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ];
    }
  }

  return {
    ...state,
    notices,
    resources,
    tips,
    links,
    pages,
    reviews,
    unreadNotificationIds: state.unreadNotificationIds.filter((id) => id !== reviewId),
  };
}

export function declineReview(state: HubState, reviewId: string): HubState {
  return {
    ...state,
    reviews: state.reviews.map((r) =>
      r.id === reviewId ? { ...r, status: 'declined' } : r
    ),
    unreadNotificationIds: state.unreadNotificationIds.filter((id) => id !== reviewId),
  };
}

export function buildBackupJson(state: HubState): string {
  return JSON.stringify(state, null, 2);
}

export function parseBackupJson(raw: string): HubState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<HubState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.semesters) ||
      !Array.isArray(parsed.courses) ||
      !Array.isArray(parsed.notices) ||
      !Array.isArray(parsed.resources) ||
      !Array.isArray(parsed.tips) ||
      !Array.isArray(parsed.links) ||
      !parsed.settings
    ) {
      return null;
    }
    return {
      ...(parsed as HubState),
      pages: Array.isArray(parsed.pages) ? parsed.pages : [],
    };
  } catch {
    return null;
  }
}

export function getToneStyles(tone: PastelTone, themeMode: ThemeMode = 'light'): {
  bg: string;
  text: string;
  iconBg: string;
  softBorder: string;
} {
  if (themeMode === 'dark') {
    switch (tone) {
      case 'blue':
        return {
          bg: 'rgba(59, 130, 246, 0.16)',
          text: '#93c5fd',
          iconBg: 'rgba(59, 130, 246, 0.24)',
          softBorder: 'rgba(147, 197, 253, 0.22)',
        };
      case 'green':
        return {
          bg: 'rgba(34, 197, 94, 0.16)',
          text: '#86efac',
          iconBg: 'rgba(34, 197, 94, 0.24)',
          softBorder: 'rgba(134, 239, 172, 0.22)',
        };
      case 'amber':
        return {
          bg: 'rgba(245, 158, 11, 0.16)',
          text: '#fcd34d',
          iconBg: 'rgba(245, 158, 11, 0.24)',
          softBorder: 'rgba(252, 211, 77, 0.22)',
        };
      case 'purple':
        return {
          bg: 'rgba(139, 92, 246, 0.18)',
          text: '#c4b5fd',
          iconBg: 'rgba(139, 92, 246, 0.26)',
          softBorder: 'rgba(196, 181, 253, 0.22)',
        };
      case 'red':
        return {
          bg: 'rgba(239, 68, 68, 0.17)',
          text: '#fca5a5',
          iconBg: 'rgba(239, 68, 68, 0.25)',
          softBorder: 'rgba(252, 165, 165, 0.22)',
        };
    }
  }

  switch (tone) {
    case 'blue':
      return {
        bg: 'rgba(224, 238, 255, 0.68)',
        text: '#0a58e6',
        iconBg: 'rgba(205, 226, 255, 0.78)',
        softBorder: 'rgba(255, 255, 255, 0.78)',
      };
    case 'green':
      return {
        bg: 'rgba(222, 247, 229, 0.68)',
        text: '#11803b',
        iconBg: 'rgba(198, 238, 210, 0.78)',
        softBorder: 'rgba(255, 255, 255, 0.78)',
      };
    case 'amber':
      return {
        bg: 'rgba(255, 243, 212, 0.72)',
        text: '#9e6804',
        iconBg: 'rgba(255, 231, 173, 0.78)',
        softBorder: 'rgba(255, 255, 255, 0.78)',
      };
    case 'purple':
      return {
        bg: 'rgba(236, 231, 255, 0.72)',
        text: '#583ed4',
        iconBg: 'rgba(222, 213, 255, 0.78)',
        softBorder: 'rgba(255, 255, 255, 0.78)',
      };
    case 'red':
      return {
        bg: 'rgba(255, 229, 229, 0.72)',
        text: '#c92f2f',
        iconBg: 'rgba(252, 208, 208, 0.78)',
        softBorder: 'rgba(255, 255, 255, 0.78)',
      };
  }
}

export async function compressBrandingImageToDataUrl(
  file: File,
  maxDim = 256,
  maxChars = 140_000
): Promise<string | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        const dims = [maxDim, Math.round(maxDim * 0.75), 128];
        for (const dim of dims) {
          const ratio = Math.min(1, dim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
          canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          // Try transparent WebP first (sharp + tiny + supports alpha)
          for (const q of [0.9, 0.78, 0.65]) {
            const webp = canvas.toDataURL('image/webp', q);
            if (webp.startsWith('data:image/webp') && webp.length <= maxChars) {
              URL.revokeObjectURL(objectUrl);
              resolve(webp);
              return;
            }
          }
          // Try PNG if small
          const png = canvas.toDataURL('image/png');
          if (png.length <= maxChars) {
            URL.revokeObjectURL(objectUrl);
            resolve(png);
            return;
          }
          // Fallback JPEG
          for (const q of [0.85, 0.7, 0.55]) {
            const jpg = canvas.toDataURL('image/jpeg', q);
            if (jpg.length <= maxChars) {
              URL.revokeObjectURL(objectUrl);
              resolve(jpg);
              return;
            }
          }
        }
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export function isChatMessagePinnedByAdmin(
  msg: Pick<ChatMessage, 'pinned' | 'pinnedBy' | 'pinnedByRole'>
): boolean {
  if (!msg.pinned) return false;
  return (
    msg.pinnedByRole === 'admin' ||
    (msg.pinnedBy || '').trim().toLowerCase() === 'admin'
  );
}

export function generateFolderSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashFolderPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic digest if Web Crypto subtle is unavailable (non-secure contexts)
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyFolderPassword(
  password: string,
  salt: string | undefined,
  expectedHash: string | undefined
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const computed = await hashFolderPassword(password, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}


