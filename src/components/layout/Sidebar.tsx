import {
  BarChart3,
  CalendarDays,
  Compass,
  Library,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Settings,
  type LucideIcon,
} from "lucide-react";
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
  { page: "library", label: "收藏", icon: Library },
  { page: "stats", label: "统计", icon: BarChart3 },
];

export function Sidebar() {
  const { rootPage, current } = useNav();
  const [prefs, setPrefs] = usePrefs();
  const collapsed = prefs.sidebarCollapsed;
  const { user } = useAuthUser();
  const { availableCount } = useHomeProgress(!!user);
  const onDetail = current.route.kind !== "root";

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200",
        collapsed ? "w-[64px]" : "w-[208px]",
      )}
    >
      <div data-tauri-drag-region className="flex h-12 items-center gap-2 px-4">
        <img src="/logo.png" alt="" className="size-6 shrink-0 rounded-md" data-tauri-drag-region />
        {!collapsed && (
          <span data-tauri-drag-region className="truncate text-sm font-semibold tracking-wide">
            追番计划
          </span>
        )}
      </div>

      <nav className="mt-2 flex flex-1 flex-col gap-0.5 px-2.5" aria-label="主导航">
        {NAV_ITEMS.map(({ page, label, icon: Icon }, i) => {
          const active = rootPage === page;
          const badge = page === "home" && availableCount > 0 ? availableCount : 0;
          return (
            <button
              key={page}
              type="button"
              onClick={() => nav.root(page)}
              title={`${label}（Ctrl+${i + 1}）`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                active && onDetail && "bg-sidebar-accent/60",
              )}
            >
              {active && (
                <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-primary" />
              )}
              <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} />
              {!collapsed && <span className="flex-1 text-left">{label}</span>}
              {badge > 0 &&
                (collapsed ? (
                  <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
                ) : (
                  <span className="rounded-full bg-primary px-1.5 text-[11px] leading-[18px] font-semibold text-primary-foreground tabular-nums">
                    {badge}
                  </span>
                ))}
            </button>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-sidebar-border p-2.5">
        {user ? (
          <button
            type="button"
            onClick={() => nav.root("settings")}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-sidebar-accent/60",
              rootPage === "settings" && "bg-sidebar-accent",
            )}
            title="账号与设置"
          >
            <img
              src={resolveCoverSrc(user.avatar?.medium || user.avatar?.small)}
              alt=""
              className="size-8 shrink-0 rounded-full bg-muted object-cover"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{user.nickname || user.username}</div>
                <div className="truncate text-[11px] text-muted-foreground">@{user.username}</div>
              </div>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => nav.root("settings")}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary text-[13px] font-medium text-primary-foreground hover:bg-primary/90"
          >
            <LogIn className="size-4" />
            {!collapsed && "登录 Bangumi"}
          </button>
        )}
        <div className={cn("flex", collapsed ? "flex-col items-center gap-1" : "items-center")}>
          <button
            type="button"
            onClick={() => nav.root("settings")}
            className={cn(
              "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              !collapsed && "flex-1",
              rootPage === "settings" && "text-sidebar-accent-foreground",
            )}
            title="设置（Ctrl+,）"
          >
            <Settings className="size-4" />
            {!collapsed && "设置"}
          </button>
          <button
            type="button"
            onClick={() => setPrefs({ sidebarCollapsed: !collapsed })}
            className="flex size-8 items-center justify-center rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
            title={collapsed ? "展开侧边栏" : "收起侧边栏"}
            aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
