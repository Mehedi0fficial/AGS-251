import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { triggerRipple } from './Ripple';

export interface UnderlineTabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface UnderlineTabsProps<T extends string> {
  options: UnderlineTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
}

export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter tabs',
}: UnderlineTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, visible: false });

  const recalc = () => {
    const host = containerRef.current;
    const active = btnRefs.current[value];
    if (!host || !active) {
      setIndicator((prev) => ({ ...prev, visible: false }));
      return;
    }
    const hostRect = host.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    setIndicator({
      left: activeRect.left - hostRect.left + host.scrollLeft,
      width: activeRect.width,
      visible: true,
    });
  };

  useLayoutEffect(() => {
    recalc();
    const active = btnRefs.current[value];
    if (active) {
      active.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
    const raf = window.requestAnimationFrame(recalc);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, options.length]);

  useEffect(() => {
    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="w-full max-w-full overflow-x-auto no-scrollbar touch-pan-x snap-x pb-1">
      <div
        ref={containerRef}
        role="tablist"
        aria-label={ariaLabel}
        className="relative inline-flex items-center gap-1 p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)] min-w-max flex-nowrap"
      >
        {/* Smooth spring gliding Liquid Glass capsule */}
        <span
          aria-hidden="true"
          className="hub-glide glass-active-pill absolute top-1 bottom-1 left-0 rounded-full pointer-events-none"
          style={{
            transform: `translateX(${indicator.left}px)`,
            width: `${indicator.width}px`,
            opacity: indicator.visible ? 1 : 0,
          }}
        />

        {options.map((opt) => {
          const isActive = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              ref={(el) => {
                btnRefs.current[opt.id] = el;
              }}
              onClick={(e) => {
                triggerRipple(e);
                onChange(opt.id);
              }}
              className={`m3-ripple-host cursor-pointer relative z-10 px-3.5 py-1.5 text-[0.8438rem] whitespace-nowrap shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 ${
                isActive
                  ? 'text-[var(--hub-accent)] font-bold'
                  : 'text-[var(--hub-text-muted)] font-medium hover:text-[var(--hub-text)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span>{opt.label}</span>
                {typeof opt.count === 'number' && (
                  <span
                    className={`tabular-nums text-[0.7188rem] ${
                      isActive ? 'text-[var(--hub-accent)]' : 'text-[var(--hub-text-muted)]/80'
                    }`}
                  >
                    {opt.count}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
