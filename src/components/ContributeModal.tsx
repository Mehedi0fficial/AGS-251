import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, Cloud, Paperclip, Upload, X } from 'lucide-react';
import type { Course, ResourceFileType } from '../types';
import { MAX_INLINE_FILE_BYTES } from '../firebase';
import { formatBytes, inferFileType, isSafeHttpUrl } from '../utils/hubLogic';
import { uploadStudentFileViaBridge } from '../utils/googleDrive';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { UploadErrorAlert } from './UploadErrorAlert';

export type ContributionEntityType = 'notice' | 'resource' | 'tip' | 'link' | 'page';

interface ContributeModalProps {
  open: boolean;
  onClose: () => void;
  courses: Course[];
  defaultType?: ContributionEntityType;
  defaultCourseId?: string;
  isAdmin?: boolean;
  authUser?: { uid: string; email: string | null; displayName: string | null } | null;
  allowStudentDirectNotices?: boolean;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  studentUploadEndpoint?: string;
  onSignIn?: () => Promise<void>;
  onUploadDriveFile?: (
    file: File,
    onProgress: (pct: number) => void
  ) => Promise<{
    fileId: string;
    fileName: string;
    mimeType: string;
    fileType: ResourceFileType;
    sizeLabel: string;
    viewUrl: string;
    downloadUrl: string;
  }>;
  onSubmit: (data: {
    entityType: ContributionEntityType;
    title: string;
    url?: string;
    downloadUrl?: string;
    driveFileId?: string;
    dataContent?: string;
    fileName?: string;
    mimeType?: string;
    fileType?: ResourceFileType;
    sizeLabel?: string;
    category?: string;
    courseId?: string;
    description: string;
    submittedBy: string;
    studentId?: string;
  }) => void;
}

const CONTRIBUTION_TYPES: Array<{ id: ContributionEntityType; label: string }> = [
  { id: 'resource', label: 'File / Resource' },
  { id: 'notice', label: 'Notice' },
  { id: 'tip', label: 'Tip / Guide' },
  { id: 'link', label: 'Useful Link' },
  { id: 'page', label: 'New Page' },
];

export function ContributeModal({
  open,
  onClose,
  courses,
  defaultType = 'resource',
  defaultCourseId = '',
  isAdmin = false,
  authUser = null,
  allowStudentDirectNotices = true,
  driveConnected = false,
  maxDriveFileMb = 150,
  studentUploadEndpoint = '',
  onSignIn,
  onUploadDriveFile,
  onSubmit,
}: ContributeModalProps) {
  const [entityType, setEntityType] = useState<ContributionEntityType>(defaultType);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [courseId, setCourseId] = useState(defaultCourseId);
  const [description, setDescription] = useState('');
  const [submittedBy, setSubmittedBy] = useState(authUser?.displayName || '');
  const [studentId, setStudentId] = useState('');

  // Attached file metadata
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [fileType, setFileType] = useState<ResourceFileType | undefined>(undefined);
  const [mimeType, setMimeType] = useState<string | undefined>(undefined);
  const [sizeLabel, setSizeLabel] = useState<string | undefined>(undefined);
  const [dataContent, setDataContent] = useState<string | undefined>(undefined);
  const [driveFileId, setDriveFileId] = useState<string | undefined>(undefined);
  const [downloadUrl, setDownloadUrl] = useState<string | undefined>(undefined);

  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setEntityType(defaultType);
      setCourseId(defaultCourseId);
      setError('');
      if (authUser?.displayName && !submittedBy) {
        setSubmittedBy(authUser.displayName);
      }
    }
  }, [open, defaultType, defaultCourseId, authUser?.displayName]);

  const clearAttachment = () => {
    setFileName(undefined);
    setFileType(undefined);
    setMimeType(undefined);
    setSizeLabel(undefined);
    setDataContent(undefined);
    setDriveFileId(undefined);
    setDownloadUrl(undefined);
  };

  const hasBridge = Boolean(studentUploadEndpoint.trim().startsWith('https://'));
  const isSignedIn = Boolean(authUser);
  const directNoticeActive =
    entityType === 'notice' &&
    (isAdmin || (isSignedIn && allowStudentDirectNotices !== false));
  const canAttachFile =
    entityType === 'resource' || entityType === 'notice' || entityType === 'page';

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');

    // 1. Any signed-in Google account (Student or Admin) with connected Drive uploads directly to their own Drive
    if (isSignedIn && driveConnected && onUploadDriveFile) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setError(`File must be ${maxDriveFileMb} MB or smaller.`);
        return;
      }
      setUploading(true);
      setUploadPct(5);
      try {
        const res = await onUploadDriveFile(file, setUploadPct);
        setFileName(res.fileName);
        setFileType(res.fileType);
        setMimeType(res.mimeType);
        setSizeLabel(res.sizeLabel);
        setDriveFileId(res.fileId);
        setUrl(res.viewUrl);
        setDownloadUrl(res.downloadUrl);
        setDataContent(undefined);
        if (!title.trim()) setTitle(res.fileName.replace(/\.[^.]+$/, ''));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google Drive upload failed.');
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
      return;
    }

    // 2. Fallback: optional bridge when Drive isn't connected
    if (isSignedIn && hasBridge) {
      if (file.size > maxDriveFileMb * 1024 * 1024) {
        setError(`Direct uploads support up to ${maxDriveFileMb} MB. For larger files, paste a Drive link below.`);
        return;
      }
      setUploading(true);
      setUploadPct(35);
      try {
        const res = await uploadStudentFileViaBridge(studentUploadEndpoint.trim(), file, {
          studentName: submittedBy.trim() || authUser?.displayName || 'Student',
          studentId: studentId.trim() || undefined,
        });
        setUploadPct(100);
        setFileName(res.fileName);
        setFileType(res.fileType);
        setMimeType(res.mimeType);
        setSizeLabel(res.sizeLabel);
        setDriveFileId(res.fileId);
        setUrl(res.viewUrl);
        setDownloadUrl(res.downloadUrl);
        setDataContent(undefined);
        if (!title.trim()) setTitle(res.fileName.replace(/\.[^.]+$/, ''));
        return;
      } catch (err) {
        if (file.size <= MAX_INLINE_FILE_BYTES) {
          setError('');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Upload bridge is unreachable. Without login, files up to 450 KB upload directly — paste a share link for larger files.'
          );
          return;
        }
      } finally {
        setUploading(false);
        setUploadPct(0);
      }
    }

    // 3. Small inline file (<= 450 KB) works for everyone
    if (file.size <= MAX_INLINE_FILE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const inferred = inferFileType(file.name);
        setFileName(file.name);
        setFileType(inferred === 'LINK' ? 'PDF' : inferred);
        setMimeType(file.type || 'application/octet-stream');
        setSizeLabel(formatBytes(file.size));
        setDataContent(result);
        setDriveFileId(undefined);
        setDownloadUrl(undefined);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
      };
      reader.readAsDataURL(file);
      return;
    }

    setError(
      isSignedIn
        ? `Reconnect your Google Drive access above to upload files up to ${maxDriveFileMb} MB, or paste a share link below.`
        : 'Files over 450 KB require Google Drive upload. Please log in with Google to upload large files, or paste a Drive/OneDrive link below.'
    );
  };

  const handleSubmit = () => {
    if (uploading) return;
    if (!submittedBy.trim() && !authUser?.displayName) {
      setError('Please enter your name.');
      return;
    }
    if (!title.trim() || !description.trim()) {
      setError('Please enter a title and details.');
      return;
    }
    if (entityType === 'link' && !url.trim()) {
      setError('Please enter a valid website URL.');
      return;
    }
    if (url.trim() && !isSafeHttpUrl(url)) {
      setError('Please enter a valid http:// or https:// URL.');
      return;
    }
    if (entityType === 'resource' && !url.trim() && !dataContent) {
      setError('Please attach a file or paste a Google Drive / OneDrive link.');
      return;
    }

    onSubmit({
      entityType,
      title: title.trim(),
      url: url.trim() || undefined,
      downloadUrl,
      driveFileId,
      dataContent,
      fileName,
      mimeType,
      fileType,
      sizeLabel,
      category: category.trim() || undefined,
      courseId: courseId || undefined,
      description: description.trim(),
      submittedBy: (submittedBy.trim() || authUser?.displayName || 'Student'),
      studentId: studentId.trim() || undefined,
    });

    setTitle('');
    setUrl('');
    setCategory('');
    setDescription('');
    setError('');
    clearAttachment();
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Contribute to Course Hub"
      subtitle={
        directNoticeActive
          ? 'Signed in — your notice publishes live right away (no approval needed). Other types go to the Admin Approval Menu.'
          : 'Sign in with any Google account to post notices live & upload large files directly to Drive. Other submissions go to the Admin Approval Menu.'
      }
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex justify-end gap-2.5">
          <RippleButton
            onClick={onClose}
            className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
          >
            Cancel
          </RippleButton>
          <RippleButton
            disabled={uploading}
            onClick={handleSubmit}
            className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
          >
            {uploading
              ? `Uploading ${uploadPct}%...`
              : directNoticeActive
                ? 'Publish Notice Live'
                : 'Send for Admin Approval'}
          </RippleButton>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* 5 Contribution Types */}
        <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          {CONTRIBUTION_TYPES.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setEntityType(opt.id);
                setError('');
              }}
              className={`cursor-pointer flex-auto px-3 py-1.5 rounded-xl text-[0.7813rem] font-semibold transition-all whitespace-nowrap text-center ${
                entityType === opt.id
                  ? 'glass-active-pill text-[var(--hub-accent)]'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Status banner clarifying instant notice vs approval */}
        {directNoticeActive ? (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.8125rem] font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Direct Student Notice: posts live immediately. Deleting sends it to the Admin Trashbox.</span>
          </div>
        ) : null}

        {/* Name + Optional Student ID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Your Name *</span>
            <input
              type="text"
              value={submittedBy}
              onChange={(e) => setSubmittedBy(e.target.value)}
              placeholder="e.g., Ayesha Siddika"
              className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
              Student ID <span className="text-[var(--hub-text-muted)] font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g., 241-55-001"
              className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              entityType === 'page'
                ? 'e.g., Lab Viva Preparation Page'
                : entityType === 'notice'
                  ? 'e.g., Tomorrow Soil Lab Room Changed'
                  : entityType === 'link'
                    ? 'e.g., IRRI Rice Knowledge Bank'
                    : entityType === 'tip'
                      ? 'e.g., Easy Soil Texture Triangle Trick'
                      : 'e.g., Agronomy Lecture 5 Slide Deck'
            }
            className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Related Course</span>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="mt-1 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
            >
              <option value="">General / All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </label>
          {(entityType === 'tip' || entityType === 'link' || entityType === 'page') && (
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Category</span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={
                  entityType === 'tip'
                    ? 'Study Tip / Lab Guide'
                    : entityType === 'link'
                      ? 'Research / University'
                      : 'Guide / Routine / Club'
                }
                className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
              />
            </label>
          )}
        </div>

        {/* File upload (Direct Drive requires Student/Admin Google account) */}
        {canAttachFile && (
          <div className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)] inline-flex items-center gap-1.5">
                {isSignedIn && (driveConnected || hasBridge) ? (
                  <Cloud className="w-4 h-4 text-[var(--hub-accent)]" />
                ) : (
                  <Paperclip className="w-4 h-4 text-[var(--hub-accent)]" />
                )}
                <span>
                  {isSignedIn && driveConnected
                    ? `Direct Upload to My Google Drive (up to ${maxDriveFileMb} MB)`
                    : isSignedIn && hasBridge
                      ? `Upload via Bridge (up to ${maxDriveFileMb} MB)`
                      : 'Upload File (<= 450 KB) or paste Drive link'}
                </span>
              </span>
              <RippleButton
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold hover:brightness-95"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? `${uploadPct}%` : 'Choose File'}</span>
              </RippleButton>
              <input ref={fileRef} type="file" onChange={handleFileChange} className="hidden" />
            </div>

            {!isSignedIn && onSignIn && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[var(--hub-accent-soft)]/60 border border-[var(--hub-accent)]/25">
                <span className="text-[0.75rem] text-[var(--hub-text)] flex-1 min-w-[160px]">
                  Create a free <strong>Student Account</strong> with any Google account to upload large files directly to Drive & post notices live.
                </span>
                <GoogleSignInButton
                  onClick={() => void onSignIn()}
                  label="Sign in with Google"
                  className="!h-8 !px-3 !text-[0.75rem]"
                />
              </div>
            )}

            {isSignedIn && !driveConnected && onSignIn && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--hub-amber-soft)]/70 border border-[var(--hub-amber)]/30">
                <span className="text-[0.75rem] text-[var(--hub-text)]">
                  Reconnect your Google Drive access to upload big files straight to your own Drive.
                </span>
                <RippleButton
                  onClick={() => void onSignIn()}
                  className="px-3 py-1 rounded-full bg-[var(--hub-amber)] text-white text-[0.75rem] font-semibold"
                >
                  Reconnect Drive
                </RippleButton>
              </div>
            )}

            {uploading && (
              <div className="w-full h-2 rounded-full bg-white/40 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--hub-accent)] transition-all duration-200"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            )}

            {fileName && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--hub-green-soft)] text-[var(--hub-green)] text-[0.7813rem] font-semibold">
                <span className="truncate">
                  Attached: {fileName} ({sizeLabel}){driveFileId ? ' · Google Drive' : ''}
                </span>
                <button
                  type="button"
                  onClick={clearAttachment}
                  aria-label="Remove attached file"
                  className="cursor-pointer p-0.5 hover:opacity-75 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {(entityType === 'resource' || entityType === 'link' || entityType === 'notice' || entityType === 'page') && (
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
              {entityType === 'link' ? 'Website URL *' : 'Google Drive / OneDrive / External Link (optional)'}
            </span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
        )}

        <label className="block">
          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
            {entityType === 'page'
              ? 'Full Page Content *'
              : entityType === 'notice'
                ? 'Notice Message *'
                : entityType === 'tip'
                  ? 'Tip / Guide Content *'
                  : 'Short Description *'}
          </span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              entityType === 'page'
                ? 'Write everything you want shown on the new page...'
                : directNoticeActive
                  ? 'Write your announcement — it posts live right away...'
                  : 'Share clear details so the Admin can review and approve quickly...'
            }
            className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
          />
        </label>

        <UploadErrorAlert
          message={error}
          showSignIn={!isSignedIn && /log in|sign in|450 KB|Drive/i.test(error)}
          onSignIn={onSignIn}
        />
      </div>
    </ModalSheet>
  );
}
