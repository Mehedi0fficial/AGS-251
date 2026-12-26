import type { MouseEvent, ReactNode } from 'react';

export function triggerRipple(event: MouseEvent<HTMLElement>) {
  if (typeof window === 'undefined') return;
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  const host = event.currentTarget;
  const rect = host.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.15;
  const x = event.clientX - rect.left - size / 2;
  const y = event.clientY - rect.top - size / 2;

  const wave = document.createElement('span');
  wave.className = 'm3-ripple-wave';
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;

  host.appendChild(wave);
  window.setTimeout(() => {
    wave.remove();
  }, 560);
}

interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function RippleButton({
  children,
  className = '',
  onClick,
  type = 'button',
  ...rest
}: RippleButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      onClick={(e) => {
        triggerRipple(e);
        onClick?.(e);
      }}
      className={`m3-ripple-host cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/50 ${className}`}
    >
      {children}
    </button>
  );
}
