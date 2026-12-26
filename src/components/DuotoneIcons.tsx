/**
 * Clean flat-duotone rounded icon set matching the colorful hub visual identity.
 * Crisp at any UI scale in Light and AMOLED Dark modes.
 */
export function DuotoneCalendarIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="6" width="24" height="24" rx="6" fill="#E8F0FE" />
      <path d="M4 12a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v2H4v-2Z" fill="#007AFF" />
      <rect x="9" y="3" width="3.5" height="6" rx="1.75" fill="#60A5FA" />
      <rect x="19.5" y="3" width="3.5" height="6" rx="1.75" fill="#60A5FA" />
      <text x="16" y="25.2" textAnchor="middle" fill="#0B2559" fontSize="11" fontWeight="800" fontFamily="system-ui, sans-serif">
        31
      </text>
      <circle cx="27" cy="26" r="6.5" fill="#007AFF" stroke="#FFFFFF" strokeWidth="1.5" />
      <path d="M27 22.8v3.5l2.3 1.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneFolderIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M4 9.5A3.5 3.5 0 0 1 7.5 6h6.2a3 3 0 0 1 2.2 1l2 2.2H28.5A3.5 3.5 0 0 1 32 12.7v14.8a3.5 3.5 0 0 1-3.5 3.5h-21A3.5 3.5 0 0 1 4 27.5v-18Z" fill="#007AFF" />
      <path d="M5.5 14.5A2.5 2.5 0 0 1 8 12h20.5a2.5 2.5 0 0 1 2.4 3.1l-2.3 13A3 3 0 0 1 25.6 31H8a3 3 0 0 1-3-3l.5-13.5Z" fill="#38A3FF" />
    </svg>
  );
}

export function DuotoneUsersIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="12" r="4.5" fill="#007AFF" />
      <path d="M17.5 27.5c0-4 2.9-7 6.5-7s6.5 3 6.5 7v1a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-1Z" fill="#007AFF" />
      <circle cx="13.5" cy="11" r="5.5" fill="#7C3AED" />
      <path d="M4.5 28.5c0-4.9 4-8.5 9-8.5s9 3.6 9 8.5v.8a2.2 2.2 0 0 1-2.2 2.2H6.7a2.2 2.2 0 0 1-2.2-2.2v-.8Z" fill="#7C3AED" />
    </svg>
  );
}

export function DuotoneNotesIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="6" width="24" height="24" rx="6" fill="#EEF2FF" />
      <rect x="9" y="12" width="12" height="2.8" rx="1.4" fill="#60A5FA" />
      <rect x="9" y="17.5" width="9" height="2.8" rx="1.4" fill="#60A5FA" />
      <rect x="9" y="23" width="6" height="2.8" rx="1.4" fill="#93C5FD" />
      <path d="m20.5 23.5 8.5-8.5 3 3-8.5 8.5-4 1 1-4Z" fill="#7C3AED" />
      <path d="m27.2 13.8 1.6-1.6a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3l-1.6 1.6-3-3Z" fill="#A78BFA" />
    </svg>
  );
}

export function DuotoneQuestionIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="6" width="24" height="24" rx="6" fill="#EEF2FF" />
      <path d="m9 13 2 2 4-4" stroke="#007AFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="17" y="12" width="7" height="2.6" rx="1.3" fill="#60A5FA" />
      <path d="m9 20.5 2 2 4-4" stroke="#007AFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="17" y="19.5" width="5" height="2.6" rx="1.3" fill="#60A5FA" />
      <circle cx="26.5" cy="25.5" r="7" fill="#7C3AED" />
      <text x="26.5" y="29.4" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="system-ui, sans-serif">
        ?
      </text>
    </svg>
  );
}

export function DuotonePlayIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M9 8.5c0-3.2 3.5-5.2 6.3-3.6l13 7.5a4.2 4.2 0 0 1 0 7.2l-13 7.5C12.5 28.7 9 26.7 9 23.5v-15Z" fill="#8B5CF6" transform="translate(-3 2)" />
      <path d="M12 8.5c0-3.2 3.5-5.2 6.3-3.6l12.5 7.2a4.2 4.2 0 0 1 0 7.2l-12.5 7.2c-2.8 1.6-6.3-.4-6.3-3.6V8.5Z" fill="#007AFF" transform="translate(-1 2)" />
      <path d="M16.5 14.3v7.4l6.2-3.7-6.2-3.7Z" fill="#FFFFFF" />
    </svg>
  );
}

export function DuotoneBulbIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M18 3v3M7.4 7.4l2.1 2.1M28.6 7.4l-2.1 2.1M3 18h3M30 18h3" stroke="#FBBF24" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M18 8a8.5 8.5 0 0 0-5.4 15.1c.9.8 1.5 2 1.6 3.2h7.6c.1-1.2.7-2.4 1.6-3.2A8.5 8.5 0 0 0 18 8Z" fill="#FBBF24" />
      <path d="M15.8 19.5 18 22l2.2-2.5M18 22v4" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="14" y="26.5" width="8" height="3.2" rx="1.6" fill="#0B2559" />
      <rect x="15.5" y="30" width="5" height="2.4" rx="1.2" fill="#0B2559" />
    </svg>
  );
}

export function DuotoneCubeIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M18 4 30.5 11.2v13.6L18 32 5.5 24.8V11.2L18 4Z" fill="#007AFF" />
      <path d="M18 4 30.5 11.2 18 18.4 5.5 11.2 18 4Z" fill="#38A3FF" />
      <path d="M18 18.4 30.5 11.2v13.6L18 32V18.4Z" fill="#7DD3FC" />
      <path d="M18 18.4V32M18 18.4 5.5 11.2M18 18.4l12.5-7.2" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.8" />
    </svg>
  );
}

export function DuotonePhotosIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="6" width="21" height="17" rx="4" transform="rotate(-8 3 6)" fill="#007AFF" />
      <rect x="8" y="10" width="22" height="18" rx="4" fill="#EEF2FF" />
      <circle cx="14.5" cy="16" r="2.5" fill="#FBBF24" />
      <path d="m10 25 5.2-6 4 4.2 3.2-3.4L28 25a2 2 0 0 1-1.5 1H11.5A2 2 0 0 1 10 25Z" fill="#007AFF" />
      <circle cx="29" cy="27" r="4" fill="#7C3AED" />
    </svg>
  );
}

export function DuotoneBoltIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M21 3 8 20h9.5L15 33l13-17h-9.5L21 3Z" fill="#10B981" stroke="#10B981" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneShareIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="m11.5 18 13-7.5M11.5 18l13 7.5" stroke="#10B981" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="10" cy="18" r="4.8" fill="#10B981" />
      <circle cx="26" cy="9.5" r="4.8" fill="#10B981" />
      <circle cx="26" cy="26.5" r="4.8" fill="#10B981" />
    </svg>
  );
}

export function DuotoneToolboxIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M13 10V7.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2V10" stroke="#F97316" strokeWidth="3" strokeLinecap="round" />
      <rect x="4" y="10" width="28" height="20" rx="5" fill="#F97316" />
      <path d="M21.8 16.2a4.3 4.3 0 0 0-5.4 5.4l-4 4a1.6 1.6 0 0 0 2.3 2.3l4-4a4.3 4.3 0 0 0 5.4-5.4l-2.4 2.4-2.3-2.3 2.4-2.4Z" fill="#FFFFFF" />
    </svg>
  );
}

export function DuotoneLinkIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M14.5 21.5 21.5 14.5" stroke="#007AFF" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M19.5 11.5l2.8-2.8a5 5 0 0 1 7.1 7.1l-3.8 3.8a5 5 0 0 1-7.1 0" stroke="#007AFF" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M16.5 24.5l-2.8 2.8a5 5 0 0 1-7.1-7.1l3.8-3.8a5 5 0 0 1 7.1 0" stroke="#007AFF" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneLayersIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="m18 20.5 12-5.5-12-5.5L6 15l12 5.5Z" fill="#4338CA" transform="translate(0 9)" />
      <path d="m18 17.5 12-5.5L18 6.5 6 12l12 5.5Z" fill="#6D28D9" transform="translate(0 6)" />
      <path d="m18 14.5 12-5.5L18 3.5 6 9l12 5.5Z" fill="#8B5CF6" transform="translate(0 3)" />
    </svg>
  );
}

export function DuotoneChatIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M7 9a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H17l-6.5 5.5V24H11a4 4 0 0 1-4-4V9Z" fill="#007AFF" />
      <circle cx="13.5" cy="14.5" r="2" fill="#FFFFFF" />
      <circle cx="19" cy="14.5" r="2" fill="#FFFFFF" />
      <circle cx="24.5" cy="14.5" r="2" fill="#FFFFFF" />
    </svg>
  );
}

export function DuotoneTrashIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="11" width="20" height="20" rx="4" fill="#FEE2E2" />
      <path d="M6 9.5h24" stroke="#EF4444" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 6.5h8" stroke="#EF4444" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 16v9M18 16v9M22 16v9" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function DuotoneDriveIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M13 6h10l9 15.5-5 8.5H9l-5-8.5L13 6Z" fill="#E0F2FE" />
      <path d="M13 6h10l9 15.5H22L13 6Z" fill="#007AFF" />
      <path d="M4 21.5 13 6l5 8.5-9 15.5-5-8.5Z" fill="#10B981" />
      <path d="M9 30l5-8.5h18L27 30H9Z" fill="#FBBF24" />
    </svg>
  );
}

export function DuotoneShieldIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M18 4 6 9v8.5c0 7.1 5.1 13.6 12 15.5 6.9-1.9 12-8.4 12-15.5V9L18 4Z" fill="#7C3AED" />
      <path d="m13 18.2 3.4 3.4L23.5 14" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DuotoneBellAlertIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path d="M18 6a8.5 8.5 0 0 0-8.5 8.5v5.5L6.5 24v2h23v-2l-3-4v-5.5A8.5 8.5 0 0 0 18 6Z" fill="#10B981" />
      <circle cx="18" cy="28.5" r="3" fill="#047857" />
      <circle cx="26.5" cy="9.5" r="4.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
    </svg>
  );
}
