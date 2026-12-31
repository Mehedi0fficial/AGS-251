export type NavTab =
  | 'home'
  | 'courses'
  | 'notices'
  | 'chat'
  | 'notes'
  | 'questions'
  | 'recordings'
  | 'docbox'
  | 'photos'
  | 'teachers'
  | 'tools'
  | 'files'
  | 'share'
  | 'tips'
  | 'links'
  | 'storage'
  | 'activity'
  | 'notifications'
  | 'trash'
  | 'about'
  | 'settings'
  | 'page'
  | 'notice';

export type UserRole = 'admin' | 'student';

export type AccentColorId = 'blue' | 'green' | 'purple' | 'amber' | 'rose';

export type FontOptionId =
  | 'tw-cen'
  | 'century-gothic'
  | 'arial'
  | 'georgia'
  | 'system';

export type DensityMode = 'airy' | 'compact';

export type FontSizePresetId = 'small' | 'default' | 'large' | 'xlarge';

export type ThemeMode = 'light' | 'dark' | 'system';

export type RecentlyViewedPosition = 'top' | 'middle' | 'bottom';

export type UiStyle = 'google' | 'apple' | 'minimal' | 'soft';

export type CardRadius = 'sharp' | 'rounded' | 'pill';

export type NoticeViewMode = 'list' | 'timeline';

export type PastelTone = 'blue' | 'green' | 'amber' | 'purple' | 'red';

export type ResourceFileType = 'PDF' | 'PPTX' | 'DOCX' | 'LINK' | 'IMG' | 'VIDEO';

export type HubItemKind = 'note' | 'suggestion' | 'question' | 'recording' | 'docbox' | 'photo' | 'teacher';

export type ExamType = 'Midterm' | 'Final' | 'Quiz' | 'Lab Exam' | 'Other';

export type StorageProvider = 'inline' | 'drive' | 'link';

export type PageIconKey =
  | 'file'
  | 'book'
  | 'compass'
  | 'globe'
  | 'graduation'
  | 'sprout'
  | 'flask'
  | 'landmark'
  | 'users'
  | 'megaphone'
  | 'calendar';

export interface Semester {
  id: string;
  name: string;
  status: 'active' | 'archived';
  createdAt: string;
  order?: number;
}

export interface Course {
  id: string;
  semesterId: string;
  name: string;
  code: string;
  shortLabel: string;
  tone: PastelTone;
  instructor: string;
  credits: number;
  description: string;
  order?: number;
}

export interface CustomTabDef {
  id: string;
  label: string;
  tone?: PastelTone;
  isProtected?: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  createdByUid?: string;
}

export interface HubComment {
  id: string;
  targetType: 'notice' | 'resource' | 'tip' | 'page';
  targetId: string;
  author: string;
  studentId?: string;
  authorUid?: string;
  role: UserRole;
  text: string;
  createdAt: string;
}

export interface NoticeAttachment {
  id: string;
  title: string;
  fileType: ResourceFileType;
  sizeLabel: string;
  sizeBytes?: number;
  fileHash?: string;
  downloadCount?: number;
  storageAccountId?: string;
  storageAccountEmail?: string;
  folderName?: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  storageProvider?: StorageProvider;
  dataContent?: string;
  fileName?: string;
  mimeType?: string;
}

export interface Notice {
  id: string;
  semesterId: string;
  title: string;
  body: string;
  scope: 'general' | 'course';
  courseId?: string;
  badgeLabel: string;
  tone: PastelTone;
  sourceLabel: string;
  publishedAt: string;
  /** Optional ISO timestamp when notice auto-archives to History */
  expiresAt?: string;
  /** Optional ISO timestamp for the notice topic deadline (counts down & appears in Deadline Wise) */
  deadlineAt?: string;
  /** Optional track classification for hierarchical Notice tabs */
  categoryTrack?: 'theories' | 'practical' | 'general';
  /** Marks a notice as universal / no-expiry pinned notice */
  universal?: boolean;
  /** Completion state for Deadline Wise notices (checked by student or admin) */
  completed?: boolean;
  completedAt?: string;
  completedBy?: string;
  archived: boolean;
  archivedAt?: string;
  archivedReason?: 'expired' | 'manual';
  pinned?: boolean;
  attachments?: NoticeAttachment[];
  authorUid?: string;
  authorName?: string;
  studentId?: string;
  updatedAt?: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedByUid?: string;
  deletedByName?: string;
}

export interface ResourceItem {
  id: string;
  semesterId: string;
  courseId?: string;
  title: string;
  description: string;
  fileType: ResourceFileType;
  sizeLabel: string;
  sizeBytes?: number;
  fileHash?: string;
  downloadCount?: number;
  storageAccountId?: string;
  storageAccountEmail?: string;
  folderName?: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  storageProvider?: StorageProvider;
  /** Optional inline file content for downloadable sheets or small uploaded data URLs */
  dataContent?: string;
  fileName?: string;
  mimeType?: string;
  uploadedBy: string;
  uploaderUid?: string;
  uploadedAt: string;
  featured?: boolean;
  frequent?: boolean;
  quickShare?: boolean;
  /** Optional ISO timestamp for automatic expiration (Quick Share defaults to 24h) */
  expiresAt?: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedByUid?: string;
  deletedByName?: string;
}

export interface HubItem {
  id: string;
  kind: HubItemKind;
  semesterId: string;
  courseId?: string;
  title: string;
  description: string;
  fileType: ResourceFileType;
  sizeLabel: string;
  sizeBytes?: number;
  fileHash?: string;
  downloadCount?: number;
  storageAccountId?: string;
  storageAccountEmail?: string;
  folderName?: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  thumbnailUrl?: string;
  storageProvider?: StorageProvider;
  dataContent?: string;
  fileName?: string;
  mimeType?: string;
  examType?: ExamType;
  examYear?: string;
  eventName?: string;
  recordedDate?: string;
  designation?: string;
  department?: string;
  institution?: string;
  email?: string;
  phone?: string;
  officeRoom?: string;
  officeHours?: string;
  uploaderName: string;
  uploaderEmail?: string;
  uploaderUid: string;
  studentId?: string;
  createdAt: string;
  expiresAt?: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedByUid?: string;
  deletedByName?: string;
}

export interface TipGuide {
  id: string;
  semesterId: string;
  courseId?: string;
  title: string;
  summary: string;
  content: string;
  category: 'Study Tip' | 'Lab Guide' | 'Exam Prep' | 'Sudden Tutorial';
  tone: PastelTone;
  author: string;
  createdAt: string;
}

export interface UsefulLink {
  id: string;
  name: string;
  url: string;
  category: 'University' | 'Research' | 'Government' | 'Community';
  tone: PastelTone;
  iconKey: 'globe' | 'graduation' | 'book' | 'search' | 'users' | 'sprout' | 'flask' | 'landmark' | 'file' | 'compass';
  courseId?: string;
  description?: string;
  showOnHome?: boolean;
}

export interface CustomPage {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  body: string;
  category: string;
  iconKey: PageIconKey;
  tone: PastelTone;
  showInNav: boolean;
  published: boolean;
  order: number;
  attachments?: NoticeAttachment[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewItem {
  id: string;
  kind: 'contribution' | 'edit_request';
  entityType: 'notice' | 'resource' | 'tip' | 'link' | 'page';
  targetId?: string;
  title: string;
  summary: string;
  submittedBy: string;
  studentId?: string;
  submittedByUid: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'declined';
  /** Structured payload applied automatically on approval */
  payload: Record<string, string | undefined>;
}

export interface SiteSettings {
  brandLine1: string;
  brandLine2: string;
  brandSubtitle?: string;
  chatName?: string;
  chatAvatarUrl?: string;
  welcomeHeadingLine1: string;
  welcomeHeadingLine2: string;
  welcomeSubtitle: string;
  showWelcomeBanner: boolean;
  showQuickAccess?: boolean;
  showFeaturedResources?: boolean;
  allowStudentContributions?: boolean;
  allowStudentComments?: boolean;
  footerText?: string;
  logoUrl: string;
  bannerImageUrl: string;
  fontFamily: FontOptionId;
  accentColor: AccentColorId;
  density: DensityMode;
  themeMode?: ThemeMode;
  uiStyle?: UiStyle;
  uiScale?: number;
  textScale?: number;
  avatarInitial: string;
  quickTipText: string;
  driveFolderId?: string;
  driveFolderName?: string;
  studentUploadEndpoint?: string;
  maxDriveFileMb?: number;
  glassOpacity?: number;
  glassBlur?: number;
  glassBorderStrength?: number;
  ambientGlow?: number;
  cardRadius?: CardRadius;
  allowStudentDirectNotices?: boolean;
  allowStudentTabEditing?: boolean;
  defaultNoticeView?: NoticeViewMode;
  showCourseCodeOnNotices?: boolean;
  showRecentlyViewed?: boolean;
  recentlyViewedTitle?: string;
  recentlyViewedPosition?: RecentlyViewedPosition;
  trashRetentionDays?: number;
  storageLimitMb?: number;
  homeFeatureOrder?: string[];
  homePinnedFeatures?: string[];
  customTabs?: Record<string, CustomTabDef[]>;
}

export interface ContributorProfileTarget {
  uid?: string;
  name: string;
  email?: string;
  role?: UserRole;
  studentId?: string;
}

export interface HubState {
  version: number;
  currentSemesterId: string;
  role: UserRole;
  settings: SiteSettings;
  semesters: Semester[];
  courses: Course[];
  notices: Notice[];
  resources: ResourceItem[];
  tips: TipGuide[];
  links: UsefulLink[];
  pages: CustomPage[];
  comments: HubComment[];
  reviews: ReviewItem[];
  unreadNotificationIds: string[];
}

export interface StorageSyncAdapter {
  key: string;
  load: () => HubState | null;
  save: (state: HubState) => void;
  clear: () => void;
}

export interface RecentlyViewedItem {
  id: string;
  kind: 'notice' | 'course' | 'resource' | 'tool' | 'page' | 'section';
  title: string;
  subtitle?: string;
  routeHash: string;
  tone?: PastelTone;
  viewedAt: string;
}

export interface ChatAttachment {
  title: string;
  fileType: ResourceFileType;
  sizeLabel: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  storageAccountEmail?: string;
  fileName?: string;
  folderName?: string;
  dataContent?: string;
  mimeType?: string;
  storageProvider?: StorageProvider;
}

export interface ChatPoll {
  question: string;
  options: string[];
  allowMultiple: boolean;
  votes: Record<string, string[]>;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderUid: string;
  senderName: string;
  senderEmail?: string;
  senderRole: UserRole;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  pinnedAt?: string;
  pinnedBy?: string;
  pinnedByRole?: UserRole;
  editedAt?: string;
  forwardedFrom?: string;
  attachment?: ChatAttachment;
  poll?: ChatPoll;
  createdAt: string;
}

export interface ChatTyping {
  uid: string;
  displayName: string;
  updatedAtMs: number;
}

export type CalendarEventCategory =
  | 'exam'
  | 'deadline'
  | 'class'
  | 'registration'
  | 'holiday'
  | 'activity'
  | 'other';

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  category: CalendarEventCategory;
  startAt: string;
  endAt?: string;
  allDay?: boolean;
  courseId?: string;
  location?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export type StorageCategoryKey =
  | 'notices'
  | 'resources'
  | 'photos'
  | 'docbox'
  | 'notes'
  | 'questions';

export interface StorageAccount {
  id: string;
  email: string;
  label: string;
  folderName: string;
  folderId?: string;
  quotaTotalBytes: number;
  quotaUsedBytes: number;
  isDefault: boolean;
  assignedCategories: StorageCategoryKey[];
  status: 'connected' | 'disconnected' | 'quota_warning';
  connectedAt: string;
  updatedAt: string;
}

export type ActivityCategory =
  | 'notice'
  | 'resource'
  | 'file'
  | 'folder'
  | 'course'
  | 'semester'
  | 'storage'
  | 'settings'
  | 'trash'
  | 'chat'
  | 'calendar'
  | 'notification';

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'student' | 'guest';
  action: string;
  category: ActivityCategory;
  targetTitle: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

export interface PushDevice {
  id: string;
  uid?: string;
  label?: string;
  permission: 'granted' | 'denied' | 'default';
  enabled: boolean;
  userAgent?: string;
  subscribedAt: string;
  lastSeenAt: string;
}

export interface PushNotification {
  id: string;
  title: string;
  message: string;
  linkHash?: string;
  sentBy: string;
  sentAt: string;
}

export interface UserPrefsDoc {
  uid: string;
  recentlyViewed: RecentlyViewedItem[];
  updatedAt: string;
}

export interface OnlinePresence {
  id: string;
  displayName: string;
  email?: string;
  role: 'admin' | 'student' | 'guest';
  activeTab: string;
  lastSeenMs: number;
}

