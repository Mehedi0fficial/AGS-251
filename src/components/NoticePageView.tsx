import { useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Calendar,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Paperclip,
  Pencil,
  Pin,
  RotateCcw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  HubComment,
  Notice,
  ThemeMode,
  UserRole,
} from '../types';
import {
  canEditNotice,
  canSoftDeleteNotice,
  formatCountdown,
  formatNoticeCourseLabel,
  formatShortDate,
  getToneStyles,
} from '../utils/hubLogic';
import { buildShareableUrl } from '../utils/hubRouting';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import { LiveCountdown } from './LiveCountdown';
import type { FilePreviewTarget } from './FilePreviewModal';
import { RippleButton } from './Ripple';

interface NoticePageViewProps {
  notice: Notice | null;
  role: UserRole;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  courses: Course[];
  showCourseCodeOnNotices?: boolean;
  themeMode: ThemeMode;
  comments: HubComment[];
  nowMs: number;
  allowStudentComments?: boolean;
  onBack: () => void;
  onAddComment: (
    targetType: 'notice',
    targetId: string,
    author: string,
    text: string,
    studentId?: string
  ) => void;
  onDeleteComment: (commentId: string) => void;
  onUpdateNotice: (notice: Notice) => void;
  onTogglePinNotice: (id: string) => void;
  onArchiveNotice: (id: string) => void;
  onRestoreNotice: (id: string) => void;
  onRestoreTrashedNotice: (id: string) => void;
  onSoftDeleteNotice: (id: string) => void;
  onDeleteNoticePermanently: (id: string) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onDownloadAttachment?: (noticeId: string, attachmentId: string) => void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast: (msg: string) => void;
}

export function NoticePageView({
  notice,
  role,
  authUser,
  courses,
  showCourseCodeOnNotices = false,
  themeMode,
  comments,
  nowMs,
  allowStudentComments = true,
  onBack,
  onAddComment,
  onDeleteComment,
  onUpdateNotice,
  onTogglePinNotice,
  onArchiveNotice,
  onRestoreNotice,
  onRestoreTrashedNotice,
  onSoftDeleteNotice,
  onDeleteNoticePermanently,
  onPreviewFile,
  onDownloadAttachment,
  onOpenUserProfile,
  onToast,
}: NoticePageViewProps) {
  const isAdmin = role === 'admin';
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  if (!notice) {
    return (
      <div className="max-w-3xl mx-auto w-full flex flex-col gap-4">
        <RippleButton
          onClick={onBack}
          className="inline-flex items-center gap-1.5 w-fit px-3.5 py-2 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.8125rem] font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Notices</span>
        </RippleButton>
        <section className="hub-card p-10 text-center">
          <h1 className="text-[1.25rem] font-bold text-[var(--hub-text)]">Notice Not Found</h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-1">
            This notice may have been moved to the Trashbox or removed.
          </p>
        </section>
      </div>
    );
  }

  const tone = getToneStyles(notice.tone, themeMode);
  const courseLabel = formatNoticeCourseLabel(notice, courses, showCourseCodeOnNotices);
  const countdown =
    !notice.archived && !notice.deleted ? formatCountdown(notice.expiresAt, nowMs) : null;
  const allowEdit = canEditNotice(notice, authUser?.uid, isAdmin);
  const allowSoftDelete = canSoftDeleteNotice(notice, authUser?.uid, isAdmin);
  const attachments = notice.attachments || [];

  const shareUrl = buildShareableUrl(`#/notice/${encodeURIComponent(notice.id)}`);

  const handleCopyLink = () => {
    void navigator.clipboard?.writeText(shareUrl);
    onToast('Notice page link copied.');
  };

  const handleSaveEdit = () => {
    if (!editTitle.trim() || !editBody.trim()) return;
    onUpdateNotice({
      ...notice,
      title: editTitle.trim(),
      body: editBody.trim(),
      updatedAt: new Date().toISOString(),
      ...(notice.deleted && isAdmin
        ? {
            deleted: false,
            deletedAt: undefined,
            deletedByUid: undefined,
            deletedByName: undefined,
            archived: false,
          }
        : {}),
    });
    setEditing(false);
  };

  return (
    <div className="max-w-4xl mx-auto w-full flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RippleButton
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[0.8125rem] font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Notices</span>
        </RippleButton>

        <RippleButton
          onClick={handleCopyLink}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold hover:brightness-95"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy Page Link</span>
        </RippleButton>
      </div>

      <article className="hub-card p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.8125rem] font-bold border"
            style={{
              backgroundColor: tone.bg,
              color: tone.text,
              borderColor: tone.softBorder,
            }}
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tone.text }} />
            <span>{courseLabel}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.8125rem] font-bold bg-[var(--hub-surface-soft)] text-[var(--hub-text)] border border-[var(--hub-border-subtle)] tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
            <span>{formatShortDate(notice.publishedAt)}</span>
          </span>

          {notice.pinned && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
              <Pin className="w-3 h-3" fill="currentColor" />
              <span>Pinned</span>
            </span>
          )}

          {notice.authorName && (
            onOpenUserProfile ? (
              <button
                type="button"
                onClick={() =>
                  onOpenUserProfile({
                    uid: notice.authorUid,
                    name: notice.authorName!,
                    studentId: notice.studentId,
                    role: notice.authorName === 'Admin' ? 'admin' : 'student',
                  })
                }
                className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95 transition"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  {notice.authorName}
                  {notice.studentId ? ` (${notice.studentId})` : ''}
                </span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)]">
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  {notice.authorName}
                  {notice.studentId ? ` (${notice.studentId})` : ''}
                </span>
              </span>
            )
          )}

          {notice.deadlineAt && !notice.archived && !notice.deleted && (
            <LiveCountdown expiresAt={notice.deadlineAt} prefix="Due in" compact />
          )}

          {countdown && !countdown.expired && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold tabular-nums"
              style={{
                backgroundColor: countdown.urgent ? 'var(--hub-red-soft)' : 'var(--hub-amber-soft)',
                color: countdown.urgent ? 'var(--hub-red)' : 'var(--hub-amber)',
              }}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{countdown.label}</span>
            </span>
          )}

          {notice.deleted && (
            <span className="px-3 py-1 rounded-full text-[0.75rem] font-bold bg-[var(--hub-red-soft)] text-[var(--hub-red)]">
              In Trashbox{notice.deletedByName ? ` • Deleted by ${notice.deletedByName}` : ''}
            </span>
          )}
        </div>

        {editing ? (
          <div className="space-y-3 rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-accent)]/35">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="glass-input w-full px-3.5 py-2 rounded-xl text-[0.9375rem] font-semibold"
            />
            <textarea
              rows={6}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="glass-input w-full px-3.5 py-2.5 rounded-xl text-[0.9063rem]"
            />
            <div className="flex justify-end gap-2">
              <RippleButton
                onClick={() => setEditing(false)}
                className="px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold text-[var(--hub-text-muted)]"
              >
                Cancel
              </RippleButton>
              <RippleButton
                onClick={handleSaveEdit}
                className="px-4 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold"
              >
                {notice.deleted ? 'Restore & Publish' : 'Save Changes'}
              </RippleButton>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <h1 className="text-[1.5rem] sm:text-[1.75rem] font-bold tracking-tight text-[var(--hub-text)] leading-tight">
              {notice.title}
            </h1>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)]">
              Source: {notice.sourceLabel}
              {notice.updatedAt ? ` • Updated ${formatShortDate(notice.updatedAt)}` : ''}
            </p>
            <div className="pt-2 text-[0.9688rem] leading-[1.75] text-[var(--hub-text)] whitespace-pre-line">
              {notice.body}
            </div>
          </div>
        )}

        {attachments.length > 0 && (
          <div className="pt-4 border-t border-[var(--hub-border-subtle)] space-y-2.5">
            <div className="flex items-center gap-1.5 text-[0.75rem] font-semibold text-[var(--hub-text-muted)] uppercase tracking-wider">
              <Paperclip className="w-3.5 h-3.5" />
              <span>Attachments ({attachments.length}) — tap anywhere to download</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    const res = downloadResourceItem(att);
                    if (res === 'downloaded') {
                      onDownloadAttachment?.(notice.id, att.id);
                      onToast(`Downloaded ${att.fileName || att.title}`);
                    } else if (res === 'opened') {
                      onDownloadAttachment?.(notice.id, att.id);
                      onToast(`Opened ${att.title}`);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const res = downloadResourceItem(att);
                      if (res === 'downloaded') {
                        onDownloadAttachment?.(notice.id, att.id);
                        onToast(`Downloaded ${att.fileName || att.title}`);
                      } else if (res === 'opened') {
                        onDownloadAttachment?.(notice.id, att.id);
                        onToast(`Opened ${att.title}`);
                      }
                    }
                  }}
                  className="cursor-pointer group flex items-center gap-3 p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-hover-tint)] transition-all"
                >
                  <ResourceTypeBadge type={att.fileType} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.875rem] font-semibold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate">
                      {att.title}
                    </div>
                    <div className="text-[0.75rem] text-[var(--hub-text-muted)] tabular-nums">
                      {att.fileType} • {att.sizeLabel}
                      {att.downloadCount ? ` • ${att.downloadCount} downloads` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onPreviewFile && att.fileType !== 'LINK' && (
                      <button
                        type="button"
                        title={`Preview ${att.title}`}
                        aria-label={`Preview ${att.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewFile({
                            title: att.title,
                            fileType: att.fileType,
                            url: att.url,
                            downloadUrl: att.downloadUrl,
                            driveFileId: att.driveFileId,
                            dataContent: att.dataContent,
                            fileName: att.fileName,
                            mimeType: att.mimeType,
                            sizeLabel: att.sizeLabel,
                          });
                        }}
                        className="cursor-pointer inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/45 transition-colors shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] group-hover:bg-[var(--hub-accent)] group-hover:text-white transition-colors shrink-0">
                      {att.fileType === 'LINK' ? (
                        <ExternalLink className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(allowEdit || allowSoftDelete || isAdmin) && (
          <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[var(--hub-border-subtle)]">
            {allowEdit && (
              <RippleButton
                onClick={() => {
                  setEditTitle(notice.title);
                  setEditBody(notice.body);
                  setEditing((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{notice.deleted ? 'Modify & Post' : 'Edit Notice'}</span>
              </RippleButton>
            )}
            {isAdmin && !notice.archived && !notice.deleted && (
              <RippleButton
                onClick={() => onTogglePinNotice(notice.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold"
              >
                <Pin className="w-3.5 h-3.5" fill={notice.pinned ? 'currentColor' : 'none'} />
                <span>{notice.pinned ? 'Unpin' : 'Pin'}</span>
              </RippleButton>
            )}
            {isAdmin && notice.deleted && (
              <RippleButton
                onClick={() => onRestoreTrashedNotice(notice.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Keep / Restore</span>
              </RippleButton>
            )}
            {isAdmin && !notice.deleted && (
              notice.archived ? (
                <RippleButton
                  onClick={() => onRestoreNotice(notice.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </RippleButton>
              ) : (
                <RippleButton
                  onClick={() => onArchiveNotice(notice.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] text-[0.8125rem] font-semibold"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Send to History</span>
                </RippleButton>
              )
            )}
            {allowSoftDelete && !notice.deleted && (
              <RippleButton
                onClick={() => {
                  onSoftDeleteNotice(notice.id);
                  onBack();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAdmin ? 'Move to Trashbox' : 'Delete'}</span>
              </RippleButton>
            )}
            {isAdmin && notice.deleted && (
              <RippleButton
                onClick={() => {
                  onDeleteNoticePermanently(notice.id);
                  onBack();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Permanently</span>
              </RippleButton>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
