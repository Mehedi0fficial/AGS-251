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
