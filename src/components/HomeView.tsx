import { useMemo, type ReactNode } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  Link2,
  Pin,
  PinOff,
  Plus,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  Course,
  CustomPage,
  HubItem,
  NavTab,
  Notice,
  RecentlyViewedItem,
  ResourceItem,
  SiteSettings,
  ThemeMode,
  UsefulLink,
  UserRole,
} from '../types';
import { getNoticeDueAt, getToneStyles } from '../utils/hubLogic';
import {
  DuotoneBellAlertIcon,
  DuotoneBoltIcon,
  DuotoneBulbIcon,
  DuotoneCalendarIcon,
  DuotoneChatIcon,
  DuotoneCubeIcon,
  DuotoneDriveIcon,
  DuotoneFolderIcon,
  DuotoneLayersIcon,
  DuotoneLinkIcon,
  DuotoneNotesIcon,
  DuotonePhotosIcon,
  DuotonePlayIcon,
  DuotoneQuestionIcon,
  DuotoneShareIcon,
  DuotoneShieldIcon,
  DuotoneToolboxIcon,
  DuotoneTrashIcon,
  DuotoneUsersIcon,
} from './DuotoneIcons';
import { PageNavIcon } from './Icons';
import { LiveCountdown } from './LiveCountdown';
import { RippleButton } from './Ripple';

interface HomeViewProps {
  role: UserRole;
  settings: SiteSettings;
  themeMode: ThemeMode;
  courses: Course[];
  activeNotices: Notice[];
  resources: ResourceItem[];
  hubItems: HubItem[];
  customPages: CustomPage[];
  homeLinks: UsefulLink[];
  tipsCount: number;
  linksCount: number;
  totalTrashCount: number;
  chatMessageCount?: number;
  recentlyViewed: RecentlyViewedItem[];
  onClearRecentlyViewed: () => void;
  onOpenRecentHash: (routeHash: string) => void;
  onNavigate: (tab: NavTab, courseId?: string | null, pageSlug?: string | null) => void;
  onOpenNotice: (notice: Notice) => void;
  onOpenTrashbox?: () => void;
  onAddLink?: () => void;
  pinnedFeatureIds?: string[];
  onTogglePinFeature?: (featureId: string, featureLabel?: string) => void;
}

interface ShortcutTile {
  id: string;
  title: string;
  description: string;
  meta: string;
  iconNode: ReactNode;
  onClick: () => void;
}

export function HomeView({
  role,
  settings,
  themeMode,
  courses,
  activeNotices,
  resources,
  hubItems,
  customPages,
  homeLinks,
  tipsCount,
  linksCount,
  totalTrashCount,
  chatMessageCount = 0,
  recentlyViewed,
  onClearRecentlyViewed,
  onOpenRecentHash,
  onNavigate,
  onOpenNotice,
  onOpenTrashbox,
  onAddLink,
  pinnedFeatureIds = [],
  onTogglePinFeature,
}: HomeViewProps) {
  const isAdmin = role === 'admin';
  const showRecentlyViewed = settings.showRecentlyViewed !== false;
  const recentlyViewedTitle = settings.recentlyViewedTitle?.trim() || 'Recently Viewed';
  const recentlyViewedPos = settings.recentlyViewedPosition || 'middle';

  const counts = useMemo(() => {
    let notes = 0;
    let questions = 0;
    let recordings = 0;
    let teachers = 0;
    let docbox = 0;
    let photos = 0;

    for (const it of hubItems) {
      if (it.deleted) continue;
      if (it.kind === 'note' || it.kind === 'suggestion') notes += 1;
      else if (it.kind === 'question') questions += 1;
      else if (it.kind === 'recording') recordings += 1;
      else if (it.kind === 'teacher') teachers += 1;
      else if (it.kind === 'docbox') docbox += 1;
      else if (it.kind === 'photo') photos += 1;
    }

    const frequent = resources.filter((r) => !r.deleted && r.frequent).length;
    const shared = resources.filter(
      (r) => !r.deleted && (r.quickShare || !r.courseId || r.storageProvider === 'drive')
    ).length;

    return { notes, questions, recordings, teachers, docbox, photos, frequent, shared };
  }, [hubItems, resources]);

  const urgentDeadlines = useMemo(
    () =>
      activeNotices
        .filter((n) => !n.completed && Boolean(getNoticeDueAt(n)))
        .sort(
          (a, b) =>
            new Date(getNoticeDueAt(a)!).getTime() - new Date(getNoticeDueAt(b)!).getTime()
        )
        .slice(0, 3),
    [activeNotices]
  );

  const visibleCustomPages = useMemo(
    () =>
      customPages
        .filter((p) => p.showInNav && (p.published || isAdmin))
        .sort((a, b) => a.order - b.order),
    [customPages, isAdmin]
  );

  const highPriorityGroup: { id: string; label: string; tiles: ShortcutTile[] } = {
    id: 'priority',
    label: 'Essentials',
    tiles: [
      {
        id: 'notices',
        title: 'Notices & Deadlines',
        description: 'Live announcements, countdown timeline & history',
        meta: `${activeNotices.length} active${urgentDeadlines.length ? ` · ${urgentDeadlines.length} due soon` : ''}`,
        iconNode: <DuotoneCalendarIcon className="w-7 h-7" />,
        onClick: () => onNavigate('notices'),
      },
      {
        id: 'courses',
        title: 'Courses & Files',
        description: 'Lecture slides, lab sheets & semester archives',
        meta: `${courses.length} ${courses.length === 1 ? 'course' : 'courses'}`,
        iconNode: <DuotoneFolderIcon className="w-7 h-7" />,
        onClick: () => onNavigate('courses'),
      },
      {
        id: 'chat',
        title: 'Group Chat',
        description: 'Live batch text chat, reactions & pinned updates',
        meta: chatMessageCount > 0 ? `${chatMessageCount} messages` : 'Sign in to chat',
        iconNode: <DuotoneChatIcon className="w-7 h-7" />,
        onClick: () => onNavigate('chat'),
      },
    ],
  };

  const academicGroup: { id: string; label: string; tiles: ShortcutTile[] } = {
    id: 'academic',
    label: 'Academic',
    tiles: [
      {
        id: 'notes',
        title: 'Notes & Suggestions',
        description: 'Course-wise handnotes & exam suggestions',
        meta: counts.notes > 0 ? `${counts.notes} items` : 'Contribute',
        iconNode: <DuotoneNotesIcon className="w-7 h-7" />,
        onClick: () => onNavigate('notes'),
      },
      {
        id: 'questions',
        title: 'Question Bank',
        description: 'Past midterms, finals, quizzes & lab papers',
        meta: counts.questions > 0 ? `${counts.questions} papers` : 'Upload',
        iconNode: <DuotoneQuestionIcon className="w-7 h-7" />,
        onClick: () => onNavigate('questions'),
      },
      {
        id: 'recordings',
        title: 'Class Recordings',
        description: 'Recorded online class links by course',
        meta: counts.recordings > 0 ? `${counts.recordings} videos` : 'Add link',
        iconNode: <DuotonePlayIcon className="w-7 h-7" />,
        onClick: () => onNavigate('recordings'),
      },
      {
        id: 'teachers',
        title: 'Teachers Directory',
        description: 'Designations, emails, phone numbers & offices',
        meta: counts.teachers > 0 ? `${counts.teachers} listed` : 'Directory',
        iconNode: <DuotoneUsersIcon className="w-7 h-7" />,
        onClick: () => onNavigate('teachers'),
      },
      {
        id: 'tips',
        title: 'Tips & Guides',
        description: 'Study strategies, lab walkthroughs & tutorials',
        meta: `${tipsCount} ${tipsCount === 1 ? 'guide' : 'guides'}`,
        iconNode: <DuotoneBulbIcon className="w-7 h-7" />,
        onClick: () => onNavigate('tips'),
      },
    ],
  };

  const secondaryGroup: { id: string; label: string; tiles: ShortcutTile[] } = {
    id: 'share',
    label: 'Share & Tools',
    tiles: [
      {
        id: 'docbox',
        title: 'Document Box',
        description: 'Instant classroom projector file drop',
        meta: counts.docbox > 0 ? `${counts.docbox} files` : 'Drop file',
        iconNode: <DuotoneCubeIcon className="w-7 h-7" />,
        onClick: () => onNavigate('docbox'),
      },
      {
        id: 'photos',
        title: 'Event Photos',
        description: 'Batch event albums shared via Drive',
        meta: counts.photos > 0 ? `${counts.photos} photos` : 'Upload',
        iconNode: <DuotonePhotosIcon className="w-7 h-7" />,
        onClick: () => onNavigate('photos'),
      },
      {
        id: 'files',
        title: 'Frequent Files',
        description: 'One-tap access to routines & essential docs',
        meta: `${counts.frequent} pinned`,
        iconNode: <DuotoneBoltIcon className="w-7 h-7" />,
        onClick: () => onNavigate('files'),
      },
      {
        id: 'share',
        title: 'Quick Share',
        description: 'Fast file upload and download pool',
        meta: `${counts.shared} files`,
        iconNode: <DuotoneShareIcon className="w-7 h-7" />,
        onClick: () => onNavigate('share'),
      },
      {
        id: 'tools',
        title: 'Useful Tools',
        description: 'PDF tools, cover makers, converters & size reducer',
        meta: '8 tools',
        iconNode: <DuotoneToolboxIcon className="w-7 h-7" />,
        onClick: () => onNavigate('tools'),
      },
      {
        id: 'links',
        title: 'Useful Links',
        description: 'DIU Student Portal, BLC & DIUCOVER',
        meta: `${linksCount} links`,
        iconNode: <DuotoneLinkIcon className="w-7 h-7" />,
        onClick: () => onNavigate('links'),
      },
    ],
  };

  const adminGroup: { id: string; label: string; tiles: ShortcutTile[] } | null = isAdmin
    ? {
        id: 'admin',
        label: 'Admin Tools',
        tiles: [
          {
            id: 'storage',
            title: 'Storage & Multi-Drive',
            description: 'Storage analytics, duplicates & linked Google Drives',
            meta: 'Open dashboard',
            iconNode: <DuotoneDriveIcon className="w-7 h-7" />,
            onClick: () => onNavigate('storage'),
          },
          {
            id: 'activity',
            title: 'Activity Log',
            description: 'Audit trail of uploads, edits & deletions',
            meta: 'Read-only log',
            iconNode: <DuotoneShieldIcon className="w-7 h-7" />,
            onClick: () => onNavigate('activity'),
          },
          {
            id: 'notifications',
            title: 'Push Alerts',
            description: 'Device alerts & Admin broadcast composer',
            meta: 'Manage alerts',
            iconNode: <DuotoneBellAlertIcon className="w-7 h-7" />,
            onClick: () => onNavigate('notifications'),
          },
          {
            id: 'trash',
            title: 'Trash & Recovery',
            description: 'Restore or permanently purge deleted items',
            meta: `${totalTrashCount} in trash`,
            iconNode: <DuotoneTrashIcon className="w-7 h-7" />,
            onClick: () => (onOpenTrashbox ? onOpenTrashbox() : onNavigate('trash')),
          },
        ],
      }
    : null;

  const allTiles = useMemo(
    () => [
      ...highPriorityGroup.tiles,
      ...academicGroup.tiles,
      ...secondaryGroup.tiles,
      ...(adminGroup ? adminGroup.tiles : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      courses.length,
      activeNotices.length,
      urgentDeadlines.length,
      chatMessageCount,
      counts,
      tipsCount,
      linksCount,
      isAdmin,
      totalTrashCount,
    ]
  );

  const pinnedSet = useMemo(() => new Set(pinnedFeatureIds), [pinnedFeatureIds]);
  const pinnedTiles = useMemo(
    () =>
      pinnedFeatureIds
        .map((id) => allTiles.find((t) => t.id === id))
        .filter((t): t is ShortcutTile => Boolean(t)),
    [pinnedFeatureIds, allTiles]
  );

  const renderGroup = (
    grp: { id: string; label: string; tiles: ShortcutTile[] },
    options?: { isPinnedSection?: boolean }
  ) => (
    <div key={grp.id} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2 className="inline-flex items-center gap-1.5 text-[0.75rem] font-bold text-[var(--hub-text-muted)] uppercase tracking-wide">
          {options?.isPinnedSection && <Pin className="w-3.5 h-3.5 text-[var(--hub-accent)]" />}
          <span>{grp.label}</span>
        </h2>
        {options?.isPinnedSection && (
          <span className="text-[0.6875rem] text-[var(--hub-text-muted)]">
            Saved in this browser
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {grp.tiles.map((tile) => {
          const isPinned = pinnedSet.has(tile.id);
          return (
            <div key={`${grp.id}-${tile.id}`} className="relative group min-w-0">
              <RippleButton
                onClick={tile.onClick}
                className="w-full h-full text-left rounded-[16px] p-3 bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 hover:bg-[var(--hub-hover-tint)] transition-colors flex items-start gap-2.5 min-w-0"
              >
                <span className="w-10 h-10 rounded-[12px] inline-flex items-center justify-center shrink-0 bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)]">
                  {tile.iconNode}
                </span>
                <div className="min-w-0 flex-1 pr-6">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[0.8438rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate transition-colors">
                      {tile.title}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--hub-text-muted)] group-hover:text-[var(--hub-accent)] shrink-0" />
                  </div>
                  <p className="mt-0.5 text-[0.7188rem] leading-[1.35] text-[var(--hub-text-muted)] line-clamp-2">
                    {tile.description}
                  </p>
                  <div className="mt-1 text-[0.6875rem] font-semibold text-[var(--hub-accent)] tabular-nums">
                    {tile.meta}
                  </div>
                </div>
              </RippleButton>
              {onTogglePinFeature && (
                <button
                  type="button"
                  aria-label={isPinned ? `Unpin ${tile.title} from Home` : `Pin ${tile.title} to Home`}
                  title={isPinned ? `Unpin ${tile.title}` : `Pin ${tile.title} to Home`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTogglePinFeature(tile.id, tile.title);
                  }}
                  className={`cursor-pointer absolute top-2 right-2 w-6 h-6 rounded-full inline-flex items-center justify-center transition-all z-10 ${
                    isPinned
                      ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] opacity-100'
                      : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]'
                  }`}
                >
                  {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const recentlyViewedSection =
    showRecentlyViewed && recentlyViewed.length > 0 ? (
      <section
        aria-label={recentlyViewedTitle}
        className="hub-card rounded-[20px] p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 text-[0.8438rem] font-bold text-[var(--hub-text)]">
            <Clock className="w-4 h-4 text-[var(--hub-accent)]" />
            <span>{recentlyViewedTitle}</span>
          </h2>
          <button
            type="button"
            onClick={onClearRecentlyViewed}
            className="cursor-pointer text-[0.7188rem] font-semibold text-[var(--hub-text-muted)] hover:text-[var(--hub-red)]"
          >
            Clear
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {recentlyViewed.slice(0, 10).map((item) => (
            <button
              key={`${item.kind}-${item.id}`}
              type="button"
              onClick={() => onOpenRecentHash(item.routeHash)}
              className="cursor-pointer shrink-0 max-w-[220px] px-3 py-2 rounded-[14px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 text-left transition-colors"
            >
              <div className="text-[0.7813rem] font-bold text-[var(--hub-text)] truncate">
                {item.title}
              </div>
              <div className="text-[0.6875rem] text-[var(--hub-text-muted)] truncate mt-0.5 capitalize">
                {item.subtitle || item.kind}
              </div>
            </button>
          ))}
        </div>
      </section>
    ) : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_272px] gap-[var(--hub-grid-gap)] items-start">
      {/* Main Priority-Based Shortcut Hub */}
      <div className="min-w-0 flex flex-col gap-3.5">
        {/* Priority 1: Upcoming Deadlines Rail */}
        {urgentDeadlines.length > 0 && (
          <section className="hub-card rounded-[20px] p-3.5 sm:p-4 border-[1.5px] border-[var(--hub-amber)]/35 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[0.8438rem] font-bold text-[var(--hub-text)]">
                <CalendarClock className="w-4 h-4 text-[var(--hub-amber)]" />
                <span>Priority Deadlines</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notices')}
                className="cursor-pointer inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:underline"
              >
                <span>Timeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {urgentDeadlines.map((n) => {
                const due = getNoticeDueAt(n)!;
                const crs = courses.find((c) => c.id === n.courseId);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onOpenNotice(n)}
                    className="cursor-pointer text-left p-2.5 rounded-[14px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 transition-colors min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <span className="text-[0.6875rem] font-bold text-[var(--hub-text-muted)] truncate">
                        {crs ? crs.name : n.badgeLabel}
                      </span>
                      <LiveCountdown expiresAt={due} prefix="Due in" compact />
                    </div>
                    <div className="text-[0.8125rem] font-bold text-[var(--hub-text)] truncate">
                      {n.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {recentlyViewedPos === 'top' && recentlyViewedSection}

        {/* Priority-Ordered Feature Shortcuts */}
        <section className="hub-card rounded-[22px] p-4 sm:p-5 space-y-5">
          {pinnedTiles.length > 0 &&
            renderGroup({ id: 'pinned', label: 'Pinned', tiles: pinnedTiles }, { isPinnedSection: true })}
          {renderGroup(highPriorityGroup)}
          {recentlyViewedPos === 'middle' && recentlyViewedSection && (
            <div className="pt-1">{recentlyViewedSection}</div>
          )}
          {renderGroup(academicGroup)}
          {renderGroup(secondaryGroup)}
          {adminGroup && renderGroup(adminGroup)}

          {visibleCustomPages.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-[0.75rem] font-bold text-[var(--hub-text-muted)] px-0.5 uppercase tracking-wide">
                Custom Pages
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {visibleCustomPages.map((pg) => {
                  const tStyle = getToneStyles(pg.tone, themeMode);
                  return (
                    <RippleButton
                      key={pg.id}
                      onClick={() => onNavigate('page', null, pg.slug)}
                      className="text-left rounded-[16px] p-3 bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 hover:bg-[var(--hub-hover-tint)] transition-colors flex items-center gap-2.5 min-w-0 group"
                    >
                      <span
                        className="w-9 h-9 rounded-[11px] inline-flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: tStyle.bg,
                          color: tStyle.text,
                          borderColor: tStyle.softBorder,
                        }}
                      >
                        {pg.iconKey === 'file' ? (
                          <DuotoneLayersIcon className="w-5 h-5" />
                        ) : (
                          <PageNavIcon iconKey={pg.iconKey} className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[0.8438rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate">
                          {pg.title}
                        </div>
                        <div className="text-[0.6875rem] text-[var(--hub-text-muted)] truncate">
                          {pg.category}
                          {!pg.published ? ' · Draft' : ''}
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--hub-text-muted)] shrink-0" />
                    </RippleButton>
                  );
                })}
              </div>
            </div>
          )}

          {/* Utility Row */}
          <div className="pt-2 border-t border-[var(--hub-border-subtle)] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/50 hover:text-[var(--hub-accent)] transition-colors"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Notifications</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/50 hover:text-[var(--hub-accent)] transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
              <span>About</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/50 hover:text-[var(--hub-accent)] transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => (onOpenTrashbox ? onOpenTrashbox() : onNavigate('trash'))}
                className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[0.75rem] font-semibold bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/30 text-[var(--hub-red)] hover:brightness-95 transition-colors tabular-nums"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Trash{totalTrashCount > 0 ? ` (${totalTrashCount})` : ''}</span>
              </button>
            )}
          </div>
        </section>

        {recentlyViewedPos === 'bottom' && recentlyViewedSection}
      </div>

      {/* Right Rail */}
      <aside className="flex flex-col gap-3.5">
        <section
          aria-labelledby="home-links-heading"
          className="hub-card rounded-[22px] p-4"
        >
          <div className="flex items-center justify-between mb-2">
            <h2
              id="home-links-heading"
              className="flex items-center gap-2 text-[1rem] font-bold tracking-[-0.015em] text-[var(--hub-text)]"
            >
              <Link2 className="w-4 h-4 text-[var(--hub-accent)]" />
              <span>Useful Links</span>
            </h2>
            {isAdmin && (
              <button
                type="button"
                onClick={() => (onAddLink ? onAddLink() : onNavigate('links'))}
                className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            )}
          </div>

          <ul className="divide-y divide-[var(--hub-border-subtle)]">
            {homeLinks.slice(0, 5).map((link) => (
              <li key={link.id}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 flex items-center justify-between gap-2 text-[0.8438rem] font-medium text-[var(--hub-text)] hover:text-[var(--hub-accent)] transition-colors group"
                >
                  <span className="truncate">{link.name}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--hub-accent)] shrink-0 opacity-80 group-hover:opacity-100" />
                </a>
              </li>
            ))}
          </ul>

          <RippleButton
            onClick={() => onNavigate('links')}
            className="mt-2.5 w-full text-center py-2 rounded-full text-[0.7813rem] font-semibold text-[var(--hub-accent)] bg-[var(--hub-accent-soft)] hover:brightness-95 transition"
          >
            Browse All Links
          </RippleButton>
        </section>
      </aside>
    </div>
  );
}
