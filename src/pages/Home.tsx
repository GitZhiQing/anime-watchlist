import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, Compass, Heart, LogIn, PlayCircle, RotateCw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageScroll, Section } from "@/components/page";
import { Cover } from "@/components/subject/Cover";
import { SubjectContextMenu } from "@/components/subject/SubjectContextMenu";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { useHoverPrefetch } from "@/hooks/useHoverPrefetch";
import { WEEKDAY_LABELS, titleOf, type Interest, type SubjectCard } from "@/lib/model";
import { usePrefs } from "@/lib/prefs";
import { Poster, PosterSkeleton } from "@/components/subject/Poster";
import { CounterCard, ProgressCard, ProgressCardSkeleton } from "@/components/subject/ProgressCard";
import { useSetStatus } from "@/components/subject/StatusMenu";
import { useHomeProgress, type ProgressRow } from "@/app/home-progress";
import { useLibraryIndex } from "@/app/library-context";
import { nav } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useCalendar, useRefreshMine } from "@/lib/queries";
import { compactNumber, dayKey, daysBetween, isoWeekday } from "@/lib/utils";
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
        <Cover images={card.images} width={200} alt="" className="size-full rounded-[2px]" />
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
        <div className="watch-date flex w-fit -rotate-[0.8deg] items-center gap-2 rounded-[3px] border-2 border-[var(--ink)] bg-[var(--yellow)] px-2 py-1 text-[13px] font-bold text-[#1a1004] shadow-[2px_2px_0_var(--hard-shadow)] tabular-nums">
          <CalendarDays className="size-4" />
          {todayText()}
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-0.5 text-[#1a1004] hover:bg-black/10"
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
        <h1 className="page-title my-2.5 inline-flex -rotate-[1.2deg] border-2 border-[var(--ink)] bg-[var(--onair-pink)] px-3 pt-1 pb-1.5 text-[30px] leading-tight font-black tracking-tight text-[#16050c] shadow-[4px_4px_0_var(--btn-shadow)]">
          我的追番
        </h1>
        <div className="flex items-baseline gap-4 text-[13px] font-semibold text-foreground/85 tabular-nums">
          {watching.isPending ? "正在读取进度…" : !watching.data ? "暂时无法读取进度" : (
            <>
              <span>今日更新 <b className="font-display text-[17px] font-black text-accent-foreground">{todayCount}</b> 部</span>
              <span className="border-l-2 border-foreground/20 pl-4 leading-none">还有 <b className="font-display text-[17px] font-black text-foreground">{behindEps}</b> 话待看</span>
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
          description="在新番或发现页找到想追的番，把它设为在看后，这里会告诉你下一话看什么、今天谁更新了。"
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
            <Section title="已追完" count={groups.finished.length} hint="可以标为看过并打个分">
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
    <Section
      title="想看 · 正在放送"
      count={items.length}
      hint={
        <>
          开追后自动进入<span className="font-semibold text-foreground/80">继续观看</span>
        </>
      }
    >
      <div className={cardGrid}>
        {items.slice(0, 14).map((it) => (
          <WishAiringCard
            key={it.subject.id}
            card={it.subject}
            watchers={it.watchers}
            interest={it.interest}
          />
        ))}
      </div>
    </Section>
  );
}

/** 按开播日 + 周更估算已播话数；算不出来时返回 null */
function airedEpisodes(card: SubjectCard): number | null {
  if (!card.date || !card.eps) return null;
  const days = daysBetween(card.date, dayKey());
  if (days < 0) return 0;
  return Math.min(card.eps, Math.floor(days / 7) + 1);
}

/** 想看里正在放送的番：与「继续观看」同一套横向卡片，可直接开追 */
function WishAiringCard({
  card,
  watchers,
  interest,
}: {
  card: SubjectCard;
  watchers: number;
  interest: Interest;
}) {
  const setStatus = useSetStatus();
  const hover = useHoverPrefetch(card.id);
  const [prefs] = usePrefs();
  const title = titleOf(card);
  const todayAiring = card.airWeekday === isoWeekday();
  const weekly = card.airWeekday ? `每${WEEKDAY_LABELS[card.airWeekday]}更新` : "放送中";
  const aired = airedEpisodes(card);
  const progressText = !card.eps
    ? null
    : aired != null && aired > 0 && aired < card.eps
      ? `已播 ${aired} / ${card.eps} 话`
      : `全 ${card.eps} 话`;

  return (
    <SubjectContextMenu card={card}>
      <div
        {...hover}
        className="group flex min-h-[134px] min-w-0 gap-0 rounded-[6px] border-2 border-[var(--panel-line)] bg-card shadow-[4px_4px_0_var(--hard-shadow)] transition-[box-shadow,border-color] hover:border-primary hover:shadow-[6px_6px_0_var(--hard-shadow)]"
      >
        <button
          type="button"
          onClick={() => nav.subject(card.id)}
          aria-label={title}
          className="relative m-2 mr-0 w-[84px] shrink-0 self-stretch overflow-hidden rounded-[3px] border-2 border-[var(--line-strong)] bg-muted"
        >
          <Cover
            images={card.images}
            width={200}
            alt={title}
            blur={card.nsfw && prefs.blurNsfw}
            fallbackIcon={SUBJECT_ICONS[card.type]}
            className="absolute inset-0 size-full"
            imgClassName="motion-safe:transition-transform motion-safe:group-hover:scale-105"
          />
        </button>
        <div className="flex min-w-0 flex-1 flex-col py-2.5 pr-3 pl-2">
          <button
            type="button"
            onClick={() => nav.subject(card.id)}
            title={title}
            className="truncate text-left font-display text-[14.5px] font-extrabold tracking-tight hover:text-accent-foreground"
          >
            {title}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-4 text-muted-foreground tabular-nums">
            {todayAiring ? (
              <span className="inline-flex items-center gap-1 font-bold text-accent-foreground">
                <span className="size-[5px] rounded-[1px] bg-current" />
                今日更新
              </span>
            ) : (
              <span className="font-semibold">{weekly}</span>
            )}
            {progressText && (
              <>
                <span className="opacity-40">·</span>
                <span className="font-semibold">{progressText}</span>
              </>
            )}
            {card.score ? (
              <>
                <span className="opacity-40">·</span>
                <span className="inline-flex items-center gap-0.5 font-bold text-foreground/85">
                  <Star className="size-3 fill-star text-star" />
                  {card.score.toFixed(1)}
                </span>
              </>
            ) : null}
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            <span className="inline-flex min-w-0 items-center gap-1 text-[12px] font-semibold whitespace-nowrap text-muted-foreground">
              <Heart className="size-3.5 shrink-0 fill-current text-st-wish" />
              <span className="truncate">想看 · {compactNumber(watchers)} 人在看</span>
            </span>
            <Button
              size="sm"
              className="h-[31px] shrink-0 border-2 px-2.5 font-extrabold"
              onClick={() => setStatus(card, CollectionType.Doing, interest)}
            >
              <PlayCircle className="size-3.5" />
              开始追
            </Button>
          </div>
        </div>
      </div>
    </SubjectContextMenu>
  );
}

function GuestHome({ active }: { active: boolean }) {
  const cal = useCalendar(active);
  const today = isoWeekday();
  const list = (cal.data?.[today] ?? []).slice().sort((a, b) => b.watchers - a.watchers);
  return (
    <PageScroll className="pt-2">
      <WatchBanner cards={list.map((item) => item.subject)}>
        <h1 className="page-title inline-flex -rotate-[1.2deg] border-2 border-[var(--ink)] bg-[var(--onair-pink)] px-3 pt-1 pb-1.5 text-[28px] leading-tight font-black tracking-tight text-[#16050c] shadow-[4px_4px_0_var(--btn-shadow)]">
          追番计划
        </h1>
        <p className="mt-2 text-[13px] font-semibold text-foreground/85">登录后，接着上一话看下去。</p>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => nav.root("settings")}>
            <LogIn className="size-4" />登录 Bangumi
          </Button>
          <Button variant="ghost" className="hover:bg-accent" onClick={() => nav.root("discover")}>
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
