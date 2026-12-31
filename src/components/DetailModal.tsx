import { useEffect, useState } from 'react';
import {
  Archive,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Maximize2,
  MessageSquare,
  Paperclip,
  Pencil,
  PencilLine,
  Pin,
  RotateCcw,
  Send,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  ContributorProfileTarget,
  Course,
  HubComment,
  Notice,
  ResourceItem,
  ThemeMode,
  TipGuide,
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
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import { LiveCountdown } from './LiveCountdown';
import type { FilePreviewTarget } from './FilePreviewModal';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';

export type DetailTarget =
  | { type: 'notice'; item: Notice }
  | { type: 'resource'; item: ResourceItem }
  | { type: 'tip'; item: TipGuide };

interface DetailModalProps {
  target: DetailTarget | null;
  onClose: () => void;
  role: UserRole;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  courses: Course[];
  showCourseCodeOnNotices?: boolean;
  themeMode: ThemeMode;
  comments: HubComment[];
  nowMs: number;
  allowStudentComments?: boolean;
  onAddComment: (
    targetType: 'notice' | 'resource' | 'tip',
    targetId: string,
    author: string,
    text: string,
    studentId?: string
  ) => void;
  onDeleteComment: (commentId: string) => void;
  onSubmitEditRequest: (payload: {
    entityType: 'notice' | 'resource' | 'tip';
    targetId: string;
    originalTitle: string;
    suggestedTitle: string;
    suggestedBody: string;
    reason: string;
    submittedBy: string;
    studentId?: string;
  }) => void;
  onUpdateNotice: (notice: Notice) => void;
  onArchiveNotice: (id: string) => void;
  onRestoreNotice: (id: string) => void;
  onRestoreTrashedNotice: (id: string) => void;
  onTogglePinNotice: (id: string) => void;
  onSoftDeleteNotice: (id: string) => void;
  onDeleteNoticePermanently: (id: string) => void;
  onOpenNoticeAsPage?: (noticeId: string) => void;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onRestoreTrashedResource?: (id: string) => void;
  onSoftDeleteResource?: (id: string) => void;
  onDeleteResource: (id: string) => void;
  onDeleteTip: (id: string) => void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast: (msg: string) => void;
}

export function DetailModal({
  target,
  onClose,
  role,
  authUser,
  courses,
  showCourseCodeOnNotices = false,
  themeMode,
  comments,
  nowMs,
  allowStudentComments = true,
  onAddComment,
  onDeleteComment,
  onSubmitEditRequest,
  onUpdateNotice,
  onArchiveNotice,
  onRestoreNotice,
  onRestoreTrashedNotice,
  onTogglePinNotice,
  onSoftDeleteNotice,
  onDeleteNoticePermanently,
  onOpenNoticeAsPage,
  onPreviewFile,
  onRestoreTrashedResource,
  onSoftDeleteResource,
  onDeleteResource,
  onDeleteTip,
  onOpenUserProfile,
  onToast,
}: DetailModalProps) {
  const [commentAuthor, setCommentAuthor] = useState(
    role === 'admin' ? 'Admin' : authUser?.displayName || ''
  );
  const [commentStudentId, setCommentStudentId] = useState('');
  const [commentText, setCommentText] = useState('');

  const [suggestOpen, setSuggestOpen] = useState(false);
  const [sugTitle, setSugTitle] = useState('');
  const [sugBody, setSugBody] = useState('');
  const [sugReason, setSugReason] = useState('');
  const [sugBy, setSugBy] = useState('');
  const [sugStudentId, setSugStudentId] = useState('');

  const [directEditOpen, setDirectEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');

  useEffect(() => {
    setSuggestOpen(false);
    setDirectEditOpen(false);
    if (role === 'admin') {
      setCommentAuthor('Admin');
    } else if (authUser?.displayName) {
      setCommentAuthor(authUser.displayName);
    }
  }, [target?.item.id, role, authUser?.displayName]);

  if (!target) return null;

  const isAdmin = role === 'admin';
  const itemComments = comments.filter(
    (c) => c.targetType === target.type && c.targetId === target.item.id
  );

  const allowNoticeEdit =
    target.type === 'notice' && canEditNotice(target.item, authUser?.uid, isAdmin);
  const allowNoticeSoftDelete =
    target.type === 'notice' && canSoftDeleteNotice(target.item, authUser?.uid, isAdmin);

  const openSuggest = () => {
    setDirectEditOpen(false);
    setSugTitle(target.item.title);
    setSugBody(
      target.type === 'notice'
        ? target.item.body
        : target.type === 'resource'
        ? target.item.description
        : target.item.content
    );
    setSugReason('');
    setSuggestOpen(true);
  };

  const openDirectEdit = () => {
    if (target.type !== 'notice') return;
    setSuggestOpen(false);
    setEditTitle(target.item.title);
    setEditBody(target.item.body);
    setDirectEditOpen(true);
  };

  const handleSaveDirectEdit = () => {
    if (target.type !== 'notice') return;
    if (!editTitle.trim() || !editBody.trim()) return;
    onUpdateNotice({
      ...target.item,
      title: editTitle.trim(),
      body: editBody.trim(),
      updatedAt: new Date().toISOString(),
      ...(target.item.deleted && isAdmin
        ? {
            deleted: false,
            deletedAt: undefined,
            deletedByUid: undefined,
            deletedByName: undefined,
            archived: false,
          }
        : {}),
    });
    setDirectEditOpen(false);
  };

  const handleSendComment = () => {
    if (!commentText.trim()) return;
    onAddComment(
      target.type,
      target.item.id,
      commentAuthor.trim() || (isAdmin ? 'Admin' : 'Student'),
      commentText.trim(),
      isAdmin ? undefined : commentStudentId.trim() || undefined
    );
    setCommentText('');
  };

  const handleSendEdit = () => {
    if (!sugReason.trim() && sugTitle === target.item.title) return;
    onSubmitEditRequest({
      entityType: target.type,
      targetId: target.item.id,
      originalTitle: target.item.title,
      suggestedTitle: sugTitle.trim() || target.item.title,
      suggestedBody: sugBody.trim(),
      reason: sugReason.trim() || 'Suggested content correction',
      submittedBy: sugBy.trim() || authUser?.displayName || 'Student',
      studentId: sugStudentId.trim() || undefined,
    });
    setSuggestOpen(false);
    setSugReason('');
  };

  const title = target.item.title;
  const subtitle =
    target.type === 'notice'
      ? `${formatNoticeCourseLabel(target.item, courses, showCourseCodeOnNotices)} • ${formatShortDate(target.item.publishedAt)}`
      : target.type === 'resource'
      ? `${target.item.fileType} • ${target.item.sizeLabel} • Uploaded by ${target.item.uploadedBy}`
      : `${target.item.category} • By ${target.item.author} • ${formatShortDate(target.item.createdAt)}`;

  const noticeCountdown =
    target.type === 'notice' && !target.item.archived && !target.item.deleted
      ? formatCountdown(target.item.expiresAt, nowMs)
      : null;

  return (
    <ModalSheet
      open={!!target}
      onClose={() => {
        setSuggestOpen(false);
        setDirectEditOpen(false);
        onClose();
      }}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {target.type === 'notice' && onOpenNoticeAsPage && (
              <RippleButton
                onClick={() => {
                  onOpenNoticeAsPage(target.item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Open as Page</span>
              </RippleButton>
            )}

            {allowNoticeEdit && (
              <RippleButton
                onClick={() => (directEditOpen ? setDirectEditOpen(false) : openDirectEdit())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-accent-soft)] border border-[var(--hub-accent)]/30 text-[var(--hub-accent)] text-[0.8125rem] font-semibold hover:brightness-95"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{directEditOpen ? 'Cancel Edit' : target.item.deleted ? 'Modify & Post' : 'Edit Notice'}</span>
              </RippleButton>
            )}

            {!allowNoticeEdit && (
              <RippleButton
                onClick={() => (suggestOpen ? setSuggestOpen(false) : openSuggest())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)]"
              >
                <PencilLine className="w-3.5 h-3.5" />
                <span>{suggestOpen ? 'Cancel Edit' : 'Suggest Edit'}</span>
              </RippleButton>
            )}

            {isAdmin && target.type === 'notice' && !target.item.archived && !target.item.deleted && (
              <RippleButton
                onClick={() => onTogglePinNotice(target.item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[0.8125rem] font-semibold border transition-colors ${
                  target.item.pinned
                    ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)]/35 text-[var(--hub-accent)]'
                    : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text)] hover:text-[var(--hub-accent)]'
                }`}
              >
                <Pin className="w-3.5 h-3.5" fill={target.item.pinned ? 'currentColor' : 'none'} />
                <span>{target.item.pinned ? 'Unpin' : 'Pin'}</span>
              </RippleButton>
            )}

            {isAdmin && target.type === 'notice' && target.item.deleted && (
              <RippleButton
                onClick={() => {
                  onRestoreTrashedNotice(target.item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Keep / Restore</span>
              </RippleButton>
            )}

            {isAdmin && target.type === 'notice' && !target.item.deleted && (
              target.item.archived ? (
                <RippleButton
                  onClick={() => {
                    onRestoreNotice(target.item.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </RippleButton>
              ) : (
                <RippleButton
                  onClick={() => {
                    onArchiveNotice(target.item.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] text-[0.8125rem] font-semibold"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Send to History</span>
                </RippleButton>
              )
            )}

            {target.type === 'notice' && allowNoticeSoftDelete && !target.item.deleted && (
              <RippleButton
                onClick={() => {
                  onSoftDeleteNotice(target.item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAdmin ? 'Move to Trashbox' : 'Delete'}</span>
              </RippleButton>
            )}

            {isAdmin && target.type === 'notice' && target.item.deleted && (
              <RippleButton
                onClick={() => {
                  onDeleteNoticePermanently(target.item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Permanently</span>
              </RippleButton>
            )}

            {isAdmin && target.type === 'resource' && target.item.deleted && onRestoreTrashedResource && (
              <RippleButton
                onClick={() => {
                  onRestoreTrashedResource(target.item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Keep / Restore</span>
              </RippleButton>
            )}

            {isAdmin && target.type !== 'notice' && (
              <RippleButton
                onClick={() => {
                  if (target.type === 'resource') {
                    if (!target.item.deleted && onSoftDeleteResource) {
                      onSoftDeleteResource(target.item.id);
                    } else {
                      onDeleteResource(target.item.id);
                    }
                  } else {
                    onDeleteTip(target.item.id);
                  }
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {target.type === 'resource'
                    ? target.item.deleted
                      ? 'Delete Permanently'
                      : 'Move to Trashbox'
                    : 'Delete'}
                </span>
              </RippleButton>
            )}
          </div>

          {target.type === 'resource' && (
            <div className="flex flex-wrap items-center gap-2">
              {onPreviewFile && target.item.fileType !== 'LINK' && (
                <RippleButton
                  onClick={() =>
                    onPreviewFile({
                      title: target.item.title,
                      fileType: target.item.fileType,
                      url: target.item.url,
                      downloadUrl: target.item.downloadUrl,
                      driveFileId: target.item.driveFileId,
                      dataContent: target.item.dataContent,
                      fileName: target.item.fileName,
                      mimeType: target.item.mimeType,
                      sizeLabel: target.item.sizeLabel,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:border-[var(--hub-accent)]/45 hover:text-[var(--hub-accent)]"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </RippleButton>
              )}
              <RippleButton
                onClick={() => {
                  const res = downloadResourceItem(target.item);
                  if (res === 'downloaded') onToast(`Downloaded ${target.item.fileName || target.item.title}`);
                  else if (res === 'opened') onToast(`Opened ${target.item.title}`);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
              >
                {target.item.fileType === 'LINK' ? (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    <span>Open Link</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download</span>
                  </>
                )}
              </RippleButton>
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Main Content */}
        {target.type === 'notice' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.8125rem] font-bold border shadow-xs"
                style={{
                  backgroundColor: getToneStyles(target.item.tone, themeMode).bg,
                  color: getToneStyles(target.item.tone, themeMode).text,
                  borderColor: getToneStyles(target.item.tone, themeMode).softBorder,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: getToneStyles(target.item.tone, themeMode).text }}
                />
                <span>{formatNoticeCourseLabel(target.item, courses, showCourseCodeOnNotices)}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.8125rem] font-bold bg-white/75 dark:bg-white/8 text-[var(--hub-text)]/88 border border-[var(--hub-border-subtle)] tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[var(--hub-accent)]" />
                <span>{formatShortDate(target.item.publishedAt)}</span>
              </span>

              {target.item.authorName && (
                onOpenUserProfile ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenUserProfile({
                        uid: target.item.authorUid,
                        name: target.item.authorName!,
                        studentId: target.item.studentId,
                        role: target.item.authorName === 'Admin' ? 'admin' : 'student',
                      })
                    }
                    className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)] hover:brightness-95 transition"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      Posted by {target.item.authorName}
                      {target.item.studentId ? ` (${target.item.studentId})` : ''}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-green-soft)] text-[var(--hub-green)]">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      Posted by {target.item.authorName}
                      {target.item.studentId ? ` (${target.item.studentId})` : ''}
                    </span>
                  </span>
                )
              )}

              {target.item.deadlineAt && !target.item.archived && !target.item.deleted && (
                <LiveCountdown expiresAt={target.item.deadlineAt} prefix="Due in" compact />
              )}

              {noticeCountdown && !noticeCountdown.expired && (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.75rem] font-semibold tabular-nums"
                  style={{
                    backgroundColor: noticeCountdown.urgent ? 'var(--hub-red-soft)' : 'var(--hub-amber-soft)',
                    color: noticeCountdown.urgent ? 'var(--hub-red)' : 'var(--hub-amber)',
                  }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Auto-archives in {noticeCountdown.label}</span>
                </span>
              )}

              {target.item.deleted && (
                <span className="px-3 py-1 rounded-full text-[0.75rem] font-bold bg-[var(--hub-red-soft)] text-[var(--hub-red)]">
                  In Trashbox{target.item.deletedByName ? ` • Deleted by ${target.item.deletedByName}` : ''}
                </span>
              )}

              {target.item.archived && !target.item.deleted && (
                <span className="px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] text-[var(--hub-text-muted)]">
                  Archived in History
                </span>
              )}
            </div>

            {directEditOpen ? (
              <div className="rounded-2xl p-4 bg-[var(--hub-surface-soft)] border border-[var(--hub-accent)]/35 space-y-3">
                <h3 className="text-[0.9063rem] font-bold text-[var(--hub-text)]">
                  {target.item.deleted ? 'Modify & Restore Live' : 'Edit Your Notice'}
                </h3>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="glass-input w-full px-3.5 py-2 rounded-xl text-[0.875rem]"
                />
                <textarea
                  rows={4}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="glass-input w-full px-3.5 py-2 rounded-xl text-[0.875rem]"
                />
                <div className="flex justify-end gap-2">
                  <RippleButton
                    onClick={() => setDirectEditOpen(false)}
                    className="px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)]"
                  >
                    Cancel
                  </RippleButton>
                  <RippleButton
                    onClick={handleSaveDirectEdit}
                    className="px-4 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
                  >
                    {target.item.deleted ? 'Restore & Publish' : 'Save Changes'}
                  </RippleButton>
                </div>
              </div>
            ) : (
              <p className="text-[0.9375rem] leading-[1.68] text-[var(--hub-text)] whitespace-pre-line">
                {target.item.body}
              </p>
            )}

            {(target.item.attachments || []).length > 0 && (
              <div className="pt-3 border-t border-[var(--hub-border-subtle)] space-y-2">
                <div className="flex items-center gap-1.5 text-[0.75rem] font-semibold text-[var(--hub-text-muted)] uppercase tracking-wider">
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attachments ({(target.item.attachments || []).length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(target.item.attachments || []).map((att) => {
                    const handleAttClick = () => {
                      const res = downloadResourceItem(att);
                      if (res === 'downloaded') onToast(`Downloaded ${att.fileName || att.title}`);
                      else if (res === 'opened') onToast(`Opened ${att.title}`);
                    };
                    return (
                      <div
                        key={att.id}
                        role="button"
                        tabIndex={0}
                        onClick={handleAttClick}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleAttClick();
                          }
                        }}
                        className="cursor-pointer group flex items-center gap-2.5 p-2.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] hover:border-[var(--hub-accent)]/45 hover:bg-[var(--hub-hover-tint)] transition-colors"
                      >
                        <ResourceTypeBadge type={att.fileType} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[0.8125rem] font-semibold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] truncate">
                            {att.title}
                          </div>
                          <div className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums">
                            {att.fileType} • {att.sizeLabel}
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
                              className="cursor-pointer inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:border-[var(--hub-accent)]/45 transition shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span
                            aria-hidden="true"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[0.7188rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] group-hover:bg-[var(--hub-accent)] group-hover:text-white transition shrink-0"
                          >
                            {att.fileType === 'LINK' ? (
                              <ExternalLink className="w-3.5 h-3.5" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {target.type === 'resource' && (
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)]">
            <ResourceTypeBadge type={target.item.fileType} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.9063rem] leading-relaxed text-[var(--hub-text)]">
                {target.item.description}
              </p>
              {target.item.uploadedBy && (
                <div className="mt-2 text-[0.75rem] text-[var(--hub-text-muted)] flex items-center gap-1">
                  <span>Uploaded by</span>
                  {onOpenUserProfile ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUserProfile({
                          name: target.item.uploadedBy,
                          role: target.item.uploadedBy === 'Admin' ? 'admin' : 'student',
                        })
                      }
                      className="cursor-pointer font-semibold text-[var(--hub-accent)] hover:underline"
                    >
                      {target.item.uploadedBy}
                    </button>
                  ) : (
                    <span className="font-semibold text-[var(--hub-text)]">{target.item.uploadedBy}</span>
                  )}
                </div>
              )}
              {target.item.fileName && (
                <p className="mt-2 text-[0.7813rem] text-[var(--hub-green)] font-medium">
                  Ready to download: {target.item.fileName}
                </p>
              )}
              {target.item.url && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <a
                    href={target.item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[0.7813rem] font-semibold text-[var(--hub-accent)] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{target.item.driveFileId ? 'Open in Google Drive' : 'Open External Link'}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {target.type === 'tip' && (
          <div
            className="rounded-2xl p-5 border"
            style={{
              backgroundColor: getToneStyles(target.item.tone, themeMode).bg,
              borderColor: getToneStyles(target.item.tone, themeMode).softBorder,
            }}
          >
            <p className="text-[0.9375rem] leading-[1.68] text-[var(--hub-text)] whitespace-pre-line">
              {target.item.content}
            </p>
          </div>
        )}

        {/* Suggest Edit inline form */}
        {suggestOpen && (
          <div
            className="rounded-2xl p-4 border space-y-3"
            style={{
              backgroundColor: 'var(--hub-purple-soft)',
              borderColor: 'var(--hub-border)',
            }}
          >
            <h3 className="text-[0.9063rem] font-bold text-[var(--hub-text)]">
              Suggest an Edit (sent to Admin Review Queue)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={sugTitle}
                onChange={(e) => setSugTitle(e.target.value)}
                placeholder="Suggested title"
                className="glass-input px-3 py-2 rounded-xl text-[0.8438rem]"
              />
              <input
                type="text"
                value={sugBy}
                onChange={(e) => setSugBy(e.target.value)}
                placeholder="Your name *"
                className="glass-input px-3 py-2 rounded-xl text-[0.8438rem]"
              />
              <input
                type="text"
                value={sugStudentId}
                onChange={(e) => setSugStudentId(e.target.value)}
                placeholder="Student ID (optional)"
                className="glass-input px-3 py-2 rounded-xl text-[0.8438rem]"
              />
            </div>
            <textarea
              rows={3}
              value={sugBody}
              onChange={(e) => setSugBody(e.target.value)}
              placeholder="Updated content..."
              className="glass-input w-full px-3 py-2 rounded-xl text-[0.8438rem]"
            />
            <input
              type="text"
              value={sugReason}
              onChange={(e) => setSugReason(e.target.value)}
              placeholder="Brief reason (e.g., Deadline extended by faculty)"
              className="glass-input w-full px-3 py-2 rounded-xl text-[0.8438rem]"
            />
            <div className="flex justify-end">
              <RippleButton
                onClick={handleSendEdit}
                className="px-4 py-2 rounded-full bg-[#6b52e8] text-white text-[0.8125rem] font-semibold hover:bg-[#573fd0]"
              >
                Submit Edit Request
              </RippleButton>
            </div>
          </div>
        )}

        {/* Comments Section (disabled inside notices) */}
        {target.type !== 'notice' && (
        <div className="pt-4 border-t border-[var(--hub-border)]">
          <h3 className="flex items-center gap-2 text-[0.9375rem] font-bold text-[var(--hub-text)] mb-3">
            <MessageSquare className="w-4 h-4 text-[var(--hub-accent)]" />
            <span>Comments ({itemComments.length})</span>
          </h3>

          {itemComments.length === 0 ? (
            <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mb-3">
              No comments yet. Ask a question or share a quick note below.
            </p>
          ) : (
            <ul className="space-y-2.5 mb-4">
              {itemComments.map((c) => (
                <li
                  key={c.id}
                  className="p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[0.7813rem]">
                      {onOpenUserProfile ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenUserProfile({
                              uid: c.authorUid !== 'guest' ? c.authorUid : undefined,
                              name: c.author,
                              studentId: c.studentId,
                              role: c.role,
                            })
                          }
                          className="cursor-pointer font-bold text-[var(--hub-accent)] hover:underline"
                        >
                          {c.author}
                        </button>
                      ) : (
                        <span className="font-bold text-[var(--hub-text)]">{c.author}</span>
                      )}
                      {c.studentId && (
                        <span className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                          ID: {c.studentId}
                        </span>
                      )}
                      {c.role === 'admin' && (
                        <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-bold bg-[var(--hub-green-soft)] text-[var(--hub-green)]">
                          Admin
                        </span>
                      )}
                      <span className="text-[0.7188rem] text-[var(--hub-text-muted)] tabular-nums">
                        {formatShortDate(c.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.8438rem] text-[var(--hub-text)]/90 leading-snug">{c.text}</p>
                  </div>
                  {(isAdmin || (authUser && c.authorUid === authUser.uid)) && (
                    <button
                      type="button"
                      aria-label={`Delete comment by ${c.author}`}
                      onClick={() => onDeleteComment(c.id)}
                      className="cursor-pointer p-1.5 rounded-full text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {(allowStudentComments || isAdmin) && (
            <div className="space-y-2">
              {!isAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={commentAuthor}
                    onChange={(e) => setCommentAuthor(e.target.value)}
                    aria-label="Your name"
                    placeholder="Your name *"
                    className="glass-input px-3 py-2 rounded-xl text-[0.8438rem]"
                  />
                  <input
                    type="text"
                    value={commentStudentId}
                    onChange={(e) => setCommentStudentId(e.target.value)}
                    aria-label="Student ID (optional)"
                    placeholder="Student ID (optional)"
                    className="glass-input px-3 py-2 rounded-xl text-[0.8438rem]"
                  />
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendComment();
                  }}
                  aria-label="Write a comment"
                  placeholder="Write a comment..."
                  className="glass-input flex-1 px-3.5 py-2 rounded-xl text-[0.8438rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/35"
                />
                <RippleButton
                  onClick={handleSendComment}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post</span>
                </RippleButton>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </ModalSheet>
  );
}
