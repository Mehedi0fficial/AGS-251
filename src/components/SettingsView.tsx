import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  Cloud,
  CloudUpload,
  Download,
  HardDrive,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LogOut,
  Minimize2,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccentColorId,
  CustomPage,
  DensityMode,
  FontOptionId,
  HubState,
  RecentlyViewedPosition,
  SiteSettings,
  ThemeMode,
  UiStyle,
} from '../types';
import {
  ACCENT_SWATCHES,
  DEFAULT_UI_SETTINGS,
  FONT_SIZE_PRESETS,
  FONT_STACKS,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  buildBackupJson,
  parseBackupJson,
  resolveUiScale,
  resolveUiStyle,
} from '../utils/hubLogic';
import { AdminStudioPanel } from './AdminStudioPanel';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RippleButton } from './Ripple';

interface SettingsViewProps {
  state: HubState;
  themeMode: ThemeMode;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  isRealAdmin: boolean;
  driveConnected: boolean;
  hasLocalPrefOverrides: boolean;
  cloudSeeded: boolean;
  cloudLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onConnectDrive: () => Promise<void>;
  onInitializeCloud: () => Promise<void>;
  onUpdateSettings: (patch: Partial<SiteSettings>, saveGlobalBranding?: boolean) => Promise<boolean> | void;
  onResetPersonalPrefs: () => void;
  onUpsertPage: (page: CustomPage) => void;
  onDeletePage: (page: CustomPage) => void;
  onOpenPage: (slug: string) => void;
  onImportState: (next: HubState) => void;
  onResetAll: () => void;
  onToast: (msg: string) => void;
  trashCount?: number;
  onOpenTrashbox?: () => void;
  onOpenStorage?: () => void;
  onOpenActivity?: () => void;
  onOpenNotifications?: () => void;
  effectiveThemeMode?: 'light' | 'dark';
  storageAccountCount?: number;
  pushEnabled?: boolean;
  textScale?: number;
}

export function SettingsView({
  state,
  themeMode,
  authUser,
  isRealAdmin,
  driveConnected,
  hasLocalPrefOverrides,
  cloudSeeded,
  cloudLoading,
  onSignIn,
  onSignOut,
  onConnectDrive,
  onInitializeCloud,
  onUpdateSettings,
  onResetPersonalPrefs,
  onUpsertPage,
  onDeletePage,
  onOpenPage,
  onImportState,
  onResetAll,
  onToast,
  trashCount = 0,
  onOpenTrashbox,
  onOpenStorage,
  onOpenActivity,
  onOpenNotifications,
  effectiveThemeMode,
  storageAccountCount = 0,
  pushEnabled = false,
  textScale: textScaleProp,
}: SettingsViewProps) {
  const isDarkEffective = (effectiveThemeMode ?? (themeMode === 'dark' ? 'dark' : 'light')) === 'dark';
  const { settings } = state;
  const uiStyle = resolveUiStyle(settings.uiStyle);
  const uiScale = resolveUiScale(settings.uiScale);
  const activeTextScale =
    typeof textScaleProp === 'number' && Number.isFinite(textScaleProp)
      ? Math.max(80, Math.min(140, Math.round(textScaleProp)))
      : typeof settings.textScale === 'number' && Number.isFinite(settings.textScale)
        ? Math.max(80, Math.min(140, Math.round(settings.textScale)))
        : 100;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Keep hook dependency minimal while supporting Admin Studio
  useEffect(() => {
    setConfirmReset(false);
  }, [isRealAdmin]);

  const handleExport = () => {
    const json = buildBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diu-course-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('JSON backup downloaded.');
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = typeof reader.result === 'string' ? parseBackupJson(reader.result) : null;
      if (!parsed) {
        onToast('Invalid backup file. Please choose a valid DIU Course Hub JSON backup.');
        return;
      }
      onImportState(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onInitializeCloud();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <div>
        <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
          Settings & Admin Controls
        </h1>
        <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5">
          Sign in with Google for cloud Admin editing, or customize your personal screen appearance below.
        </p>
      </div>

      {/* Admin Login & Cloud Sync */}
      <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isRealAdmin ? 'var(--hub-green-soft)' : 'var(--hub-accent-soft)',
                color: isRealAdmin ? 'var(--hub-green)' : 'var(--hub-accent)',
              }}
            >
              {isRealAdmin ? <ShieldCheck className="w-5 h-5" /> : <Cloud className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
                Admin Login & Cloud Sync
              </h2>
              <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-0.5">
                {cloudLoading
                  ? 'Checking cloud database connection...'
                  : cloudSeeded
                    ? 'Live cloud database connected — all saved notices and files sync for everyone.'
                    : 'Previewing built-in sample data. Sign in as Admin to initialize your live cloud database.'}
              </p>
            </div>
          </div>

          <span
            className="px-3 py-1 rounded-full text-[0.75rem] font-bold whitespace-nowrap"
            style={
              isRealAdmin
                ? { backgroundColor: 'var(--hub-green-soft)', color: 'var(--hub-green)' }
                : authUser
                  ? { backgroundColor: 'var(--hub-accent-soft)', color: 'var(--hub-accent)' }
                  : { backgroundColor: 'var(--hub-surface-soft)', color: 'var(--hub-text-muted)' }
            }
          >
            {isRealAdmin ? 'Admin Signed In' : authUser ? 'Student Signed In' : 'Visitor (Read Only)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          {authUser ? (
            <>
              <div className="min-w-0">
                <div className="text-[0.875rem] font-bold text-[var(--hub-text)] truncate">
                  {authUser.displayName || 'Google Account'}
                </div>
                <div className="text-[0.7813rem] text-[var(--hub-text-muted)] truncate">
                  {authUser.email}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isRealAdmin && !cloudSeeded && (
                  <RippleButton
                    disabled={seeding}
                    onClick={handleSeedClick}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#16a34a] text-white text-[0.8125rem] font-semibold hover:bg-[#13853c] disabled:opacity-60"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>{seeding ? 'Initializing...' : 'Initialize Cloud Database'}</span>
                  </RippleButton>
                )}
                <RippleButton
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </RippleButton>
              </div>
            </>
          ) : (
            <>
              <p className="text-[0.8438rem] text-[var(--hub-text-muted)] flex-1 min-w-[200px]">
                Browsing, downloading, commenting, and submitting resources work without login.
                Sign in with <strong>any Google account</strong> as a Student to post notices live,
                edit or trash your own notices, and upload large files directly to Drive — or sign in
                as Admin to manage everything.
              </p>
              <GoogleSignInButton onClick={onSignIn} label="Sign in with Google" />
            </>
          )}
        </div>
      </section>

      {/* Grouped Customize & Shortcuts (matches clean mobile-first list aesthetic) */}
      <section className="max-w-2xl w-full space-y-3">
        <div className="rounded-[22px] bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
          {isRealAdmin && (
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('branding-studio');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="cursor-pointer w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--hub-hover-tint)] transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-[#eef2ff] dark:bg-[#19203f] text-[#4f46e5] dark:text-[#a5b4fc] flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[0.9375rem] font-medium text-[var(--hub-text)] truncate">
                  Website Name, Logo &amp; Group Chat Profile
                </span>
                <span className="block text-[0.75rem] text-[var(--hub-text-muted)] truncate">
                  Rename site, upload custom logo, edit chat name &amp; photo
                </span>
              </span>
              <span className="text-[0.8125rem] font-medium text-[var(--hub-accent)] shrink-0">
                Edit
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)] shrink-0" />
            </button>
          )}
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="cursor-pointer w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--hub-hover-tint)] transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-[#e0f2fe] dark:bg-[#0c2738] text-[#0284c7] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span className="flex-1 text-[0.9375rem] font-medium text-[var(--hub-text)]">
                Push Alerts
              </span>
              <span className="text-[0.8125rem] font-medium text-[var(--hub-accent)]">
                {pushEnabled ? 'Active' : 'Setup'}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)]" />
            </button>
          )}
          {isRealAdmin && onOpenStorage && (
            <button
              type="button"
              onClick={onOpenStorage}
              className="cursor-pointer w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--hub-hover-tint)] transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-[#ecfdf5] dark:bg-[#072619] text-[#059669] flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4" />
              </span>
              <span className="flex-1 text-[0.9375rem] font-medium text-[var(--hub-text)]">
                Storage & Multi-Drive
              </span>
              <span className="text-[0.8125rem] font-medium text-[var(--hub-text-muted)] tabular-nums">
                {storageAccountCount > 0 ? `${storageAccountCount} linked` : 'Connect'}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)]" />
            </button>
          )}
          {isRealAdmin && onOpenActivity && (
            <button
              type="button"
              onClick={onOpenActivity}
              className="cursor-pointer w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--hub-hover-tint)] transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-[#f3e8ff] dark:bg-[#221236] text-[#7c3aed] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </span>
              <span className="flex-1 text-[0.9375rem] font-medium text-[var(--hub-text)]">
                Activity Log
              </span>
              <span className="text-[0.8125rem] font-medium text-[var(--hub-text-muted)]">
                Audit trail
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)]" />
            </button>
          )}
          {isRealAdmin && onOpenTrashbox && (
            <button
              type="button"
              onClick={onOpenTrashbox}
              className="cursor-pointer w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-[var(--hub-hover-tint)] transition-colors"
            >
              <span className="w-8 h-8 rounded-xl bg-[#fef2f2] dark:bg-[#2c1111] text-[#dc2626] flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </span>
              <span className="flex-1 text-[0.9375rem] font-medium text-[var(--hub-text)]">
                Trash & Recovery
              </span>
              <span className="text-[0.8125rem] font-medium text-[var(--hub-text-muted)] tabular-nums">
                {trashCount} {trashCount === 1 ? 'item' : 'items'}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--hub-text-muted)]" />
            </button>
          )}
        </div>
      </section>

      {/* Typography, Accent & Density */}
      <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">Appearance & Typography</h2>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
              {isRealAdmin
                ? 'Admin changes save to Firebase Cloud and apply to all users.'
                : 'Changes apply in this browser only and never overwrite site defaults.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasLocalPrefOverrides && !isRealAdmin && (
              <RippleButton
                onClick={onResetPersonalPrefs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Site Default</span>
              </RippleButton>
            )}
            <RippleButton
              onClick={() => {
                onUpdateSettings({ ...DEFAULT_UI_SETTINGS }, isRealAdmin);
                onToast(
                  isRealAdmin
                    ? 'Global UI defaults reset to Material 3 for all users.'
                    : 'Your browser appearance reset to Material 3 defaults.'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] border border-[var(--hub-accent)]/25 text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:brightness-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isRealAdmin ? 'Reset Global Defaults' : 'Reset My Appearance'}</span>
            </RippleButton>
          </div>
        </div>

        <div>
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-2">
            UI Style
          </span>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            role="radiogroup"
            aria-label="UI Style"
          >
            {(
              [
                {
                  id: 'google',
                  label: 'Google Material 3',
                  desc: 'Default — crisp tonal surfaces, soft shadows & clean geometry',
                  icon: Layers,
                },
                {
                  id: 'apple',
                  label: 'Apple Liquid Glass',
                  desc: 'Frosted blur, specular rims & ambient glow',
                  icon: Sparkles,
                },
                {
                  id: 'minimal',
                  label: 'Minimal Crisp',
                  desc: 'Flat editorial cards, sharp hairlines & calm whitespace',
                  icon: Minimize2,
                },
                {
                  id: 'soft',
                  label: 'Soft Bento',
                  desc: 'Gentle rounded cards, warm muted tones & subtle elevation',
                  icon: LayoutGrid,
                },
              ] as Array<{ id: UiStyle; label: string; desc: string; icon: typeof Sparkles }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = uiStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    onUpdateSettings({ uiStyle: opt.id });
                    onToast(`Switched to ${opt.label}.`);
                  }}
                  className={`cursor-pointer text-left flex items-start gap-3 p-3.5 rounded-2xl border transition-all ${
                    active
                      ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)] text-[var(--hub-text)]'
                      : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[var(--hub-accent)] text-white'
                        : 'bg-[var(--hub-hover-tint)] text-[var(--hub-text-muted)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[0.875rem] font-bold text-[var(--hub-text)]">
                        {opt.label}
                      </span>
                      {active && <Check className="w-4 h-4 text-[var(--hub-accent)] shrink-0" strokeWidth={2.7} />}
                    </span>
                    <span className="block text-[0.75rem] text-[var(--hub-text-muted)] mt-0.5">
                      {opt.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-2">
            Color Mode
          </span>
          <div className="inline-flex flex-wrap p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'AMOLED Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as Array<{ id: ThemeMode; label: string; icon: typeof Sun }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onUpdateSettings({ themeMode: opt.id });
                    onToast(`Theme mode set to ${opt.label}.`);
                  }}
                  className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-all ${
                    active
                      ? 'glass-active-pill text-[var(--hub-accent)]'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1.5">
            Dark mode uses pure true-black (#000000) AMOLED surfaces. System automatically matches your device setting.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* UI Scale Slider */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label
                htmlFor="ui-scale-slider"
                className="text-[0.8125rem] font-semibold text-[var(--hub-text)]"
              >
                UI Size
              </label>
              <div className="flex items-center gap-2">
                {uiScale !== 90 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ uiScale: 90 });
                      onToast('UI size reset to 90% default.');
                    }}
                    className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.7188rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset 90%</span>
                  </button>
                )}
                <span className="px-2.5 py-1 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-bold tabular-nums">
                  {uiScale}%
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
              <div>
                <input
                  id="ui-scale-slider"
                  type="range"
                  min={UI_SCALE_MIN}
                  max={UI_SCALE_MAX}
                  step={5}
                  value={uiScale}
                  aria-label="UI Scale"
                  onChange={(e) => onUpdateSettings({ uiScale: Number(e.target.value) })}
                  className="w-full h-2 rounded-full cursor-pointer accent-[var(--hub-accent)]"
                />
                <div className="relative flex items-center justify-between text-[0.7188rem] font-medium text-[var(--hub-text-muted)] tabular-nums mt-1.5">
                  <span>{UI_SCALE_MIN}%</span>
                  <span
                    className="absolute -translate-x-1/2"
                    style={{ left: `${((100 - UI_SCALE_MIN) / (UI_SCALE_MAX - UI_SCALE_MIN)) * 100}%` }}
                  >
                    100%
                  </span>
                  <span>{UI_SCALE_MAX}%</span>
                </div>
              </div>
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                {isRealAdmin
                  ? 'Scales cards, spacing, and controls together. Saves globally for all users.'
                  : 'Scales cards, spacing, and controls together. Saved in this browser only.'}
              </p>
            </div>
          </div>

          {/* Text Size Slider & Presets */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label
                htmlFor="text-scale-slider"
                className="text-[0.8125rem] font-semibold text-[var(--hub-text)]"
              >
                Text Size
              </label>
              <div className="flex items-center gap-2">
                {activeTextScale !== 100 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ textScale: 100 });
                      onToast('Text size reset to 100% default.');
                    }}
                    className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.7188rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset 100%</span>
                  </button>
                )}
                <span className="px-2.5 py-1 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-bold tabular-nums">
                  {activeTextScale}%
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
              <div>
                <input
                  id="text-scale-slider"
                  type="range"
                  min={80}
                  max={140}
                  step={5}
                  value={activeTextScale}
                  aria-label="Text Size"
                  onChange={(e) => onUpdateSettings({ textScale: Number(e.target.value) })}
                  className="w-full h-2 rounded-full cursor-pointer accent-[var(--hub-accent)]"
                />
                <div className="relative flex items-center justify-between text-[0.7188rem] font-medium text-[var(--hub-text-muted)] tabular-nums mt-1.5">
                  <span>80%</span>
                  <span
                    className="absolute -translate-x-1/2"
                    style={{ left: `${((100 - 80) / (140 - 80)) * 100}%` }}
                  >
                    100%
                  </span>
                  <span>140%</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Text size quick presets">
                {FONT_SIZE_PRESETS.map((preset) => {
                  const pct = Math.round(preset.scale * 100);
                  const isSelected = activeTextScale === pct;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onUpdateSettings({ textScale: pct });
                        onToast(`Text size set to ${preset.label} (${pct}%).`);
                      }}
                      className={`cursor-pointer py-1 rounded-xl text-[0.7188rem] font-bold border transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] border-[var(--hub-accent)]/40'
                          : 'bg-[var(--hub-surface-strong)] text-[var(--hub-text)] border-[var(--hub-border)] hover:bg-[var(--hub-hover-tint)]'
                      }`}
                    >
                      {preset.shortLabel} · {pct}%
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                {isRealAdmin
                  ? 'Adjusts readable text size across all views. Saves globally for all users.'
                  : 'Adjusts readable text size across all views. Saved in this browser only.'}
              </p>
            </div>
          </div>
        </div>

        <div>
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-2">
            Font Family (Live Preview)
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(Object.keys(FONT_STACKS) as FontOptionId[]).map((id) => {
              const active = settings.fontFamily === id;
              return (
                <RippleButton
                  key={id}
                  onClick={() => onUpdateSettings({ fontFamily: id })}
                  style={{ fontFamily: FONT_STACKS[id].stack }}
                  className={`px-3 py-2.5 rounded-xl text-[0.8438rem] font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)] text-[var(--hub-accent)]'
                      : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]'
                  }`}
                >
                  {FONT_STACKS[id].label}
                </RippleButton>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-2">
            Soft Accent Color
          </span>
          <div className="flex flex-wrap gap-3">
            {(Object.keys(ACCENT_SWATCHES) as AccentColorId[]).map((id) => {
              const sw = ACCENT_SWATCHES[id];
              const active = settings.accentColor === id;
              return (
                <RippleButton
                  key={id}
                  onClick={() => onUpdateSettings({ accentColor: id })}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[0.8125rem] font-semibold transition-all ${
                    active
                      ? 'glass-active-pill border-[var(--hub-accent)]/40 text-[var(--hub-text)]'
                      : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)]'
                  }`}
                >
                  <span
                    className="w-4.5 h-4.5 rounded-full flex items-center justify-center text-white"
                    style={{ backgroundColor: isDarkEffective ? sw.mainDark : sw.main }}
                  >
                    {active && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                  <span>{sw.label}</span>
                </RippleButton>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-2">
            Spacing Density
          </span>
          <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            {(['airy', 'compact'] as DensityMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ density: mode })}
                className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold capitalize transition-all ${
                  settings.density === mode
                    ? 'glass-active-pill text-[var(--hub-accent)]'
                    : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Deep Firebase Admin Studio & Hub Governance (Admin Only) */}
      {isRealAdmin && (
        <>
          <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-2xl bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] flex items-center justify-center shrink-0">
                <History className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
                  Recently Viewed, Trash & Storage Limits
                </h2>
                <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
                  Configure how Recently Viewed appears on Home, automatic trash retention, and storage capacity warnings.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.875rem] font-semibold text-[var(--hub-text)]">
                    Show Recently Viewed
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.showRecentlyViewed !== false}
                    onClick={() =>
                      onUpdateSettings(
                        { showRecentlyViewed: settings.showRecentlyViewed === false },
                        true
                      )
                    }
                    className={`cursor-pointer w-11 h-6 rounded-full transition-colors relative ${
                      settings.showRecentlyViewed !== false
                        ? 'bg-[var(--hub-accent)]'
                        : 'bg-[var(--hub-border)]'
                    }`}
                  >
                    <span
                      className={`block w-4.5 h-4.5 rounded-full bg-white shadow absolute top-0.75 transition-transform ${
                        settings.showRecentlyViewed !== false ? 'translate-x-5.5' : 'translate-x-0.75'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] block mb-1">
                    Section Title
                  </label>
                  <input
                    type="text"
                    value={settings.recentlyViewedTitle ?? 'Recently Viewed'}
                    onChange={(e) => onUpdateSettings({ recentlyViewedTitle: e.target.value }, true)}
                    placeholder="Recently Viewed"
                    className="glass-input w-full px-3 py-1.5 rounded-xl text-[0.8438rem]"
                  />
                </div>

                <div>
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] block mb-1">
                    Home Position
                  </span>
                  <div className="inline-flex p-0.5 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)]">
                    {(['top', 'middle', 'bottom'] as RecentlyViewedPosition[]).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => onUpdateSettings({ recentlyViewedPosition: pos }, true)}
                        className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold capitalize ${
                          (settings.recentlyViewedPosition ?? 'middle') === pos
                            ? 'bg-[var(--hub-accent)] text-white'
                            : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3">
                <div>
                  <label className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-1">
                    Trash Retention Period
                  </label>
                  <select
                    value={settings.trashRetentionDays ?? 30}
                    onChange={(e) =>
                      onUpdateSettings({ trashRetentionDays: Number(e.target.value) }, true)
                    }
                    className="glass-input w-full px-3 py-2 rounded-xl text-[0.8438rem]"
                  >
                    {[7, 14, 30, 60, 90].map((d) => (
                      <option key={d} value={d}>
                        Auto-purge after {d} days in trash
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[0.8125rem] font-semibold text-[var(--hub-text)] block mb-1">
                    Storage Limit Warning Cap (MB)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={100}
                      max={102400}
                      step={256}
                      value={settings.storageLimitMb ?? 15360}
                      onChange={(e) => {
                        const v = Math.max(100, Math.min(102400, Number(e.target.value) || 15360));
                        onUpdateSettings({ storageLimitMb: v }, true);
                      }}
                      className="glass-input flex-1 px-3 py-2 rounded-xl text-[0.8438rem] tabular-nums"
                    />
                    <span className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] shrink-0">
                      {((settings.storageLimitMb ?? 15360) / 1024).toFixed(1)} GB
                    </span>
                  </div>
                  <p className="text-[0.7188rem] text-[var(--hub-text-muted)] mt-1">
                    Default 15,360 MB (15 GB). Triggers warnings in the Storage Dashboard at 75% and 90%.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <AdminStudioPanel
            settings={settings}
            pages={state.pages || []}
            driveConnected={driveConnected}
            trashCount={trashCount}
            onOpenTrashbox={onOpenTrashbox}
            onConnectDrive={onConnectDrive}
            onSaveGlobalSettings={(patch) => onUpdateSettings(patch, true)}
            onUpsertPage={onUpsertPage}
            onDeletePage={onDeletePage}
            onOpenPage={onOpenPage}
            onToast={onToast}
          />
        </>
      )}

      {/* JSON Backup & Reset */}
      <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
        <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">Backup & Cloud Restore</h2>
        <p className="text-[0.8438rem] text-[var(--hub-text-muted)]">
          Export all courses, notices, resources, tips, links, comments, and settings as a single JSON
          backup file anytime. Admins can import a backup or restore sample data straight to the cloud database.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <RippleButton
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON Backup</span>
          </RippleButton>

          {isRealAdmin && (
            <>
              <RippleButton
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8438rem] font-semibold hover:brightness-95"
              >
                <Upload className="w-4 h-4" />
                <span>Import JSON to Cloud</span>
              </RippleButton>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImport}
                className="hidden"
              />

              {!confirmReset ? (
                <RippleButton
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8438rem] font-semibold hover:brightness-95"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restore Sample Data</span>
                </RippleButton>
              ) : (
                <div className="inline-flex items-center gap-2">
                  <RippleButton
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                    }}
                    className="px-4 py-2 rounded-full bg-[#dc4242] text-white text-[0.8125rem] font-semibold"
                  >
                    Confirm Restore
                  </RippleButton>
                  <RippleButton
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-2 rounded-full text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
                  >
                    Cancel
                  </RippleButton>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
