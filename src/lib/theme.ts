// 主题：亮 / 暗 / 跟随系统。存 localStorage（启动首帧同步读取，避免闪烁）。
import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark" | "system";

const KEY = "theme";
const listeners = new Set<() => void>();
let mode: ThemeMode = read();

function read(): ThemeMode {
  const t = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  // 默认跟随系统；用户显式选择过则沿用
  return t === "light" || t === "dark" || t === "system" ? t : "system";
}

function apply() {
  const dark =
    mode === "dark" ||
    (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function initTheme() {
  apply();
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => mode === "system" && apply());
}

export function setTheme(next: ThemeMode) {
  mode = next;
  localStorage.setItem(KEY, next);
  apply();
  listeners.forEach((l) => l());
}

export function useTheme(): [ThemeMode, (m: ThemeMode) => void] {
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
    () => mode,
  );
  return [m, setTheme];
}
