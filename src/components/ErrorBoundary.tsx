import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || String(error) };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[var(--color-background)] p-4 text-[var(--color-foreground)]">
          <div className="max-w-sm rounded-2xl border border-red-300 bg-[var(--color-surface)] p-5 text-center shadow-lg">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-600 mb-2" />
            <h2 className="font-heading text-sm font-bold">Đã xảy ra lỗi hiển thị</h2>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <RotateCw className="h-3.5 w-3.5" /> Tải lại
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
