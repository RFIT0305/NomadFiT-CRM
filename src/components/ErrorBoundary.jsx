import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || String(error || 'Неизвестная ошибка интерфейса'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-rose-500/40 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-rose-300">Ошибка отображения экрана</h2>
            <p className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-xl p-3 break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="px-4 py-2 rounded-xl bg-yellow-400 text-zinc-950 font-bold text-xs"
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs"
              >
                Перезагрузить страницу
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
