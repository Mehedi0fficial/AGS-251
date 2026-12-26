import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error && parsed.operationType) {
        readable = `Database ${parsed.operationType} failed${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--hub-bg)] text-[var(--hub-text)]">
        <div className="hub-card max-w-md w-full rounded-[26px] p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--hub-red-soft)] text-[var(--hub-red)] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-[1.25rem] font-bold">Something went wrong</h1>
            <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-1 break-words">
              {this.state.message}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.875rem] font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reload App</span>
          </button>
        </div>
      </div>
    );
  }
}
