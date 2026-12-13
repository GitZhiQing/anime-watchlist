import { useMemo, useState } from "react";
import { CalendarDays, Compass, LogIn, PlayCircle, RotateCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PageScroll,
  Section,
} from "@/components/page";
import { Poster, PosterSkeleton } from "@/components/subject/Poster";
import { CounterCard, ProgressCard, ProgressCardSkeleton } from "@/components/subject/ProgressCard";
import { useSetStatus } from "@/components/subject/StatusMenu";
import { useHomeProgress, type ProgressRow } from "@/app/home-progress";
import { useLibraryIndex } from "@/app/library-context";
import { nav } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useCalendar, useRefreshMine } from "@/lib/queries";
import { compactNumber, isoWeekday } from "@/lib/utils";
import { CollectionType } from "@/types/bgm";

const WEEK = ["", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"];

function todayText() {
  const d = new Date();
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[isoWeekday(d)]}`;
}

/** 继续观看排序：今日更新 > 最新可看的一话越新越前 > 最近动过 */
function sortAvailable(a: ProgressRow, b: ProgressRow) {
  if (a.progress.airsToday !== b.progress.airsToday) return a.progress.airsToday ? -1 : 1;
  const fa = a.progress.freshest ?? "";
  const fb = b.progress.freshest ?? "";
  if (fa !== fb) return fa < fb ? 1 : -1;
  return b.entry.interest.updatedAt - a.entry.interest.updatedAt;
}

export function HomePage({ active }: { active: boolean }) {
  const { user, loading } = useAuthUser();
  if (loading) return null;
  return user ? <MyHome active={active} /> : <GuestHome active={active} />;
}

function MyHome({ active }: { active: boolean }) {
  const { watching, rows, others, todayCount, behindEps } = useHomeProgress(true);
  const refresh = useRefreshMine();
  const [refreshing, setRefreshing] = useState(false);

  const groups = useMemo(() => {
    const available = rows.filter((r) => r.bucket === "available").sort(sortAvailable);
    const waiting = rows
      .filter((r) => r.bucket === "waiting")
      .sort((a, b) => (a.progress.nextAirdate ?? "9").localeCompare(b.progress.nextAirdate ?? "9"));
    const finished = rows.filter((r) => r.bucket === "finished");
    return { available, waiting, finished };
  }, [rows]);

  const subtitle = (
    <span>
      {todayText()}
      {todayCount > 0 && (
        <>
          {" · "}
          <span className="font-medium text-primary">{todayCount} 部今天更新</span>
        </>
      )}
      {behindEps > 0 && ` · ${behindEps} 话待看`}
    </span>
  );

  return (
    <PageScroll>
      <PageHeader
        title="追番"
        subtitle={subtitle}
        actions={
          <Button
            variant="ghost"
            size="sm"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await refresh().finally(() => setRefreshing(false));
            }}
          >
            <RotateCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
            刷新
          </Button>
        }
      />

      {watching.error && !watching.data && (
        <ErrorState error={watching.error} onRetry={() => void watching.refetch()} className="mb-6" />
      )}

      {watching.isPending ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <ProgressCardSkeleton key={i} />
          ))}
        </div>
      ) : rows.length === 0 && others.length === 0 ? (
        <EmptyState
          icon={PlayCircle}
          title="还没有在看的番"
          description="在时间表或发现页找到想追的番，标记为「在看」后，这里会告诉你下一话看什么、今天谁更新了。"
          action={
            <>
              <Button onClick={() => nav.root("schedule")}>
                <CalendarDays className="size-4" />
                看看本季新番
              </Button>
              <Button variant="outline" onClick={() => nav.root("discover")}>
                <Compass className="size-4" />
                去发现
              </Button>
            </>
          }
        />
      ) : (
        <>
          {groups.available.length > 0 && (
            <Section title="继续观看" count={groups.available.length}>
              <CardGrid rows={groups.available} />
            </Section>
          )}
          {groups.waiting.length > 0 && (
            <Section title="等待更新" count={groups.waiting.length} hint="已追上最新一话">
              <CardGrid rows={groups.waiting} />
            </Section>
          )}
          {groups.finished.length > 0 && (
            <Section title="已追完" count={groups.finished.length} hint="可以移到「看过」并打个分">
              <CardGrid rows={groups.finished} />
            </Section>
          )}
          {others.length > 0 && (
            <Section title="在读 · 在玩 · 在听" count={others.length}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-3">
                {others.map((e) => (
                  <CounterCard key={e.subject.id} entry={e} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}

      <WishAiring enabled={active} />
    </PageScroll>
  );
}

function CardGrid({ rows }: { rows: ProgressRow[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-3">
      {rows.map((r) => (
        <ProgressCard key={r.entry.subject.id} row={r} />
      ))}
    </div>
  );
}

/** 想看列表里正在放送的番：一键开追 */
function WishAiring({ enabled }: { enabled: boolean }) {
  const lib = useLibraryIndex();
  const cal = useCalendar(enabled || !!lib);
  const setStatus = useSetStatus();
  const items = useMemo(() => {
    if (!cal.data || !lib) return [];
    const out = [];
    for (const list of Object.values(cal.data)) {
      for (const it of list) {
        const mine = lib.byId.get(it.subject.id);
        if (mine?.interest.type === CollectionType.Wish) out.push({ ...it, interest: mine.interest });
      }
    }
    return out.sort((a, b) => b.watchers - a.watchers);
  }, [cal.data, lib]);
  if (items.length === 0) return null;
  return (
    <Section title="想看 · 正在放送" count={items.length} hint="这些在你的想看里，而且正在播">
      <div className="poster-grid">
        {items.slice(0, 14).map((it) => (
          <div key={it.subject.id}>
            <Poster
              card={it.subject}
              caption={<span>{compactNumber(it.watchers)} 人在看</span>}
            />
            <Button
              size="xs"
              variant="secondary"
              className="mt-1.5 w-full"
              onClick={() => setStatus(it.subject, CollectionType.Doing, it.interest)}
            >
              开始追
            </Button>
          </div>
        ))}
      </div>
    </Section>
  );
}

function GuestHome({ active }: { active: boolean }) {
  const cal = useCalendar(active);
  const today = isoWeekday();
  const list = (cal.data?.[today] ?? []).slice().sort((a, b) => b.watchers - a.watchers);
  return (
    <PageScroll>
      <div className="relative mb-10 overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/20 via-primary/5 to-transparent p-8">
        <Sparkles className="absolute -top-4 -right-4 size-40 text-primary/10" strokeWidth={1} />
        <div className="relative max-w-xl">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">把追番这件事交给它</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            登录 Bangumi 账号后，这里会列出你在看的每一部番：下一话是什么、今天谁更新了、落后了几话——点一下就记下进度，和
            Bangumi 网页实时同步。
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={() => nav.root("settings")}>
              <LogIn className="size-4" />
              登录 Bangumi
            </Button>
            <Button variant="outline" onClick={() => nav.root("discover")}>
              先随便逛逛
            </Button>
          </div>
        </div>
      </div>
      <Section title="今日放送" count={list.length || undefined} hint={todayText()}>
        {cal.isPending ? (
          <PosterSkeleton count={14} />
        ) : cal.error ? (
          <ErrorState error={cal.error} onRetry={() => void cal.refetch()} />
        ) : (
          <div className="poster-grid">
            {list.map((it) => (
              <Poster
                key={it.subject.id}
                card={it.subject}
                caption={<span>{compactNumber(it.watchers)} 人在看</span>}
              />
            ))}
          </div>
        )}
      </Section>
    </PageScroll>
  );
}
