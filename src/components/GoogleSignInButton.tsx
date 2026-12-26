interface GoogleSignInButtonProps {
  label?: string;
  loading?: boolean;
  compact?: boolean;
  onClick: () => void;
  className?: string;
}

/**
 * Official-style "Sign in with Google" button following Google branding specs
 * (white surface, subtle border, official 4-color Google "G" mark).
 */
export function GoogleSignInButton({
  label = 'Sign in with Google',
  loading = false,
  compact = false,
  onClick,
  className = '',
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      disabled={loading}
      onClick={onClick}
      className={`cursor-pointer inline-flex items-center justify-center rounded-full bg-white text-[#1f1f1f] border border-[#dadce0] hover:bg-[#f8f9fa] active:bg-[#f1f3f4] transition-colors shadow-[0_1px_2px_rgba(60,64,67,0.16)] disabled:opacity-60 font-medium whitespace-nowrap ${
        compact ? 'gap-2 h-[32px] px-3 text-[0.75rem]' : 'gap-3 h-[42px] px-4 text-[0.875rem]'
      } ${className}`}
      style={{ fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif' }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          fill="#4285F4"
          d="M17.64 9.2045c0-.6381-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2581h2.9087c1.7018-1.5668 2.6836-3.874 2.6836-6.615z"
        />
        <path
          fill="#34A853"
          d="M9 18c2.43 0 4.4673-.806 5.9564-2.1805l-2.9087-2.2581c-.8059.54-1.8368.859-3.0477.859-2.344 0-4.3282-1.5831-5.036-3.7104H.9574v2.3318C2.4382 15.9832 5.4818 18 9 18z"
        />
        <path
          fill="#FBBC05"
          d="M3.964 10.71c-.18-.54-.2822-1.1168-.2822-1.71s.1023-1.17.2823-1.71V4.9582H.9573C.3477 6.1732 0 7.5477 0 9s.3477 2.8268.9573 4.0418L3.964 10.71z"
        />
        <path
          fill="#EA4335"
          d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.426 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.964 7.29C4.6718 5.1627 6.656 3.5795 9 3.5795z"
        />
      </svg>
      <span>{loading ? 'Connecting...' : label}</span>
    </button>
  );
}
