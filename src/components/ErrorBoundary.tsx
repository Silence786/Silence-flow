import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected studio error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#07070A] text-[#EDEDF5]">
          <div className="max-w-md w-full rounded-3xl liquid-glass-strong p-6 space-y-4">
            <h2 className="text-lg font-semibold">Studio Recovery</h2>
            <p className="text-sm text-[#9498AD] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-2xl bg-[#7C5CFF] text-white text-sm font-medium cursor-pointer"
            >
              Reload SilenceFlow
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
