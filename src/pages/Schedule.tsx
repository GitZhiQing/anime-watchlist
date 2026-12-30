import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarX2 } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PageScroll,
  Section,
  Segmented,
} from "@/components/page";
import { Poster, PosterSkeleton, ScoreText } from "@/components/subject/Poster";
import { useLibraryIndex } from "@/app/library-context";
import { useAuthUser } from "@/hooks/useAuthUser";
import type { CalendarItem } from "@/lib/api";
import { WEEKDAY_LABELS } from "@/lib/model";
import { useCalendar } from "@/lib/queries";
import { cn, compactNumber, isoWeekday } from "@/lib/utils";

type Filter = "all" | "mine";
type View = "day" | "week";

/** 本周某天的日期（周一为一周起点） */
function dateOfWeekday(wd: number) {
  const d = new Date();
  d.setDate(d.getDate() + (wd - isoWeekday(d)));
  return d;
}

export function SchedulePage({ active }: { active: boolean }) {
  const cal = useCalendar(active);
  const lib = useLibraryIndex();
  const { user } = useAuthUser();
  const today = isoWeekday();
  const [day, setDay] = useState(today);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("day");

  const days = useMemo(() => {
    const out: Record<number, CalendarItem[]> = {};
    for (let wd = 1; wd <= 7; wd++) {
      const list = (cal.data?.[wd] ?? []).filter(
        (it) => filter === "all" || lib?.byId.has(it.subject.id),
      );
      out[wd] = list.slice().sort((a, b) => b.watchers - a.watchers);
    }
    return out;
  }, [cal.data, filter, lib]);

  const total = Object.values(days).reduce((n, l) => n + l.length, 0);

  return (
    <PageScroll>
      <PageHeader
        title="新番"
        subtitle={cal.data ? `本周放送 · ${filter === "mine" ? "我收藏的 " : "共 "}${total} 部` : "每周放送"}
        actions={
          <>
            {user && (
              <Segmented
                ariaLabel="筛选"
                size="sm"
                value={filter}
                onChange={setFilter}
                items={[
                  { value: "all", label: "全部" },
                  { value: "mine", label: "我收藏的" },
                ]}
              />
            )}
            <Segmented
              ariaLabel="显示范围"
              size="sm"
              value={view}
              onChange={setView}
              items={[
                { value: "day", label: "单日" },
                { value: "week", label: "整周" },
              ]}
            />
          </>
        }
      />

      {cal.error && !cal.data ? (
        <ErrorState error={cal.error} onRetry={() => void cal.refetch()} />
      ) : view === "day" ? (
        <>
          <div className="mb-6 grid grid-cols-7 overflow-hidden rounded-[6px] border-2 border-[var(--panel-line)] bg-card shadow-[4px_4px_0_var(--hard-shadow)]">
            {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
              const d = dateOfWeekday(wd);
              const selected = wd === day;
              const isToday = wd === today;
              return (
                <button
                  key={wd}
                  type="button"
                  onClick={() => setDay(wd)}
                  aria-pressed={selected}
                  className={cn(
                    "relative flex flex-col items-center border-r border-[var(--line)] py-3 transition-colors last:border-r-0",
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-accent/60",
                  )}
                >
                  <span
                    className={cn(
                      "font-display text-[13px] font-extrabold",
                      isToday && !selected && "text-accent-foreground",
                    )}
                  >
                    {isToday ? "今天" : WEEKDAY_LABELS[wd]}
                  </span>
                  <span className={cn("mt-1 text-[12px] font-semibold tabular-nums", !selected && "text-muted-foreground")}>
                    {d.getMonth() + 1}/{d.getDate()} · {days[wd]?.length ?? 0} 部
                  </span>
                  {isToday && !selected && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-[1px] border border-[var(--btn-line)] bg-[var(--yellow)]" />
                  )}
                </button>
              );
            })}
          </div>
          {cal.isPending ? (
            <PosterSkeleton count={14} />
          ) : (days[day]?.length ?? 0) === 0 ? (
            <EmptyState
              icon={CalendarX2}
              title={filter === "mine" ? "这天没有你收藏的番" : "这天没有放送"}
            />
          ) : (
            <DayGrid items={days[day]} />
          )}
        </>
      ) : cal.isPending ? (
        <PosterSkeleton count={14} />
      ) : (
        <WeekView days={days} today={today} active={active} />
      )}
    </PageScroll>
  );
}

function DayGrid({ items }: { items: CalendarItem[] }) {
  return (
    <div className="poster-grid">
      {items.map((it) => (
        <Poster
          key={it.subject.id}
          card={it.subject}
          caption={
            <span className="inline-flex items-center gap-2">
              <span>{compactNumber(it.watchers)} 人在看</span>
              {it.subject.score ? <ScoreText score={it.subject.score} /> : null}
            </span>
          }
        />
      ))}
    </div>
  );
}

function WeekView({
  days,
  today,
  active,
}: {
  days: Record<number, CalendarItem[]>;
  today: number;
  active: boolean;
}) {
  const todayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) todayRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [active]);
  return (
    <>
      {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
        const d = dateOfWeekday(wd);
        return (
          <div key={wd} ref={wd === today ? todayRef : undefined} className="scroll-mt-4">
            <Section
              title={
                <span className={cn(wd === today && "text-primary")}>
                  {WEEKDAY_LABELS[wd]}
                  {wd === today && " · 今天"}
                </span>
              }
              count={days[wd]?.length ?? 0}
              hint={`${d.getMonth() + 1}月${d.getDate()}日`}
            >
              {(days[wd]?.length ?? 0) === 0 ? (
                <div className="text-sm text-muted-foreground">没有放送</div>
              ) : (
                <DayGrid items={days[wd]} />
              )}
            </Section>
          </div>
        );
      })}
    </>
  );
}
