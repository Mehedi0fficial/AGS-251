import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  MAX_INLINE_DATA_CHARS,
  OperationType,
  db,
  handleFirestoreError,
} from '../firebase';
import type {
  ActivityLog,
  CalendarEvent,
  ChatMessage,
  ChatTyping,
  Course,
  CustomPage,
  HubComment,
  HubItem,
  HubState,
  Notice,
  NoticeAttachment,
  OnlinePresence,
  PushDevice,
  PushNotification,
  RecentlyViewedItem,
  ResourceItem,
  ReviewItem,
  Semester,
  SiteSettings,
  StorageAccount,
  TipGuide,
  UsefulLink,
} from '../types';

export interface HubMetaDoc {
  currentSemesterId: string;
  seeded: boolean;
  version?: number;
  settings: SiteSettings;
  updatedAt?: string;
}

/** Recursively strips undefined object values because Firestore rejects undefined fields. */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeInlineContent(val: string | undefined): string | undefined {
  if (val === undefined) return undefined;
  return val.length <= MAX_INLINE_DATA_CHARS ? val : undefined;
}

function sanitizeAttachment(att: NoticeAttachment): NoticeAttachment {
  return stripUndefined({
    id: att.id,
    title: att.title.trim().slice(0, 200),
    fileType: att.fileType,
    sizeLabel: (att.sizeLabel || 'File').slice(0, 40),
    sizeBytes: typeof att.sizeBytes === 'number' && Number.isFinite(att.sizeBytes) ? Math.max(0, Math.round(att.sizeBytes)) : undefined,
    fileHash: att.fileHash ? att.fileHash.slice(0, 128) : undefined,
    downloadCount: typeof att.downloadCount === 'number' && Number.isFinite(att.downloadCount) ? Math.max(0, Math.round(att.downloadCount)) : undefined,
    storageAccountId: att.storageAccountId ? att.storageAccountId.slice(0, 128) : undefined,
    storageAccountEmail: att.storageAccountEmail ? att.storageAccountEmail.slice(0, 160) : undefined,
    folderName: att.folderName ? att.folderName.slice(0, 120) : undefined,
    url: (att.url || '').trim().slice(0, 1000),
    downloadUrl: att.downloadUrl ? att.downloadUrl.trim().slice(0, 1000) : undefined,
    driveFileId: att.driveFileId ? att.driveFileId.trim().slice(0, 160) : undefined,
    storageProvider: att.storageProvider || undefined,
    dataContent: sanitizeInlineContent(att.dataContent),
    fileName: att.fileName ? att.fileName.slice(0, 200) : undefined,
    mimeType: att.mimeType ? att.mimeType.slice(0, 120) : undefined,
  });
}

function sanitizeNotice(notice: Notice): Notice {
  const safeAttachments = notice.attachments?.slice(0, 12).map(sanitizeAttachment);
  return stripUndefined({
    id: notice.id,
    semesterId: notice.semesterId,
    title: notice.title.trim().slice(0, 200),
    body: notice.body.trim().slice(0, 5000),
    scope: notice.scope,
    courseId: notice.courseId || undefined,
    badgeLabel: notice.badgeLabel.trim().slice(0, 60) || 'General',
    tone: notice.tone,
    sourceLabel: notice.sourceLabel.trim().slice(0, 80) || 'DIU',
    publishedAt: notice.publishedAt,
    expiresAt: notice.expiresAt || undefined,
    deadlineAt: notice.deadlineAt || undefined,
    categoryTrack: notice.categoryTrack || undefined,
    universal: notice.universal !== undefined ? Boolean(notice.universal) : undefined,
    completed: notice.completed !== undefined ? Boolean(notice.completed) : undefined,
    completedAt: notice.completedAt || undefined,
    completedBy: notice.completedBy ? notice.completedBy.trim().slice(0, 80) : undefined,
    archived: Boolean(notice.archived),
    archivedAt: notice.archivedAt || undefined,
    archivedReason: notice.archivedReason || undefined,
    pinned: notice.pinned,
    attachments: safeAttachments,
    authorUid: notice.authorUid ? notice.authorUid.trim().slice(0, 128) : undefined,
    authorName: notice.authorName ? notice.authorName.trim().slice(0, 80) : undefined,
    studentId: notice.studentId ? notice.studentId.trim().slice(0, 40) : undefined,
    updatedAt: notice.updatedAt || undefined,
    deleted: Boolean(notice.deleted),
    deletedAt: notice.deletedAt || undefined,
    deletedByUid: notice.deletedByUid ? notice.deletedByUid.trim().slice(0, 128) : undefined,
    deletedByName: notice.deletedByName ? notice.deletedByName.trim().slice(0, 80) : undefined,
  });
}

function sanitizeResource(res: ResourceItem): ResourceItem {
  return stripUndefined({
    id: res.id,
    semesterId: res.semesterId,
    courseId: res.courseId || undefined,
    title: res.title.trim().slice(0, 200),
    description: res.description.trim().slice(0, 2000),
    fileType: res.fileType,
    sizeLabel: res.sizeLabel.trim().slice(0, 40) || 'File',
    sizeBytes: typeof res.sizeBytes === 'number' && Number.isFinite(res.sizeBytes) ? Math.max(0, Math.round(res.sizeBytes)) : undefined,
    fileHash: res.fileHash ? res.fileHash.slice(0, 128) : undefined,
    downloadCount: typeof res.downloadCount === 'number' && Number.isFinite(res.downloadCount) ? Math.max(0, Math.round(res.downloadCount)) : undefined,
    storageAccountId: res.storageAccountId ? res.storageAccountId.slice(0, 128) : undefined,
    storageAccountEmail: res.storageAccountEmail ? res.storageAccountEmail.slice(0, 160) : undefined,
    folderName: res.folderName ? res.folderName.slice(0, 120) : undefined,
    url: (res.url || '').trim().slice(0, 1000),
    downloadUrl: res.downloadUrl ? res.downloadUrl.trim().slice(0, 1000) : undefined,
    driveFileId: res.driveFileId ? res.driveFileId.trim().slice(0, 160) : undefined,
    storageProvider: res.storageProvider || undefined,
    dataContent: sanitizeInlineContent(res.dataContent),
    fileName: res.fileName ? res.fileName.slice(0, 200) : undefined,
    mimeType: res.mimeType ? res.mimeType.slice(0, 120) : undefined,
    uploadedBy: res.uploadedBy.trim().slice(0, 100) || 'Admin',
    uploaderUid: res.uploaderUid ? res.uploaderUid.trim().slice(0, 128) : undefined,
    uploadedAt: res.uploadedAt,
    featured: res.featured,
    frequent: res.frequent !== undefined ? Boolean(res.frequent) : undefined,
    quickShare: res.quickShare !== undefined ? Boolean(res.quickShare) : undefined,
    expiresAt: res.expiresAt || undefined,
    deleted: Boolean(res.deleted),
    deletedAt: res.deletedAt || undefined,
    deletedByUid: res.deletedByUid ? res.deletedByUid.trim().slice(0, 128) : undefined,
    deletedByName: res.deletedByName ? res.deletedByName.trim().slice(0, 80) : undefined,
  });
}

function sanitizeHubItem(item: HubItem): HubItem {
  return stripUndefined({
    id: item.id,
    kind: item.kind,
    semesterId: item.semesterId,
    courseId: item.courseId || undefined,
    title: item.title.trim().slice(0, 200),
    description: (item.description || '').trim().slice(0, 2000),
    fileType: item.fileType,
    sizeLabel: (item.sizeLabel || 'File').trim().slice(0, 40),
    sizeBytes: typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) ? Math.max(0, Math.round(item.sizeBytes)) : undefined,
    fileHash: item.fileHash ? item.fileHash.slice(0, 128) : undefined,
    downloadCount: typeof item.downloadCount === 'number' && Number.isFinite(item.downloadCount) ? Math.max(0, Math.round(item.downloadCount)) : undefined,
    storageAccountId: item.storageAccountId ? item.storageAccountId.slice(0, 128) : undefined,
    storageAccountEmail: item.storageAccountEmail ? item.storageAccountEmail.slice(0, 160) : undefined,
    folderName: item.folderName ? item.folderName.slice(0, 120) : undefined,
    url: (item.url || '').trim().slice(0, 1000),
    downloadUrl: item.downloadUrl ? item.downloadUrl.trim().slice(0, 1000) : undefined,
    driveFileId: item.driveFileId ? item.driveFileId.trim().slice(0, 160) : undefined,
    thumbnailUrl: item.thumbnailUrl ? item.thumbnailUrl.trim().slice(0, 1000) : undefined,
    storageProvider: item.storageProvider || undefined,
    dataContent: sanitizeInlineContent(item.dataContent),
    fileName: item.fileName ? item.fileName.slice(0, 200) : undefined,
    mimeType: item.mimeType ? item.mimeType.slice(0, 120) : undefined,
    examType: item.examType || undefined,
    examYear: item.examYear ? item.examYear.trim().slice(0, 16) : undefined,
    eventName: item.eventName ? item.eventName.trim().slice(0, 120) : undefined,
    recordedDate: item.recordedDate ? item.recordedDate.trim().slice(0, 32) : undefined,
    designation: item.designation ? item.designation.trim().slice(0, 120) : undefined,
    department: item.department ? item.department.trim().slice(0, 120) : undefined,
    institution: item.institution ? item.institution.trim().slice(0, 160) : undefined,
    email: item.email ? item.email.trim().slice(0, 160) : undefined,
    phone: item.phone ? item.phone.trim().slice(0, 40) : undefined,
    officeRoom: item.officeRoom ? item.officeRoom.trim().slice(0, 80) : undefined,
    officeHours: item.officeHours ? item.officeHours.trim().slice(0, 120) : undefined,
    uploaderName: (item.uploaderName || 'Student').trim().slice(0, 100),
    uploaderEmail: item.uploaderEmail ? item.uploaderEmail.trim().slice(0, 160) : undefined,
    uploaderUid: (item.uploaderUid || 'guest').trim().slice(0, 128),
    studentId: item.studentId ? item.studentId.trim().slice(0, 40) : undefined,
    createdAt: item.createdAt,
    expiresAt: item.expiresAt || undefined,
    deleted: Boolean(item.deleted),
    deletedAt: item.deletedAt || undefined,
    deletedByUid: item.deletedByUid ? item.deletedByUid.trim().slice(0, 128) : undefined,
    deletedByName: item.deletedByName ? item.deletedByName.trim().slice(0, 80) : undefined,
  });
}

function sanitizePage(page: CustomPage): CustomPage {
  return stripUndefined({
    id: page.id,
    slug: page.slug.trim().toLowerCase().slice(0, 80),
    title: page.title.trim().slice(0, 160),
    subtitle: page.subtitle ? page.subtitle.trim().slice(0, 300) : undefined,
    body: page.body.trim().slice(0, 12000),
    category: page.category.trim().slice(0, 60) || 'General',
    iconKey: page.iconKey || 'file',
    tone: page.tone || 'blue',
    showInNav: Boolean(page.showInNav),
    published: Boolean(page.published),
    order: typeof page.order === 'number' ? Math.max(0, Math.min(999, Math.round(page.order))) : 0,
    attachments: page.attachments ? page.attachments.slice(0, 12).map(sanitizeAttachment) : undefined,
    createdBy: (page.createdBy || 'Admin').slice(0, 100),
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
  });
}

function sanitizeReview(review: ReviewItem): ReviewItem {
  const safePayload: Record<string, string> = {};
  for (const [k, v] of Object.entries(review.payload || {})) {
    if (typeof v !== 'string') continue;
    if (k === 'dataContent') {
      if (v.length <= MAX_INLINE_DATA_CHARS) safePayload[k] = v;
    } else if (k === 'body' || k === 'content') {
      safePayload[k] = v.slice(0, 10000);
    } else {
      safePayload[k] = v.slice(0, 1500);
    }
  }
  return stripUndefined({
    id: review.id,
    kind: review.kind,
    entityType: review.entityType,
    targetId: review.targetId || undefined,
    title: review.title.trim().slice(0, 200),
    summary: review.summary.trim().slice(0, 1000),
    submittedBy: review.submittedBy.trim().slice(0, 80) || 'Student',
    studentId: review.studentId ? review.studentId.trim().slice(0, 40) : undefined,
    submittedByUid: review.submittedByUid || 'guest',
    submittedAt: review.submittedAt,
    status: review.status,
    payload: safePayload,
  });
}

function sanitizeMeta(meta: HubMetaDoc): HubMetaDoc {
  const s = meta.settings;
  const clampInt = (val: number | undefined, min: number, max: number, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.min(max, Math.max(min, Math.round(val)))
      : fallback;
  const safeSemId =
    (meta.currentSemesterId || 'sem-fall-2026').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) ||
    'sem-fall-2026';
  const safeFont = s.fontFamily || 'system';
  const safeAccent = s.accentColor || 'blue';
  const safeDensity = s.density === 'airy' ? 'airy' : 'compact';
  const safeTheme =
    s.themeMode === 'dark' || s.themeMode === 'system' ? s.themeMode : 'light';
  const optStr = (val: string | undefined, max: number): string | undefined => {
    const trimmed = (val || '').slice(0, max);
    return trimmed ? trimmed : undefined;
  };
  const customTabsEntries = s.customTabs
    ? Object.entries(s.customTabs)
        .slice(0, 40)
        .filter(([, list]) => Array.isArray(list) && list.length > 0)
        .map(([key, list]) => [
          key.slice(0, 40),
          list.slice(0, 30).map((t) =>
            stripUndefined({
              id: String(t.id || '').slice(0, 60),
              label: String(t.label || '').trim().slice(0, 40),
              tone: t.tone,
              isProtected: t.isProtected ? true : undefined,
              passwordSalt:
                t.isProtected && typeof t.passwordSalt === 'string' && t.passwordSalt.trim()
                  ? t.passwordSalt.trim().slice(0, 64)
                  : undefined,
              passwordHash:
                t.isProtected && typeof t.passwordHash === 'string' && t.passwordHash.trim()
                  ? t.passwordHash.trim().slice(0, 128)
                  : undefined,
              createdByUid:
                t.isProtected && typeof t.createdByUid === 'string' && t.createdByUid.trim()
                  ? t.createdByUid.trim().slice(0, 128)
                  : undefined,
            })
          ),
        ])
    : [];

  const uiStyle =
    s.uiStyle === 'apple' || s.uiStyle === 'minimal' || s.uiStyle === 'soft' || s.uiStyle === 'google'
      ? s.uiStyle
      : 'google';
  const uiScale = clampInt(s.uiScale, 70, 125, 90);
  const textScale = clampInt(s.textScale, 80, 140, 100);
  const driveFolderName = (s.driveFolderName || 'Agricultural Science 251 Uploads').slice(0, 120);
  const maxDriveFileMb = clampInt(s.maxDriveFileMb, 5, 500, 150);
  const glassOpacity = clampInt(s.glassOpacity, 40, 100, 62);
  const glassBlur = clampInt(s.glassBlur, 0, 36, 22);
  const glassBorderStrength = clampInt(s.glassBorderStrength, 0, 100, 100);
  const ambientGlow = clampInt(s.ambientGlow, 0, 100, 72);
  const cardRadius =
    s.cardRadius === 'sharp' || s.cardRadius === 'pill' ? s.cardRadius : 'rounded';
  const defaultNoticeView = s.defaultNoticeView === 'timeline' ? 'timeline' : 'list';
  const recentlyViewedTitle = (s.recentlyViewedTitle || 'Recently Viewed').slice(0, 60);
  const recentlyViewedPosition =
    s.recentlyViewedPosition === 'top' || s.recentlyViewedPosition === 'bottom'
      ? s.recentlyViewedPosition
      : 'middle';
  const trashRetentionDays = clampInt(s.trashRetentionDays, 1, 365, 30);
  const storageLimitMb = clampInt(s.storageLimitMb, 100, 2000000, 15360);

  const sanitizeIdList = (arr: string[] | undefined) => {
    if (!Array.isArray(arr) || arr.length === 0) return undefined;
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of arr) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim().slice(0, 60);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
        if (out.length >= 30) break;
      }
    }
    return out.length > 0 ? out : undefined;
  };
  const homeFeatureOrder = sanitizeIdList(s.homeFeatureOrder);
  const homePinnedFeatures = sanitizeIdList(s.homePinnedFeatures);

  return stripUndefined({
    currentSemesterId: safeSemId,
    seeded: Boolean(meta.seeded),
    version:
      typeof meta.version === 'number' && Number.isFinite(meta.version)
        ? Math.round(meta.version)
        : 3,
    updatedAt: new Date().toISOString(),
    settings: stripUndefined({
      // 7 rules-required keys
      brandLine1: (s.brandLine1 || 'Agricultural').slice(0, 80),
      brandLine2: (s.brandLine2 || 'Science 251').slice(0, 80),
      fontFamily: safeFont,
      accentColor: safeAccent,
      density: safeDensity,
      avatarInitial: (s.avatarInitial || 'M').slice(0, 4),
      quickTipText: (s.quickTipText || '').slice(0, 500),
      // Optional keys (omitted when empty or equal to normalizeMetaDoc defaults)
      brandSubtitle:
        s.brandSubtitle !== undefined && s.brandSubtitle.trim() !== 'Academic Materials'
          ? s.brandSubtitle.trim().slice(0, 80)
          : undefined,
      chatName: optStr(s.chatName, 80),
      chatAvatarUrl: optStr(s.chatAvatarUrl, 200000),
      welcomeHeadingLine1: optStr(s.welcomeHeadingLine1, 120),
      welcomeHeadingLine2: optStr(s.welcomeHeadingLine2, 120),
      welcomeSubtitle: optStr(s.welcomeSubtitle, 300),
      showWelcomeBanner: s.showWelcomeBanner ? true : undefined,
      showQuickAccess: s.showQuickAccess === false ? false : undefined,
      showFeaturedResources: s.showFeaturedResources === false ? false : undefined,
      allowStudentContributions: s.allowStudentContributions === false ? false : undefined,
      allowStudentComments: s.allowStudentComments === false ? false : undefined,
      footerText: optStr(s.footerText, 240),
      logoUrl: optStr(s.logoUrl, 200000),
      bannerImageUrl: optStr(s.bannerImageUrl, 1000),
      themeMode: safeTheme !== 'light' ? safeTheme : undefined,
      uiStyle: uiStyle !== 'google' ? uiStyle : undefined,
      uiScale: uiScale !== 90 ? uiScale : undefined,
      textScale: textScale !== 100 ? textScale : undefined,
      driveFolderId: optStr(s.driveFolderId, 160),
      driveFolderName:
        driveFolderName !== 'Agricultural Science 251 Uploads' ? driveFolderName : undefined,
      studentUploadEndpoint: optStr(s.studentUploadEndpoint, 500),
      maxDriveFileMb: maxDriveFileMb !== 150 ? maxDriveFileMb : undefined,
      glassOpacity: glassOpacity !== 62 ? glassOpacity : undefined,
      glassBlur: glassBlur !== 22 ? glassBlur : undefined,
      glassBorderStrength: glassBorderStrength !== 100 ? glassBorderStrength : undefined,
      ambientGlow: ambientGlow !== 72 ? ambientGlow : undefined,
      cardRadius: cardRadius !== 'rounded' ? cardRadius : undefined,
      allowStudentDirectNotices: s.allowStudentDirectNotices === false ? false : undefined,
      allowStudentTabEditing: s.allowStudentTabEditing ? true : undefined,
      defaultNoticeView: defaultNoticeView !== 'list' ? defaultNoticeView : undefined,
      showCourseCodeOnNotices: s.showCourseCodeOnNotices ? true : undefined,
      showRecentlyViewed: s.showRecentlyViewed === false ? false : undefined,
      recentlyViewedTitle:
        recentlyViewedTitle !== 'Recently Viewed' ? recentlyViewedTitle : undefined,
      recentlyViewedPosition:
        recentlyViewedPosition !== 'middle' ? recentlyViewedPosition : undefined,
      trashRetentionDays: trashRetentionDays !== 30 ? trashRetentionDays : undefined,
      storageLimitMb: storageLimitMb !== 15360 ? storageLimitMb : undefined,
      homeFeatureOrder,
      homePinnedFeatures,
      customTabs: customTabsEntries.length > 0 ? Object.fromEntries(customTabsEntries) : undefined,
    }) as SiteSettings,
  });
}

function normalizeMetaDoc(raw: HubMetaDoc | null): HubMetaDoc | null {
  if (!raw) return null;
  const s = (raw.settings || {}) as Partial<SiteSettings>;
  return {
    ...raw,
    settings: {
      brandLine1: s.brandLine1 ?? 'Agricultural',
      brandLine2: s.brandLine2 ?? 'Science 251',
      brandSubtitle: s.brandSubtitle !== undefined ? s.brandSubtitle : 'Academic Materials',
      chatName: s.chatName ?? '',
      chatAvatarUrl: s.chatAvatarUrl ?? '',
      welcomeHeadingLine1: s.welcomeHeadingLine1 ?? '',
      welcomeHeadingLine2: s.welcomeHeadingLine2 ?? '',
      welcomeSubtitle: s.welcomeSubtitle ?? '',
      showWelcomeBanner: Boolean(s.showWelcomeBanner),
      showQuickAccess: s.showQuickAccess !== false,
      showFeaturedResources: s.showFeaturedResources !== false,
      allowStudentContributions: s.allowStudentContributions !== false,
      allowStudentComments: s.allowStudentComments !== false,
      footerText: s.footerText ?? '',
      logoUrl: s.logoUrl ?? '',
      bannerImageUrl: s.bannerImageUrl ?? '',
      fontFamily: s.fontFamily ?? 'system',
      accentColor: s.accentColor ?? 'blue',
      density: s.density === 'airy' ? 'airy' : 'compact',
      themeMode: s.themeMode ?? 'light',
      uiStyle: s.uiStyle ?? 'google',
      uiScale: s.uiScale ?? 90,
      textScale: s.textScale ?? 100,
      avatarInitial: s.avatarInitial ?? 'M',
      quickTipText: s.quickTipText ?? '',
      driveFolderId: s.driveFolderId ?? '',
      driveFolderName: s.driveFolderName ?? 'Agricultural Science 251 Uploads',
      studentUploadEndpoint: s.studentUploadEndpoint ?? '',
      maxDriveFileMb: s.maxDriveFileMb ?? 150,
      glassOpacity: s.glassOpacity ?? 62,
      glassBlur: s.glassBlur ?? 22,
      glassBorderStrength: s.glassBorderStrength ?? 100,
      ambientGlow: s.ambientGlow ?? 72,
      cardRadius: s.cardRadius ?? 'rounded',
      allowStudentDirectNotices: s.allowStudentDirectNotices !== false,
      allowStudentTabEditing: Boolean(s.allowStudentTabEditing),
      defaultNoticeView: s.defaultNoticeView === 'timeline' ? 'timeline' : 'list',
      showCourseCodeOnNotices: Boolean(s.showCourseCodeOnNotices),
      showRecentlyViewed: s.showRecentlyViewed !== false,
      recentlyViewedTitle: s.recentlyViewedTitle ?? 'Recently Viewed',
      recentlyViewedPosition: s.recentlyViewedPosition ?? 'middle',
      trashRetentionDays: s.trashRetentionDays ?? 30,
      storageLimitMb: s.storageLimitMb ?? 15360,
      homeFeatureOrder: Array.isArray(s.homeFeatureOrder) ? s.homeFeatureOrder : undefined,
      homePinnedFeatures: Array.isArray(s.homePinnedFeatures) ? s.homePinnedFeatures : undefined,
      customTabs: s.customTabs,
    },
  };
}

export async function checkIsUserAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribePublicHub(handlers: {
  onMeta: (meta: HubMetaDoc | null) => void;
  onSemesters: (items: Semester[]) => void;
  onCourses: (items: Course[]) => void;
  onNotices: (items: Notice[]) => void;
  onResources: (items: ResourceItem[]) => void;
  onTips: (items: TipGuide[]) => void;
  onLinks: (items: UsefulLink[]) => void;
  onComments: (items: HubComment[]) => void;
}): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'meta', 'hub'),
      (snap) => handlers.onMeta(normalizeMetaDoc(snap.exists() ? (snap.data() as HubMetaDoc) : null)),
      (err) => handleFirestoreError(err, OperationType.GET, 'meta/hub')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'semesters'), limit(40)),
      (snap) => handlers.onSemesters(snap.docs.map((d) => d.data() as Semester)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'semesters')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'courses'), limit(120)),
      (snap) => handlers.onCourses(snap.docs.map((d) => d.data() as Course)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'notices'), limit(150)),
      (snap) => handlers.onNotices(snap.docs.map((d) => d.data() as Notice)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'notices')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'resources'), limit(200)),
      (snap) => handlers.onResources(snap.docs.map((d) => d.data() as ResourceItem)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'resources')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'tips'), limit(150)),
      (snap) => handlers.onTips(snap.docs.map((d) => d.data() as TipGuide)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'tips')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'links'), limit(150)),
      (snap) => handlers.onLinks(snap.docs.map((d) => d.data() as UsefulLink)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'links')
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(db, 'comments'), limit(300)),
      (snap) => handlers.onComments(snap.docs.map((d) => d.data() as HubComment)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'comments')
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

/** Public visitors query only published custom pages; Admins subscribe to all pages including drafts. */
export function subscribePages(
  isAdmin: boolean,
  onData: (items: CustomPage[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'pages'), limit(60))
    : query(collection(db, 'pages'), where('published', '==', true), limit(60));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as CustomPage)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      onData(items);
    },
    (err) => {
      console.warn('Custom pages sync unavailable yet; using built-in pages.', err.message);
    }
  );
}

export function subscribeReviews(
  uid: string,
  isAdmin: boolean,
  onData: (items: ReviewItem[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'reviews'), limit(150))
    : query(collection(db, 'reviews'), where('submittedByUid', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ReviewItem)),
    (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
  );
}

/** Single real-time listener for all community sections (event photos included ONLY when verified user is signed in). */
export function subscribeHubItems(
  isVerified: boolean,
  onData: (items: HubItem[]) => void
): Unsubscribe {
  const q = isVerified
    ? query(collection(db, 'hubItems'), limit(250))
    : query(
        collection(db, 'hubItems'),
        where('kind', 'in', ['note', 'suggestion', 'question', 'recording', 'docbox', 'teacher']),
        limit(250)
      );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HubItem)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    (err) => {
      console.warn('Community hubItems sync unavailable:', err.message);
    }
  );
}

/** One-time Admin-initiated cloud seed writing initial hub records in two ordered batches so comment target checks pass. */
export async function seedCloudFromState(state: HubState, adminUid: string): Promise<void> {
  try {
    const contentBatch = writeBatch(db);
    contentBatch.set(
      doc(db, 'meta', 'hub'),
      sanitizeMeta({
        currentSemesterId: state.currentSemesterId,
        seeded: true,
        version: state.version,
        settings: state.settings,
      })
    );
    for (const s of state.semesters) {
      contentBatch.set(doc(db, 'semesters', s.id), stripUndefined(s));
    }
    for (const c of state.courses) {
      contentBatch.set(doc(db, 'courses', c.id), stripUndefined(c));
    }
    for (const n of state.notices) {
      contentBatch.set(doc(db, 'notices', n.id), sanitizeNotice(n));
    }
    for (const r of state.resources) {
      contentBatch.set(doc(db, 'resources', r.id), sanitizeResource(r));
    }
    for (const t of state.tips) {
      contentBatch.set(doc(db, 'tips', t.id), stripUndefined(t));
    }
    for (const l of state.links) {
      contentBatch.set(doc(db, 'links', l.id), stripUndefined(l));
    }
    for (const p of state.pages || []) {
      contentBatch.set(doc(db, 'pages', p.id), sanitizePage(p));
    }
    await contentBatch.commit();

    const socialBatch = writeBatch(db);
    for (const cm of state.comments) {
      socialBatch.set(
        doc(db, 'comments', cm.id),
        stripUndefined({
          ...cm,
          authorUid: cm.authorUid || adminUid,
        })
      );
    }
    for (const rv of state.reviews) {
      socialBatch.set(
        doc(db, 'reviews', rv.id),
        sanitizeReview({
          ...rv,
          submittedByUid: rv.submittedByUid || adminUid,
        })
      );
    }
    await socialBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/hub');
  }
}

export async function saveHubMeta(meta: HubMetaDoc): Promise<void> {
  try {
    await setDoc(doc(db, 'meta', 'hub'), sanitizeMeta(meta));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/hub');
  }
}

export async function upsertSemesterDoc(semester: Semester): Promise<void> {
  try {
    await setDoc(doc(db, 'semesters', semester.id), stripUndefined(semester));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `semesters/${semester.id}`);
  }
}

export async function deleteSemesterDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'semesters', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `semesters/${id}`);
  }
}

export async function upsertCourseDoc(course: Course): Promise<void> {
  try {
    await setDoc(doc(db, 'courses', course.id), stripUndefined(course));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `courses/${course.id}`);
  }
}

export async function deleteCourseDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'courses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${id}`);
  }
}

export async function upsertNoticeDoc(notice: Notice): Promise<void> {
  try {
    await setDoc(doc(db, 'notices', notice.id), sanitizeNotice(notice));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notices/${notice.id}`);
  }
}

export async function deleteNoticeDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notices/${id}`);
  }
}

export async function upsertResourceDoc(res: ResourceItem): Promise<void> {
  try {
    await setDoc(doc(db, 'resources', res.id), sanitizeResource(res));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `resources/${res.id}`);
  }
}

export async function deleteResourceDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'resources', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `resources/${id}`);
  }
}

export async function upsertTipDoc(tip: TipGuide): Promise<void> {
  try {
    await setDoc(doc(db, 'tips', tip.id), stripUndefined(tip));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tips/${tip.id}`);
  }
}

export async function deleteTipDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tips', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tips/${id}`);
  }
}

export async function upsertLinkDoc(link: UsefulLink): Promise<void> {
  try {
    await setDoc(doc(db, 'links', link.id), stripUndefined(link));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `links/${link.id}`);
  }
}

export async function deleteLinkDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'links', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `links/${id}`);
  }
}

export async function upsertPageDoc(page: CustomPage): Promise<void> {
  try {
    await setDoc(doc(db, 'pages', page.id), sanitizePage(page));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pages/${page.id}`);
  }
}

export async function deletePageDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pages/${id}`);
  }
}

export async function createCommentDoc(comment: HubComment): Promise<void> {
  try {
    await setDoc(doc(db, 'comments', comment.id), stripUndefined(comment));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `comments/${comment.id}`);
  }
}

export async function deleteCommentDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'comments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `comments/${id}`);
  }
}

export async function createReviewDoc(review: ReviewItem): Promise<void> {
  try {
    await setDoc(doc(db, 'reviews', review.id), sanitizeReview(review));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${review.id}`);
  }
}

export async function updateReviewStatusDoc(
  id: string,
  status: 'pending' | 'approved' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${id}`);
  }
}

export async function deleteReviewDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${id}`);
  }
}

export async function upsertHubItemDoc(item: HubItem): Promise<void> {
  try {
    await setDoc(doc(db, 'hubItems', item.id), sanitizeHubItem(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hubItems/${item.id}`);
  }
}

export async function deleteHubItemDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'hubItems', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hubItems/${id}`);
  }
}

export async function incrementResourceDownloadCount(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'resources', id), { downloadCount: increment(1) });
  } catch (err) {
    console.warn('Could not increment resource download count:', err);
  }
}

export async function incrementHubItemDownloadCount(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'hubItems', id), { downloadCount: increment(1) });
  } catch (err) {
    console.warn('Could not increment hubItem download count:', err);
  }
}

// --- Group Chat ---
export function subscribeChatMessages(onData: (items: ChatMessage[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'chatMessages'), orderBy('createdAt', 'desc'), limit(200)),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ChatMessage).reverse();
      onData(items);
    },
    (err) => console.warn('Chat messages sync unavailable:', err.message)
  );
}

export function subscribeChatTyping(onData: (items: ChatTyping[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'chatTyping'), limit(40)),
    (snap) => onData(snap.docs.map((d) => d.data() as ChatTyping)),
    () => {}
  );
}

export async function createChatMessageDoc(msg: ChatMessage): Promise<void> {
  try {
    const safeAttachment = msg.attachment
      ? stripUndefined({
          title: msg.attachment.title.trim().slice(0, 200) || 'Attachment',
          fileType: msg.attachment.fileType,
          sizeLabel: (msg.attachment.sizeLabel || 'File').trim().slice(0, 40),
          url: (msg.attachment.url || '').trim().slice(0, 1000),
          downloadUrl: msg.attachment.downloadUrl
            ? msg.attachment.downloadUrl.trim().slice(0, 1000)
            : undefined,
          driveFileId: msg.attachment.driveFileId
            ? msg.attachment.driveFileId.trim().slice(0, 160)
            : undefined,
          storageAccountEmail: msg.attachment.storageAccountEmail
            ? msg.attachment.storageAccountEmail.trim().slice(0, 160)
            : undefined,
          fileName: msg.attachment.fileName
            ? msg.attachment.fileName.trim().slice(0, 200)
            : undefined,
          folderName: msg.attachment.folderName
            ? msg.attachment.folderName.trim().slice(0, 120)
            : undefined,
          dataContent: sanitizeInlineContent(msg.attachment.dataContent),
          mimeType: msg.attachment.mimeType ? msg.attachment.mimeType.slice(0, 120) : undefined,
          storageProvider: msg.attachment.storageProvider || undefined,
        })
      : undefined;

    const safePoll = msg.poll
      ? stripUndefined({
          question: msg.poll.question.trim().slice(0, 240),
          options: msg.poll.options
            .map((o) => o.trim().slice(0, 100))
            .filter(Boolean)
            .slice(0, 6),
          allowMultiple: Boolean(msg.poll.allowMultiple),
          votes: msg.poll.votes || {},
        })
      : undefined;

    await setDoc(
      doc(db, 'chatMessages', msg.id),
      stripUndefined({
        ...msg,
        text: (msg.text.trim() || msg.poll?.question || msg.attachment?.title || 'Message').slice(0, 2000),
        senderName: msg.senderName.trim().slice(0, 80) || 'Student',
        senderEmail: msg.senderEmail ? msg.senderEmail.trim().slice(0, 160) : undefined,
        replyToText: msg.replyToText ? msg.replyToText.trim().slice(0, 200) : undefined,
        replyToSender: msg.replyToSender ? msg.replyToSender.trim().slice(0, 80) : undefined,
        forwardedFrom: msg.forwardedFrom ? msg.forwardedFrom.trim().slice(0, 80) : undefined,
        pinnedAt: msg.pinnedAt ? msg.pinnedAt.slice(0, 64) : undefined,
        pinnedBy: msg.pinnedBy ? msg.pinnedBy.trim().slice(0, 80) : undefined,
        pinnedByRole:
          msg.pinnedByRole === 'admin' || msg.pinnedByRole === 'student'
            ? msg.pinnedByRole
            : undefined,
        editedAt: msg.editedAt ? msg.editedAt.slice(0, 64) : undefined,
        attachment: safeAttachment,
        poll: safePoll && safePoll.options.length >= 2 ? safePoll : undefined,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chatMessages/${msg.id}`);
  }
}

export async function updateChatMessageTextDoc(id: string, text: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatMessages', id), {
      text: text.trim().slice(0, 2000),
      editedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatMessages/${id}`);
  }
}

export async function updateChatReactionsDoc(
  id: string,
  reactions: Record<string, string[]>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatMessages', id), { reactions });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatMessages/${id}`);
  }
}

export async function updateChatPollDoc(
  id: string,
  poll: NonNullable<ChatMessage['poll']>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'chatMessages', id), { poll });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatMessages/${id}`);
  }
}

export async function updateChatPinDoc(
  id: string,
  pinned: boolean,
  pinnedBy?: string,
  pinnedByRole?: 'admin' | 'student'
): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'chatMessages', id),
      pinned
        ? {
            pinned: true,
            pinnedAt: new Date().toISOString(),
            pinnedBy: (pinnedBy || 'Admin').trim().slice(0, 80),
            pinnedByRole: pinnedByRole === 'admin' ? 'admin' : 'student',
          }
        : {
            pinned: false,
          }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatMessages/${id}`);
  }
}

export async function unpinAllChatMessagesDocs(pinnedIds: string[]): Promise<void> {
  if (pinnedIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of pinnedIds.slice(0, 200)) {
    batch.update(doc(db, 'chatMessages', id), { pinned: false });
  }
  await batch.commit();
}

export async function deleteChatMessageDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chatMessages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatMessages/${id}`);
  }
}

export async function deleteAllChatMessagesDocs(): Promise<number> {
  const snap = await getDocs(query(collection(db, 'chatMessages'), limit(300)));
  if (snap.empty) return 0;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return snap.size;
}

export async function setChatTypingDoc(uid: string, displayName: string): Promise<void> {
  try {
    await setDoc(doc(db, 'chatTyping', uid), {
      uid,
      displayName: displayName.trim().slice(0, 80) || 'Student',
      updatedAtMs: Date.now(),
    });
  } catch {
    // Non-critical ephemeral status
  }
}

export async function clearChatTypingDoc(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chatTyping', uid));
  } catch {
    // Ignore
  }
}

// --- Academic Calendar ---
export function subscribeCalendarEvents(onData: (items: CalendarEvent[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'calendarEvents'), limit(250)),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as CalendarEvent)
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
      onData(items);
    },
    (err) => console.warn('Calendar sync unavailable:', err.message)
  );
}

export async function upsertCalendarEventDoc(ev: CalendarEvent): Promise<void> {
  try {
    await setDoc(
      doc(db, 'calendarEvents', ev.id),
      stripUndefined({
        ...ev,
        title: ev.title.trim().slice(0, 200),
        description: ev.description ? ev.description.trim().slice(0, 2000) : undefined,
        location: ev.location ? ev.location.trim().slice(0, 160) : undefined,
        createdBy: ev.createdBy.trim().slice(0, 100) || 'Admin',
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `calendarEvents/${ev.id}`);
  }
}

export async function deleteCalendarEventDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'calendarEvents', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `calendarEvents/${id}`);
  }
}

// --- Multi-Google Drive Storage Accounts (Admin-only metadata; NO tokens) ---
export function subscribeStorageAccounts(
  isAdmin: boolean,
  onData: (items: StorageAccount[]) => void
): Unsubscribe {
  if (!isAdmin) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'storageAccounts'), limit(30)),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as StorageAccount)
        .sort((a, b) => (a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1));
      onData(items);
    },
    (err) => console.warn('Storage accounts sync unavailable:', err.message)
  );
}

export async function upsertStorageAccountDoc(acct: StorageAccount): Promise<void> {
  try {
    await setDoc(
      doc(db, 'storageAccounts', acct.id),
      stripUndefined({
        ...acct,
        email: acct.email.trim().slice(0, 160),
        label: acct.label.trim().slice(0, 100) || 'Google Drive',
        folderName: acct.folderName.trim().slice(0, 120) || 'DIU Course Hub Uploads',
        assignedCategories: (acct.assignedCategories || []).slice(0, 10),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `storageAccounts/${acct.id}`);
  }
}

export async function deleteStorageAccountDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'storageAccounts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `storageAccounts/${id}`);
  }
}

// --- Immutable Activity Audit Log ---
export function subscribeActivityLogs(
  isAdmin: boolean,
  onData: (items: ActivityLog[]) => void
): Unsubscribe {
  if (!isAdmin) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(250)),
    (snap) => onData(snap.docs.map((d) => d.data() as ActivityLog)),
    (err) => console.warn('Activity logs sync unavailable:', err.message)
  );
}

export async function createActivityLogDoc(entry: ActivityLog): Promise<void> {
  try {
    await setDoc(
      doc(db, 'activityLogs', entry.id),
      stripUndefined({
        ...entry,
        actorUid: (entry.actorUid || 'guest').slice(0, 128),
        actorName: (entry.actorName || 'Visitor').slice(0, 100),
        action: entry.action.slice(0, 100),
        targetTitle: (entry.targetTitle || 'Item').slice(0, 200),
        targetId: entry.targetId ? entry.targetId.slice(0, 128) : undefined,
        details: entry.details ? entry.details.slice(0, 500) : undefined,
      })
    );
  } catch {
    // Non-blocking audit log write
  }
}

// --- Push Notifications & Devices ---
export function subscribePushNotifications(
  onData: (items: PushNotification[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'pushNotifications'), orderBy('sentAt', 'desc'), limit(50)),
    (snap) => onData(snap.docs.map((d) => d.data() as PushNotification)),
    () => {}
  );
}

export async function createPushNotificationDoc(notif: PushNotification): Promise<void> {
  try {
    await setDoc(
      doc(db, 'pushNotifications', notif.id),
      stripUndefined({
        ...notif,
        title: notif.title.trim().slice(0, 140),
        message: notif.message.trim().slice(0, 600),
        linkHash: notif.linkHash ? notif.linkHash.trim().slice(0, 200) : undefined,
        sentBy: notif.sentBy.trim().slice(0, 100) || 'Admin',
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pushNotifications/${notif.id}`);
  }
}

export async function deletePushNotificationDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pushNotifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pushNotifications/${id}`);
  }
}

export function subscribePushDevices(
  isAdmin: boolean,
  onData: (items: PushDevice[]) => void
): Unsubscribe {
  if (!isAdmin) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'pushDevices'), limit(200)),
    (snap) => onData(snap.docs.map((d) => d.data() as PushDevice)),
    () => {}
  );
}

export async function upsertPushDeviceDoc(device: PushDevice): Promise<void> {
  try {
    await setDoc(
      doc(db, 'pushDevices', device.id),
      stripUndefined({
        ...device,
        userAgent: device.userAgent ? device.userAgent.slice(0, 200) : undefined,
        label: device.label ? device.label.slice(0, 120) : undefined,
      })
    );
  } catch {
    // Non-fatal
  }
}

// --- Per-User Preferences (Recently Viewed + Personal Home Pins sync) ---
export interface UserPrefsData {
  recentlyViewed?: RecentlyViewedItem[];
  pinnedHomeFeatures?: string[];
}

export async function loadUserPrefs(uid: string): Promise<UserPrefsData | null> {
  try {
    const snap = await getDoc(doc(db, 'userPrefs', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as UserPrefsData;
    return {
      recentlyViewed: Array.isArray(data.recentlyViewed) ? data.recentlyViewed : undefined,
      pinnedHomeFeatures: Array.isArray(data.pinnedHomeFeatures) ? data.pinnedHomeFeatures : undefined,
    };
  } catch {
    return null;
  }
}

export async function saveUserPrefs(
  uid: string,
  prefs: { recentlyViewed: RecentlyViewedItem[]; pinnedHomeFeatures?: string[] }
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'userPrefs', uid),
      stripUndefined({
        uid,
        recentlyViewed: prefs.recentlyViewed.slice(0, 24),
        pinnedHomeFeatures: Array.isArray(prefs.pinnedHomeFeatures)
          ? prefs.pinnedHomeFeatures
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim().slice(0, 60))
              .slice(0, 30)
          : undefined,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Non-fatal
  }
}

export async function upsertCoursesBatch(courses: Course[]): Promise<void> {
  if (courses.length === 0) return;
  const batch = writeBatch(db);
  for (const c of courses.slice(0, 200)) {
    batch.set(doc(db, 'courses', c.id), stripUndefined(c));
  }
  await batch.commit();
}

export async function upsertSemestersBatch(semesters: Semester[]): Promise<void> {
  if (semesters.length === 0) return;
  const batch = writeBatch(db);
  for (const s of semesters.slice(0, 100)) {
    batch.set(doc(db, 'semesters', s.id), stripUndefined(s));
  }
  await batch.commit();
}

export async function upsertNoticesBatch(notices: Notice[]): Promise<void> {
  if (notices.length === 0) return;
  const batch = writeBatch(db);
  for (const n of notices.slice(0, 200)) {
    batch.set(doc(db, 'notices', n.id), sanitizeNotice(n));
  }
  await batch.commit();
}

// --- Live Online Presence (for Activity Log "Currently Online Persons") ---
export function subscribeOnlinePresence(
  isAdmin: boolean,
  onData: (items: OnlinePresence[]) => void
): Unsubscribe {
  if (!isAdmin) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'onlinePresence'), limit(120)),
    (snap) => onData(snap.docs.map((d) => d.data() as OnlinePresence)),
    () => {}
  );
}

export async function upsertOnlinePresenceDoc(presence: OnlinePresence): Promise<void> {
  try {
    await setDoc(
      doc(db, 'onlinePresence', presence.id),
      stripUndefined({
        id: presence.id.slice(0, 128),
        displayName: (presence.displayName || 'Visitor').trim().slice(0, 80),
        email: presence.email ? presence.email.trim().slice(0, 160) : undefined,
        role: presence.role,
        activeTab: (presence.activeTab || 'home').slice(0, 40),
        lastSeenMs: Date.now(),
      })
    );
  } catch {
    // Non-critical heartbeat
  }
}

export async function deleteOnlinePresenceDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'onlinePresence', id));
  } catch {
    // Ignore
  }
}

