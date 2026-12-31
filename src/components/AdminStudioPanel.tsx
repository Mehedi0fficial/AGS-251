import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Layout,
  Loader2,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AccentColorId,
  CardRadius,
  CustomPage,
  DensityMode,
  FontOptionId,
  NoticeViewMode,
  PageIconKey,
  PastelTone,
  SiteSettings,
  ThemeMode,
  UiStyle,
} from '../types';
import {
  ACCENT_SWATCHES,
  FONT_STACKS,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  compressBrandingImageToDataUrl,
  computeGlassCssVars,
  generateId,
  resolveAmbientGlow,
  resolveCardRadius,
  resolveDefaultNoticeView,
  resolveGlassBlur,
  resolveGlassBorderStrength,
  resolveGlassOpacity,
  resolveThemeMode,
  resolveUiScale,
  resolveUiStyle,
  slugifyPageTitle,
} from '../utils/hubLogic';
import {
  APPS_SCRIPT_BRIDGE_TEMPLATE,
  checkUploadBridge,
  ensureDriveFolder,
  type BridgeCheckResult,
} from '../utils/googleDrive';
import { getDriveAccessToken, DEFAULT_MAX_DRIVE_FILE_MB } from '../firebase';
import { BrandLockup } from './DiuCrest';
import { PageNavIcon } from './Icons';
import { RippleButton } from './Ripple';

interface AdminStudioPanelProps {
  settings: SiteSettings;
  pages: CustomPage[];
  driveConnected: boolean;
  trashCount?: number;
  onConnectDrive: () => Promise<void>;
  onSaveGlobalSettings: (patch: Partial<SiteSettings>) => Promise<boolean> | void;
  onUpsertPage: (page: CustomPage) => void;
  onDeletePage: (page: CustomPage) => void;
  onOpenPage: (slug: string) => void;
  onOpenTrashbox?: () => void;
  onToast: (msg: string) => void;
}

const ICON_OPTIONS: PageIconKey[] = [
  'file',
  'book',
  'compass',
  'globe',
  'graduation',
  'sprout',
  'flask',
  'landmark',
  'users',
  'megaphone',
  'calendar',
];

const TONE_OPTIONS: PastelTone[] = ['blue', 'green', 'amber', 'purple', 'red'];

export function AdminStudioPanel({
  settings,
  pages,
  driveConnected,
  trashCount = 0,
  onConnectDrive,
  onSaveGlobalSettings,
  onUpsertPage,
  onDeletePage,
  onOpenPage,
  onOpenTrashbox,
  onToast,
}: AdminStudioPanelProps) {
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const draftDirtyRef = useRef(false);
  const lastSavedSettingsRef = useRef<SiteSettings>(settings);
  const updateDraft = (next: SiteSettings) => {
    draftDirtyRef.current = true;
    setDraft(next);
  };
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [checkingBridge, setCheckingBridge] = useState(false);
  const [bridgeCheck, setBridgeCheck] = useState<BridgeCheckResult | null>(null);

  const handleCheckBridge = async () => {
    const url = (draft.studentUploadEndpoint || '').trim();
    setCheckingBridge(true);
    setBridgeCheck(null);
    try {
      const result = await checkUploadBridge(url);
      setBridgeCheck(result);
      onToast(result.ok ? 'Admin bridge is working!' : 'Admin bridge check failed.');
    } finally {
      setCheckingBridge(false);
    }
  };
  const [copiedScript, setCopiedScript] = useState(false);
  const [folderBusy, setFolderBusy] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);
  const logoUploadRef = useRef<HTMLInputElement>(null);
  const chatPhotoUploadRef = useRef<HTMLInputElement>(null);

  // Page editor state
  const [editingPage, setEditingPage] = useState<CustomPage | null>(null);
  const [isNewPage, setIsNewPage] = useState(false);

  useEffect(() => {
    const prev = lastSavedSettingsRef.current;
    lastSavedSettingsRef.current = settings;
    if (!draftDirtyRef.current || JSON.stringify(prev) !== JSON.stringify(settings)) {
      if (!draftDirtyRef.current) {
        setDraft(settings);
      }
    }
  }, [settings]);

  // Live preview glass customization sliders directly on CSS variables before saving to Firebase
  useEffect(() => {
    const root = document.documentElement;
    const vars = computeGlassCssVars(
      draft,
      resolveThemeMode(draft.themeMode),
      resolveUiStyle(draft.uiStyle)
    );
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  }, [
    draft.glassOpacity,
    draft.glassBlur,
    draft.glassBorderStrength,
    draft.ambientGlow,
    draft.cardRadius,
    draft.themeMode,
    draft.uiStyle,
  ]);

  // Revert previewed CSS vars back to saved settings if Admin leaves without saving
  useEffect(() => {
    return () => {
      const root = document.documentElement;
      const savedVars = computeGlassCssVars(
        settings,
        resolveThemeMode(settings.themeMode),
        resolveUiStyle(settings.uiStyle)
      );
      Object.entries(savedVars).forEach(([k, v]) => root.style.setProperty(k, v));
    };
  }, [settings]);

  const handleSaveBranding = async () => {
    setSavingBranding(true);
    try {
      const result = await onSaveGlobalSettings({
        brandLine1: draft.brandLine1.trim() || 'Agricultural',
        brandLine2: draft.brandLine2.trim() || 'Science 251',
        brandSubtitle:
          draft.brandSubtitle !== undefined ? draft.brandSubtitle.trim() : 'Academic Materials',
        avatarInitial: draft.avatarInitial.trim().toUpperCase().slice(0, 2) || 'M',
        logoUrl: draft.logoUrl.trim(),
        chatName: (draft.chatName || '').trim(),
        chatAvatarUrl: (draft.chatAvatarUrl || '').trim(),
      });
      if (result !== false) {
        draftDirtyRef.current = false;
        onToast('Website & Group Chat branding saved to Firebase.');
      }
    } finally {
      setSavingBranding(false);
    }
  };

  const handleSaveDefaults = async (e: FormEvent) => {
    e.preventDefault();
    setSavingDefaults(true);
    try {
      const nextThemeMode: ThemeMode =
        draft.themeMode === 'dark' || draft.themeMode === 'system' ? draft.themeMode : 'light';
      const result = await onSaveGlobalSettings({
        brandLine1: draft.brandLine1.trim() || 'Agricultural',
        brandLine2: draft.brandLine2.trim() || 'Science 251',
        brandSubtitle:
          draft.brandSubtitle !== undefined ? draft.brandSubtitle.trim() : 'Academic Materials',
        avatarInitial: draft.avatarInitial.trim().toUpperCase().slice(0, 2) || 'M',
        logoUrl: draft.logoUrl.trim(),
        chatName: (draft.chatName || '').trim(),
        chatAvatarUrl: (draft.chatAvatarUrl || '').trim(),
        bannerImageUrl: draft.bannerImageUrl.trim(),
        welcomeHeadingLine1: draft.welcomeHeadingLine1.trim(),
        welcomeHeadingLine2: draft.welcomeHeadingLine2.trim(),
        welcomeSubtitle: draft.welcomeSubtitle.trim(),
        showWelcomeBanner: Boolean(draft.showWelcomeBanner),
        showQuickAccess: draft.showQuickAccess !== false,
        showFeaturedResources: draft.showFeaturedResources !== false,
        allowStudentContributions: draft.allowStudentContributions !== false,
        allowStudentComments: draft.allowStudentComments !== false,
        allowStudentDirectNotices: draft.allowStudentDirectNotices !== false,
        allowStudentTabEditing: Boolean(draft.allowStudentTabEditing),
        defaultNoticeView: resolveDefaultNoticeView(draft.defaultNoticeView),
        showCourseCodeOnNotices: Boolean(draft.showCourseCodeOnNotices),
        glassOpacity: resolveGlassOpacity(draft.glassOpacity),
        glassBlur: resolveGlassBlur(draft.glassBlur),
        glassBorderStrength: resolveGlassBorderStrength(draft.glassBorderStrength),
        ambientGlow: resolveAmbientGlow(draft.ambientGlow),
        cardRadius: resolveCardRadius(draft.cardRadius),
        footerText: (draft.footerText || '').trim(),
        quickTipText: draft.quickTipText.trim(),
        uiStyle: resolveUiStyle(draft.uiStyle),
        themeMode: nextThemeMode,
        uiScale: resolveUiScale(draft.uiScale),
        fontFamily: draft.fontFamily,
        accentColor: draft.accentColor,
        density: draft.density,
        driveFolderName: (draft.driveFolderName || 'Agricultural Science 251 Uploads').trim(),
        driveFolderId: (draft.driveFolderId || '').trim(),
        studentUploadEndpoint: (draft.studentUploadEndpoint || '').trim(),
        maxDriveFileMb: Math.min(
          500,
          Math.max(5, Number(draft.maxDriveFileMb) || DEFAULT_MAX_DRIVE_FILE_MB)
        ),
      });
      if (result !== false) {
        draftDirtyRef.current = false;
        onToast('Site defaults & glass customization saved to Firebase.');
      }
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleSetupDriveFolder = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      await onConnectDrive();
      return;
    }
    setFolderBusy(true);
    try {
      const folder = await ensureDriveFolder(
        token,
        draft.driveFolderName || 'DIU Course Hub Uploads'
      );
      setDraft((prev) => ({ ...prev, driveFolderId: folder.id, driveFolderName: folder.name }));
      const saved = await onSaveGlobalSettings({ driveFolderId: folder.id, driveFolderName: folder.name });
      if (saved !== false) {
        onToast(`Connected Drive folder "${folder.name}".`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not set up Drive folder.');
    } finally {
      setFolderBusy(false);
    }
  };

  const openNewPage = () => {
    const now = new Date().toISOString();
    setIsNewPage(true);
    setEditingPage({
      id: generateId('pg'),
      slug: '',
      title: '',
      subtitle: '',
      body: '',
      category: 'Guide',
      iconKey: 'file',
      tone: 'blue',
      showInNav: true,
      published: true,
      order: pages.length,
      attachments: [],
      createdBy: 'Admin',
      createdAt: now,
      updatedAt: now,
    });
  };

  const handleSavePage = (e: FormEvent) => {
    e.preventDefault();
    if (!editingPage || !editingPage.title.trim() || !editingPage.body.trim()) {
      onToast('Page title and body are required.');
      return;
    }
    const baseSlug = slugifyPageTitle(editingPage.slug || editingPage.title);
    const conflict = pages.some((p) => p.slug === baseSlug && p.id !== editingPage.id);
    const finalSlug = conflict ? `${baseSlug}-${Math.random().toString(36).slice(2, 5)}` : baseSlug;
    onUpsertPage({
      ...editingPage,
      title: editingPage.title.trim(),
      subtitle: editingPage.subtitle?.trim() || '',
      body: editingPage.body.trim(),
      category: editingPage.category.trim() || 'Guide',
      slug: finalSlug,
      updatedAt: new Date().toISOString(),
    });
    setEditingPage(null);
    setIsNewPage(false);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_BRIDGE_TEMPLATE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      onToast('Could not copy automatically — select the code text to copy.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Website Name, Custom Logo Upload & Group Chat Branding */}
      <section id="branding-studio" className="hub-card rounded-[26px] p-5 md:p-6 space-y-5 scroll-mt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
              <ImageIcon className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
                Website Branding &amp; Group Chat Profile
              </h2>
              <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
                Customize the website name, upload a custom website logo, and set the Group Chat name and profile photo for everyone.
              </p>
            </div>
          </div>
          <RippleButton
            type="button"
            disabled={savingBranding}
            onClick={() => void handleSaveBranding()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{savingBranding ? 'Saving…' : 'Save Branding'}</span>
          </RippleButton>
        </div>

        {/* Hidden Image File Inputs */}
        <input
          ref={logoUploadRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const dataUrl = await compressBrandingImageToDataUrl(file, 256, 140_000);
            if (!dataUrl) {
              onToast('Could not process that logo image. Please choose a smaller PNG, JPG, or WebP.');
              return;
            }
            updateDraft({ ...draft, logoUrl: dataUrl });
            onToast('Custom website logo loaded — click Save Branding to publish.');
          }}
        />
        <input
          ref={chatPhotoUploadRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const dataUrl = await compressBrandingImageToDataUrl(file, 256, 140_000);
            if (!dataUrl) {
              onToast('Could not process that photo. Please choose a smaller PNG, JPG, or WebP.');
              return;
            }
            updateDraft({ ...draft, chatAvatarUrl: dataUrl });
            onToast('Group chat photo loaded — click Save Branding to publish.');
          }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Website Name & Custom Logo */}
          <div className="rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.8438rem] font-bold text-[var(--hub-text)]">
                  Website Name &amp; Logo
                </p>
                <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                  Shown in the sidebar, mobile header, browser tab, and About page.
                </p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[var(--hub-surface-strong)] border border-[var(--hub-border)]">
                <BrandLockup
                  logoUrl={draft.logoUrl}
                  brandLine1={draft.brandLine1}
                  brandLine2={draft.brandLine2}
                  brandSubtitle={draft.brandSubtitle}
                  variant="sidebar"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Website Name (Line 1)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.brandLine1}
                  onChange={(e) => updateDraft({ ...draft, brandLine1: e.target.value })}
                  placeholder="Agricultural"
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Website Name (Line 2)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.brandLine2}
                  onChange={(e) => updateDraft({ ...draft, brandLine2: e.target.value })}
                  placeholder="Science 251"
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Tagline / Subtitle
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.brandSubtitle !== undefined ? draft.brandSubtitle : 'Academic Materials'}
                  onChange={(e) => updateDraft({ ...draft, brandSubtitle: e.target.value })}
                  placeholder="Academic Materials"
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Badge Initial
                </span>
                <input
                  type="text"
                  maxLength={2}
                  value={draft.avatarInitial}
                  onChange={(e) => updateDraft({ ...draft, avatarInitial: e.target.value.toUpperCase() })}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <RippleButton
                  type="button"
                  onClick={() => logoUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Custom Logo</span>
                </RippleButton>
                {draft.logoUrl.trim() && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ ...draft, logoUrl: '' })}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-surface-strong)] text-[0.8125rem] font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Default Emblem</span>
                  </button>
                )}
              </div>
              <label className="block">
                <span className="text-[0.7188rem] font-semibold text-[var(--hub-text-muted)]">
                  {draft.logoUrl.startsWith('data:')
                    ? 'Custom uploaded logo active (or paste an image URL to replace)'
                    : 'Or paste a Logo Image URL'}
                </span>
                <input
                  type="url"
                  placeholder="https://example.com/logo.png"
                  value={draft.logoUrl.startsWith('data:') ? '' : draft.logoUrl}
                  onChange={(e) => updateDraft({ ...draft, logoUrl: e.target.value })}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>
          </div>

          {/* Group Chat Name & Profile Photo */}
          <div className="rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3.5">
            <div className="flex items-center gap-3">
              {(draft.chatAvatarUrl || '').trim() ? (
                <img
                  src={draft.chatAvatarUrl}
                  alt="Group Chat avatar preview"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover shrink-0 border border-[var(--hub-border)]"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#007AFF] to-[#7C3AED] flex items-center justify-center text-white shrink-0">
                  <Users className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[0.8438rem] font-bold text-[var(--hub-text)] truncate">
                  {(draft.chatName || '').trim() ||
                    `${draft.brandLine1} ${draft.brandLine2}`.trim() ||
                    'Group Chat'}
                </p>
                <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                  Group Chat Name &amp; Profile Photo shown in the chat header and Group Info.
                </p>
              </div>
            </div>

            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                Group Chat Name
              </span>
              <input
                type="text"
                maxLength={80}
                value={draft.chatName || ''}
                onChange={(e) => updateDraft({ ...draft, chatName: e.target.value })}
                placeholder={`${draft.brandLine1} ${draft.brandLine2}`.trim() || 'Agricultural Science 251'}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>

            <div className="space-y-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <RippleButton
                  type="button"
                  onClick={() => chatPhotoUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
                >
                  <Camera className="w-4 h-4" />
                  <span>Upload Group Photo</span>
                </RippleButton>
                {(draft.chatAvatarUrl || '').trim() && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ ...draft, chatAvatarUrl: '' })}
                    className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-surface-strong)] text-[0.8125rem] font-semibold text-[var(--hub-red)] hover:bg-[var(--hub-hover-tint)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
              <label className="block">
                <span className="text-[0.7188rem] font-semibold text-[var(--hub-text-muted)]">
                  {(draft.chatAvatarUrl || '').startsWith('data:')
                    ? 'Custom uploaded group photo active (or paste an image URL to replace)'
                    : 'Or paste a Group Photo URL'}
                </span>
                <input
                  type="url"
                  placeholder="https://example.com/group-photo.png"
                  value={(draft.chatAvatarUrl || '').startsWith('data:') ? '' : draft.chatAvatarUrl || ''}
                  onChange={(e) => updateDraft({ ...draft, chatAvatarUrl: e.target.value })}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Google Drive Large-File Storage */}
      <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: driveConnected ? 'var(--hub-green-soft)' : 'var(--hub-amber-soft)',
                color: driveConnected ? 'var(--hub-green)' : 'var(--hub-amber)',
              }}
            >
              <HardDrive className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
                Google Drive Large-File Storage
              </h2>
              <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
                Upload large PDFs, slides, zip files, and videos straight to your Google Drive with direct site downloads.
              </p>
            </div>
          </div>

          <span
            className="px-3 py-1 rounded-full text-[0.75rem] font-bold whitespace-nowrap"
            style={
              driveConnected
                ? { backgroundColor: 'var(--hub-green-soft)', color: 'var(--hub-green)' }
                : { backgroundColor: 'var(--hub-amber-soft)', color: 'var(--hub-amber)' }
            }
          >
            {driveConnected ? 'Drive Connected' : 'Reconnect Needed'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label className="block md:col-span-2">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
              Drive Folder Name
            </span>
            <input
              type="text"
              value={draft.driveFolderName || 'DIU Course Hub Uploads'}
              onChange={(e) => updateDraft({ ...draft, driveFolderName: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
              Max Upload Size (MB)
            </span>
            <input
              type="number"
              min={5}
              max={500}
              value={draft.maxDriveFileMb ?? DEFAULT_MAX_DRIVE_FILE_MB}
              onChange={(e) => updateDraft({ ...draft, maxDriveFileMb: Number(e.target.value) })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <RippleButton
            onClick={() => void onConnectDrive()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
          >
            <Cloud className="w-4 h-4" />
            <span>{driveConnected ? 'Refresh Drive Access' : 'Connect Google Drive'}</span>
          </RippleButton>
          <RippleButton
            disabled={folderBusy}
            onClick={() => void handleSetupDriveFolder()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)] disabled:opacity-60"
          >
            <FolderOpen className="w-4 h-4" />
            <span>{folderBusy ? 'Linking...' : draft.driveFolderId ? 'Re-sync Folder' : 'Create / Link Folder'}</span>
          </RippleButton>
          {draft.driveFolderId && (
            <span className="text-[0.75rem] text-[var(--hub-text-muted)]">
              Folder ID: <code className="text-[var(--hub-text)]">{draft.driveFolderId}</code>
            </span>
          )}
        </div>

        {/* Optional Apps Script bridge for no-login student large uploads */}
        <div className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
              Student Large-File Upload Bridge (Optional)
            </span>
            <button
              type="button"
              onClick={() => setShowScriptModal(true)}
              className="cursor-pointer inline-flex items-center gap-1.5 text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:underline"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>View 1-Minute Setup Script</span>
            </button>
          </div>
          <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
            Without this URL, students can upload files up to 450 KB directly or paste any Google Drive/OneDrive link.
            Paste your deployed Google Apps Script Web App URL here to let no-login students send up to 25 MB straight into your Drive.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={draft.studentUploadEndpoint || ''}
              onChange={(e) => {
                updateDraft({ ...draft, studentUploadEndpoint: e.target.value });
                setBridgeCheck(null);
              }}
              className="flex-1 min-w-0 px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
            <RippleButton
              type="button"
              disabled={checkingBridge}
              onClick={() => void handleCheckBridge()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {checkingBridge ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{checkingBridge ? 'Checking…' : 'Check Bridge'}</span>
            </RippleButton>
          </div>
          {bridgeCheck && (
            <div
              className={`flex items-start gap-2 p-2.5 rounded-xl border text-[0.7813rem] ${
                bridgeCheck.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300/70 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300/70 dark:border-rose-500/35 text-rose-800 dark:text-rose-200'
              }`}
            >
              {bridgeCheck.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{bridgeCheck.message}</span>
            </div>
          )}
        </div>
      </section>

      {/* Deep Firebase Site Defaults & Layout Controls */}
      <form onSubmit={handleSaveDefaults} className="hub-card rounded-[26px] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
              <Layout className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
                Admin Studio — Site Defaults & UI Design
              </h2>
              <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
                Everything here saves deep in Firebase and becomes the default experience for all public visitors.
              </p>
            </div>
          </div>
        </div>

        {/* Default Visitor UI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Default UI Style</span>
            <select
              value={resolveUiStyle(draft.uiStyle)}
              onChange={(e) => updateDraft({ ...draft, uiStyle: e.target.value as UiStyle })}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              <option value="google">Google Material 3 (Default)</option>
              <option value="apple">Apple Liquid Glass</option>
              <option value="minimal">Minimal Crisp</option>
              <option value="soft">Soft Bento</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Default Theme</span>
            <select
              value={draft.themeMode === 'dark' ? 'dark' : draft.themeMode === 'system' ? 'system' : 'light'}
              onChange={(e) => updateDraft({ ...draft, themeMode: e.target.value as ThemeMode })}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
              Default UI Scale ({resolveUiScale(draft.uiScale)}%)
            </span>
            <input
              type="range"
              min={UI_SCALE_MIN}
              max={UI_SCALE_MAX}
              step={5}
              value={resolveUiScale(draft.uiScale)}
              onChange={(e) => updateDraft({ ...draft, uiScale: Number(e.target.value) })}
              className="mt-3 w-full accent-[var(--hub-accent)]"
            />
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Default Font</span>
            <select
              value={draft.fontFamily}
              onChange={(e) => updateDraft({ ...draft, fontFamily: e.target.value as FontOptionId })}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              {(Object.keys(FONT_STACKS) as FontOptionId[]).map((id) => (
                <option key={id} value={id}>
                  {FONT_STACKS[id].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Default Accent Color</span>
            <select
              value={draft.accentColor}
              onChange={(e) => updateDraft({ ...draft, accentColor: e.target.value as AccentColorId })}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              {(Object.keys(ACCENT_SWATCHES) as AccentColorId[]).map((id) => (
                <option key={id} value={id}>
                  {ACCENT_SWATCHES[id].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Default Density</span>
            <select
              value={draft.density}
              onChange={(e) => updateDraft({ ...draft, density: e.target.value as DensityMode })}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              <option value="airy">Airy</option>
              <option value="compact">Compact</option>
            </select>
          </label>
        </div>

        {/* Glass Transparency, Blur, Border, Glow & Corner Roundness */}
        <div className="space-y-3.5 pt-3 border-t border-[var(--hub-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
                Glass Effect & Visual Customization (Live Preview)
              </h3>
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                Drag sliders to adjust transparency, frosted blur, border contrast, glow, and corner roundness. Click Save below to apply globally for all visitors.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                updateDraft({
                  ...draft,
                  uiStyle: 'google',
                  themeMode: 'light',
                  uiScale: 90,
                  fontFamily: 'system',
                  accentColor: 'blue',
                  density: 'compact',
                  glassOpacity: 62,
                  glassBlur: 22,
                  glassBorderStrength: 100,
                  ambientGlow: 72,
                  cardRadius: 'rounded',
                  defaultNoticeView: 'list',
                  showCourseCodeOnNotices: false,
                });
                onToast('Draft reset to Material 3 defaults — click Save to publish.');
              }}
              className="cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] border border-[var(--hub-accent)]/25 text-[var(--hub-accent)] hover:brightness-95"
            >
              Reset Default UI (Material 3)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="block p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="flex items-center justify-between text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                <span>Glass Opacity</span>
                <span className="tabular-nums text-[var(--hub-accent)]">{resolveGlassOpacity(draft.glassOpacity)}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                step={2}
                value={resolveGlassOpacity(draft.glassOpacity)}
                onChange={(e) => updateDraft({ ...draft, glassOpacity: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--hub-accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] mt-1">
                <span>More see-through</span>
                <span>Solid</span>
              </div>
            </label>

            <label className="block p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="flex items-center justify-between text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                <span>Frosted Blur</span>
                <span className="tabular-nums text-[var(--hub-accent)]">{resolveGlassBlur(draft.glassBlur)}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={36}
                step={2}
                value={resolveGlassBlur(draft.glassBlur)}
                onChange={(e) => updateDraft({ ...draft, glassBlur: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--hub-accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] mt-1">
                <span>Clear</span>
                <span>Heavy frost</span>
              </div>
            </label>

            <label className="block p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="flex items-center justify-between text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                <span>Border Contrast</span>
                <span className="tabular-nums text-[var(--hub-accent)]">{resolveGlassBorderStrength(draft.glassBorderStrength)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={resolveGlassBorderStrength(draft.glassBorderStrength)}
                onChange={(e) => updateDraft({ ...draft, glassBorderStrength: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--hub-accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] mt-1">
                <span>Soft edge</span>
                <span>Crisp</span>
              </div>
            </label>

            <label className="block p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="flex items-center justify-between text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                <span>Background Glow</span>
                <span className="tabular-nums text-[var(--hub-accent)]">{resolveAmbientGlow(draft.ambientGlow)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={4}
                value={resolveAmbientGlow(draft.ambientGlow)}
                onChange={(e) => updateDraft({ ...draft, ambientGlow: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--hub-accent)] cursor-pointer"
              />
              <div className="flex justify-between text-[0.6875rem] text-[var(--hub-text-muted)] mt-1">
                <span>Minimal</span>
                <span>Vibrant</span>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)] block mb-1.5">
                Card Corner Roundness
              </span>
              <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
                {(['sharp', 'rounded', 'pill'] as CardRadius[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateDraft({ ...draft, cardRadius: mode })}
                    className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold capitalize transition-all ${
                      resolveCardRadius(draft.cardRadius) === mode
                        ? 'glass-active-pill text-[var(--hub-accent)]'
                        : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                    }`}
                  >
                    {mode === 'sharp' ? 'Crisp' : mode === 'pill' ? 'Extra Soft' : 'Rounded'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)] block mb-1.5">
                Default Notices Layout
              </span>
              <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
                {(['list', 'timeline'] as NoticeViewMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateDraft({ ...draft, defaultNoticeView: mode })}
                    className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold capitalize transition-all ${
                      resolveDefaultNoticeView(draft.defaultNoticeView) === mode
                        ? 'glass-active-pill text-[var(--hub-accent)]'
                        : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Layout & Student Feature Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--hub-border)]">
          {(
            [
              { key: 'showWelcomeBanner', label: 'Show Welcome Banner on Home' },
              { key: 'showFeaturedResources', label: 'Show Featured Resources on Home' },
              { key: 'showQuickAccess', label: 'Show Quick Access on Home' },
              { key: 'allowStudentContributions', label: 'Allow Student Submissions' },
              { key: 'allowStudentComments', label: 'Allow Student Comments' },
              { key: 'allowStudentDirectNotices', label: 'Students Post Notices Live' },
              { key: 'allowStudentTabEditing', label: 'Students Add, Delete & Reorder Tabs' },
              { key: 'showCourseCodeOnNotices', label: 'Show Course Code on Notices' },
            ] as const
          ).map((toggle) => {
            const checked =
              toggle.key === 'showWelcomeBanner' ||
              toggle.key === 'showCourseCodeOnNotices' ||
              toggle.key === 'allowStudentTabEditing'
                ? Boolean(draft[toggle.key])
                : draft[toggle.key] !== false;
            return (
              <label
                key={toggle.key}
                className="cursor-pointer flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:bg-[var(--hub-hover-tint)] transition-colors"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => updateDraft({ ...draft, [toggle.key]: e.target.checked })}
                  className="w-4 h-4 accent-[var(--hub-accent)]"
                />
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                  {toggle.label}
                </span>
              </label>
            );
          })}

          {onOpenTrashbox && (
            <button
              type="button"
              onClick={onOpenTrashbox}
              className="cursor-pointer flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/25 hover:brightness-95 transition-all text-left"
            >
              <span className="inline-flex items-center gap-2 text-[0.8125rem] font-bold text-[var(--hub-red)]">
                <Trash2 className="w-4 h-4" />
                <span>Open Admin Trashbox</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/25 text-[0.75rem] font-bold text-[var(--hub-red)] tabular-nums">
                {trashCount}
              </span>
            </button>
          )}
        </div>

        {/* Welcome Banner & Copy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-[var(--hub-border)]">
          <label className="block md:col-span-2">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Welcome Banner Image URL</span>
            <input
              type="url"
              placeholder="Optional banner background URL"
              value={draft.bannerImageUrl}
              onChange={(e) => updateDraft({ ...draft, bannerImageUrl: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Welcome Heading Line 1</span>
            <input
              type="text"
              value={draft.welcomeHeadingLine1}
              onChange={(e) => updateDraft({ ...draft, welcomeHeadingLine1: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Welcome Heading Line 2</span>
            <input
              type="text"
              value={draft.welcomeHeadingLine2}
              onChange={(e) => updateDraft({ ...draft, welcomeHeadingLine2: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Welcome Subtitle</span>
          <input
            type="text"
            value={draft.welcomeSubtitle}
            onChange={(e) => updateDraft({ ...draft, welcomeSubtitle: e.target.value })}
            className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Home Quick Tip Text</span>
            <textarea
              rows={2}
              value={draft.quickTipText}
              onChange={(e) => updateDraft({ ...draft, quickTipText: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Footer Text</span>
            <textarea
              rows={2}
              placeholder="e.g. Daffodil International University — Department of Agriculture"
              value={draft.footerText || ''}
              onChange={(e) => updateDraft({ ...draft, footerText: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <RippleButton
            type="submit"
            disabled={savingDefaults}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingDefaults ? 'Saving to Firebase…' : 'Save Site Defaults to Firebase'}</span>
          </RippleButton>
        </div>
      </form>

      {/* Custom Pages Manager */}
      <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[1.0938rem] font-bold text-[var(--hub-text)]">
              Custom Pages Manager
            </h2>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
              Create unlimited pages (guides, syllabus, routines, clubs) that appear right inside the sidebar navigation.
            </p>
          </div>
          <RippleButton
            onClick={openNewPage}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Create Page</span>
          </RippleButton>
        </div>

        {pages.length === 0 ? (
          <p className="text-[0.8438rem] text-[var(--hub-text-muted)]">
            No custom pages yet. Click "Create Page" to publish your first custom page.
          </p>
        ) : (
          <div className="space-y-2.5">
            {pages
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] shrink-0">
                      <PageNavIcon iconKey={p.iconKey} className="w-4.5 h-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPage(p.slug)}
                          className="cursor-pointer text-[0.875rem] font-bold text-[var(--hub-text)] hover:text-[var(--hub-accent)] truncate"
                        >
                          {p.title}
                        </button>
                        <span className="text-[0.7188rem] text-[var(--hub-text-subtle)]">
                          #/page/{p.slug}
                        </span>
                        {!p.published && (
                          <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-bold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]">
                            Draft
                          </span>
                        )}
                      </div>
                      <div className="text-[0.75rem] text-[var(--hub-text-muted)]">
                        {p.category} · {p.showInNav ? 'Shown in menu' : 'Hidden from menu'} · {(p.attachments || []).length} files
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      title={p.published ? 'Unpublish' : 'Publish'}
                      onClick={() =>
                        onUpsertPage({ ...p, published: !p.published, updatedAt: new Date().toISOString() })
                      }
                      className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-hover-tint)] text-[var(--hub-text)]"
                    >
                      {p.published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      title="Edit page"
                      onClick={() => {
                        setIsNewPage(false);
                        setEditingPage(p);
                      }}
                      className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete page"
                      onClick={() => onDeletePage(p)}
                      className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>

      {/* Create / Edit Page Modal */}
      {editingPage && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 glass-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingPage(null)}
        >
          <form
            onSubmit={handleSavePage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-modal rounded-[26px] p-5 md:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[1.125rem] font-bold text-[var(--hub-text)]">
                {isNewPage ? 'Create Custom Page' : 'Edit Custom Page'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPage(null)}
                className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Title *</span>
                <input
                  type="text"
                  required
                  value={editingPage.title}
                  onChange={(e) =>
                    setEditingPage({
                      ...editingPage,
                      title: e.target.value,
                      slug: isNewPage ? slugifyPageTitle(e.target.value) : editingPage.slug,
                    })
                  }
                  placeholder="e.g. Exam Routine"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">URL Slug</span>
                <input
                  type="text"
                  value={editingPage.slug}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, slug: slugifyPageTitle(e.target.value) })
                  }
                  placeholder="exam-routine"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Subtitle</span>
              <input
                type="text"
                value={editingPage.subtitle || ''}
                onChange={(e) => setEditingPage({ ...editingPage, subtitle: e.target.value })}
                placeholder="Optional short description shown below title"
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Category</span>
                <input
                  type="text"
                  value={editingPage.category}
                  onChange={(e) => setEditingPage({ ...editingPage, category: e.target.value })}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Icon</span>
                <select
                  value={editingPage.iconKey}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, iconKey: e.target.value as PageIconKey })
                  }
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                >
                  {ICON_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Color Tone</span>
                <select
                  value={editingPage.tone}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, tone: e.target.value as PastelTone })
                  }
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                >
                  {TONE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Order</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={editingPage.order}
                  onChange={(e) => setEditingPage({ ...editingPage, order: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">Page Content *</span>
              <textarea
                rows={7}
                required
                value={editingPage.body}
                onChange={(e) => setEditingPage({ ...editingPage, body: e.target.value })}
                placeholder="Write instructions, schedules, syllabus notes, or announcements..."
                className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
              />
            </label>

            <div className="flex flex-wrap items-center gap-4">
              <label className="cursor-pointer inline-flex items-center gap-2 text-[0.8438rem] font-semibold text-[var(--hub-text)]">
                <input
                  type="checkbox"
                  checked={editingPage.published}
                  onChange={(e) => setEditingPage({ ...editingPage, published: e.target.checked })}
                  className="w-4 h-4 accent-[var(--hub-accent)]"
                />
                <span>Published (visible to everyone)</span>
              </label>
              <label className="cursor-pointer inline-flex items-center gap-2 text-[0.8438rem] font-semibold text-[var(--hub-text)]">
                <input
                  type="checkbox"
                  checked={editingPage.showInNav}
                  onChange={(e) => setEditingPage({ ...editingPage, showInNav: e.target.checked })}
                  className="w-4 h-4 accent-[var(--hub-accent)]"
                />
                <span>Show link in sidebar</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <RippleButton
                onClick={() => setEditingPage(null)}
                className="px-4 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold"
              >
                Cancel
              </RippleButton>
              <RippleButton
                type="submit"
                className="px-5 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
              >
                Save Page
              </RippleButton>
            </div>
          </form>
        </div>
      )}

      {/* Apps Script Template Modal */}
      {showScriptModal && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 glass-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowScriptModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto glass-modal rounded-[26px] p-5 md:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[1.0625rem] font-bold text-[var(--hub-text)]">
                  Optional: Direct Student Uploads to Your Google Drive
                </h3>
                <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
                  Go to script.google.com → open your project (or New Project) → paste code below & Save → Deploy as Web App (Execute as: <strong>Me</strong>, Access: <strong>Anyone</strong>). If updating an existing deployment, use <strong>Manage deployments → Edit → New version → Deploy</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="p-3.5 rounded-2xl bg-[#111827] text-[#e5e7eb] text-[0.75rem] leading-relaxed overflow-x-auto">
              <code>{APPS_SCRIPT_BRIDGE_TEMPLATE}</code>
            </pre>

            <div className="flex justify-end gap-2">
              <RippleButton
                onClick={() => void handleCopyScript()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold"
              >
                {copiedScript ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedScript ? 'Copied!' : 'Copy Script'}</span>
              </RippleButton>
              <RippleButton
                onClick={() => setShowScriptModal(false)}
                className="px-4 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold"
              >
                Close
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
