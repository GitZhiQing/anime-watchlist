import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, Compass, LogIn, PlayCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageScroll, Section } from "@/components/page";
import { Cover } from "@/components/subject/Cover";
import { SubjectContextMenu } from "@/components/subject/SubjectContextMenu";
import { useHoverPrefetch } from "@/hooks/useHoverPrefetch";
import { titleOf, type SubjectCard } from "@/lib/model";
import { usePrefs } from "@/lib/prefs";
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
const cardGrid = "grid grid-cols-[repeat(auto-fill,minmax(330px,1fr))] gap-[16px]";

function todayText() {
  const d = new Date();
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[isoWeekday(d)]}`;
}

/** 只复用片单里的封面，不额外拉推荐数据。优先项居中，其余从中心向两侧铺开。 */
function WatchBanner({ cards, children }: { cards: SubjectCard[]; children: ReactNode }) {
  const [prefs] = usePrefs();
  const covers = cards.filter((c) => c.images && !(c.nsfw && prefs.blurNsfw)).slice(0, 5);
  return (
    <header className="watch-banner">
      <div className="relative z-10 w-fit">{children}</div>
      <div className="watch-covers">
        {covers.length === 0 && <img className="watch-mascot" src="/logo.svg" alt="" />}
        {covers.map((card, i) => (
          <BannerCover
            key={card.id}
            card={card}
            index={i}
            slot={(i % 2 ? -1 : 1) * Math.ceil(i / 2) + (covers.length % 2 ? 0 : 0.5)}
          />
        ))}
      </div>
    </header>
  );
}

function BannerCover({ card, slot, index }: { card: SubjectCard; slot: number; index: number }) {
  const hover = useHoverPrefetch(card.id);
  const title = titleOf(card);
  return (
    <SubjectContextMenu card={card}>
      <button
        type="button"
        {...hover}
        title={title}
        aria-label={`查看${title}`}
        onClick={() => nav.subject(card.id)}
        className="banner-cover"
        style={{ "--slot": slot, "--depth": Math.abs(slot), "--order": 5 - index } as CSSProperties}
      >
        <Cover images={card.images} width={200} alt="" className="size-full rounded-md" />
      </button>
    </SubjectContextMenu>
  );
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

  const featured = [...groups.available, ...groups.waiting, ...groups.finished].map((r) => r.entry.subject);

  return (
    <PageScroll className="pt-2">
      <WatchBanner cards={featured}>
        <div className="flex items-center gap-2 text-[13px] font-medium text-foreground/75 tabular-nums">
          <CalendarDays className="size-4" />
          {todayText()}
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-0.5 hover:bg-foreground/10"
            title="刷新进度"
            aria-label="刷新进度"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await refresh().finally(() => setRefreshing(false));
            }}
          >
            <RotateCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
          </Button>
        </div>
        <h1 className="page-title my-2.5 text-[32px] leading-tight font-black tracking-wide">我的追番</h1>
        <div className="flex items-baseline gap-4 text-[13px] font-medium text-foreground/80 tabular-nums">
          {watching.isPending ? "正在读取进度…" : !watching.data ? "暂时无法读取进度" : (
            <>
              <span>今日更新 <b className="text-[17px] text-primary">{todayCount}</b> 部</span>
              <span className="border-l border-foreground/20 pl-4 leading-none">还有 <b className="text-[17px] text-foreground">{behindEps}</b> 话待看</span>
            </>
          )}
        </div>
      </WatchBanner>

      {watching.error && !watching.data && (
        <ErrorState error={watching.error} onRetry={() => void watching.refetch()} className="mb-6" />
      )}

      {watching.isPending ? (
        <div className={cardGrid}>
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
              <div className={cardGrid}>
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
    <div className={cardGrid}>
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
    <PageScroll className="pt-2">
      <WatchBanner cards={list.map((item) => item.subject)}>
        <h1 className="page-title text-[27px] font-black tracking-wide">追番计划</h1>
        <p className="mt-1 text-[13px] text-foreground/80">登录后，接着上一话看下去。</p>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => nav.root("settings")}>
            <LogIn className="size-4" />登录 Bangumi
          </Button>
          <Button variant="ghost" className="hover:bg-foreground/10" onClick={() => nav.root("discover")}>
            先随便逛逛
          </Button>
        </div>
      </WatchBanner>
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
