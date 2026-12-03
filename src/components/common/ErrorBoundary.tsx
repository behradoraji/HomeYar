import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error?.message || 'خطای غیرمنتظره‌ای در برنامه رخ داد.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed && parsed.error && parsed.operationType) {
        readable = `خطای دسترسی یا همگام‌سازی پایگاه‌داده (${parsed.operationType}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('HomeYar ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 shadow-lg space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto border border-rose-200">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-stone-900">
              خطا در اجرای بخش یا همگام‌سازی ابری
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed break-words bg-stone-50 p-3 rounded-xl border border-stone-200">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>بارگذاری مجدد برنامه</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
