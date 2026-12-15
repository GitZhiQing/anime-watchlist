import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChevronLeft, ChevronRight, Copy, Minus, Monitor, Moon, Search, Square, Sun, X } from "lucide-react";
import { nav, useNav } from "@/app/nav";
import { openPalette } from "@/components/layout/CommandPalette";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";

const appWindow = getCurrentWindow();

const NEXT_THEME: Record<ThemeMode, ThemeMode> = { system: "dark", dark: "light", light: "system" };
const THEME_LABEL: Record<ThemeMode, string> = { system: "跟随系统", dark: "暗色", light: "亮色" };

/** 内容区顶栏：可拖拽 + 前进后退 + 搜索入口 + 主题 + 窗口控制 */
export function TitleBar() {
  const { canBack, canForward } = useNav();
  const [maximized, setMaximized] = useState(false);
  const [theme, setTheme] = useTheme();

  useEffect(() => {
    const un = appWindow.onResized(async () => setMaximized(await appWindow.isMaximized()));
    void appWindow.isMaximized().then(setMaximized);
    return () => void un.then((u) => u());
  }, []);

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <div data-tauri-drag-region className="flex h-[52px] shrink-0 items-center gap-2 pl-5 select-none">
      <div className="flex items-center gap-0.5">
        <NavBtn label="后退 (Alt+←)" disabled={!canBack} onClick={nav.back}>
          <ChevronLeft className="size-4.5" />
        </NavBtn>
        <NavBtn label="前进 (Alt+→)" disabled={!canForward} onClick={nav.forward}>
          <ChevronRight className="size-4.5" />
        </NavBtn>
      </div>

      <div data-tauri-drag-region className="flex flex-1 justify-center px-4">
        <button
          type="button"
          onClick={openPalette}
          className="flex h-[32px] w-full max-w-md items-center gap-2.5 rounded-lg bg-card px-3.5 text-[13px] text-muted-foreground ring-1 ring-border/70 transition-colors hover:ring-primary/45 dark:bg-muted/70 dark:ring-transparent dark:hover:ring-primary/40"
        >
          <Search className="size-4.5" />
          <span className="flex-1 truncate text-left">搜索番剧、我的收藏…</span>
          <kbd className="rounded-sm bg-muted px-1.5 py-1 font-sans text-[11px] leading-none tracking-wide whitespace-nowrap dark:bg-foreground/8">
            Ctrl K
          </kbd>
        </button>
      </div>

      <div className="flex items-center">
        <NavBtn label={`主题：${THEME_LABEL[theme]}（点击切换）`} onClick={() => setTheme(NEXT_THEME[theme])}>
          <ThemeIcon className="size-4" />
        </NavBtn>
        <div className="ml-2 flex h-[52px] items-stretch">
          <WinBtn label="最小化" onClick={() => void appWindow.minimize()}>
            <Minus className="size-4" />
          </WinBtn>
          <WinBtn label={maximized ? "还原" : "最大化"} onClick={() => void appWindow.toggleMaximize()}>
            {maximized ? <Copy className="size-3.5" /> : <Square className="size-3.5" />}
          </WinBtn>
          <WinBtn label="关闭" danger onClick={() => void appWindow.close()}>
            <X className="size-4.5" />
          </WinBtn>
        </div>
      </div>
    </div>
  );
}

function NavBtn({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function WinBtn({
  label,
  danger,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex w-11 items-center justify-center text-muted-foreground transition-colors",
        danger ? "hover:bg-[#e81123] hover:text-white" : "hover:bg-muted hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
