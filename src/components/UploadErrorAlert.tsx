import { GoogleSignInButton } from './GoogleSignInButton';

interface UploadErrorAlertProps {
  message: string;
  showSignIn?: boolean;
  onSignIn?: () => Promise<void> | void;
  className?: string;
}

export function UploadErrorAlert({
  message,
  showSignIn = false,
  onSignIn,
  className = '',
}: UploadErrorAlertProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`rounded-xl bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      <p className="text-[0.8125rem] font-medium text-[var(--hub-red)] flex-1 min-w-[180px]">
        {message}
      </p>
      {showSignIn && onSignIn && (
        <GoogleSignInButton
          compact
          label="Log in with Google"
          onClick={() => void onSignIn()}
          className="shrink-0"
        />
      )}
    </div>
  );
}
