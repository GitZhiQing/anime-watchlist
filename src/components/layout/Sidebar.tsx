import { useState, type ReactNode } from "react";
import {
  Bookmark,
  CalendarDays,
  ChartPie,
  Compass,
  LogIn,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { nav, useNav, type RootPage } from "@/app/nav";
import { useHomeProgress } from "@/app/home-progress";
import { useAuthUser } from "@/hooks/useAuthUser";
import { resolveCoverSrc } from "@/lib/cover";
import { usePrefs } from "@/lib/prefs";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { OnAirMark } from "@/components/layout/OnAirMark";

export const NAV_ITEMS: { page: RootPage; label: string; icon: LucideIcon }[] = [
  { page: "home", label: "追番", icon: PlayCircle },
  { page: "schedule", label: "新番", icon: CalendarDays },
  { page: "discover", label: "发现", icon: Compass },
  { page: "library", label: "收藏", icon: Bookmark },
  { page: "stats", label: "统计", icon: ChartPie },
];

/*
 * 尺寸一律用 px 写死：html 根字号是 14px，Tailwind 的 rem 档位（w-16 等）会被整体缩成 0.875 倍。
 * 收起态：每一行都用 flex 居中（不依赖左内边距推算），图标天然落在中线上。
 * 展开态：左对齐，图标列与收起态中线一致（10 + 13 + 9 = 32）。
 * 收起/展开不做过渡动画。选中态 = 荧光粉贴纸块 + 墨线 + 硬阴影（无左缘短线）。
 */
const W_COLLAPSED = 64;
const W_EXPANDED = 212;
const NEXT_THEME: Record<ThemeMode, ThemeMode> = { system: "dark", dark: "light", light: "system" };
const THEME_LABEL: Record<ThemeMode, string> = { system: "跟随系统", dark: "暗色", light: "亮色" };
export function Sidebar() {
  const { rootPage, current } = useNav();
  const [prefs, setPrefs] = usePrefs();
  const collapsed = prefs.sidebarCollapsed;
  const [theme, setTheme] = useTheme();
  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const { user } = useAuthUser();
  const { availableCount } = useHomeProgress(!!user);
  const onDetail = current.route.kind !== "root";
  const toggle = () => setPrefs({ sidebarCollapsed: !collapsed });
  const settingsActive = rootPage === "settings";

  return (
    <TooltipPrimitive.Provider delayDuration={200} skipDelayDuration={300}>
      <aside
        style={{ width: collapsed ? W_COLLAPSED : W_EXPANDED }}
        className="group/side flex shrink-0 flex-col border-r-2 border-[var(--panel-line)] bg-sidebar"
      >
        {/* 品牌区（可拖拽窗口） */}
        <div
          data-tauri-drag-region
          className={cn(
            "relative flex h-[52px] shrink-0 items-center",
            collapsed ? "justify-center" : "pl-[15px]",
          )}
        >
          {collapsed ? (
            <Tip label="展开侧边栏" kbd="Ctrl B" show>
              <button
                type="button"
                onClick={toggle}
                aria-label="展开侧边栏"
                className="group/logo relative size-[32px] shrink-0"
              >
                <OnAirMark className="size-[32px] transition-opacity group-hover/logo:opacity-0" />
                <span className="absolute inset-0 flex items-center justify-center rounded-[5px] border-2 border-[var(--ink)] bg-primary text-primary-foreground opacity-0 shadow-[3px_3px_0_var(--btn-shadow)] group-hover/logo:opacity-100">
                  <PanelLeftOpen className="size-4" />
                </span>
              </button>
            </Tip>
          ) : (
            <>
              <OnAirMark className="size-[34px]" />
              <span
                data-tauri-drag-region
                className="ml-2.5 flex flex-col leading-none whitespace-nowrap"
              >
                <span className="font-display text-[16px] font-black tracking-wide">追番计划</span>
                <span className="mt-1 font-display text-[8px] font-bold tracking-[0.18em] text-muted-foreground">
                  ANIME LOG
                </span>
              </span>
              <button
                type="button"
                onClick={toggle}
                aria-label="收起侧边栏"
                title="收起侧边栏（Ctrl+B）"
                className="invisible absolute right-2 flex size-7 items-center justify-center rounded-[4px] text-sidebar-foreground/60 group-hover/side:visible hover:bg-accent hover:text-accent-foreground focus-visible:visible"
              >
                <PanelLeftClose className="size-4" />
              </button>
            </>
          )}
        </div>

        <nav
          className={cn("flex min-h-0 flex-1 flex-col gap-1.5 pt-3.5", collapsed ? "items-center" : "px-[10px]")}
          aria-label="主导航"
        >
          {NAV_ITEMS.map(({ page, label, icon }, i) => (
            <NavItem
              key={page}
              icon={icon}
              label={label}
              kbd={`Ctrl ${i + 1}`}
              active={rootPage === page}
              dimmed={onDetail}
              collapsed={collapsed}
              badge={page === "home" ? availableCount : 0}
              onClick={() => nav.root(page)}
            />
          ))}
        </nav>

        {/* 主题切换 + 账号/设置：无分割线；头像上方是主题按钮 */}
        <div
          className={cn(
            "flex shrink-0 flex-col gap-1 pt-2 pb-[10px]",
            collapsed ? "items-center" : "px-[10px]",
          )}
        >
          <Tip label={`主题：${THEME_LABEL[theme]}（点击切换）`} show={collapsed}>
            <button
              type="button"
              onClick={() => setTheme(NEXT_THEME[theme])}
              aria-label={`主题：${THEME_LABEL[theme]}（点击切换）`}
              title={collapsed ? undefined : `主题：${THEME_LABEL[theme]}（点击切换）`}
              className={cn(
                "flex h-[42px] items-center gap-3.5 rounded-[5px] border-2 border-transparent text-[14px] font-semibold whitespace-nowrap text-sidebar-foreground transition-colors hover:border-[var(--line-strong)] hover:bg-card hover:text-foreground",
                collapsed ? "w-[44px] justify-center" : "w-full pr-2 pl-[11px]",
              )}
            >
              <ThemeIcon className="size-[18px] shrink-0" strokeWidth={1.9} />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">主题</span>
                  <span className="font-display text-[11px] font-bold text-muted-foreground">
                    {THEME_LABEL[theme]}
                  </span>
                </>
              )}
            </button>
          </Tip>
          {user ? (
            <Tip label={`${user.nickname || user.username} · 设置`} kbd="Ctrl ," show={collapsed}>
              <button
                type="button"
                onClick={() => nav.root("settings")}
                aria-label="账号与设置"
                aria-current={settingsActive ? "page" : undefined}
                title={collapsed ? undefined : "账号与设置（Ctrl+,）"}
                className={cn(
                  "group/user flex items-center gap-2.5 rounded-[5px] border-2 p-[6px] text-left transition-colors",
                  collapsed ? "justify-center" : "w-full",
                  settingsActive
                    ? cn(
                        "bg-sidebar-accent text-sidebar-accent-foreground",
                        !collapsed && "border-[var(--btn-line)] shadow-[3px_3px_0_var(--btn-shadow)]",
                        collapsed && "border-transparent",
                      )
                    : "border-transparent hover:border-[var(--line-strong)] hover:bg-card",
                )}
              >
                <Avatar src={user.avatar?.medium || user.avatar?.small} name={user.nickname || user.username} />
                {!collapsed && (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] leading-tight font-bold">
                        {user.nickname || user.username}
                      </div>
                      <div
                        className={cn(
                          "mt-0.5 truncate text-[11px] leading-tight",
                          settingsActive ? "text-sidebar-accent-foreground" : "text-muted-foreground",
                        )}
                      >
                        @{user.username}
                      </div>
                    </div>
                    <Settings
                      aria-hidden
                      className={cn(
                        "mr-1 size-4 shrink-0 transition-colors",
                        settingsActive
                          ? "text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/60 group-hover/user:text-primary",
                      )}
                    />
                  </>
                )}
              </button>
            </Tip>
          ) : (
            <Tip label="登录 Bangumi" show={collapsed}>
              <button
                type="button"
                onClick={() => nav.root("settings")}
                aria-label="登录 Bangumi"
                className={cn(
                  "flex h-[36px] items-center gap-2.5 rounded-[5px] border-2 border-[var(--btn-line)] bg-primary text-[13px] font-extrabold whitespace-nowrap text-primary-foreground shadow-[2px_2px_0_var(--btn-shadow)] hover:bg-[var(--primary-hover)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
                  collapsed ? "w-[44px] justify-center" : "w-full pl-[11px]",
                )}
              >
                <LogIn className="size-[18px] shrink-0" />
                {!collapsed && "登录 Bangumi"}
              </button>
            </Tip>
          )}
        </div>
      </aside>
    </TooltipPrimitive.Provider>
  );
}

function Avatar({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const url = resolveCoverSrc(src);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      onError={() => setFailed(true)}
      className="size-[32px] shrink-0 rounded-full border-2 border-[var(--line-strong)] bg-muted object-cover"
    />
  ) : (
    <span className="flex size-[32px] shrink-0 items-center justify-center rounded-full border-2 border-[var(--btn-line)] bg-primary text-[13px] font-extrabold text-primary-foreground">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** 收起时的右侧提示（名称 + 快捷键）；展开时不显示 */
function Tip({
  label,
  kbd,
  show,
  children,
}: {
  label: string;
  kbd?: string;
  show: boolean;
  children: ReactNode;
}) {
  if (!show) return <>{children}</>;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side="right"
          sideOffset={10}
          className="z-50 flex items-center gap-2 rounded-[4px] border-2 border-[var(--panel-line)] bg-popover px-2.5 py-1.5 text-xs font-bold text-popover-foreground shadow-[3px_3px_0_var(--hard-shadow)]"
        >
          {label}
          {kbd && <span className="font-display text-[10px] font-normal opacity-80">{kbd}</span>}
        </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
  );
}

function NavItem({
  icon: Icon,
  label,
  kbd,
  active,
  dimmed,
  collapsed,
  badge = 0,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  kbd: string;
  active: boolean;
  /** 当前在详情页：选中态减弱，表示已进入下一层 */
  dimmed: boolean;
  collapsed: boolean;
  badge?: number;
  onClick: () => void;
}) {
  const solid = active && !dimmed;
  return (
    <Tip label={badge ? `${label} · ${badge} 部可看` : label} kbd={kbd} show={collapsed}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        title={collapsed ? undefined : `${label}（${kbd.replace(" ", "+")}）`}
        className={cn(
          "flex h-[42px] items-center gap-3.5 rounded-[5px] border-2 text-[14px] whitespace-nowrap transition-colors",
          collapsed ? "w-[44px] justify-center" : "pr-2 pl-[11px]",
          solid
            ? "border-[var(--btn-line)] bg-sidebar-accent font-extrabold text-sidebar-accent-foreground shadow-[3px_3px_0_var(--btn-shadow)]"
            : active && dimmed
              ? "border-transparent bg-sidebar-accent/15 font-bold text-sidebar-foreground"
              : "border-transparent font-semibold text-sidebar-foreground hover:border-[var(--line-strong)] hover:bg-card hover:text-foreground",
        )}
      >
        <span className="relative shrink-0">
          <Icon
            className={cn(
              "size-[18px]",
              solid ? "text-sidebar-accent-foreground" : active && dimmed ? "text-muted-foreground" : "text-current",
            )}
            strokeWidth={solid ? 2.4 : 1.9}
          />
          {collapsed && badge > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-1 size-[7px] rounded-[2px] border",
                solid ? "border-[var(--btn-line)] bg-[var(--yellow)]" : "border-sidebar bg-primary",
              )}
            />
          )}
        </span>
        {!collapsed && (
          <>
            <span className="flex-1 text-left">{label}</span>
            {badge > 0 && (
              <span
                className={cn(
                  "px-1 font-display text-[12px] font-extrabold tabular-nums",
                  solid ? "text-sidebar-accent-foreground" : "text-primary",
                )}
              >
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </>
        )}
      </button>
    </Tip>
  );
}
