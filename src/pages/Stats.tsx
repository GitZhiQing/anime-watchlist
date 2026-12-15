import { useMemo } from "react";
import { ChartPie, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageHeader, PageScroll, Spinner } from "@/components/page";
import { STATUS_VISUAL } from "@/components/subject/meta";
import { nav } from "@/app/nav";
import { useLibraryIndex } from "@/app/library-context";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useLibrary } from "@/lib/queries";
import { computeStats, type Bar } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { CollectionType } from "@/types/bgm";

export function StatsPage() {
  const { user } = useAuthUser();
  const lib = useLibraryIndex();
  const q = useLibrary();
  const s = useMemo(() => (lib ? computeStats(lib.entries) : null), [lib]);

  if (!user)
    return (
      <PageScroll>
        <PageHeader title="统计" />
        <EmptyState
          icon={ChartPie}
          title="登录后生成你的追番数据"
          action={
            <Button onClick={() => nav.root("settings")}>
              <LogIn className="size-4" />
              登录 Bangumi
            </Button>
          }
        />
      </PageScroll>
    );

  if (q.error && !s)
    return (
      <PageScroll>
        <PageHeader title="统计" />
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </PageScroll>
    );
  if (!s) return <Spinner />;

  const diff = s.myAvg != null && s.communityAvg != null ? s.myAvg - s.communityAvg : null;
  const maxRate = Math.max(1, ...s.rateBars.map((b) => b.value));
  const maxYear = Math.max(1, ...s.yearBars.map((b) => b.value));

  return (
    <PageScroll className="max-w-[1100px]">
      <PageHeader title="统计" subtitle="根据你的 Bangumi 收藏实时计算" />

      <div className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border shadow-panel lg:grid-cols-4">
        <Kpi label="收藏" value={s.total} unit="部" />
        <Kpi label="看过的话数" value={s.episodesWatched} unit="话" sub={`约 ${s.hoursEstimate} 小时`} />
        <Kpi
          label="我的平均分"
          value={s.myAvg != null ? s.myAvg.toFixed(2) : "—"}
          sub={s.communityAvg != null ? `同批条目站内均分 ${s.communityAvg.toFixed(2)}` : `${s.ratedCount} 部已评分`}
        />
        <Kpi
          label="今年看完"
          value={s.doneThisYear}
          unit="部"
          sub={
            diff != null
              ? diff > 0.3
                ? `打分比大众宽松 ${diff.toFixed(1)}`
                : diff < -0.3
                  ? `打分比大众严格 ${(-diff).toFixed(1)}`
                  : "打分和大众差不多"
              : undefined
          }
        />
      </div>

      <div className="mb-8 grid gap-3 md:grid-cols-2">
        <Panel title="收藏状态">
          <StackBar bars={s.byStatus} />
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
            {s.byStatus.map((b) => (
              <LegendRow key={b.key} bar={b} dot={STATUS_VISUAL[Number(b.key) as CollectionType].dot} total={s.total} />
            ))}
          </div>
        </Panel>
        <Panel title="条目类型">
          <div className="space-y-2.5">
            {s.byType.map((b) => (
              <HBar key={b.key} bar={b} max={s.total} />
            ))}
          </div>
        </Panel>
      </div>

      <div className="mb-8 grid gap-3 md:grid-cols-[3fr_2fr]">
        <Panel title="我的评分分布" hint={`${s.ratedCount} 部已评分`}>
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label="评分分布直方图">
            {s.rateBars.map((b) => (
              <div key={b.key} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] text-muted-foreground tabular-nums">{b.value || ""}</span>
                <div
                  className="w-full rounded-t-xs bg-primary/80 transition-[height]"
                  style={{ height: `${(b.value / maxRate) * 112}px`, minHeight: b.value ? 3 : 0 }}
                />
                <span className="text-xs text-muted-foreground tabular-nums">{b.label}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="口味画像" hint="看过与在看里最常见的标签">
          {s.topTags.length === 0 ? (
            <div className="text-sm text-muted-foreground">数据不足</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {s.topTags.map((t, i) => (
                <span
                  key={t.key}
                  className={cn(
                    "rounded-sm px-2.5 py-1 text-[12px]",
                    i < 3 ? "bg-primary/15 font-medium text-primary" : "bg-muted text-foreground/80",
                  )}
                >
                  {t.label}
                  <span className="ml-1 opacity-60 tabular-nums">{t.value}</span>
                </span>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="开播年份" hint="收藏条目按开播年份分布">
        <div className="flex h-36 items-end gap-1" role="img" aria-label="开播年份分布">
          {s.yearBars.map((b) => (
            <div key={b.key} className="group flex min-w-0 flex-1 flex-col items-center gap-1" title={`${b.label}：${b.value} 部`}>
              <span className="text-[10px] text-muted-foreground opacity-0 tabular-nums group-hover:opacity-100">
                {b.value}
              </span>
              <div
                className="w-full rounded-t bg-foreground/25 transition-colors group-hover:bg-primary"
                style={{ height: `${(b.value / maxYear) * 100}px`, minHeight: 2 }}
              />
              <span className="w-full truncate text-center text-[10px] text-muted-foreground tabular-nums">
                {b.label.length === 4 ? `'${b.label.slice(2)}` : b.label}
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </PageScroll>
  );
}

function Kpi({
  label,
  value,
  unit,
  sub,
}: {
  label: string;
  value: number | string;
  unit?: string;
  sub?: string;
}) {
  return (
    <div className="min-w-0 bg-card p-5">
      <div className="text-[12px] text-muted-foreground">{label}</div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[28px] leading-none font-semibold tabular-nums">{value}</span>
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>
      {sub && <div className="mt-1.5 truncate text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-5 shadow-panel">
      <div className="mb-4 flex items-baseline gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function StackBar({ bars }: { bars: Bar[] }) {
  const total = bars.reduce((n, b) => n + b.value, 0) || 1;
  return (
    <div className="flex h-3 overflow-hidden rounded-xs bg-muted">
      {bars.map((b) =>
        b.value ? (
          <div
            key={b.key}
            className={STATUS_VISUAL[Number(b.key) as CollectionType].dot}
            style={{ width: `${(b.value / total) * 100}%` }}
            title={`${b.label} ${b.value}`}
          />
        ) : null,
      )}
    </div>
  );
}

function LegendRow({ bar, dot, total }: { bar: Bar; dot: string; total: number }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={cn("size-2 rounded-full", dot)} />
      <span>{bar.label}</span>
      <span className="ml-auto font-medium tabular-nums">{bar.value}</span>
      <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
        {total ? Math.round((bar.value / total) * 100) : 0}%
      </span>
    </div>
  );
}

function HBar({ bar, max }: { bar: Bar; max: number }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-12 shrink-0 text-muted-foreground">{bar.label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-xs bg-muted">
        <div className="h-full bg-primary/80" style={{ width: `${(bar.value / Math.max(1, max)) * 100}%` }} />
      </div>
      <span className="w-8 text-right font-medium tabular-nums">{bar.value}</span>
    </div>
  );
}
