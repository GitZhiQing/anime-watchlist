import React from "react";
import ReactDOM from "react-dom/client";
import { LucideProvider } from "lucide-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemedToaster } from "@/components/layout/ThemedToaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import App from "./App";
import { buildQueryClient } from "@/lib/queries";
import { initTheme } from "@/lib/theme";
import "./globals.css";

initTheme();
const queryClient = buildQueryClient();

/** 根级错误兜底：顶层渲染异常时给出整页提示 + 重载入口 */
function RootErrorFallback({ error }: { error: Error }) {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background p-8 text-foreground">
      <p className="text-sm font-medium">界面渲染出错</p>
      <p className="max-w-lg text-center text-xs break-all text-muted-foreground">{error.message}</p>
      <button
        type="button"
        onClick={() => location.reload()}
        className="mt-1 rounded-[5px] border-2 border-[var(--btn-line)] bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground hover:bg-[var(--primary-hover)]"
      >
        重新加载
      </button>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary fallback={(error) => <RootErrorFallback error={error} />}>
      <QueryClientProvider client={queryClient}>
        <LucideProvider strokeWidth={1.75}>
          <TooltipProvider delayDuration={400}>
            <App />
          </TooltipProvider>
        </LucideProvider>
        <ThemedToaster />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
