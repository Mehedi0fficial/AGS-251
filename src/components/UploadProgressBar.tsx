import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Upload,
  X,
} from 'lucide-react';

export type UploadTaskStatus = 'queued' | 'uploading' | 'done' | 'error';

export interface UploadTask {
  id: string;
  batchId?: string;
  fileName: string;
  sectionLabel: string;
  sizeBytes: number;
  loadedBytes: number;
  progressPct: number;
  status: UploadTaskStatus;
  error?: string;
  startedAtMs: number;
  speedBps?: number;
  etaSeconds?: number;
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(safe < 100 * 1024 ? 1 : 0)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatEta(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 2) return 'a moment left';
  if (seconds < 60) return `~${Math.ceil(seconds)}s left`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  if (mins < 60) {
    return secs > 0 && mins < 10 ? `~${mins}m ${secs}s left` : `~${mins}m left`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `~${hrs}h ${remMins}m left` : `~${hrs}h left`;
}

interface UploadProgressBarProps {
  tasks: UploadTask[];
  isFullscreenChat?: boolean;
  onDismissFinished: () => void;
}

export function UploadProgressBar({
  tasks,
  isFullscreenChat = false,
  onDismissFinished,
}: UploadProgressBarProps) {
  const [expanded, setExpanded] = useState(false);

  const summary = useMemo(() => {
    const total = tasks.length;
    let doneCount = 0;
    let errorCount = 0;
    let activeCount = 0;
    let queuedCount = 0;
    let totalBytes = 0;
    let loadedBytes = 0;
    let activeSpeedBps = 0;
    let sectionSet = new Set<string>();

    for (const t of tasks) {
      const size = Math.max(1, t.sizeBytes || 0);
      totalBytes += size;
      sectionSet.add(t.sectionLabel);
      if (t.status === 'done') {
        doneCount += 1;
        loadedBytes += size;
      } else if (t.status === 'error') {
        errorCount += 1;
      } else if (t.status === 'uploading') {
        activeCount += 1;
        loadedBytes += Math.min(size, Math.max(0, t.loadedBytes));
        if (t.speedBps && t.speedBps > 0) activeSpeedBps += t.speedBps;
      } else {
        queuedCount += 1;
      }
    }

    const pendingCount = activeCount + queuedCount;
    const isBusy = pendingCount > 0;
    const completedBytes = tasks.reduce(
      (sum, t) => sum + (t.status === 'error' ? Math.max(1, t.sizeBytes || 0) : 0),
      0
    );
    const effectiveTotal = Math.max(1, totalBytes - completedBytes);
    const overallPct = isBusy
      ? Math.min(99, Math.round((loadedBytes / effectiveTotal) * 100))
      : errorCount === total
        ? 0
        : 100;

    const remainingBytes = Math.max(0, totalBytes - loadedBytes - completedBytes);
    const etaSeconds =
      isBusy && activeSpeedBps > 0 && remainingBytes > 0
        ? remainingBytes / activeSpeedBps
        : undefined;

    const singleSection = sectionSet.size === 1 ? Array.from(sectionSet)[0] : 'Multiple sections';
    const currentIndex = Math.min(total, doneCount + errorCount + (activeCount > 0 ? 1 : 0));
    const singleTask = total === 1 ? tasks[0] : null;

    return {
      total,
      doneCount,
      errorCount,
      activeCount,
      queuedCount,
      pendingCount,
      isBusy,
      overallPct,
      remainingBytes,
      etaSeconds,
      singleSection,
      currentIndex,
      singleTask,
    };
  }, [tasks]);

  if (tasks.length === 0) return null;

  const {
    total,
    doneCount,
    errorCount,
    pendingCount,
    isBusy,
    overallPct,
    remainingBytes,
    etaSeconds,
    singleSection,
    currentIndex,
    singleTask,
  } = summary;

  const etaLabel = formatEta(etaSeconds);

  const headline = isBusy
    ? singleTask
      ? `Uploading ${singleTask.fileName}`
      : `Uploading ${currentIndex} of ${total} files`
    : errorCount === 0
      ? `Uploaded ${doneCount} ${doneCount === 1 ? 'file' : 'files'}`
      : doneCount > 0
        ? `${doneCount} uploaded · ${errorCount} failed`
        : `${errorCount} ${errorCount === 1 ? 'upload' : 'uploads'} failed`;

  const sublineParts: string[] = [];
  if (isBusy) {
    sublineParts.push(singleSection);
    if (total > 1) {
      sublineParts.push(`${pendingCount} left`);
    }
    if (remainingBytes > 0) {
      sublineParts.push(`${formatBytesCompact(remainingBytes)} left`);
    }
    if (etaLabel) {
      sublineParts.push(etaLabel);
    }
  } else if (errorCount > 0) {
    sublineParts.push('Tap to review failed uploads');
  } else {
    sublineParts.push(`${singleSection} · Complete`);
  }

  const barColor = isBusy
    ? 'bg-[var(--hub-accent)]'
    : errorCount > 0
      ? 'bg-[var(--hub-red)]'
      : 'bg-[var(--hub-green)]';

  return (
    <aside
      aria-label="Background uploads"
      aria-live="polite"
      className={`glass-popover fixed right-3 sm:right-5 z-50 w-[min(360px,calc(100vw-24px))] rounded-[16px] border border-[var(--hub-border)] shadow-xl overflow-hidden transition-all ${
        isFullscreenChat ? 'bottom-[74px]' : 'bottom-[78px] min-[821px]:bottom-5'
      }`}
    >
      <div className="px-3.5 py-2.5 space-y-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-[10px] shrink-0 inline-flex items-center justify-center ${
              isBusy
                ? 'bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]'
                : errorCount > 0
                  ? 'bg-[var(--hub-red-soft)] text-[var(--hub-red)]'
                  : 'bg-[var(--hub-green-soft)] text-[var(--hub-green)]'
            }`}
          >
            {isBusy ? (
              <Upload className="w-4 h-4" />
            ) : errorCount > 0 ? (
              <AlertCircle className="w-4 h-4" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="cursor-pointer min-w-0 flex-1 text-left"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-bold text-[var(--hub-text)] truncate">
                {headline}
              </span>
              <span className="text-[0.7813rem] font-extrabold tabular-nums text-[var(--hub-text)] shrink-0">
                {overallPct}%
              </span>
            </div>
            <p className="text-[0.6875rem] font-medium text-[var(--hub-text-muted)] truncate tabular-nums mt-0.5">
              {sublineParts.join(' · ')}
            </p>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {total > 1 || errorCount > 0 || isBusy ? (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Collapse upload list' : 'Expand upload list'}
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)]"
              >
                {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            ) : null}
            {!isBusy && (
              <button
                type="button"
                onClick={onDismissFinished}
                aria-label="Dismiss upload summary"
                className="cursor-pointer w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-[var(--hub-text-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-surface-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Progress track */}
        <div className="h-1.5 w-full rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ease-out ${barColor}`}
            style={{ width: `${Math.max(isBusy ? 2 : 0, Math.min(100, overallPct))}%` }}
          />
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[var(--hub-border-subtle)] bg-[var(--hub-surface-soft)]/50 px-3 py-2 space-y-1.5 max-h-56 overflow-y-auto">
          {isBusy && (
            <p className="text-[0.6875rem] text-[var(--hub-text-muted)] pb-1">
              Uploads keep running in the background even if you switch pages.
            </p>
          )}
          {tasks.map((task) => {
            const leftBytes = Math.max(0, task.sizeBytes - task.loadedBytes);
            const taskEta = task.status === 'uploading' ? formatEta(task.etaSeconds) : '';
            return (
              <div
                key={task.id}
                className="flex items-center gap-2 rounded-[10px] px-2 py-1.5 bg-[var(--hub-surface-strong)] border border-[var(--hub-border-subtle)]"
              >
                <span className="shrink-0">
                  {task.status === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hub-green)]" />
                  ) : task.status === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-[var(--hub-red)]" />
                  ) : task.status === 'uploading' ? (
                    <Loader2 className="w-3.5 h-3.5 text-[var(--hub-accent)] animate-spin" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[var(--hub-text-muted)]" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.75rem] font-semibold text-[var(--hub-text)] truncate">
                      {task.fileName}
                    </span>
                    <span className="text-[0.6875rem] font-bold tabular-nums text-[var(--hub-text-muted)] shrink-0">
                      {task.status === 'done'
                        ? 'Done'
                        : task.status === 'error'
                          ? 'Failed'
                          : task.status === 'queued'
                            ? 'Queued'
                            : `${task.progressPct}%`}
                    </span>
                  </div>
                  <div className="text-[0.6563rem] text-[var(--hub-text-muted)] truncate tabular-nums">
                    {task.status === 'error' && task.error
                      ? task.error
                      : task.status === 'uploading'
                        ? [
                            task.sectionLabel,
                            `${formatBytesCompact(leftBytes)} left`,
                            taskEta,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : `${task.sectionLabel} · ${formatBytesCompact(task.sizeBytes)}`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
