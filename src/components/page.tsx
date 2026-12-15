import { forwardRef, useEffect, useRef, type ReactNode } from "react";
import { AlertCircle, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** 页面滚动容器（每个页面一个，宽度自适应 + 统一内边距） */
export const PageScroll = forwardRef<
  HTMLDivElement,
  { children: ReactNode; className?: string; onScroll?: React.UIEventHandler<HTMLDivElement> }
>(function PageScroll({ children, className, onScroll }, ref) {
  return (
    <div ref={ref} onScroll={onScroll} className="h-full overflow-y-auto overflow-x-hidden">
      <div className={cn("mx-auto w-full max-w-[1480px] px-8 pt-6 pb-16", className)}>{children}</div>
    </div>
  );
});

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-6 flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <h1 className="page-title text-[27px] leading-tight font-bold">{title}</h1>
        {subtitle && <div className="mt-1.5 text-[13px] text-muted-foreground tabular-nums">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  count,
  hint,
  action,
  children,
  className,
}: {
  title: ReactNode;
  count?: number;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mb-10", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="section-title text-[17px] font-bold">{title}</h2>
          {count != null && <span className="text-[14px] font-semibold text-muted-foreground tabular-nums">{count}</span>}
          {hint && <span className="ml-1 text-[12px] text-muted-foreground">{hint}</span>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-16 text-center", className)}>
      {Icon && <Icon className="mb-4 size-9 text-muted-foreground" strokeWidth={1.5} />}
      <div className="text-[15px] font-medium">{title}</div>
      {description && (
        <div className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</div>
      )}
      {action && <div className="mt-5 flex gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm",
        className,
      )}
    >
      <AlertCircle className="size-4 shrink-0 text-destructive" />
      <span className="min-w-0 flex-1 truncate">
        加载失败：{error instanceof Error ? error.message : String(error)}
      </span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCw className="size-3.5" />
          重试
        </Button>
      )}
    </div>
  );
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <div role="status" className={cn("flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground", className)}>
      <Loader2 className="size-4 animate-spin" />
      {label ?? "加载中…"}
    </div>
  );
}

export interface SegItem<T extends string | number> {
  value: T;
  label: ReactNode;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

/** 分段控件（tablist 语义，左右方向键切换） */
export function Segmented<T extends string | number>({
  items,
  value,
  onChange,
  size = "default",
  appearance = "segment",
  className,
  ariaLabel,
}: {
  items: SegItem<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "default";
  appearance?: "segment" | "line";
  className?: string;
  ariaLabel?: string;
}) {
  const line = appearance === "line";
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center",
        line ? "gap-5" : "gap-0.5 rounded-lg border bg-muted/60 p-0.5",
        className,
      )}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        const i = items.findIndex((x) => x.value === value);
        const n = items[(i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
        onChange(n.value);
        e.preventDefault();
      }}
    >
      {items.map((it) => {
        const active = it.value === value;
        const Icon = it.icon;
        return (
          <button
            key={String(it.value)}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(it.value)}
            className={cn(
              "inline-flex items-center gap-1.5 font-medium whitespace-nowrap transition-colors",
              line
                ? "-mb-px h-11 border-b-2 border-transparent text-[13.5px]"
                : cn("rounded-sm", size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]"),
              !active && "text-muted-foreground hover:text-foreground",
              active && (line
                ? "border-primary font-semibold text-foreground"
                : "bg-card text-foreground shadow-xs ring-1 ring-border dark:bg-secondary"),
            )}
          >
            {Icon && <Icon className="size-3.5" />}
            {it.label}
            {it.count != null && (
              <span className={cn("text-[11px] tabular-nums", active ? "text-muted-foreground" : "opacity-70")}>
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** 次级筛选：仅选中项有浅色底，不为每一项加边框。 */
export function Chip({
  active,
  onClick,
  children,
  count,
  className,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  count?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-[12px] whitespace-nowrap transition-colors",
        active
          ? "bg-accent font-medium text-accent-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {children}
      {count != null && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  );
}

/** 无限滚动触底哨兵：进入视口自动加载，按钮兜底 */
export function LoadMore({
  hasMore,
  loading,
  onMore,
}: {
  hasMore: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  const busy = useRef(loading);
  busy.current = loading;
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting) && !busy.current) cb.current();
      },
      { rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
    // loading 变化时重建观察者：加载完哨兵仍在视口内会立即再次触发
  }, [hasMore, loading]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex justify-center py-8">
      <Button variant="ghost" size="sm" onClick={onMore} disabled={loading}>
        {loading ? <Loader2 className="size-3.5 animate-spin" /> : null}
        {loading ? "加载中…" : "加载更多"}
      </Button>
    </div>
  );
}
