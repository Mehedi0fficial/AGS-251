import { useEffect, useState } from 'react';

interface DiuCrestProps {
  logoUrl?: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Isometric geometric stacked-book / leaf brand mark or admin-uploaded custom logo.
 * Adapts automatically between Light and Dark mode.
 */
export function DiuCrest({
  logoUrl,
  size = 56,
  className = '',
  alt = 'Course Hub logo',
}: DiuCrestProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (logoUrl && logoUrl.trim() && !failed) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className={`object-contain rounded-xl ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 116 142"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={alt}
      className={className}
    >
      {/* Emerald green front isometric cover with angled white cutout slot */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M52 8L104 38.5C106.5 40 108 42.6 108 45.5V99.5C108 101.8 105.5 103.2 103.6 102L52.8 71.8C50.4 70.4 49 67.8 49 65V9.8C49 7.6 51.2 6.8 52 8ZM60.5 36.2L93 55.2V66L60.5 47V36.2Z"
        className="fill-[#079447] dark:fill-[#22c55e]"
      />

      {/* Middle navy curved page spine */}
      <path
        d="M41.5 16L34 20.6C31.2 22.3 29.5 25.3 29.5 28.6V73.2C29.5 79.8 32.9 85.9 38.5 89.3L98 124.8C99.5 125.7 101.5 124.6 101.5 122.8V117.2C101.5 115.2 100.4 113.3 98.7 112.3L46.8 81.2C43.5 79.2 41.5 75.7 41.5 71.9V17.4C41.5 16.4 42.3 15.5 41.5 16Z"
        className="fill-[#063055] dark:fill-[#dcebfb]"
      />

      {/* Outer navy curved cover ribbon */}
      <path
        d="M21 29.5L13 34.6C9.9 36.5 8 39.9 8 43.5V87.4C8 94.1 11.4 100.3 17.1 103.7L70.8 135.4C72.6 136.5 75 135.2 75 133V126.4C75 124.2 73.8 122.2 72 121.1L25.5 93.4C22 91.3 19.9 87.6 19.9 83.6V31.3C19.9 29.9 22 28.8 21 29.5Z"
        className="fill-[#063055] dark:fill-[#dcebfb]"
      />

      {/* Clean white diagonal groove inside outer navy bar */}
      <path
        d="M17.5 96L64 123.6"
        className="stroke-white dark:stroke-[#101824]"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Inner white crease separating middle & outer spine layers */}
      <path
        d="M36 90.8L91.5 123.8"
        className="stroke-white dark:stroke-[#101824]"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface BrandLockupProps {
  logoUrl?: string;
  brandLine1?: string;
  brandLine2?: string;
  brandSubtitle?: string;
  variant?: 'full' | 'sidebar' | 'mobile';
  className?: string;
}

/**
 * Full horizontal heading lockup reflecting Admin-configured Website Name & Logo.
 * Uses real responsive box sizing (no CSS transform scale) so flex layouts never clip.
 */
export function BrandLockup({
  logoUrl,
  brandLine1 = 'Agricultural',
  brandLine2 = 'Science 251',
  brandSubtitle = 'Academic Materials',
  variant = 'full',
  className = '',
}: BrandLockupProps) {
  const displayFont = '"Chakra Petch", "Barlow Condensed", "Tw Cen MT", "Arial Narrow", sans-serif';
  const scriptFont = '"Lora", Georgia, "Times New Roman", serif';

  const line1 = brandLine1.trim() || 'Agricultural';
  const line2 = brandLine2.trim();
  const sub = brandSubtitle.trim();

  // Highlight a trailing numeric/batch code token in emerald green (e.g. "Science 251")
  const trailingNumberMatch = line2.match(/^(.*\s+)(\d+[A-Za-z]?)$/);

  const iconSize = variant === 'mobile' ? 28 : variant === 'sidebar' ? 38 : 66;
  const gapClass = variant === 'mobile' ? 'gap-1.5' : variant === 'sidebar' ? 'gap-2.5' : 'gap-3.5';
  const headingClass =
    variant === 'mobile'
      ? 'text-[0.76rem] leading-[0.98]'
      : variant === 'sidebar'
        ? 'text-[0.96rem] leading-[0.98]'
        : 'text-[1.45rem] sm:text-[1.72rem] leading-[0.95]';
  const subtitleClass =
    variant === 'mobile'
      ? 'text-[0.55rem] leading-tight mt-0.5'
      : variant === 'sidebar'
        ? 'text-[0.68rem] mt-0.5'
        : 'text-[0.95rem] sm:text-[1.06rem] mt-0.5';

  return (
    <div className={`inline-flex items-center ${gapClass} min-w-0 ${className}`}>
      <DiuCrest
        logoUrl={logoUrl}
        size={iconSize}
        alt={`${line1}${line2 ? ` ${line2}` : ''} logo`}
        className="shrink-0"
      />
      <div className="flex flex-col items-start leading-none min-w-0 text-left max-w-[160px] sm:max-w-[200px]">
        <span
          style={{ fontFamily: displayFont }}
          className={`font-bold uppercase tracking-[0.02em] text-[#063055] dark:text-[#e6f0fa] truncate max-w-full ${headingClass}`}
        >
          {line1}
        </span>
        {line2 && (
          <span
            style={{ fontFamily: displayFont }}
            className={`font-bold uppercase tracking-[0.02em] truncate max-w-full flex items-baseline gap-1 ${headingClass}`}
          >
            {trailingNumberMatch ? (
              <>
                <span className="text-[#063055] dark:text-[#e6f0fa] truncate">
                  {trailingNumberMatch[1].trim()}
                </span>
                <span className="text-[#079447] dark:text-[#22c55e] font-bold shrink-0">
                  {trailingNumberMatch[2]}
                </span>
              </>
            ) : (
              <span className="text-[#063055] dark:text-[#e6f0fa] truncate">{line2}</span>
            )}
          </span>
        )}
        {sub && (
          <span
            style={{ fontFamily: scriptFont }}
            className={`italic text-[#88919a] dark:text-[#b4c1ce] truncate max-w-full ${subtitleClass}`}
          >
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}
