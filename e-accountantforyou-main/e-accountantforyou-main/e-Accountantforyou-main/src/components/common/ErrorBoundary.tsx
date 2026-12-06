import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, Check, Copy, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });

    // Stale build after a redeploy: the lazy chunk's hashed file no longer exists. Reload once.
    const msg = error?.message || '';
    if (/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(msg)) {
      try {
        if (sessionStorage.getItem('e_accountant_chunk_reload') !== '1') {
          sessionStorage.setItem('e_accountant_chunk_reload', '1');
          window.location.reload();
        }
      } catch {
        /* ignore */
      }
    }
  }

  private handleReset = () => {
    window.location.reload();
  };

  private handleCopyDetails = async () => {
    const details = [
      `Error: ${this.state.error?.message || 'Unknown error'}`,
      this.state.error?.stack ? `\nStack:\n${this.state.error.stack}` : '',
      this.state.errorInfo?.componentStack
        ? `\nComponent Stack:${this.state.errorInfo.componentStack}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(details);
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      this.setState({ copied: false });
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--neo-bg,#f4f6fa)] text-[var(--neo-text-primary,#1b2235)]">
          <div className="max-w-md w-full p-8 rounded-3xl neo-card bg-[var(--neo-surface,#f7f8fc)] text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold font-display">Something went wrong</h2>
            <p className="text-xs text-[var(--neo-text-secondary,#68738f)] leading-relaxed">
              An unexpected error interrupted this screen. Your saved ledger data is safe.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="neo-btn-primary inline-flex items-center space-x-2 px-5 py-2.5 text-xs font-bold"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reload Workspace</span>
              </button>
              <button
                type="button"
                onClick={this.handleCopyDetails}
                className="neo-btn inline-flex items-center space-x-2 px-4 py-2.5 text-xs font-semibold"
              >
                {this.state.copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy error details</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
