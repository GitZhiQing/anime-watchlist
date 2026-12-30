import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CornerDownLeft, Loader2, Search } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Cover } from "@/components/subject/Cover";
import { StatusPill } from "@/components/subject/StatusMenu";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { NAV_ITEMS } from "@/components/layout/Sidebar";
import { useLibraryIndex } from "@/app/library-context";
import { nav } from "@/app/nav";
import { quickSearch } from "@/lib/api";
import { SUBJECT_LABELS, titleOf, subtitleOf, type Interest, type SubjectCard } from "@/lib/model";
import { cn } from "@/lib/utils";

let open = false;
const listeners = new Set<() => void>();
function setOpen(v: boolean) {
  open = v;
  listeners.forEach((l) => l());
}
export function openPalette() {
  setOpen(true);
}

type Item =
  | { kind: "subject"; key: string; card: SubjectCard; interest?: Interest | null; group: string }
  | { kind: "page"; key: string; label: string; run: () => void; group: string; icon?: React.ComponentType<{ className?: string }> };

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function CommandPalette() {
  const isOpen = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => open,
  );
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const lib = useLibraryIndex();
  const query = q.trim();
  const debounced = useDebounced(query, 260);

  const remote = useQuery({
    queryKey: ["quick-search", debounced],
    queryFn: () => quickSearch(debounced),
    enabled: isOpen && debounced.length > 0,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!isOpen) setQ("");
  }, [isOpen]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const ql = query.toLowerCase();
    if (!query) {
      for (const e of (lib?.entries ?? []).slice(0, 6)) {
        out.push({ kind: "subject", key: `m${e.subject.id}`, card: e.subject, interest: e.interest, group: "最近更新的收藏" });
      }
      NAV_ITEMS.forEach((n) =>
        out.push({ kind: "page", key: `p${n.page}`, label: n.label, icon: n.icon, run: () => nav.root(n.page), group: "跳转" }),
      );
      out.push({ kind: "page", key: "psettings", label: "设置", run: () => nav.root("settings"), group: "跳转" });
      return out;
    }
    const mine = (lib?.entries ?? [])
      .filter(
        (e) =>
          e.subject.nameCn.toLowerCase().includes(ql) || e.subject.name.toLowerCase().includes(ql),
      )
      .slice(0, 5);
    const mineIds = new Set(mine.map((e) => e.subject.id));
    mine.forEach((e) =>
      out.push({ kind: "subject", key: `m${e.subject.id}`, card: e.subject, interest: e.interest, group: "我的收藏" }),
    );
    for (const s of remote.data ?? []) {
      if (mineIds.has(s.id)) continue;
      out.push({
        kind: "subject",
        key: `r${s.id}`,
        card: s,
        interest: lib?.byId.get(s.id)?.interest,
        group: "Bangumi",
      });
    }
    out.push({
      kind: "page",
      key: "all",
      label: `在发现页搜索 ${query} 的全部结果`,
      icon: ArrowRight,
      run: () => nav.root("discover", query),
      group: "更多",
    });
    return out;
  }, [query, lib, remote.data]);

  useEffect(() => setActive(0), [query, remote.data]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(it: Item | undefined) {
    if (!it) return;
    setOpen(false);
    if (it.kind === "subject") nav.subject(it.card.id);
    else it.run();
  }

  let lastGroup = "";
  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(620px,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-[8px] border-2 border-[var(--panel-line)] bg-popover text-popover-foreground shadow-[6px_6px_0_var(--hard-shadow)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98]"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              setActive((a) => Math.min(items.length - 1, a + 1));
              e.preventDefault();
            } else if (e.key === "ArrowUp") {
              setActive((a) => Math.max(0, a - 1));
              e.preventDefault();
            } else if (e.key === "Enter") {
              run(items[active]);
              e.preventDefault();
            }
          }}
        >
          <DialogPrimitive.Title className="sr-only">搜索</DialogPrimitive.Title>
          <div className="relative border-b-2 border-[var(--line)] p-1.5">
            <Search className="pointer-events-none absolute top-1/2 left-5 size-4.5 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索动画、书籍、游戏，或我的收藏…"
              className="h-10 w-full rounded-[4px] bg-transparent pr-10 pl-10 text-[15px] font-medium placeholder:text-muted-foreground"
            />
            {remote.isFetching && (
              <Loader2 className="absolute top-1/2 right-5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            )}
          </div>
          <div ref={listRef} className="flex-1 overflow-y-auto p-2">
            {items.map((it, i) => {
              const header = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <div key={it.key}>
                  {header && (
                    <div className="px-2.5 pt-2.5 pb-1 font-display text-[11px] font-bold text-muted-foreground">
                      {header}
                    </div>
                  )}
                  <button
                    type="button"
                    data-idx={i}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(it)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-[4px] border-2 border-transparent px-2.5 py-2 text-left transition-colors",
                      i === active &&
                        "border-[var(--btn-line)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--btn-shadow)]",
                    )}
                  >
                    {it.kind === "subject" ? (
                      <>
                        <Cover
                          images={it.card.images}
                          width={200}
                          alt=""
                          fallbackIcon={SUBJECT_ICONS[it.card.type]}
                          className="h-12 w-9 shrink-0 rounded-[3px] border-2 border-[var(--line-strong)]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-sm font-extrabold">{titleOf(it.card)}</div>
                          <div
                            className={cn(
                              "truncate text-xs",
                              i === active ? "text-primary-foreground" : "text-muted-foreground",
                            )}
                          >
                            {SUBJECT_LABELS[it.card.type]}
                            {it.card.date ? ` · ${it.card.date.slice(0, 4)}` : ""}
                            {subtitleOf(it.card) ? ` · ${subtitleOf(it.card)}` : ""}
                          </div>
                        </div>
                        {it.interest && (
                          <StatusPill
                            type={it.interest.type}
                            subjectType={it.card.type}
                            className={cn(
                              i === active &&
                                "rounded-[3px] border-2 border-[var(--btn-line)] bg-card px-1.5 py-0.5 text-card-foreground shadow-[1.5px_1.5px_0_var(--hard-shadow)]",
                            )}
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-[4px] border-2",
                            i === active
                              ? "border-[var(--btn-line)] bg-card text-card-foreground"
                              : "border-[var(--line)] bg-muted",
                          )}
                        >
                          {it.icon ? <it.icon className="size-4" /> : <ArrowRight className="size-4" />}
                        </span>
                        <span className="flex-1 truncate text-sm">{it.label}</span>
                      </>
                    )}
                    {i === active && <CornerDownLeft className="size-3.5 shrink-0" />}
                  </button>
                </div>
              );
            })}
            {query && !remote.isFetching && items.length <= 1 && (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">没有找到相关条目</div>
            )}
          </div>
          <div className="flex items-center gap-4 border-t-2 border-[var(--line)] bg-muted/50 px-4 py-2 font-display text-[11px] font-bold text-muted-foreground">
            <span>↑↓ 选择</span>
            <span>Enter 打开</span>
            <span>Esc 关闭</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
