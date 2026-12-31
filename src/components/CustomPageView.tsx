import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Cloud,
  Download,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CustomPage,
  HubComment,
  NoticeAttachment,
  ThemeMode,
} from '../types';
import { MAX_INLINE_FILE_BYTES } from '../firebase';
import { formatBytes, formatShortDate, getToneStyles, inferFileType, generateId, isSafeHttpUrl } from '../utils/hubLogic';
import { PageNavIcon, ResourceTypeBadge, downloadResourceItem } from './Icons';
import { RippleButton } from './Ripple';
import { UploadErrorAlert } from './UploadErrorAlert';

interface CustomPageViewProps {
  page: CustomPage;
  comments: HubComment[];
  themeMode: ThemeMode;
  isAdmin: boolean;
  authUser?: { uid: string; email: string | null; displayName: string | null } | null;
  allowStudentComments: boolean;
  driveConnected: boolean;
  maxDriveFileMb: number;
  defaultAuthorName?: string;
  onAddComment: (
    targetType: 'page',
    targetId: string,
    author: string,
    text: string,
    studentId?: string
  ) => void;
  onDeleteComment: (commentId: string) => void;
  onUpdatePage: (page: CustomPage) => void;
  onDeletePage: (page: CustomPage) => void;
  onUploadDriveFile: (file: File, onProgress: (pct: number) => void) => Promise<NoticeAttachment>;
  onDeleteAttachment: (page: CustomPage, attachment: NoticeAttachment) => void;
  onSignIn?: () => Promise<void> | void;
  onConnectDrive: () => Promise<void>;
  onOpenAdminPages: () => void;
  onToast: (msg: string) => void;
}

export function CustomPageView({
  page,
  comments,
  themeMode,
  isAdmin,
  authUser,
  allowStudentComments,
  driveConnected,
  maxDriveFileMb,
  defaultAuthorName = '',
  onAddComment,
  onDeleteComment,
  onUpdatePage,
  onDeletePage,
  onUploadDriveFile,
  onDeleteAttachment,
  onSignIn,
  onConnectDrive,
  onOpenAdminPages,
  onToast,
}: CustomPageViewProps) {
  const tone = getToneStyles(page.tone, themeMode);
  const fileRef = useRef<HTMLInputElement>(null);
  const [author, setAuthor] = useState(defaultAuthorName);
  const [studentId, setStudentId] = useState('');
  const [commentText, setCommentText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [showAddLink, setShowAddLink] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');

    const maxBytes = maxDriveFileMb * 1024 * 1024;
    if (file.size > maxBytes) {
      onToast(`File exceeds the ${maxDriveFileMb} MB limit.`);
      return;
    }

    if (file.size <= MAX_INLINE_FILE_BYTES && !driveConnected) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataContent = typeof reader.result === 'string' ? reader.result : '';
        if (!dataContent) return;
        const att: NoticeAttachment = {
          id: generateId('att'),
          title: file.name.replace(/\.[^.]+$/, ''),
          fileType: inferFileType(file.name) === 'LINK' ? 'PDF' : inferFileType(file.name),
          sizeLabel: formatBytes(file.size),
          url: '',
          storageProvider: 'inline',
          dataContent,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        };
        onUpdatePage({
          ...page,
          attachments: [...(page.attachments || []), att],
          updatedAt: new Date().toISOString(),
        });
        onToast(`Attached "${file.name}".`);
      };
      reader.readAsDataURL(file);
      return;
    }

    if (!driveConnected) {
      setUploadError(
        !authUser
          ? 'Files over 450 KB require Google Drive upload. Please log in with Google first, or add a Drive link.'
          : 'Connect Google Drive in Settings (or click Connect Drive) to upload large files.'
      );
      return;
    }

    setUploading(true);
    setProgress(5);
    try {
      const att = await onUploadDriveFile(file, setProgress);
      onUpdatePage({
        ...page,
        attachments: [...(page.attachments || []), att],
        updatedAt: new Date().toISOString(),
      });
      onToast(`Uploaded "${file.name}" to Google Drive.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleAddLink = (e: FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim() || !isSafeHttpUrl(linkUrl)) {
      onToast('Please enter a valid http/https URL.');
      return;
    }
    const att: NoticeAttachment = {
      id: generateId('att'),
      title: linkTitle.trim() || linkUrl.trim(),
      fileType: inferFileType(linkUrl),
      sizeLabel: 'External Link',
      url: linkUrl.trim(),
      storageProvider: 'link',
    };
    onUpdatePage({
      ...page,
      attachments: [...(page.attachments || []), att],
      updatedAt: new Date().toISOString(),
    });
    setLinkTitle('');
    setLinkUrl('');
    setShowAddLink(false);
    onToast('Link added to page.');
  };

  const handleCommentSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const finalAuthor = isAdmin ? (defaultAuthorName || 'Admin') : (author.trim() || 'Student');
    onAddComment(
      'page',
      page.id,
      finalAuthor,
      commentText.trim(),
      isAdmin ? undefined : studentId.trim() || undefined
    );
    setCommentText('');
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      {/* Page Header */}
      <div className="hub-card rounded-[26px] p-5 md:p-7 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <span
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: tone.iconBg,
                color: tone.text,
                borderColor: tone.softBorder,
              }}
            >
              <PageNavIcon iconKey={page.iconKey} className="w-6 h-6" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[0.7188rem] font-bold"
                  style={{ backgroundColor: tone.bg, color: tone.text }}
                >
                  {page.category}
                </span>
                {!page.published && (
                  <span className="px-2.5 py-0.5 rounded-full text-[0.7188rem] font-bold bg-[var(--hub-amber-soft)] text-[var(--hub-amber)]">
                    Draft
                  </span>
                )}
              </div>
              <h1 className="text-[1.45rem] md:text-[1.75rem] font-bold tracking-tight text-[var(--hub-text)] leading-tight">
                {page.title}
              </h1>
              {page.subtitle && (
                <p className="text-[0.9375rem] text-[var(--hub-text-muted)] mt-1">
                  {page.subtitle}
                </p>
              )}
              <div className="text-[0.75rem] text-[var(--hub-text-subtle)] mt-2">
                Posted by {page.createdBy} · Updated {formatShortDate(page.updatedAt)}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <RippleButton
                onClick={onOpenAdminPages}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)]"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit in Studio</span>
              </RippleButton>
              <RippleButton
                onClick={() => onDeletePage(page)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-semibold hover:brightness-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </RippleButton>
            </div>
          )}
        </div>

        {/* Body content rendered safely as plain text with paragraph breaks */}
        <div className="pt-3 border-t border-[var(--hub-border)] space-y-3 text-[0.9375rem] leading-relaxed text-[var(--hub-text)] whitespace-pre-wrap">
          {page.body}
        </div>
      </div>

      {/* Files & Attachments */}
      {((page.attachments && page.attachments.length > 0) || isAdmin) && (
        <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[1.0313rem] font-bold text-[var(--hub-text)] inline-flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-[var(--hub-accent)]" />
              <span>Attached Files & Links</span>
            </h2>
            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                {!driveConnected && (
                  <RippleButton
                    onClick={() => void onConnectDrive()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-amber-soft)] text-[var(--hub-amber)] text-[0.75rem] font-semibold"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Connect Drive for Big Files</span>
                  </RippleButton>
                )}
                <RippleButton
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.75rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? `Uploading ${progress}%` : 'Upload File'}</span>
                </RippleButton>
                <RippleButton
                  onClick={() => setShowAddLink((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.75rem] font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Add Link</span>
                </RippleButton>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
            )}
          </div>

          {uploading && (
            <div className="w-full h-2 rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
              <div
                className="h-full bg-[var(--hub-accent)] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          <UploadErrorAlert
            message={uploadError}
            showSignIn={!authUser && /log in|sign in|450 KB|Drive/i.test(uploadError)}
            onSignIn={onSignIn}
          />

          {showAddLink && isAdmin && (
            <form onSubmit={handleAddLink} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <input
                type="text"
                placeholder="Label (e.g. Exam PDF)"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                className="px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
              <input
                type="url"
                required
                placeholder="https://drive.google.com/..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
              <RippleButton
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold"
              >
                Save Link
              </RippleButton>
            </form>
          )}

          {page.attachments && page.attachments.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {page.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]"
                >
                  <ResourceTypeBadge type={att.fileType} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.8438rem] font-semibold text-[var(--hub-text)] truncate">
                      {att.title}
                    </div>
                    <div className="text-[0.7188rem] text-[var(--hub-text-muted)] truncate">
                      {att.sizeLabel}
                      {att.storageProvider === 'drive' ? ' · Google Drive' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title="Download"
                      onClick={() => {
                        downloadResourceItem(att);
                        onToast(`Opening ${att.title}...`);
                      }}
                      className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] hover:brightness-95"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {att.url && (
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in new tab"
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-hover-tint)] text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        title="Remove attachment"
                        onClick={() => onDeleteAttachment(page, att)}
                        className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[0.8438rem] text-[var(--hub-text-muted)]">
              No files attached yet. Upload PDFs, slides, videos, or add external links above.
            </p>
          )}
        </section>
      )}

      {/* Comments */}
      {(allowStudentComments || isAdmin || comments.length > 0) && (
        <section className="hub-card rounded-[26px] p-5 md:p-6 space-y-4">
          <h2 className="text-[1.0313rem] font-bold text-[var(--hub-text)] inline-flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[var(--hub-accent)]" />
            <span>Comments ({comments.length})</span>
          </h2>

          {comments.length > 0 && (
            <div className="space-y-2.5">
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
                        {c.author}
                      </span>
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
                      <span className="text-[0.7188rem] text-[var(--hub-text-subtle)]">
                        {formatShortDate(c.createdAt)}
                      </span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label="Delete comment"
                        onClick={() => onDeleteComment(c.id)}
                        className="cursor-pointer p-1 rounded-lg text-[var(--hub-text-muted)] hover:text-[var(--hub-red)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-[0.8438rem] text-[var(--hub-text)] mt-1 whitespace-pre-wrap">
                    {c.text}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(allowStudentComments || isAdmin) && (
            <form onSubmit={handleCommentSubmit} className="space-y-2.5">
              {!isAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Your name *"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    className="px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                  />
                  <input
                    type="text"
                    placeholder="Student ID (optional)"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                  />
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Write a comment or question..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
                />
                <RippleButton
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post</span>
                </RippleButton>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
