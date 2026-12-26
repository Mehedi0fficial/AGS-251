import { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { RippleButton } from './Ripple';

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: 'danger' | 'primary';
  secondaryLabel?: string;
  onConfirm: () => void | Promise<void>;
  onSecondary?: () => void | Promise<void>;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  busy?: boolean;
  onClose: () => void;
}

/**
 * Custom glass confirmation dialog used instead of window.confirm,
 * especially before destructive Google Drive file deletions.
 */
export function ConfirmDialog({ dialog, busy = false, onClose }: ConfirmDialogProps) {
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  const isDanger = (dialog.confirmTone || 'danger') === 'danger';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 glass-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-md glass-modal rounded-[26px] p-5 md:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isDanger ? 'var(--hub-red-soft)' : 'var(--hub-accent-soft)',
                color: isDanger ? 'var(--hub-red)' : 'var(--hub-accent)',
              }}
            >
              {isDanger ? <AlertTriangle className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
            </span>
            <div>
              <h2
                id="confirm-dialog-title"
                className="text-[1.0625rem] font-bold text-[var(--hub-text)]"
              >
                {dialog.title}
              </h2>
              <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-1 leading-relaxed">
                {dialog.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <RippleButton
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:bg-[var(--hub-hover-tint)] disabled:opacity-50"
          >
            Cancel
          </RippleButton>
          {dialog.secondaryLabel && dialog.onSecondary && (
            <RippleButton
              disabled={busy}
              onClick={async () => {
                await dialog.onSecondary?.();
                onClose();
              }}
              className="px-4 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold hover:brightness-95 disabled:opacity-50"
            >
              {dialog.secondaryLabel}
            </RippleButton>
          )}
          <RippleButton
            disabled={busy}
            onClick={async () => {
              await dialog.onConfirm();
              onClose();
            }}
            className={`px-4 py-2 rounded-full text-white text-[0.8125rem] font-semibold disabled:opacity-50 ${
              isDanger
                ? 'bg-[#dc4242] hover:bg-[#c53636]'
                : 'bg-[var(--hub-accent)] hover:bg-[var(--hub-accent-hover)]'
            }`}
          >
            {busy ? 'Working...' : dialog.confirmLabel}
          </RippleButton>
        </div>
      </div>
    </div>
  );
}
