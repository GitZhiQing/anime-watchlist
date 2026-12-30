import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  FileQuestion,
  Lock,
  MessageSquare,
  Search,
  SearchX,
  Star,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorState, LoadMore, Spinner } from "@/components/page";
import { ExternalLinkButton } from "@/components/ExternalLinkButton";
import { openLightbox } from "@/components/Lightbox";
import { Cover } from "@/components/subject/Cover";
import { EpisodeGrid } from "@/components/subject/EpisodeGrid";
import { Poster, ScoreText } from "@/components/subject/Poster";
import { ProgressBar } from "@/components/subject/ProgressCard";
import { RatingInput } from "@/components/subject/RatingInput";
import { RichText } from "@/components/subject/RichText";
import { StatusDropdown, StatusPill } from "@/components/subject/StatusMenu";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { useEpisodeActions } from "@/components/subject/episode-actions";
import { useMyInterest } from "@/app/library-context";
import { nav, useEntryState, useScrollMemo } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import type { SubjectHome } from "@/lib/api";
import { BgmError } from "@/lib/bgm";
import { resolveCoverSrc } from "@/lib/cover";
import {
  RATING_LABELS,
  ROLE_LABELS,
  SUBJECT_LABELS,
  WEEKDAY_LABELS,
  bgmSubjectUrl,
  epCode,
  epTitle,
  isEpisodic,
  statusLabel,
  subtitleOf,
  titleOf,
  type CharacterItem,
  type Ep,
  type Interest,
  type StaffItem,
  type SubjectDetail,
} from "@/lib/model";
import { computeProgress, isAired, mainEpisodes } from "@/lib/progress";
import { usePrefs } from "@/lib/prefs";
import { useComments, useEpisodes, useSaveInterest, useSubjectHome } from "@/lib/queries";
import { knownInterest, useSyncing } from "@/lib/writes";
import { cn, compactNumber, dayKey, relativeDay, timeAgo } from "@/lib/utils";
import { EpisodeStatus, SubjectType } from "@/types/bgm";

type Tab = "overview" | "episodes" | "characters" | "staff" | "relations" | "comments";

export function SubjectPage({ id, entryUid }: { id: number; entryUid: number }) {
  const q = useSubjectHome(id);
  const { ref, onScroll } = useScrollMemo(entryUid, !!q.data);
  const [tab, setTab] = useEntryState<Tab>(entryUid, "tab", "overview");

  return (
    <div ref={ref} onScroll={onScroll} className="h-full overflow-y-auto overflow-x-hidden">
      {q.isPending ? (
        <HeroSkeleton />
      ) : q.error ? (
        <div className="mx-auto max-w-[1180px] px-8 pt-10">
          {q.error instanceof BgmError && q.error.status === 404 ? (
            <EmptyState icon={FileQuestion} title="条目不存在或已被删除" />
          ) : (
            <ErrorState error={q.error} onRetry={() => void q.refetch()} />
          )}
        </div>
      ) : (
        <Loaded home={q.data} entryUid={entryUid} tab={tab} setTab={setTab} />
      )}
    </div>
  );
}

function Loaded({ home, entryUid, tab, setTab }: {
  home: SubjectHome;
  entryUid: number;
  tab: Tab;
  setTab: (t: Tab) => void;
}) {
  const s = home.subject;
  const [prefs] = usePrefs();
  const libInterest = useMyInterest(s.id);
  const interest = home.interest ?? libInterest;
  const episodic = isEpisodic(s.type);
  const fullEps = useEpisodes(s.id, episodic && (home.episodesTruncated || !home.rich));
  const eps = (fullEps.data && fullEps.data.length ? fullEps.data : home.episodes) ?? [];

  const tabs: { key: Tab; label: string; count?: number; show: boolean }[] = [
    { key: "overview", label: "概览", show: true },
    { key: "episodes", label: "剧集", count: mainEpisodes(eps).length || undefined, show: eps.length > 0 },
    { key: "characters", label: "角色", count: home.characters.length || undefined, show: home.characters.length > 0 },
    { key: "staff", label: "制作", show: home.staff.length > 0 },
    { key: "relations", label: "关联", count: home.relations.length + home.recs.length || undefined, show: home.relations.length + home.recs.length > 0 },
    { key: "comments", label: "吐槽", show: home.rich && !prefs.hideComments },
  ];
  const current = tabs.find((t) => t.key === tab && t.show) ? tab : "overview";

  return (
    <>
      <Hero s={s} interest={interest} eps={eps} />
      <div className="sticky top-0 z-20 border-b-2 border-[var(--panel-line)] bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1180px] gap-1 px-8" role="tablist">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.key}
                role="tab"
                type="button"
                aria-selected={current === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "relative px-3.5 py-3 font-display text-[13.5px] font-bold transition-colors",
                  current === t.key ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
                {t.count != null && (
                  <span
                    className={cn(
                      "ml-1.5 rounded-[2px] border-[1.5px] px-1.5 py-0.5 font-display text-[10.5px] font-bold tabular-nums",
                      current === t.key
                        ? "border-primary text-accent-foreground"
                        : "border-[var(--line)] text-muted-foreground",
                    )}
                  >
                    {t.count}
                  </span>
                )}
                {current === t.key && <span className="absolute inset-x-2 -bottom-[2px] h-[4px] bg-primary" />}
              </button>
            ))}
        </div>
      </div>
      <div className="mx-auto max-w-[1180px] px-8 pt-7 pb-20">
        {current === "overview" && <Overview home={home} interest={interest} eps={eps} goTab={setTab} />}
        {current === "episodes" && <EpisodesTab s={s} eps={eps} loading={fullEps.isFetching} />}
        {current === "characters" && <CharactersGrid items={home.characters} />}
        {current === "staff" && <StaffTab staff={home.staff} entryUid={entryUid} />}
        {current === "relations" && <RelationsTab home={home} />}
        {current === "comments" && <CommentsTab home={home} />}
      </div>
    </>
  );
}

// ===== Hero =====

function Hero({ s, interest, eps }: { s: SubjectDetail; interest: Interest | null; eps: Ep[] }) {
  const [prefs] = usePrefs();
  const [reveal, setReveal] = useState(false);
  const blurred = !!s.nsfw && prefs.blurNsfw && !reveal;
  const title = titleOf(s);
  const sub = subtitleOf(s);
  const TypeIcon = SUBJECT_ICONS[s.type];
  const meta = [
    s.platform,
    s.date,
    s.eps ? `${s.eps} 话` : null,
    s.volumes ? `${s.volumes} 卷` : null,
    s.airWeekday && s.type === SubjectType.Anime ? `每${WEEKDAY_LABELS[s.airWeekday]}` : null,
  ].filter(Boolean);

  return (
    <div className="relative overflow-hidden border-b-2 border-[var(--panel-line)]">
      <div className="absolute inset-0">
        <Cover images={s.images} width={400} alt="" className="size-full bg-transparent" imgClassName="scale-125 blur-3xl opacity-40 dark:opacity-30" />
        <div className="subject-hero-scrim absolute inset-0" />
      </div>
      <div className="relative mx-auto flex max-w-[1180px] gap-8 px-8 pt-7 pb-7">
        <div className="relative shrink-0 -rotate-[1.2deg]">
          <button type="button" onClick={() => !blurred && openLightbox(s.images, title)} aria-label="查看大图">
            <Cover
              images={s.images}
              width={400}
              alt={title}
              blur={blurred}
              fallbackIcon={TypeIcon}
              className="aspect-[5/7] w-[200px] rounded-[6px] border-[3px] border-foreground shadow-[7px_7px_0_var(--onair-pink)]"
            />
          </button>
          {blurred && (
            <Button size="sm" variant="secondary" className="absolute bottom-3 left-1/2 -translate-x-1/2" onClick={() => setReveal(true)}>
              <Eye className="size-3.5" />
              显示封面
            </Button>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 rounded-[3px] border-2 border-[var(--line-strong)] bg-card px-1.5 py-0.5 font-bold text-foreground">
              <TypeIcon className="size-3" />
              {SUBJECT_LABELS[s.type]}
            </span>
            {meta.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
            {s.nsfw && <span className="rounded-[3px] border border-destructive bg-destructive/15 px-1.5 py-0.5 font-bold text-destructive">R18</span>}
          </div>
          <div className="mt-2 flex items-start gap-1.5">
            <h1 className="selectable min-w-0 font-display text-[31px] leading-tight font-black tracking-tight [overflow-wrap:anywhere]">{title}</h1>
            <ExternalLinkButton url={bgmSubjectUrl(s.id)} label="在 Bangumi 打开" className="h-[38px] w-[36px]" />
          </div>
          {sub && <div className="selectable mt-1 text-sm text-muted-foreground">{sub}</div>}

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            {s.score ? (
              <div className="flex items-center gap-3">
                <span className="inline-block -rotate-2 border-2 border-[var(--btn-line)] bg-primary px-2.5 pt-0.5 pb-1 font-display text-[36px] leading-none font-black text-primary-foreground shadow-[3px_3px_0_var(--btn-shadow)] tabular-nums">
                  {s.score.toFixed(1)}
                </span>
                <div className="text-xs leading-relaxed text-muted-foreground">
                  <div className="font-bold text-foreground">{RATING_LABELS[Math.round(s.score)]}</div>
                  <div>
                    {s.rank ? `#${s.rank} · ` : ""}
                    {compactNumber(s.votes)} 人评分
                  </div>
                </div>
                {s.ratingCount && <RatingSpark counts={s.ratingCount} />}
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">评分人数不足</span>
            )}
            {s.counts && (
              <div className="flex gap-4 text-xs text-muted-foreground">
                <Count n={s.counts.doing} label={statusLabel(3, s.type)} />
                <Count n={s.counts.done} label={statusLabel(2, s.type)} />
                <Count n={s.counts.wish} label={statusLabel(1, s.type)} />
              </div>
            )}
          </div>

          {s.metaTags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-muted-foreground">
              {s.metaTags.slice(0, 10).map((t) => (
                <span key={t}><span className="mr-0.5 opacity-60">#</span>{t}</span>
              ))}
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-6">
            <StatusDropdown card={s} interest={interest} size="lg" className="min-w-32" />
            <MyRating s={s} interest={interest} />
          </div>
          {interest && isEpisodic(s.type) && eps.length > 0 && <HeroProgress s={s} eps={eps} />}
        </div>
      </div>
    </div>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <span>
      <span className="font-semibold text-foreground tabular-nums">{compactNumber(n)}</span> {label}
    </span>
  );
}

function RatingSpark({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  return (
    <div className="flex h-8 items-end gap-[2px]" title="评分分布 1→10" aria-hidden>
      {counts.map((c, i) => (
        <span key={i} className="w-1.5 bg-star" style={{ height: `${Math.max(2, (c / max) * 32)}px` }} />
      ))}
    </div>
  );
}

function MyRating({ s, interest }: { s: SubjectDetail; interest: Interest | null }) {
  const qc = useQueryClient();
  const { user } = useAuthUser();
  const { save } = useSaveInterest();
  if (!interest || !user) return null;

  const currentRate = () => knownInterest(qc, user.username, s.id)?.rate;
  const change = (rate: number) => {
    const previous = currentRate();
    if (previous == null || previous === rate) return;
    const id = `rating-${user.username}-${s.id}`;
    void save(s, { rate }).then((ok) => {
      if (!ok && currentRate() === previous) toast.dismiss(id);
    });
    toast.success(rate ? `已评 ${rate} 分 · ${RATING_LABELS[rate]}` : "已清除评分", {
      id,
      description: titleOf(s),
      action: {
        label: "撤销",
        onClick: () => {
          // 只撤销这次评分，不能覆盖之后的修改或在退出登录后重建收藏。
          if (currentRate() === rate) void save(s, { rate: previous });
        },
      },
    });
  };

  return <RatingInput value={interest.rate} onChange={change} />;
}

function HeroProgress({ s, eps }: { s: SubjectDetail; eps: Ep[] }) {
  const p = computeProgress(eps, s.eps);
  const main = useMemo(() => mainEpisodes(eps), [eps]);
  const { watch, watchUpTo } = useEpisodeActions(s);
  const syncing = useSyncing(s.id);
  const [hover, setHover] = useState<number | null>(null);
  const today = dayKey();

  const hoverEp = hover != null ? main[hover] : undefined;
  const hoverDone = hoverEp?.status === EpisodeStatus.Done;
  const hoverAired = hoverEp ? isAired(hoverEp, today) : false;
  const hoverState = !hoverEp
    ? ""
    : hoverDone
      ? "看过"
      : hoverEp.airdate === today
        ? "今日播出"
        : hoverAired
          ? "已播出"
          : "未播出";

  const tipStyle: CSSProperties | undefined =
    hover == null || main.length === 0
      ? undefined
      : hover === 0
        ? { left: 0, bottom: "calc(100% + 2px)", transform: "translateX(0)" }
        : hover === main.length - 1
          ? { left: "100%", bottom: "calc(100% + 2px)", transform: "translateX(-100%)" }
          : {
              left: `${((hover + 0.5) / main.length) * 100}%`,
              bottom: "calc(100% + 2px)",
              transform: "translateX(-50%)",
            };

  const total = Math.max(p.total, 1);
  const airedWidth = `${Math.min(100, (Math.max(p.aired, p.watched) / total) * 100)}%`;
  const watchedWidth = `${Math.min(100, (p.watched / total) * 100)}%`;

  /** 指针横坐标 → 进度条上的主篇集数下标（按等宽分段近似） */
  function pickIndex(clientX: number, rect: DOMRect) {
    if (rect.width <= 0) return 0;
    const x = Math.min(Math.max(clientX - rect.left, 0), rect.width - 0.01);
    return Math.min(main.length - 1, Math.floor((x / rect.width) * main.length));
  }

  return (
    <div className="mt-5 flex max-w-xl items-center gap-4">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex justify-between gap-3 text-xs text-muted-foreground">
          <span>
            看到 <span className="font-semibold text-foreground tabular-nums">{p.watched}</span> / {p.total || "?"} 话
          </span>
          {p.next && !p.nextAired && p.nextAirdate && <span>下一话 {relativeDay(p.nextAirdate)}</span>}
          {p.behind > 1 && <span className="text-st-hold">落后 {p.behind} 话</span>}
          {syncing && <span className="text-muted-foreground">同步中…</span>}
        </div>
        {main.length > 0 ? (
          <div className="relative">
            <button
              type="button"
              aria-label={`观看进度 ${p.watched}/${main.length} 话；鼠标悬停查看每话信息，点击标记看到这里`}
              className="block w-full px-0 py-1.5 text-left"
              onPointerMove={(e) => {
                const idx = pickIndex(e.clientX, e.currentTarget.getBoundingClientRect());
                setHover((prev) => (prev === idx ? prev : idx));
              }}
              onPointerLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
              onClick={(e) => {
                const idx =
                  hover ??
                  (e.detail === 0
                    ? p.next
                      ? main.findIndex((x) => x.id === p.next!.id)
                      : 0
                    : pickIndex(e.clientX, e.currentTarget.getBoundingClientRect()));
                const ep = main[Math.max(0, idx)];
                if (!ep || ep.status === EpisodeStatus.Done) return;
                watchUpTo(ep, eps);
              }}
            >
              <span
                aria-hidden
                className="seg-bar relative block h-[7px] overflow-hidden"
                style={{ "--seg": main.length } as CSSProperties}
              >
                <span
                  className="absolute inset-y-0 left-0 block bg-[var(--bar-aired)]"
                  style={{ width: airedWidth }}
                />
                <span
                  className="absolute inset-y-0 left-0 block bg-[var(--bar-fill)] transition-[width] duration-300"
                  style={{ width: watchedWidth }}
                />
              </span>
            </button>
            {hoverEp && (
              <div
                role="tooltip"
                style={tipStyle}
                className="pointer-events-none absolute z-30 w-[248px] max-w-[80vw] animate-in rounded-[5px] border-2 border-[var(--panel-line)] bg-popover p-2.5 text-left text-popover-foreground shadow-[4px_4px_0_var(--hard-shadow)] fade-in-0 zoom-in-95"
              >
                <div className="flex items-center gap-2">
                  <span className="shrink-0 rounded-[2px] border-[1.5px] border-[var(--btn-line)] bg-primary px-1.5 py-0.5 font-display text-[10.5px] leading-none font-extrabold text-primary-foreground">
                    第 {epCode(hoverEp)} 话
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-bold",
                      hoverDone
                        ? "text-st-done"
                        : hoverAired
                          ? "text-accent-foreground"
                          : "text-muted-foreground",
                    )}
                  >
                    {hoverState}
                  </span>
                  <span className="ml-auto shrink-0 font-display text-[10.5px] font-bold text-muted-foreground">
                    {hoverEp.airdate ?? "未定档"}
                  </span>
                </div>
                <div className="mt-1.5 line-clamp-2 text-[12.5px] leading-snug font-extrabold">
                  {epTitle(hoverEp) || "（暂无标题）"}
                </div>
                {hoverEp.name && hoverEp.nameCn && hoverEp.name !== hoverEp.nameCn && (
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{hoverEp.name}</div>
                )}
                <div className="mt-2 flex items-center gap-2 border-t border-dashed border-[var(--line)] pt-1.5 text-[11px] font-semibold text-muted-foreground">
                  {hoverEp.duration && <span>时长 {hoverEp.duration}</span>}
                  {hoverEp.comments > 0 && <span>{hoverEp.comments} 条讨论</span>}
                  <span
                    className={cn(
                      "ml-auto shrink-0 font-bold",
                      hoverDone ? "text-st-done" : "text-accent-foreground",
                    )}
                  >
                    {hoverDone ? "已看过" : hoverAired ? "点击看完此话" : "点击提前标记"}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <ProgressBar watched={p.watched} aired={p.aired} total={p.total} />
        )}
      </div>
      {p.next && (
        <Button size="sm" variant={p.nextAired ? "default" : "outline"} onClick={() => watch(p.next!, eps)}>
          看完第 {epCode(p.next)} 话
        </Button>
      )}
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div className="mx-auto flex max-w-[1180px] gap-8 px-8 pt-8">
      <div className="aspect-[5/7] w-[200px] animate-pulse rounded-[6px] border-2 border-[var(--line)] bg-muted" />
      <div className="flex-1 space-y-3 pt-2">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-10 w-48 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

// ===== 概览 =====

function Overview({
  home,
  interest,
  eps,
  goTab,
}: {
  home: SubjectHome;
  interest: Interest | null;
  eps: Ep[];
  goTab: (t: Tab) => void;
}) {
  const s = home.subject;
  const [prefs] = usePrefs();
  const { user } = useAuthUser();
  return (
    <div className="space-y-12">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          {s.summary ? (
            <div>
              <SectionTitle>简介</SectionTitle>
              <RichText text={s.summary} collapseAt={360} />
            </div>
          ) : null}
          {isEpisodic(s.type) && eps.length > 0 && (
            <div>
              <SectionTitle action={<TabLink onClick={() => goTab("episodes")}>剧集列表</TabLink>}>
                {interest ? "我的进度" : "剧集"}
              </SectionTitle>
              <EpisodeGrid card={s} eps={eps} readOnly={!user} showSpecials={false} />
              <EpisodeLegend />
            </div>
          )}
          {interest && <MyNotes s={s} interest={interest} />}
          {home.characters.length > 0 && (
            <div>
              <SectionTitle action={<TabLink onClick={() => goTab("characters")}>全部 {home.characters.length}</TabLink>}>
                角色
              </SectionTitle>
              <CharactersGrid items={home.characters.slice(0, 8)} compact />
            </div>
          )}
        </div>
        <aside className="space-y-6">
          {s.infobox.length > 0 && (
            <div className="onair-panel p-4">
              <SectionTitle>资料</SectionTitle>
              <dl className="data-scroll selectable -mr-4 max-h-[360px] space-y-2 overflow-y-auto overscroll-contain pr-2.5 text-[13px]">
                {s.infobox.map((r, i) => (
                  <div key={`${r.key}-${i}`} className="grid grid-cols-[76px_minmax(0,1fr)] gap-3">
                    <dt className="text-muted-foreground">{r.key}</dt>
                    <dd className="break-words">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {s.tagList.length > 0 && (
            <div className="onair-panel p-4">
              <SectionTitle>大家的标签</SectionTitle>
              <div className="flex flex-wrap gap-1.5">
                {s.tagList.slice(0, 24).map((t) => (
                  <span key={t.name} className="rounded-[3px] border border-[var(--line)] bg-muted px-2 py-0.5 text-xs font-semibold">
                    {t.name}
                    <span className="ml-1 text-muted-foreground tabular-nums">{t.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {home.relations.length > 0 && (
        <div>
          <SectionTitle action={<TabLink onClick={() => goTab("relations")}>全部</TabLink>}>关联作品</SectionTitle>
          <div className="poster-grid">
            {home.relations.slice(0, 7).map((r) => (
              <Poster key={r.subject.id} card={r.subject} caption={<span>{r.relation}</span>} />
            ))}
          </div>
        </div>
      )}
      {!prefs.hideComments && home.comments.length > 0 && (
        <div>
          <SectionTitle action={<TabLink onClick={() => goTab("comments")}>更多吐槽</TabLink>}>吐槽</SectionTitle>
          <div className="grid gap-x-8 md:grid-cols-2">
            {home.comments.slice(0, 6).map((c) => (
              <CommentRow key={c.id} c={c} subjectType={s.type} />
            ))}
          </div>
        </div>
      )}
      {home.recs.length > 0 && (
        <div>
          <SectionTitle>看过的人也喜欢</SectionTitle>
          <div className="poster-grid">
            {home.recs.slice(0, 14).map((r) => (
              <Poster key={r.id} card={r} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-3">
      <h3 className="section-title text-[14px]">{children}</h3>
      {action}
    </div>
  );
}

function TabLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-0.5 text-xs font-bold text-accent-foreground underline-offset-2 hover:underline"
    >
      {children}
      <ChevronRight className="size-3.5" />
    </button>
  );
}

function EpisodeLegend() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-[2px] border border-[var(--btn-line)] bg-primary" />看过
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-[2px] border border-[var(--line-strong)] bg-card" />已播出
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-[2px] border border-dashed border-muted-foreground/50" />未播出
      </span>
      <span>
        点格子标记 · <span className="font-semibold text-foreground/80">看到这里</span> 可批量
      </span>
    </div>
  );
}

/** 我的短评 / 标签 / 可见性 / 书籍进度 */
function MyNotes({ s, interest }: { s: SubjectDetail; interest: Interest }) {
  const { save } = useSaveInterest();
  const [comment, setComment] = useState(interest.comment);
  const [tags, setTags] = useState(interest.tags.join(" "));
  useEffect(() => setComment(interest.comment), [interest.comment]);
  useEffect(() => setTags(interest.tags.join(" ")), [interest.tags]);
  const dirty = comment !== interest.comment || tags.trim() !== interest.tags.join(" ");
  const isBook = s.type === SubjectType.Book;

  return (
    <div className="rounded-[6px] border-2 border-[var(--panel-line)] bg-card p-4 shadow-[4px_4px_0_var(--hard-shadow)]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="section-title text-[14px]">我的收藏</h3>
        <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Lock className="size-3.5" />
          仅自己可见
          <Switch checked={interest.private} onCheckedChange={(v) => void save(s, { private: v })} />
        </label>
      </div>
      {isBook && (
        <div className="mb-3 flex flex-wrap gap-6 text-sm">
          <BookStepper label="话" value={interest.epStatus} total={s.eps} onChange={(v) => void save(s, { epStatus: v })} />
          <BookStepper label="卷" value={interest.volStatus} total={s.volumes} onChange={(v) => void save(s, { volStatus: v })} />
        </div>
      )}
      <Textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="写点短评…（会显示在 Bangumi 的吐槽箱）"
        className="min-h-20 resize-none bg-background text-sm shadow-none"
        maxLength={380}
      />
      <div className="mt-2 flex items-center gap-2">
        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="我的标签，空格分隔"
          className="h-8 flex-1 rounded-[5px] border-2 border-[var(--input)] bg-background px-2.5 text-[13px]"
        />
        <Button
          size="sm"
          disabled={!dirty}
          onClick={() =>
            void save(s, {
              comment,
              tags: tags.split(/\s+/).map((t) => t.trim()).filter(Boolean),
            })
          }
        >
          保存
        </Button>
      </div>
      <div className="mt-2 text-[11px] text-muted-foreground">
        {statusLabel(interest.type, s.type)} · 更新于 {timeAgo(interest.updatedAt)}
      </div>
    </div>
  );
}

function BookStepper({
  label,
  value,
  total,
  onChange,
}: {
  label: string;
  value: number;
  total?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">读到</span>
      <Button size="icon-xs" variant="outline" disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label="减一">
        −
      </Button>
      <span className="min-w-10 text-center font-semibold tabular-nums">
        {value}
        {total ? <span className="font-normal text-muted-foreground">/{total}</span> : null}
      </span>
      <Button size="icon-xs" variant="outline" disabled={!!total && value >= total} onClick={() => onChange(value + 1)} aria-label="加一">
        +
      </Button>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}

// ===== 剧集 =====

function EpisodesTab({ s, eps, loading }: { s: SubjectDetail; eps: Ep[]; loading: boolean }) {
  const { user } = useAuthUser();
  const { watch, watchUpTo, unwatch } = useEpisodeActions(s);
  const main = useMemo(() => mainEpisodes(eps), [eps]);
  const others = useMemo(() => eps.filter((e) => e.type !== 0).sort((a, b) => a.type - b.type || a.sort - b.sort), [eps]);
  const today = dayKey();
  const [open, setOpen] = useState<number | null>(null);

  const row = (e: Ep) => {
    const done = e.status === EpisodeStatus.Done;
    const aired = isAired(e, today);
    return (
      <div key={e.id} className={cn("border-b border-dashed last:border-b-0", !aired && "text-muted-foreground")}>
        <div className="flex items-center gap-3 px-4 py-2.5">
          {user ? (
            <button
              type="button"
              onClick={() => void (done ? unwatch(e) : watch(e, eps))}
              aria-label={done ? "撤销看过" : "标记看过"}
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-[3px] border-2 transition-colors",
                done
                  ? "border-[var(--btn-line)] bg-primary text-primary-foreground shadow-[1.5px_1.5px_0_var(--hard-shadow)]"
                  : "border-[var(--line-strong)] bg-card hover:border-primary",
              )}
            >
              {done && <span className="text-[11px] font-bold">✓</span>}
            </button>
          ) : null}
          <span className="w-12 shrink-0 font-display text-xs font-extrabold text-muted-foreground tabular-nums">{epCode(e)}</span>
          <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} className="min-w-0 flex-1 text-left">
            <div className="truncate text-[13.5px] font-semibold">{epTitle(e) || <span className="text-muted-foreground">（暂无标题）</span>}</div>
            {e.nameCn && e.name && e.nameCn !== e.name && <div className="truncate text-xs text-muted-foreground">{e.name}</div>}
          </button>
          <span className="w-24 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {e.airdate === today ? <span className="font-medium text-primary">今天</span> : e.airdate ?? ""}
          </span>
          <span className="inline-flex w-14 shrink-0 items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums">
            <MessageSquare className="size-3" />
            {e.comments}
          </span>
          {user && e.type === 0 && !done && e.sort > 1 && (
            <Button size="xs" variant="ghost" className="shrink-0" onClick={() => void watchUpTo(e, eps)}>
              看到这里
            </Button>
          )}
        </div>
        {open === e.id && (
          <div className="selectable px-4 pb-3 pl-[88px] text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
            {e.desc || "暂无简介"}
            {e.duration && <div className="mt-1">时长 {e.duration}</div>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {loading && <Spinner label="读取全部剧集…" className="py-2" />}
      <div>
        <SectionTitle>本篇 · {main.length} 话</SectionTitle>
        <div className="onair-panel overflow-hidden px-2">
          {main.map(row)}
        </div>
      </div>
      {others.length > 0 && (
        <div>
          <SectionTitle>SP / OP / ED</SectionTitle>
          <div className="onair-panel overflow-hidden px-2">
            {others.map(row)}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== 角色 =====

function CharactersGrid({ items, compact }: { items: CharacterItem[]; compact?: boolean }) {
  return (
    <div className={cn("grid gap-3", compact ? "grid-cols-[repeat(auto-fill,minmax(210px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(250px,1fr))]")}>
      {items.map((c) => (
        <div key={c.id} className="flex gap-3 rounded-[5px] border-2 border-[var(--line)] bg-card p-2.5 shadow-[2px_2px_0_var(--hard-shadow)]">
          <button type="button" onClick={() => nav.character(c.id)} className="shrink-0" aria-label={c.nameCn || c.name}>
            <Cover images={c.images} width={200} alt="" portrait className="h-[72px] w-[54px] rounded-[4px] border-2 border-[var(--line-strong)]" />
          </button>
          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => nav.character(c.id)} className="truncate font-display text-[13.5px] font-extrabold hover:text-accent-foreground">
                {c.nameCn || c.name}
              </button>
              {c.role && ROLE_LABELS[c.role] && (
                <span
                  className={cn(
                    "shrink-0 rounded-[2px] border px-1 text-[10px] leading-4 font-bold",
                    c.role === 1
                      ? "border-[var(--btn-line)] bg-primary text-primary-foreground"
                      : "border-[var(--line)] bg-muted text-muted-foreground",
                  )}
                >
                  {ROLE_LABELS[c.role]}
                </span>
              )}
            </div>
            {c.nameCn && c.nameCn !== c.name && <div className="truncate text-xs text-muted-foreground">{c.name}</div>}
            {c.casts.length > 0 && (
              <div className="mt-1 truncate text-xs text-muted-foreground">
                CV{" "}
                {c.casts.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && "、"}
                    <button type="button" onClick={() => nav.person(p.id)} className="font-semibold text-foreground/85 hover:text-accent-foreground hover:underline">
                      {p.nameCn || p.name}
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ===== 制作 =====

// 只把独立署名的职务提到前面，合作署名不拆开，其他职务保持源顺序。
const FEATURED_ROLES = ["导演", "原作", "系列构成", "动画制作", "人物设定", "音乐", "美术监督", "作者", "插图", "开发", "作曲"];

function groupStaff(staff: StaffItem[]) {
  const byRole = new Map<string, Map<number, StaffItem>>();
  for (const person of staff) {
    for (const role of person.positions.length ? person.positions : ["其他"]) {
      const people = byRole.get(role) ?? new Map<number, StaffItem>();
      people.set(person.id, person);
      byRole.set(role, people);
    }
  }
  const groups = Array.from(byRole, ([role, people]) => ({ role, people: [...people.values()] }));
  const featured: { role: string; person: StaffItem }[] = [];
  for (const role of FEATURED_ROLES) {
    const group = groups.find((g) => g.role === role);
    if (!group || group.people.length !== 1) continue;
    const person = group.people[0];
    if (featured.some((item) => item.person.id === person.id)) continue;
    featured.push({ role, person });
    if (featured.length === 4) break;
  }
  return { groups, featured: featured.length > 1 ? featured : [] };
}

const STAFF_PREVIEW = 8;
const staffText = (text: string) => text.normalize("NFKC").toLowerCase();

function StaffTab({ staff, entryUid }: { staff: StaffItem[]; entryUid: number }) {
  const { groups, featured } = useMemo(() => groupStaff(staff), [staff]);
  const [query, setQuery] = useEntryState(entryUid, "staff-query", "");
  const term = staffText(query.trim());
  const matches = (text: string) => staffText(text).includes(term);
  // 搜索时从完整名单中查找，不受主创展示和折叠状态影响。
  const rows = term
    ? groups.map(({ role, people }) => ({
        role,
        people: matches(role) ? people : people.filter((p) => matches(p.name) || matches(p.nameCn)),
      })).filter((g) => g.people.length > 0)
    : groups.filter((g) => !featured.some((item) => item.role === g.role));

  return (
    <section className="@container space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 className="section-title text-[15px] font-extrabold">制作团队</h2>
          <span className="text-xs text-muted-foreground tabular-nums" role="status">
            {term ? `匹配 ${rows.length} 项职务` : `${groups.length} 项职务`}
          </span>
        </div>
        <div className="relative w-[216px] max-w-[45%]">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜索制作人员或职务"
            placeholder="搜索姓名或职务"
            className="h-[34px] w-full rounded-[5px] border-2 border-[var(--input)] bg-card pr-3 pl-9 text-[13px] shadow-[2px_2px_0_var(--hard-shadow)] placeholder:text-muted-foreground hover:border-primary"
          />
        </div>
      </div>

      {!term && featured.length > 0 && (
        <div className={cn("grid gap-3", featured.length === 3 ? "grid-cols-3" : "grid-cols-2", featured.length === 4 && "@[800px]:grid-cols-4")}>
          {featured.map(({ role, person }) => (
            <StaffLead key={role} role={role} person={person} />
          ))}
        </div>
      )}

      {rows.length > 0 ? (
        <dl className="divide-y divide-[var(--line)] rounded-[6px] border-2 border-[var(--panel-line)] bg-card px-5 shadow-[4px_4px_0_var(--hard-shadow)]">
          {rows.map((group) => (
            <StaffRow key={group.role} {...group} entryUid={entryUid} term={term} />
          ))}
        </dl>
      ) : term && (
        <EmptyState
          icon={SearchX}
          title="没有匹配的姓名或职务"
          action={<Button variant="outline" size="sm" onClick={() => setQuery("")}>清空搜索</Button>}
        />
      )}
    </section>
  );
}

function StaffRow({ role, people, entryUid, term }: {
  role: string;
  people: StaffItem[];
  entryUid: number;
  term: string;
}) {
  const [open, setOpen] = useEntryState(entryUid, `staff-expanded:${role}`, false);
  const collapsible = !term && people.length > STAFF_PREVIEW;
  const visible = collapsible && !open ? people.slice(0, STAFF_PREVIEW) : people;
  return (
    <div className="grid grid-cols-[clamp(112px,15cqw,158px)_minmax(0,1fr)] gap-4 py-3 leading-[21px]">
      <dt className="flex items-baseline gap-2 text-[13px] font-semibold">
        <span className="[overflow-wrap:anywhere]">{role}</span>
        {people.length > 1 && <span className="text-[12px] font-normal text-muted-foreground tabular-nums">{people.length}</span>}
      </dt>
      <dd className="flex items-start gap-4 text-[13.5px]">
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2">
          {visible.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.nameCn && p.name !== p.nameCn ? p.name : undefined}
              onClick={() => nav.person(p.id)}
              className="-mx-1.5 max-w-full rounded-[3px] px-1.5 text-left font-medium [overflow-wrap:anywhere] text-foreground/90 transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:text-accent-foreground"
            >
              {p.nameCn || p.name}
              {term && p.nameCn && p.name !== p.nameCn && staffText(p.name).includes(term) && (
                <span className="ml-1.5 text-xs text-muted-foreground">{p.name}</span>
              )}
            </button>
          ))}
        </div>
        {collapsible && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? `收起${role}名单` : `展开${role}全部 ${people.length} 个署名`}
            onClick={() => setOpen(!open)}
            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-primary hover:underline"
          >
            {open ? "收起" : "展开全部"}
            <ChevronDown className={cn("size-4", open && "rotate-180")} />
          </button>
        )}
      </dd>
    </div>
  );
}

function StaffLead({ role, person }: { role: string; person: StaffItem }) {
  const name = person.nameCn || person.name;
  return (
    <button
      type="button"
      title={person.nameCn && person.nameCn !== person.name ? `${name} · ${person.name}` : name}
      onClick={() => nav.person(person.id)}
      className="group flex min-w-0 items-center gap-3 rounded-[6px] border-2 border-[var(--panel-line)] bg-card p-3 text-left shadow-[3px_3px_0_var(--hard-shadow)] transition-[box-shadow,border-color] hover:border-primary hover:shadow-[5px_5px_0_var(--hard-shadow)]"
    >
      {person.images ? (
        <Cover images={person.images} portrait width={200} alt="" fallbackIcon={UserRound} className="size-[46px] shrink-0 rounded-[4px] border-2 border-[var(--line-strong)]" />
      ) : (
        <span aria-hidden className="grid size-[46px] shrink-0 place-items-center rounded-[4px] border-2 border-[var(--btn-line)] bg-primary font-display text-[19px] font-black text-primary-foreground">
          {Array.from(name)[0]}
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-[12px] text-muted-foreground">{role}</span>
        <span className="mt-0.5 block truncate font-display text-[15px] font-extrabold transition-colors group-hover:text-accent-foreground">{name}</span>
      </span>
    </button>
  );
}

// ===== 关联 =====

function RelationsTab({ home }: { home: SubjectHome }) {
  const groups = useMemo(() => {
    const m = new Map<string, typeof home.relations>();
    for (const r of home.relations) m.set(r.relation, [...(m.get(r.relation) ?? []), r]);
    return [...m.entries()];
  }, [home.relations]);
  return (
    <div className="space-y-10">
      {groups.map(([rel, list]) => (
        <div key={rel}>
          <SectionTitle>
            {rel} <span className="ml-1 font-display text-sm font-normal">{list.length}</span>
          </SectionTitle>
          <div className="poster-grid">
            {list.map((r) => (
              <Poster
                key={r.subject.id}
                card={r.subject}
                caption={
                  <span className="inline-flex gap-2">
                    <span>{SUBJECT_LABELS[r.subject.type]}</span>
                    <ScoreText score={r.subject.score} />
                  </span>
                }
              />
            ))}
          </div>
        </div>
      ))}
      {home.recs.length > 0 && (
        <div>
          <SectionTitle>看过的人也喜欢</SectionTitle>
          <div className="poster-grid">
            {home.recs.map((r) => (
              <Poster key={r.id} card={r} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== 吐槽 =====

function CommentsTab({ home }: { home: SubjectHome }) {
  const q = useComments(home.subject.id, true);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.total;
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <SectionTitle>吐槽{total ? <span className="ml-1.5 font-display text-sm font-normal">{total}</span> : null}</SectionTitle>
        {q.isPending ? (
          <Spinner />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground">还没有人吐槽</div>
        ) : (
          <>
            {items.map((c) => (
              <CommentRow key={c.id} c={c} subjectType={home.subject.type} />
            ))}
            <LoadMore hasMore={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
          </>
        )}
      </div>
      {home.reviews.length > 0 && (
        <aside>
          <SectionTitle>评论</SectionTitle>
          <div className="space-y-3">
            {home.reviews.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void openUrl(`https://bgm.tv/blog/${r.id}`)}
                className="block w-full rounded-[6px] border-2 border-[var(--line)] bg-card p-3.5 text-left shadow-[3px_3px_0_var(--hard-shadow)] transition-colors hover:border-primary"
              >
                <div className="line-clamp-2 text-sm font-medium">{r.title}</div>
                <div className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{r.summary}</div>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{r.user.name}</span>
                  <span>·</span>
                  <span>{r.replies} 回复</span>
                  <ExternalLink className="ml-auto size-3" />
                </div>
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}

function CommentRow({
  c,
  subjectType,
}: {
  c: SubjectHome["comments"][number];
  subjectType: SubjectType;
}) {
  return (
    <div className="flex gap-3 border-b border-dashed py-3.5 last:border-b-0">
      <img src={resolveCoverSrc(c.user.avatar)} alt="" className="size-8 shrink-0 rounded-full border-2 border-[var(--line-strong)] bg-muted object-cover" loading="lazy" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-medium">{c.user.name}</span>
          <StatusPill type={c.type} subjectType={subjectType} />
          {c.rate > 0 && (
            <span className="inline-flex items-center gap-0.5 text-star">
              <Star className="size-3 fill-current" />
              {c.rate}
            </span>
          )}
          <span className="text-muted-foreground">{timeAgo(c.time)}</span>
        </div>
        <p className="selectable mt-1 text-[13.5px] leading-relaxed break-words whitespace-pre-line">{c.text}</p>
      </div>
    </div>
  );
}
