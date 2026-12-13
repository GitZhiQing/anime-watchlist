// 应用偏好（模块级单例 + Store 持久化）。组件经 usePrefs 订阅，非 React 代码经 getPrefs 读取。
// 主题单独存 localStorage（启动首帧同步读取，避免闪烁），见 lib/theme.ts。
import { useSyncExternalStore } from "react";
import { getStore, setStore } from "@/lib/store";

export interface Prefs {
  /** 新增收藏默认仅自己可见 */
  defaultPrivate: boolean;
  /** R18 封面模糊 */
  blurNsfw: boolean;
  /** 屏蔽其他人的吐槽（条目页不显示吐槽箱与日志评论，也不请求） */
  hideComments: boolean;
  /** 侧边栏收起为图标栏 */
  sidebarCollapsed: boolean;
  /** 收藏页视图 */
  libraryView: "grid" | "list";
  /** 收藏页排序 */
  librarySort: "updated" | "rate" | "score" | "date" | "name";
}

const KEY = "prefs.v3";

const DEFAULTS: Prefs = {
  defaultPrivate: true,
  blurNsfw: true,
  hideComments: false,
  sidebarCollapsed: false,
  libraryView: "grid",
  librarySort: "updated",
};

let state: Prefs = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  getStore<Partial<Prefs>>(KEY)
    .then((v) => {
      if (v && typeof v === "object") {
        state = { ...DEFAULTS, ...v };
        emit();
      }
    })
    .catch((e) => console.warn("[prefs] 读取失败", e));
}

export function getPrefs(): Prefs {
  ensureLoaded();
  return state;
}

export function setPrefs(patch: Partial<Prefs>) {
  state = { ...state, ...patch };
  emit();
  setStore(KEY, state).catch((e) => console.warn("[prefs] 写入失败", e));
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  ensureLoaded();
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  return [snap, setPrefs];
}
