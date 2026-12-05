import { AlertTriangle, Copy, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { pyforgeApi } from "../../lib/api";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
  copied: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
    errorStack: "",
    copied: false,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected UI error",
      errorStack: error.stack || "",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const stack = [error.stack, info.componentStack].filter(Boolean).join("\n");
    void pyforgeApi
      .reportCrash(error.message || "React render crash", stack, {
        boundary: "root",
      })
      .catch(() => {
        // Ignore if backend is offline or crash reporting is disabled
      });
  }

  private handleCopy = async () => {
    const text = `${this.state.errorMessage}\n\n${this.state.errorStack}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#0F1115] text-[#E6E9F0] flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-xl border border-[#2A3144] bg-[#151821] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-2.5 text-amber-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <h1 className="text-base font-semibold">PyForge encountered an unexpected error</h1>
          </div>
          <p className="text-xs text-[#9AA5BE]">
            If opt-in crash reporting is enabled in Settings, details were saved locally to your
            diagnostics log.
          </p>
          <pre className="max-h-48 overflow-auto rounded-lg border border-[#252B3B] bg-[#0F1115] p-3 text-[11px] font-mono-code text-rose-300 whitespace-pre-wrap">
            {this.state.errorMessage}
            {this.state.errorStack ? `\n\n${this.state.errorStack}` : ""}
          </pre>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={this.handleCopy}
              className="inline-flex items-center gap-1.5 rounded border border-[#2B3347] bg-[#1A1F2E] px-3 py-1.5 text-xs text-[#D6DCE8] hover:border-amber-500/50"
            >
              <Copy className="h-3.5 w-3.5" />
              {this.state.copied ? "Copied" : "Copy Details"}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3 py-1.5 text-xs font-medium text-[#0F1115] hover:bg-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload PyForge
            </button>
          </div>
        </div>
      </div>
    );
  }
}
