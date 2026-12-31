import type {
  AccentColorId,
  CardRadius,
  DensityMode,
  FontOptionId,
  SiteSettings,
  ThemeMode,
  UiStyle,
} from '../types';

export interface VisitorPreferences {
  themeMode?: ThemeMode;
  uiStyle?: UiStyle;
  uiScale?: number;
  textScale?: number;
  density?: DensityMode;
  fontFamily?: FontOptionId;
  accentColor?: AccentColorId;
  glassOpacity?: number;
  glassBlur?: number;
  glassBorderStrength?: number;
  ambientGlow?: number;
  cardRadius?: CardRadius;
}

export const COSMETIC_SETTING_KEYS: ReadonlyArray<keyof VisitorPreferences> = [
  'themeMode',
  'uiStyle',
  'uiScale',
  'textScale',
  'density',
  'fontFamily',
  'accentColor',
  'glassOpacity',
  'glassBlur',
  'glassBorderStrength',
  'ambientGlow',
  'cardRadius',
];

const COSMETIC_KEY_SET = new Set<string>(COSMETIC_SETTING_KEYS);

export function splitCosmeticPatch(patch: Partial<SiteSettings>): {
  cosmetic: VisitorPreferences;
  nonCosmetic: Partial<SiteSettings>;
  hasCosmetic: boolean;
  hasNonCosmetic: boolean;
} {
  const cosmetic: Record<string, unknown> = {};
  const nonCosmetic: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(patch)) {
    if (COSMETIC_KEY_SET.has(key)) {
      cosmetic[key] = value;
    } else {
      nonCosmetic[key] = value;
    }
  }

  return {
    cosmetic: cosmetic as VisitorPreferences,
    nonCosmetic: nonCosmetic as Partial<SiteSettings>,
    hasCosmetic: Object.keys(cosmetic).length > 0,
    hasNonCosmetic: Object.keys(nonCosmetic).length > 0,
  };
}

const PREFS_KEY = 'diu_course_hub_visitor_prefs_v1';
const PINNED_FEATURES_KEY = 'ag251_pinned_home_features_v1';

export function loadVisitorPreferences(): VisitorPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const src = parsed as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    for (const key of COSMETIC_SETTING_KEYS) {
      if (src[key] !== undefined) clean[key] = src[key];
    }
    return clean as VisitorPreferences;
  } catch {
    return {};
  }
}

export function saveVisitorPreferences(prefs: VisitorPreferences): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearVisitorPreferences(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(PREFS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadPinnedHomeFeatures(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(PINNED_FEATURES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function savePinnedHomeFeatures(ids: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
    window.localStorage.setItem(PINNED_FEATURES_KEY, JSON.stringify(unique));
  } catch {
    // Ignore storage quota errors
  }
}

const OWNED_DOCBOX_IDS_KEY = 'ag251_owned_docbox_ids_v1';
const OWNED_QUICKSHARE_IDS_KEY = 'ag251_owned_quickshare_ids_v1';

function loadOwnedIdList(storageKey: string): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

function addOwnedIdToList(storageKey: string, id: string): string[] {
  const existing = loadOwnedIdList(storageKey);
  if (!id || !id.trim()) return existing;
  const next = Array.from(new Set([id.trim(), ...existing])).slice(0, 200);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadOwnedDocBoxIds(): string[] {
  return loadOwnedIdList(OWNED_DOCBOX_IDS_KEY);
}

export function addOwnedDocBoxId(id: string): string[] {
  return addOwnedIdToList(OWNED_DOCBOX_IDS_KEY, id);
}

export function loadOwnedQuickShareIds(): string[] {
  return loadOwnedIdList(OWNED_QUICKSHARE_IDS_KEY);
}

export function addOwnedQuickShareId(id: string): string[] {
  return addOwnedIdToList(OWNED_QUICKSHARE_IDS_KEY, id);
}

const PUBLIC_HUB_CACHE_KEY = 'ag251_public_hub_cache_v1';

export interface PublicHubCacheSnapshot {
  currentSemesterId?: string;
  cloudSeeded?: boolean;
  version?: number;
  settings?: SiteSettings;
  semesters?: unknown[];
  courses?: unknown[];
  notices?: unknown[];
  resources?: unknown[];
  tips?: unknown[];
  links?: unknown[];
  pages?: unknown[];
  comments?: unknown[];
  savedAt?: number;
}

export function loadPublicHubCache(): PublicHubCacheSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PUBLIC_HUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as PublicHubCacheSnapshot;
  } catch {
    return null;
  }
}

export function savePublicHubCache(snapshot: PublicHubCacheSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    // Strip large inline base64 blobs from local mirror cache so it stays super compact & fast (< 300KB)
    const compactResources = Array.isArray(snapshot.resources)
      ? snapshot.resources.map((item) => {
          if (!item || typeof item !== 'object') return item;
          const r = item as Record<string, unknown>;
          if (typeof r.dataContent === 'string' && r.dataContent.length > 16000) {
            const { dataContent: _omit, ...rest } = r;
            return rest;
          }
          return r;
        })
      : undefined;
    const compactNotices = Array.isArray(snapshot.notices)
      ? snapshot.notices.map((item) => {
          if (!item || typeof item !== 'object') return item;
          const n = item as Record<string, unknown>;
          if (Array.isArray(n.attachments)) {
            return {
              ...n,
              attachments: n.attachments.map((att) => {
                if (!att || typeof att !== 'object') return att;
                const a = att as Record<string, unknown>;
                if (typeof a.dataContent === 'string' && a.dataContent.length > 16000) {
                  const { dataContent: _omit, ...rest } = a;
                  return rest;
                }
                return a;
              }),
            };
          }
          return n;
        })
      : undefined;

    const payload: PublicHubCacheSnapshot = {
      ...snapshot,
      resources: compactResources ?? snapshot.resources,
      notices: compactNotices ?? snapshot.notices,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(PUBLIC_HUB_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

