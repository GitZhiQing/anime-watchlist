import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CommandPalette, openPalette } from "@/components/layout/CommandPalette";
import { Sidebar } from "@/components/layout/Sidebar";
import { TitleBar } from "@/components/layout/TitleBar";
import { LightboxHost } from "@/components/Lightbox";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LibraryProvider } from "@/app/library-context";
import { nav, useNav, type RootPage } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { USER_SCOPED_KEYS } from "@/lib/queries";
import { getPrefs, setPrefs } from "@/lib/prefs";
import { hasPendingWrites, installWriteOverlay } from "@/lib/writes";
import { cn } from "@/lib/utils";
import { HomePage } from "@/pages/Home";
import { SchedulePage } from "@/pages/Schedule";
import { DiscoverPage } from "@/pages/Discover";
import { LibraryPage } from "@/pages/Library";
import { StatsPage } from "@/pages/Stats";
import { SettingsPage } from "@/pages/Settings";
import { SubjectPage } from "@/pages/Subject";
import { PersonPage } from "@/pages/Person";

const KEEP_ALIVE: RootPage[] = ["home", "schedule", "discover", "library"];
const SHORTCUT_PAGES: RootPage[] = ["home", "schedule", "discover", "library", "stats"];

function isEditable(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

/** 是否有浮层（弹窗/菜单/popover）打开——此时 Esc 交给浮层自己处理 */
function hasOverlay() {
  return !!document.querySelector(
    "[data-radix-popper-content-wrapper], [role='dialog'][data-state='open'], [role='menu']",
  );
}

export default function App() {
  const { current, rootPage, rootEntry } = useNav();
  const { user, needsReLogin } = useAuthUser();
  const qc = useQueryClient();
  const [visited, setVisited] = useState<Set<RootPage>>(() => new Set(["home"]));

  useEffect(() => {
    setVisited((v) => (v.has(rootPage) ? v : new Set(v).add(rootPage)));
  }, [rootPage]);

  // 写入覆盖层：写入在途期间，后台重拉回来的旧数据会被重新叠加本地变更（不闪回）
  const usernameRef = useRef(user?.username);
  usernameRef.current = user?.username;
  useEffect(() => installWriteOverlay(qc, () => usernameRef.current), [qc]);

  // 关窗时若还有写入没同步完：等它们落地（最多 5 秒）再关，避免丢掉最后几次点击
  useEffect(() => {
    const win = getCurrentWindow();
    const un = win.onCloseRequested(async (e) => {
      if (!hasPendingWrites()) return;
      e.preventDefault();
      const until = Date.now() + 5000;
      while (hasPendingWrites() && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
      await win.destroy();
    });
    return () => void un.then((u) => u());
  }, []);

  // 登录态丢失：清用户私有缓存；会话被服务端拒绝时提示
  const prevUser = useRef(user);
  useEffect(() => {
    if (prevUser.current && !user) {
      for (const k of USER_SCOPED_KEYS) qc.removeQueries({ queryKey: [k] });
      if (needsReLogin)
        toast.error("登录已失效", {
          description: "请重新登录 Bangumi",
          action: { label: "去登录", onClick: () => nav.root("settings") },
        });
    }
    prevUser.current = user;
  }, [user, needsReLogin, qc]);

  // 全局快捷键 + 鼠标侧键
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const editing = isEditable(e.target);
      if ((e.ctrlKey && e.key.toLowerCase() === "k") || (e.key === "/" && !editing)) {
        e.preventDefault();
        openPalette();
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        nav.back();
        return;
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        nav.forward();
        return;
      }
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b" && !editing) {
        e.preventDefault();
        setPrefs({ sidebarCollapsed: !getPrefs().sidebarCollapsed });
        return;
      }
      if (e.ctrlKey && e.key === ",") {
        e.preventDefault();
        nav.root("settings");
        return;
      }
      if (e.ctrlKey && !e.shiftKey && !e.altKey && /^[1-5]$/.test(e.key) && !editing) {
        e.preventDefault();
        nav.root(SHORTCUT_PAGES[Number(e.key) - 1]);
        return;
      }
      // Backspace = 浏览器式后退；Esc 只用于「关闭」详情页回到上一层（一级页面按 Esc 不跳页）
      if (!editing && !hasOverlay()) {
        if (e.key === "Backspace") nav.back();
        else if (e.key === "Escape" && nav.isDetail()) nav.back();
      }
    }
    function onMouse(e: MouseEvent) {
      if (e.button === 3) {
        e.preventDefault();
        nav.back();
      } else if (e.button === 4) {
        e.preventDefault();
        nav.forward();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mouseup", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mouseup", onMouse);
    };
  }, []);

  const onDetail = current.route.kind !== "root";
  const discoverQuery = rootEntry.route.kind === "root" ? rootEntry.route.q : undefined;

  return (
    <LibraryProvider>
      <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TitleBar />
          <main className="relative min-h-0 flex-1">
            {KEEP_ALIVE.filter((p) => visited.has(p)).map((p) => {
              const shown = rootPage === p && !onDetail;
              return (
                <div
                  key={p}
                  aria-hidden={!shown}
                  className={cn("absolute inset-0", !shown && "pointer-events-none invisible")}
                >
                  <ErrorBoundary label="页面">
                    {p === "home" && <HomePage active={shown} />}
                    {p === "schedule" && <SchedulePage active={shown} />}
                    {p === "discover" && (
                      <DiscoverPage
                        active={shown}
                        query={discoverQuery}
                        queryKey={rootEntry.uid}
                      />
                    )}
                    {p === "library" && <LibraryPage active={shown} />}
                  </ErrorBoundary>
                </div>
              );
            })}
            {!onDetail && rootPage === "stats" && (
              <div className="absolute inset-0 animate-page-in">
                <ErrorBoundary label="统计">
                  <StatsPage />
                </ErrorBoundary>
              </div>
            )}
            {!onDetail && rootPage === "settings" && (
              <div className="absolute inset-0 animate-page-in">
                <ErrorBoundary label="设置">
                  <SettingsPage />
                </ErrorBoundary>
              </div>
            )}
            {onDetail && (
              <div key={current.uid} className="absolute inset-0 animate-page-in bg-background">
                <ErrorBoundary label="详情">
                  {current.route.kind === "subject" && (
                    <SubjectPage id={current.route.id} entryUid={current.uid} />
                  )}
                  {current.route.kind === "character" && (
                    <PersonPage kind="character" id={current.route.id} entryUid={current.uid} />
                  )}
                  {current.route.kind === "person" && (
                    <PersonPage kind="person" id={current.route.id} entryUid={current.uid} />
                  )}
                </ErrorBoundary>
              </div>
            )}
          </main>
        </div>
      </div>
      <CommandPalette />
      <LightboxHost />
    </LibraryProvider>
  );
}
