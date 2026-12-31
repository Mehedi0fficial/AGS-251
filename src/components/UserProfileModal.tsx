import { useMemo } from 'react';
import { FileUp, FilePenLine, Megaphone, ShieldCheck, UserCheck, X } from 'lucide-react';
import type {
  ChatMessage,
  ContributorProfileTarget,
  HubItem,
  Notice,
  ResourceItem,
} from '../types';

interface UserProfileModalProps {
  target: ContributorProfileTarget | null;
  onClose: () => void;
  notices: Notice[];
  resources: ResourceItem[];
  hubItems: HubItem[];
  chatMessages: ChatMessage[];
}

export function UserProfileModal({
  target,
  onClose,
  notices,
  resources,
  hubItems,
  chatMessages,
}: UserProfileModalProps) {
  const stats = useMemo(() => {
    if (!target) {
      return { noticesPosted: 0, noticesModified: 0, filesUploaded: 0, inferredStudentId: '' };
    }

    const normUid = target.uid && target.uid !== 'guest' ? target.uid.trim() : '';
    const normName = target.name.trim().toLowerCase();
    const normEmail = target.email ? target.email.trim().toLowerCase() : '';
    const isAdminTarget = target.role === 'admin' || normName === 'admin';

    const matchesPerson = (opts: { uid?: string; name?: string; email?: string }): boolean => {
      const uid = opts.uid && opts.uid !== 'guest' ? opts.uid.trim() : '';
      const name = opts.name ? opts.name.trim().toLowerCase() : '';
      const email = opts.email ? opts.email.trim().toLowerCase() : '';

      if (normUid && uid && normUid === uid) return true;
      if (normEmail && email && normEmail === email) return true;
      if (normName && name && normName === name) return true;
      if (isAdminTarget && !uid && name === 'admin') return true;
      return false;
    };

    let noticesPosted = 0;
    let noticesModified = 0;
    let noticeFiles = 0;
    let inferredStudentId = target.studentId || '';

    for (const n of notices) {
      if (n.deleted) continue;
      const isAuthor = matchesPerson({ uid: n.authorUid, name: n.authorName });
      if (isAuthor) {
        noticesPosted += 1;
        noticeFiles += n.attachments?.length ?? 0;
        if (!inferredStudentId && n.studentId) inferredStudentId = n.studentId;
      }
      const isModifier =
        (Boolean(n.completedBy) && matchesPerson({ name: n.completedBy })) ||
        (Boolean(n.updatedAt) && n.updatedAt !== n.publishedAt && isAuthor);
      if (isModifier) {
        noticesModified += 1;
      }
    }

    let resourceFiles = 0;
    for (const r of resources) {
      if (r.deleted) continue;
      if (matchesPerson({ name: r.uploadedBy })) {
        resourceFiles += 1;
      }
    }

    let hubFiles = 0;
    for (const it of hubItems) {
      if (it.deleted) continue;
      if (matchesPerson({ uid: it.uploaderUid, name: it.uploaderName, email: it.uploaderEmail })) {
        hubFiles += 1;
        if (!inferredStudentId && it.studentId) inferredStudentId = it.studentId;
      }
    }

    let chatFiles = 0;
    for (const m of chatMessages) {
      if (!m.attachment) continue;
      if (matchesPerson({ uid: m.senderUid, name: m.senderName, email: m.senderEmail })) {
        chatFiles += 1;
      }
    }

    return {
      noticesPosted,
      noticesModified,
      filesUploaded: resourceFiles + noticeFiles + hubFiles + chatFiles,
      inferredStudentId,
    };
  }, [target, notices, resources, hubItems, chatMessages]);

  if (!target) return null;

  const initial = (target.name.trim()[0] || 'U').toUpperCase();
  const totalContributions = stats.noticesPosted + stats.noticesModified + stats.filesUploaded;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm hub-modal-anim"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contributor-profile-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md glass-popover rounded-[26px] border border-[var(--hub-border)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 pb-4 border-b border-[var(--hub-border)] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[var(--hub-accent)] text-white flex items-center justify-center text-[1.125rem] font-extrabold shrink-0 shadow-sm">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="contributor-profile-title"
                  className="text-[1.0625rem] font-bold text-[var(--hub-text)] truncate"
                >
                  {target.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-bold shrink-0 ${
                    target.role === 'admin'
                      ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                      : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {target.role === 'admin' ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : (
                    <UserCheck className="w-3 h-3" />
                  )}
                  <span>{target.role === 'admin' ? 'Admin' : 'Student'}</span>
                </span>
              </div>
              {stats.inferredStudentId && (
                <p className="text-[0.75rem] font-medium text-[var(--hub-text-muted)] mt-0.5 tabular-nums">
                  ID: {stats.inferredStudentId}
                </p>
              )}
              {target.email && (
                <p className="text-[0.75rem] text-[var(--hub-text-muted)] truncate">
                  {target.email}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close profile"
            onClick={onClose}
            className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between text-[0.75rem] font-bold uppercase tracking-wider text-[var(--hub-text-muted)]">
            <span>Contributions Summary</span>
            <span className="tabular-nums text-[var(--hub-accent)]">
              {totalContributions} total
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-[18px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-center">
              <div className="w-8 h-8 mx-auto rounded-xl bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] flex items-center justify-center mb-2">
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="text-[1.375rem] font-extrabold text-[var(--hub-text)] tabular-nums leading-tight">
                {stats.noticesPosted}
              </div>
              <div className="text-[0.6875rem] font-semibold text-[var(--hub-text-muted)] mt-0.5">
                Notices Posted
              </div>
            </div>

            <div className="rounded-[18px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-center">
              <div className="w-8 h-8 mx-auto rounded-xl bg-amber-500/14 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2">
                <FilePenLine className="w-4 h-4" />
              </div>
              <div className="text-[1.375rem] font-extrabold text-[var(--hub-text)] tabular-nums leading-tight">
                {stats.noticesModified}
              </div>
              <div className="text-[0.6875rem] font-semibold text-[var(--hub-text-muted)] mt-0.5">
                Notices Modified
              </div>
            </div>

            <div className="rounded-[18px] p-3.5 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-center">
              <div className="w-8 h-8 mx-auto rounded-xl bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                <FileUp className="w-4 h-4" />
              </div>
              <div className="text-[1.375rem] font-extrabold text-[var(--hub-text)] tabular-nums leading-tight">
                {stats.filesUploaded}
              </div>
              <div className="text-[0.6875rem] font-semibold text-[var(--hub-text-muted)] mt-0.5">
                Files Uploaded
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
