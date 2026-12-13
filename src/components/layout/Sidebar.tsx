import { useState, type ReactNode } from "react";
import {
  Bookmark,
  CalendarDays,
  ChartPie,
  Compass,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { nav, useNav, type RootPage } from "@/app/nav";
import { useHomeProgress } from "@/app/home-progress";
import { useAuthUser } from "@/hooks/useAuthUser";
import { resolveCoverSrc } from "@/lib/cover";
import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const NAV_ITEMS: { page: RootPage; label: string; icon: LucideIcon }[] = [
  { page: "home", label: "追番", icon: PlayCircle },
  { page: "schedule", label: "时间表", icon: CalendarDays },
  { page: "discover", label: "发现", icon: Compass },
  { page: "library", label: "收藏", icon: Bookmark },
  { page: "stats", label: "统计", icon: ChartPie },
];

/*
 * 尺寸一律用 px 写死：html 根字号是 14px，Tailwind 的 rem 档位（w-16 等）会被整体缩成 0.875 倍，
 * 曾导致收起宽度实际只有 56px、按 64px 算的左内边距把图标推偏 4px。
 * 收起态：每一行都用 flex 居中（不依赖左内边距推算），图标天然落在中线上。
 * 展开态：左对齐，图标列与收起态中线一致（10 + 13 + 9 = 32）。
 * 收起/展开不做过渡动画。选中态 = 底块 + 图标品牌色（无左缘短线）。
 */
const W_COLLAPSED = 64;
const W_EXPANDED = 212;
export function Sidebar() {
  const { rootPage, current } = useNav();
  const [prefs, setPrefs] = usePrefs();
  const collapsed = prefs.sidebarCollapsed;
  const { user } = useAuthUser();
  const { availableCount } = useHomeProgress(!!user);
  const onDetail = current.route.kind !== "root";
  const toggle = () => setPrefs({ sidebarCollapsed: !collapsed });
  const settingsActive = rootPage === "settings";

  return (
    <TooltipPrimitive.Provider delayDuration={200} skipDelayDuration={300}>
      <aside
        style={{ width: collapsed ? W_COLLAPSED : W_EXPANDED }}
        className="group/side flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar"
      >
        {/* 品牌区（可拖拽窗口） */}
        <div
          data-tauri-drag-region
          className={cn(
            "relative flex h-12 shrink-0 items-center",
            collapsed ? "justify-center" : "pl-[18px]",
          )}
        >
          {collapsed ? (
            <Tip label="展开侧边栏" kbd="Ctrl B" show>
              <button
                type="button"
                onClick={toggle}
                aria-label="展开侧边栏"
                className="group/logo relative size-[28px] shrink-0 rounded-lg"
              >
                <LogoTile className="group-hover/logo:invisible" />
                <span className="invisible absolute inset-0 flex items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-accent-foreground group-hover/logo:visible">
                  <PanelLeftOpen className="size-4" />
                </span>
              </button>
            </Tip>
          ) : (
            <>
              <LogoTile />
              <span
                data-tauri-drag-region
                className="ml-2.5 text-[14px] font-semibold tracking-wide whitespace-nowrap"
              >
                追番计划
              </span>
              <button
                type="button"
                onClick={toggle}
                aria-label="收起侧边栏"
                title="收起侧边栏（Ctrl+B）"
                className="invisible absolute right-2.5 flex size-7 items-center justify-center rounded-md text-sidebar-foreground/50 group-hover/side:visible hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:visible"
              >
                <PanelLeftClose className="size-4" />
              </button>
            </>
          )}
        </div>

        <nav
          className={cn("flex min-h-0 flex-1 flex-col gap-0.5 pt-3", collapsed ? "items-center" : "px-[10px]")}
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

        {/* 账号 + 设置：同一个按钮，进入设置页 */}
        <div
          className={cn(
            "shrink-0 border-t border-sidebar-border py-[10px]",
            collapsed ? "flex justify-center" : "px-[10px]",
          )}
        >
          {user ? (
            <Tip label={`${user.nickname || user.username} · 设置`} kbd="Ctrl ," show={collapsed}>
              <button
                type="button"
                onClick={() => nav.root("settings")}
                aria-label="账号与设置"
                aria-current={settingsActive ? "page" : undefined}
                title={collapsed ? undefined : "账号与设置（Ctrl+,）"}
                className={cn(
                  "group/user flex items-center gap-2.5 rounded-lg p-[6px] text-left transition-colors",
                  collapsed ? "justify-center" : "w-full",
                  settingsActive
                    ? cn("bg-sidebar-accent", onDetail && "bg-sidebar-accent/55")
                    : "hover:bg-sidebar-accent/60",
                )}
              >
                <Avatar src={user.avatar?.medium || user.avatar?.small} name={user.nickname || user.username} />
                {!collapsed && (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] leading-tight font-medium">
                        {user.nickname || user.username}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
                        @{user.username}
                      </div>
                    </div>
                    <Settings
                      aria-hidden
                      className={cn(
                        "mr-1 size-4 shrink-0 transition-colors",
                        settingsActive
                          ? "text-primary"
                          : "text-sidebar-foreground/50 group-hover/user:text-sidebar-accent-foreground",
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
                  "flex h-[36px] items-center gap-2.5 rounded-lg bg-primary text-[13px] font-medium whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary/90",
                  collapsed ? "w-[44px] justify-center" : "w-full pl-[13px]",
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

function LogoTile({ className }: { className?: string }) {
  return (
    <span
      data-tauri-drag-region
      className={cn(
        "flex size-[28px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5 ring-inset dark:ring-white/10",
        className,
      )}
    >
      <img src="/logo.png" alt="" draggable={false} className="size-full scale-[1.45] object-contain" data-tauri-drag-region />
    </span>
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
      className="size-[32px] shrink-0 rounded-full bg-muted object-cover ring-1 ring-black/5 dark:ring-white/10"
    />
  ) : (
    <span className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-primary/15 text-[13px] font-semibold text-primary">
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
          className="z-50 flex items-center gap-2 rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-lg"
        >
          {label}
          {kbd && <span className="text-[10px] font-normal opacity-60">{kbd}</span>}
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
  return (
    <Tip label={badge ? `${label} · ${badge} 部可看` : label} kbd={kbd} show={collapsed}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        title={collapsed ? undefined : `${label}（${kbd.replace(" ", "+")}）`}
        className={cn(
          "flex h-[36px] items-center gap-3 rounded-lg text-[13.5px] whitespace-nowrap transition-colors",
          collapsed ? "w-[44px] justify-center" : "pl-[13px]",
          active
            ? cn("bg-sidebar-accent font-semibold text-sidebar-accent-foreground", dimmed && "bg-sidebar-accent/55")
            : "font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
        )}
      >
        <span className="relative shrink-0">
          <Icon className={cn("size-[18px]", active && "text-primary")} strokeWidth={active ? 2.1 : 1.8} />
          {collapsed && badge > 0 && (
            <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-primary ring-2 ring-sidebar" />
          )}
        </span>
        {!collapsed && (
          <>
            <span className="flex-1 text-left">{label}</span>
            {badge > 0 && (
              <span
                className={cn(
                  "mr-2 min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold tabular-nums",
                  active ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary",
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
