// 应用内导航：一个带前进/后退的历史栈（模块单例，组件经 useNav 订阅）。
// - 一级页面（追番/时间表/发现/收藏/统计/设置）常驻保活，切换不丢滚动与状态
// - 条目/角色/人物详情是压在一级页面之上的「页面」（不是弹窗），可无限层级跳转、后退返回
// - 侧边栏高亮取「当前位置往前最近的一级页面」
import { useEffect, useRef, useState, useSyncExternalStore, type UIEvent } from "react";
import { DEV_START } from "@/app/dev-start";

export type RootPage = "home" | "schedule" | "discover" | "library" | "stats" | "settings";

export type Route =
  | { kind: "root"; page: RootPage; q?: string }
  | { kind: "subject"; id: number }
  | { kind: "character"; id: number }
  | { kind: "person"; id: number };

interface Entry {
  route: Route;
  uid: number;
}

interface State {
  stack: Entry[];
  index: number;
}

let uid = 1;
const startRoute: Route =
  (import.meta.env.DEV && DEV_START) || { kind: "root", page: "home" };
let state: State = { stack: [{ route: startRoute, uid: uid++ }], index: 0 };
const listeners = new Set<() => void>();
/** 详情页滚动位置（按历史条目 uid） */
const scrollMemo = new Map<number, number>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function sameRoute(a: Route, b: Route) {
  if (a.kind !== b.kind) return false;
  if (a.kind === "root" && b.kind === "root") return a.page === b.page && a.q === b.q;
  return (a as { id: number }).id === (b as { id: number }).id;
}

export const nav = {
  push(route: Route) {
    const cur = state.stack[state.index];
    if (cur && sameRoute(cur.route, route)) return;
    const stack = state.stack.slice(0, state.index + 1);
    stack.push({ route, uid: uid++ });
    // 历史上限，防止长时间浏览无限增长
    const trimmed = stack.length > 80 ? stack.slice(stack.length - 80) : stack;
    set({ stack: trimmed, index: trimmed.length - 1 });
  },
  /** 一级页面：替换当前位置之后的历史；已在该页面（且无详情）则不动 */
  root(page: RootPage, q?: string) {
    nav.push({ kind: "root", page, q });
  },
  subject(id: number) {
    nav.push({ kind: "subject", id });
  },
  character(id: number) {
    nav.push({ kind: "character", id });
  },
  person(id: number) {
    nav.push({ kind: "person", id });
  },
  back() {
    if (state.index > 0) set({ ...state, index: state.index - 1 });
  },
  forward() {
    if (state.index < state.stack.length - 1) set({ ...state, index: state.index + 1 });
  },
  /** 当前是否在详情页（条目/角色/人物） */
  isDetail() {
    return state.stack[state.index]?.route.kind !== "root";
  },
  /** 未登录落地等场景：替换当前位置 */
  replaceRoot(page: RootPage) {
    const stack = state.stack.slice();
    stack[state.index] = { route: { kind: "root", page }, uid: uid++ };
    set({ stack, index: state.index });
  },
  saveScroll(entryUid: number, top: number) {
    scrollMemo.set(entryUid, top);
  },
  readScroll(entryUid: number) {
    return scrollMemo.get(entryUid) ?? 0;
  },
};

/** 详情页的页面级状态（当前标签页等）：按历史条目记忆，后退回来时恢复 */
const entryState = new Map<string, unknown>();

export function useEntryState<T>(entryUid: number, key: string, initial: T) {
  const k = `${entryUid}:${key}`;
  const [value, setValue] = useState<T>(() => (entryState.has(k) ? (entryState.get(k) as T) : initial));
  const set = (v: T) => {
    entryState.set(k, v);
    setValue(v);
  };
  return [value, set] as const;
}

/** 详情页滚动容器：挂载时恢复、滚动时记录 */
export function useScrollMemo(entryUid: number, ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || restored.current || !ref.current) return;
    restored.current = true;
    ref.current.scrollTop = nav.readScroll(entryUid);
  }, [ready, entryUid]);
  const onScroll = (e: UIEvent<HTMLDivElement>) =>
    nav.saveScroll(entryUid, e.currentTarget.scrollTop);
  return { ref, onScroll };
}

export interface NavSnapshot {
  current: Entry;
  /** 当前位置往前最近的一级页面 */
  rootPage: RootPage;
  rootEntry: Entry;
  canBack: boolean;
  canForward: boolean;
}

let snapCache: { state: State; snap: NavSnapshot } | null = null;

function snapshot(): NavSnapshot {
  if (snapCache?.state === state) return snapCache.snap;
  const current = state.stack[state.index];
  let rootEntry = current;
  for (let i = state.index; i >= 0; i--) {
    if (state.stack[i].route.kind === "root") {
      rootEntry = state.stack[i];
      break;
    }
  }
  const rootPage =
    rootEntry.route.kind === "root" ? rootEntry.route.page : ("home" as RootPage);
  const snap: NavSnapshot = {
    current,
    rootPage,
    rootEntry,
    canBack: state.index > 0,
    canForward: state.index < state.stack.length - 1,
  };
  snapCache = { state, snap };
  return snap;
}

export function useNav(): NavSnapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    snapshot,
    snapshot,
  );
}
