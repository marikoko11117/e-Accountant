import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
  }

  private handleReset = () => {
    localStorage.removeItem('e_accountant_appearance_v3');
    localStorage.removeItem('e_accountant_appearance_v2');
    localStorage.removeItem('e_accountant_theme');
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#f4f6fa] text-[#1b2235]">
          <div className="max-w-md w-full p-8 rounded-3xl bg-[#f7f8fc] shadow-[8px_8px_18px_rgba(174,184,204,0.42),-8px_-8px_18px_#ffffff] border border-white/90 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold font-display">
              Workspace Recovery
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              A temporary interface state occurred. Click below to recover the clean neomorphic workspace.
            </p>
            <button
              onClick={this.handleReset}
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-[#f7931e] text-[#170933] text-xs font-bold shadow-md hover:opacity-95 active:scale-95 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
