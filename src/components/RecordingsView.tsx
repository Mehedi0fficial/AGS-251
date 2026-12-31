import { useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  ExternalLink,
  Folder,
  Link2,
  Play,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  CustomTabDef,
  HubItem,
  PastelTone,
  ThemeMode,
  UserRole,
} from '../types';
import { formatShortDate, getToneStyles, isSafeHttpUrl, normalizeUrl } from '../utils/hubLogic';
import { RippleButton } from './Ripple';
import { TabManagerBar } from './TabManagerBar';
import {
  FolderBar,
  MoveToFolderButton,
  createFolderId,
  matchesFolderFilter,
} from './FolderBar';

function detectPlatform(url: string): { label: string; tone: 'blue' | 'green' | 'red' | 'purple' | 'amber' } {
  const low = url.toLowerCase();
  if (low.includes('zoom.us')) return { label: 'Zoom', tone: 'blue' };
  if (low.includes('meet.google')) return { label: 'Google Meet', tone: 'green' };
  if (low.includes('youtube.com') || low.includes('youtu.be')) return { label: 'YouTube', tone: 'red' };
  if (low.includes('drive.google')) return { label: 'Google Drive', tone: 'amber' };
  if (low.includes('blc') || low.includes('elearn')) return { label: 'BLC', tone: 'purple' };
  return { label: 'Class Link', tone: 'blue' };
}

interface RecordingsViewProps {
  role: UserRole;
  isRealAdmin: boolean;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  themeMode: ThemeMode;
  courses: Course[];
  items: HubItem[];
  currentSemesterId: string;
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteItem: (item: HubItem) => void;
  onAddGlobalCourse?: (name: string, tone?: PastelTone) => Promise<string | null>;
  onDeleteCourse?: (courseId: string) => void;
  onReorderCourses?: (next: Course[]) => void;
  customTabs?: CustomTabDef[];
  onUpdateCustomTabs?: (next: CustomTabDef[]) => void;
  folders?: CustomTabDef[];
  onUpdateFolders?: (next: CustomTabDef[]) => void;
  onUpdateItem?: (item: HubItem) => Promise<void> | void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast: (msg: string) => void;
}

export function RecordingsView({
  role,
  isRealAdmin,
  authUser,
  themeMode,
  courses,
  items,
  currentSemesterId,
  onCreateItem,
  onDeleteItem,
  onAddGlobalCourse,
  onDeleteCourse,
  onReorderCourses,
  customTabs = [],
  onUpdateCustomTabs,
  folders = [],
  onUpdateFolders,
  onUpdateItem,
  onOpenUserProfile,
  onToast,
}: RecordingsViewProps) {
  const isAdmin = role === 'admin';
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [recordedDate, setRecordedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [uploaderName, setUploaderName] = useState(authUser?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const courseById = useMemo(() => {
    const m = new Map<string, Course>();
    for (const c of courses) m.set(c.id, c);
    return m;
  }, [courses]);

  const recordings = useMemo(
    () =>
      items
        .filter((it) => !it.deleted && it.kind === 'recording')
        .sort((a, b) => {
          const da = a.recordedDate || a.createdAt;
          const db = b.recordedDate || b.createdAt;
          return db.localeCompare(da);
        }),
    [items]
  );

  const activeFolderLabel = useMemo(() => {
    if (activeFolderId === 'all' || activeFolderId === '__unfiled__') return undefined;
    return folders.find((f) => f.id === activeFolderId)?.label;
  }, [activeFolderId, folders]);

  const handleMoveToFolder = (item: HubItem, folderLabel: string | undefined) => {
    onUpdateItem?.({ ...item, folderName: folderLabel });
    onToast(folderLabel ? `Moved to "${folderLabel}".` : 'Removed from folder.');
  };

  const handleCreateFolderAndMove = (item: HubItem, folderLabel: string) => {
    const existing = folders.find((f) => f.label.trim().toLowerCase() === folderLabel.toLowerCase());
    if (!existing && onUpdateFolders) {
      onUpdateFolders([...folders, { id: createFolderId(folderLabel), label: folderLabel, tone: 'red' }]);
    }
    const targetLabel = existing ? existing.label : folderLabel;
    onUpdateItem?.({ ...item, folderName: targetLabel });
    onToast(`Moved to "${targetLabel}".`);
  };

  const handleFolderDeleted = (folderLabel: string) => {
    if (!onUpdateItem) return;
    const low = folderLabel.trim().toLowerCase();
    for (const it of recordings) {
      if ((it.folderName || '').trim().toLowerCase() === low) {
        onUpdateItem({ ...it, folderName: undefined });
      }
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recordings.filter((it) => {
      if (courseFilter !== 'all') {
        if (courseFilter === 'general') {
          if (it.courseId) return false;
        } else if (it.courseId !== courseFilter) {
          return false;
        }
      }
      if (!matchesFolderFilter(it.folderName, activeFolderId, folders)) return false;
      if (!q) return true;
      const crs = it.courseId ? courseById.get(it.courseId) : undefined;
      return (
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.url.toLowerCase().includes(q) ||
        (it.folderName || '').toLowerCase().includes(q) ||
        it.uploaderName.toLowerCase().includes(q) ||
        (crs?.name.toLowerCase().includes(q) ?? false) ||
        (crs?.code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [recordings, courseFilter, activeFolderId, folders, query, courseById]);

  const openModal = () => {
    setTitle('');
    setLinkUrl('');
    setDescription('');
    setError('');
    setRecordedDate(new Date().toISOString().slice(0, 10));
    setUploaderName(authUser?.displayName || '');
    setCourseId(courseFilter !== 'all' && courseFilter !== 'general' ? courseFilter : courses[0]?.id || '');
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    setError('');
    const cleanTitle = title.trim();
    const cleanUrl = normalizeUrl(linkUrl.trim());
    if (!cleanTitle) {
      setError('Please enter a class topic or lecture title.');
      return;
    }
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      setError('Please paste a valid Zoom, Meet, YouTube, Drive, or BLC recording link.');
      return;
    }
    setSaving(true);
    try {
      await onCreateItem({
        kind: 'recording',
        semesterId: currentSemesterId,
        courseId: courseId || undefined,
        folderName: activeFolderLabel,
        title: cleanTitle.slice(0, 180),
        description: description.trim().slice(0, 1000),
        fileType: 'VIDEO',
        sizeLabel: detectPlatform(cleanUrl).label,
        url: cleanUrl,
        storageProvider: 'link',
        recordedDate: recordedDate || undefined,
        uploaderName: (uploaderName.trim() || authUser?.displayName || 'Classmate').slice(0, 80),
        uploaderEmail: authUser?.email || undefined,
        uploaderUid: authUser?.uid || 'guest',
      });
      setModalOpen(false);
      onToast('Class recording link shared!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save recording link.');
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (_it: HubItem) => isAdmin;

  const openLink = (url: string) => {
    if (!isSafeHttpUrl(url)) return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onToast('Recording link copied.');
    } catch {
      onToast('Could not copy link.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-card px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Video className="w-5 h-5 text-[var(--hub-accent)] shrink-0" />
            <h2 className="text-[1.125rem] font-extrabold tracking-[-0.02em] text-[var(--hub-text)] truncate">
              Online Class Recordings
            </h2>
          </div>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
            Anyone can add a Zoom, Google Meet, YouTube, Drive, or BLC class recording link — no login required.
          </p>
        </div>

        <RippleButton
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Recording Link</span>
        </RippleButton>
      </div>

      {/* Filters */}
      <div className="glass-card p-3.5 space-y-2.5">
        <div className="relative max-w-[340px]">
          <Search className="w-3.5 h-3.5 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search recorded classes..."
            className="w-full h-8 pl-8 pr-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)] placeholder:text-[var(--hub-text-muted)] focus:outline-none focus:border-[var(--hub-accent)]"
          />
        </div>

        <TabManagerBar
          compact
          showDots
          allLabel="All Courses"
          allId="all"
          allCount={recordings.length}
          activeId={courseFilter}
          onSelect={setCourseFilter}
          tabs={[
            ...courses.map((c) => ({
              id: c.id,
              label: c.shortLabel || c.name,
              tone: c.tone,
            })),
            ...customTabs,
          ]}
          counts={Object.fromEntries(
            courses.map((c) => [c.id, recordings.filter((it) => it.courseId === c.id).length])
          )}
          addPlaceholder="New course tab…"
          addButtonLabel="Add tab"
          onAddTab={
            onAddGlobalCourse
              ? (label, tone) => {
                  void onAddGlobalCourse(label, tone).then((id) => {
                    if (id) setCourseFilter(id);
                  });
                }
              : onUpdateCustomTabs
                ? (label, tone) => {
                    onUpdateCustomTabs([
                      ...customTabs,
                      { id: `rec-tab-${Date.now().toString(36)}`, label, tone },
                    ]);
                  }
                : undefined
          }
          onDeleteTab={
            onUpdateCustomTabs || onDeleteCourse
              ? (id) => {
                  if (customTabs.some((t) => t.id === id)) {
                    onUpdateCustomTabs?.(customTabs.filter((t) => t.id !== id));
                  } else {
                    onDeleteCourse?.(id);
                  }
                  if (courseFilter === id) setCourseFilter('all');
                }
              : undefined
          }
          onReorderTabs={
            onUpdateCustomTabs || onReorderCourses
              ? (next) => {
                  const courseIds = new Set(courses.map((c) => c.id));
                  const nextCourses: Course[] = [];
                  const nextCustom: CustomTabDef[] = [];
                  for (const item of next) {
                    if (courseIds.has(item.id)) {
                      const found = courses.find((c) => c.id === item.id);
                      if (found) nextCourses.push(found);
                    } else {
                      nextCustom.push(item);
                    }
                  }
                  if (onReorderCourses && nextCourses.length === courses.length) {
                    onReorderCourses(nextCourses.map((c, i) => ({ ...c, order: i })));
                  }
                  if (onUpdateCustomTabs && nextCustom.length !== 0) {
                    onUpdateCustomTabs(nextCustom);
                  }
                }
              : undefined
          }
        />
        {onUpdateFolders && (
          <div className="pt-2 border-t border-[var(--hub-border)]">
            <FolderBar
              folders={folders}
              activeFolderId={activeFolderId}
              items={recordings}
              onSelectFolder={setActiveFolderId}
              onUpdateFolders={onUpdateFolders}
              onFolderDeleted={handleFolderDeleted}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* Cards */}
      {filtered.length === 0 ? (
        <div className="glass-card p-8 text-center">
          <Video className="w-8 h-8 text-[var(--hub-text-muted)] mx-auto mb-2 opacity-60" />
          <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">No recorded classes posted yet</p>
          <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
            Click &ldquo;Add Recording Link&rdquo; to share a Zoom, Meet, or Drive lecture recording.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 hub-cv-auto">
          {filtered.map((it) => {
            const course = it.courseId ? courseById.get(it.courseId) : undefined;
            const plat = detectPlatform(it.url);
            const tone = getToneStyles(plat.tone, themeMode);
            const allowDel = canDelete(it);

            return (
              <div
                key={it.id}
                role="button"
                tabIndex={0}
                onClick={() => openLink(it.url)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openLink(it.url);
                  }
                }}
                className="glass-card p-3.5 flex items-start gap-3 cursor-pointer hover:bg-[var(--hub-hover-tint)] transition-colors"
              >
                <span
                  className="w-10 h-10 shrink-0 rounded-[10px] inline-flex items-center justify-center"
                  style={{ backgroundColor: tone.bg, color: tone.text }}
                >
                  <Play className="w-4 h-4 fill-current" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[0.875rem] font-bold text-[var(--hub-text)] leading-snug line-clamp-2">
                      {it.title}
                    </h3>
                    <span
                      className="shrink-0 px-2 py-0.5 rounded-full text-[0.6563rem] font-bold whitespace-nowrap"
                      style={{ backgroundColor: tone.bg, color: tone.text }}
                    >
                      {plat.label}
                    </span>
                  </div>

                  {it.description && (
                    <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-1 line-clamp-2">
                      {it.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-2 text-[0.7188rem] text-[var(--hub-text-muted)]">
                    {course && (
                      <span className="font-semibold text-[var(--hub-text)]">
                        {course.shortLabel || course.name} ({course.code})
                      </span>
                    )}
                    {it.folderName && activeFolderId === 'all' && (
                      <span className="inline-flex items-center gap-1 text-[var(--hub-amber)] font-semibold">
                        <Folder className="w-3 h-3" />
                        <span>{it.folderName}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {it.recordedDate || formatShortDate(it.createdAt)}
                    </span>
                    <span>
                      Added by{' '}
                      {onOpenUserProfile ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenUserProfile({
                              uid: it.uploaderUid,
                              name: it.uploaderName,
                              email: it.uploaderEmail,
                              studentId: it.studentId,
                              role: it.uploaderName === 'Admin' ? 'admin' : 'student',
                            });
                          }}
                          className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline"
                        >
                          {it.uploaderName}
                        </button>
                      ) : (
                        it.uploaderName
                      )}
                    </span>
                  </div>
                </div>

                <div
                  className="flex flex-col sm:flex-row items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => openLink(it.url)}
                    title="Watch recording"
                    aria-label={`Open ${it.title}`}
                    className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-accent)] hover:bg-[var(--hub-accent-soft)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => copyLink(it.url)}
                    title="Copy link"
                    aria-label={`Copy link for ${it.title}`}
                    className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {onUpdateItem && (
                    <MoveToFolderButton
                      currentFolder={it.folderName}
                      folders={folders}
                      onMove={(folderLabel) => handleMoveToFolder(it, folderLabel)}
                      onCreateAndMove={(folderLabel) => handleCreateFolderAndMove(it, folderLabel)}
                      className="w-7 h-7"
                    />
                  )}
                  {allowDel && (
                    <button
                      type="button"
                      onClick={() => onDeleteItem(it)}
                      title="Delete"
                      aria-label={`Delete ${it.title}`}
                      className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Submit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="glass-popover w-full max-w-[480px] max-h-[90vh] overflow-y-auto p-5 rounded-[16px] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[1rem] font-extrabold text-[var(--hub-text)]">
                Add Recorded Class Link
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] inline-flex items-center gap-1 mb-1">
                  <Link2 className="w-3.5 h-3.5 text-[var(--hub-accent)]" /> Recording URL *
                </span>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://zoom.us/rec/... or Google Drive / YouTube link"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Class Title / Topic *</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Lecture 7 — Soil pH & Liming Calculations"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Course</span>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  >
                    <option value="">General</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortLabel || c.name} — {c.code}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Class Date</span>
                  <input
                    type="date"
                    value={recordedDate}
                    onChange={(e) => setRecordedDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">
                  Passcode / Notes (optional)
                </span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Zoom passcode or timestamps"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] block mb-1">Your Name (optional)</span>
                <input
                  type="text"
                  value={uploaderName}
                  onChange={(e) => setUploaderName(e.target.value)}
                  placeholder="e.g. CR / Student name"
                  className="w-full h-9 px-3 rounded-[10px] bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] text-[var(--hub-text)]"
                />
              </label>

              {error && (
                <p className="text-[0.7813rem] font-medium text-[var(--hub-red)] bg-[var(--hub-red-soft)] px-3 py-2 rounded-[10px]">
                  {error}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hub-border-subtle)]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer px-3.5 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-surface-soft)] text-[var(--hub-text)]"
              >
                Cancel
              </button>
              <RippleButton
                disabled={saving}
                onClick={handleSubmit}
                className="px-4 py-1.5 rounded-[10px] text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {saving ? 'Sharing...' : 'Share Recording'}
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
