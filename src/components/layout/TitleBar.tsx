import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChevronLeft, ChevronRight, Copy, Minus, Search, Square, X } from "lucide-react";
import { nav, useNav } from "@/app/nav";
import { openPalette } from "@/components/layout/CommandPalette";
import { cn } from "@/lib/utils";

const appWindow = getCurrentWindow();

/** 内容区顶栏：可拖拽 + 前进后退 + 搜索入口 + 窗口控制 */
export function TitleBar() {
  const { canBack, canForward } = useNav();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const un = appWindow.onResized(async () => setMaximized(await appWindow.isMaximized()));
    void appWindow.isMaximized().then(setMaximized);
    return () => void un.then((u) => u());
  }, []);

  return (
    <div
      data-tauri-drag-region
      className="flex h-[52px] shrink-0 items-center gap-2 border-b-2 border-[var(--panel-line)] bg-background pr-0 pl-4 select-none"
    >
      <div className="flex items-center gap-0.5">
        <TitleButton label="后退 (Alt+←)" disabled={!canBack} onClick={nav.back}>
          <ChevronLeft className="size-4" />
        </TitleButton>
        <TitleButton label="前进 (Alt+→)" disabled={!canForward} onClick={nav.forward}>
          <ChevronRight className="size-4" />
        </TitleButton>
      </div>

      <div data-tauri-drag-region className="flex flex-1 justify-center px-4">
        <button
          type="button"
          onClick={openPalette}
          className="flex h-[34px] w-full max-w-md items-center gap-2.5 rounded-[4px] border-2 border-[var(--line-strong)] bg-card px-3 text-[13px] font-medium text-muted-foreground shadow-[2px_2px_0_var(--hard-shadow)] transition-colors hover:border-primary hover:text-foreground"
        >
          <Search className="size-4.5" />
          <span className="flex-1 truncate text-left">搜索番剧、我的收藏…</span>
          <kbd className="rounded-[2px] border border-[var(--line)] bg-transparent px-1.5 py-1 font-display text-[11px] leading-none font-bold tracking-wide whitespace-nowrap">
            Ctrl K
          </kbd>
        </button>
      </div>

      <div className="flex items-center gap-1 pr-2">
        <TitleButton label="最小化" onClick={() => void appWindow.minimize()}>
          <Minus className="size-[18px]" />
        </TitleButton>
        <TitleButton label={maximized ? "还原" : "最大化"} onClick={() => void appWindow.toggleMaximize()}>
          {maximized ? (
            <Copy className="size-[14px]" strokeWidth={2.4} />
          ) : (
            <Square className="size-[15px]" strokeWidth={2.3} />
          )}
        </TitleButton>
        <TitleButton label="关闭" danger onClick={() => void appWindow.close()}>
          <X className="size-[18px]" />
        </TitleButton>
      </div>
    </div>
  );
}

/** 标题栏所有图标按钮共用：36×36（16px 图标留足内边距）圆角方块、同一 hover 底色与图标尺寸；关闭按钮只把 hover 换成危险红 */
function TitleButton({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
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
      className={cn(
        "flex size-[36px] shrink-0 items-center justify-center rounded-[5px] text-muted-foreground transition-colors active:bg-accent active:text-accent-foreground disabled:pointer-events-none disabled:opacity-35",
        danger
          ? "hover:bg-[#e81123] hover:text-white active:bg-[#c50f1f] active:text-white"
          : "hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {children}
    </button>
  );
}
