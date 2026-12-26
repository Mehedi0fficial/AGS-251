import { useState } from 'react';
import { Check, Download, ExternalLink, Inbox, Trash2, X } from 'lucide-react';
import type { ReviewItem, UserRole } from '../types';
import { formatShortDate } from '../utils/hubLogic';
import { downloadResourceItem } from './Icons';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';

interface ReviewQueueModalProps {
  open: boolean;
  onClose: () => void;
  role: UserRole;
  reviews: ReviewItem[];
  onApprove: (id: string) => void;
  onDecline: (id: string) => void;
  onDelete?: (id: string) => void;
  onSwitchToAdmin: () => void;
}

type StatusFilter = 'pending' | 'approved' | 'declined';
type TypeFilter = 'all' | 'notice' | 'resource' | 'tip' | 'link' | 'page';

export function ReviewQueueModal({
  open,
  onClose,
  role,
  reviews,
  onApprove,
  onDecline,
  onDelete,
  onSwitchToAdmin,
}: ReviewQueueModalProps) {
  const [statusTab, setStatusTab] = useState<StatusFilter>('pending');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  const pendingCount = reviews.filter((r) => r.status === 'pending').length;
  const approvedCount = reviews.filter((r) => r.status === 'approved').length;
  const declinedCount = reviews.filter((r) => r.status === 'declined').length;

  const filtered = reviews.filter((r) => {
    if (r.status !== statusTab) return false;
    if (typeFilter !== 'all' && r.entityType !== typeFilter) return false;
    return true;
  });

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Admin Approval Menu"
      subtitle={
        pendingCount > 0
          ? `${pendingCount} student submission${pendingCount === 1 ? '' : 's'} waiting for your verification`
          : 'All caught up — no pending submissions.'
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-col gap-4">
        {role !== 'admin' && (
          <div className="p-3.5 rounded-2xl bg-[var(--hub-accent-soft)] border border-[var(--hub-border)] flex flex-wrap items-center justify-between gap-2 text-[0.8438rem] text-[var(--hub-text)]">
            <span>Sign in with your Admin Google account to verify, approve, or decline submissions.</span>
            <RippleButton
              onClick={onSwitchToAdmin}
              className="px-3.5 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.7813rem] font-semibold"
            >
              Admin Sign In
            </RippleButton>
          </div>
        )}

        {/* Status Tabs & Type Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            {(
              [
                { id: 'pending', label: `Pending (${pendingCount})` },
                { id: 'approved', label: `Approved (${approvedCount})` },
                { id: 'declined', label: `Declined (${declinedCount})` },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusTab(opt.id)}
                className={`cursor-pointer px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold transition-all whitespace-nowrap ${
                  statusTab === opt.id
                    ? 'glass-active-pill text-[var(--hub-accent)]'
                    : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            aria-label="Filter by submission type"
            className="px-3 py-1.5 glass-input rounded-full text-[0.7813rem] font-semibold"
          >
            <option value="all">All Types</option>
            <option value="notice">Notices</option>
            <option value="resource">Resources / Files</option>
            <option value="tip">Tips & Guides</option>
            <option value="link">Useful Links</option>
            <option value="page">New Pages</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center">
            <Inbox className="w-9 h-9 mx-auto text-[var(--hub-text-muted)]/45 mb-2" />
            <p className="text-[0.9063rem] font-semibold text-[var(--hub-text)]">
              No {statusTab} items
            </p>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">
              Student posts, uploaded files, links, page proposals, and edit requests appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const hasAttachment = Boolean(item.payload.url || item.payload.dataContent);
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[0.7188rem] font-semibold"
                      style={
                        item.kind === 'contribution'
                          ? { backgroundColor: 'var(--hub-green-soft)', color: 'var(--hub-green)' }
                          : { backgroundColor: 'var(--hub-purple-soft)', color: 'var(--hub-purple)' }
                      }
                    >
                      {item.kind === 'contribution' ? 'Submission' : 'Edit Request'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[0.7188rem] font-semibold bg-[var(--hub-surface-strong)] text-[var(--hub-text-muted)] border border-[var(--hub-border)] capitalize">
                      {item.entityType === 'page' ? 'New Page' : item.entityType}
                    </span>
                    {item.payload.driveFileId && (
                      <span className="px-2 py-0.5 rounded-full text-[0.7188rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
                        Google Drive
                      </span>
                    )}
                    <span className="text-[0.75rem] text-[var(--hub-text-muted)] ml-auto tabular-nums">
                      {formatShortDate(item.submittedAt)}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-[0.9375rem] font-bold text-[var(--hub-text)]">{item.title}</h4>
                    <p className="mt-1 text-[0.8438rem] text-[var(--hub-text-muted)] leading-relaxed whitespace-pre-wrap">
                      {item.payload.body || item.payload.content || item.payload.description || item.summary}
                    </p>
                    <p className="mt-1.5 text-[0.75rem] text-[var(--hub-text-muted)]">
                      Submitted by{' '}
                      <strong className="text-[var(--hub-text)]">{item.submittedBy}</strong>
                      {item.studentId ? (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text)] font-semibold">
                          ID: {item.studentId}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  {hasAttachment && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          downloadResourceItem({
                            title: item.payload.fileName || item.title,
                            url: item.payload.url || '',
                            downloadUrl: item.payload.downloadUrl,
                            driveFileId: item.payload.driveFileId,
                            dataContent: item.payload.dataContent,
                            fileName: item.payload.fileName,
                            mimeType: item.payload.mimeType,
                          })
                        }
                        className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold hover:brightness-95"
                      >
                        {item.payload.url && !item.payload.dataContent && !item.payload.driveFileId ? (
                          <ExternalLink className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {item.payload.fileName || 'Preview Attachment'}
                          {item.payload.sizeLabel ? ` (${item.payload.sizeLabel})` : ''}
                        </span>
                      </button>
                    </div>
                  )}

                  {role === 'admin' && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {onDelete && statusTab !== 'pending' && (
                        <RippleButton
                          onClick={() => onDelete(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-surface-strong)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.7813rem] font-semibold hover:text-[var(--hub-red)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </RippleButton>
                      )}
                      {item.status === 'pending' && (
                        <>
                          <RippleButton
                            onClick={() => onDecline(item.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.7813rem] font-semibold hover:brightness-95"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </RippleButton>
                          <RippleButton
                            onClick={() => onApprove(item.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#16a34a] text-white text-[0.7813rem] font-semibold hover:bg-[#13853c]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve & Publish</span>
                          </RippleButton>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
