import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { RippleButton } from './Ripple';

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
  footer,
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="hub-backdrop-anim fixed inset-0 bg-slate-950/32 dark:bg-black/55 backdrop-blur-[6px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[90vh] md:max-h-[86vh] flex flex-col glass-popover rounded-t-[30px] md:rounded-[28px] hub-sheet-anim md:hub-modal-anim overflow-hidden`}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-11 h-1.5 rounded-full bg-slate-900/18 dark:bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 md:px-6 pt-3 md:pt-5 pb-3.5 border-b border-[var(--hub-border-subtle)] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[1.1875rem] font-bold tracking-[-0.015em] text-[var(--hub-text)] leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <RippleButton
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover-tint)] shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </RippleButton>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 md:px-6 py-4 md:py-5 flex-1">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-5 md:px-6 py-3.5 border-t border-[var(--hub-border-subtle)] bg-[var(--hub-surface-soft)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
