import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadMore,
  PageHeader,
  PageScroll,
  Segmented,
} from "@/components/page";
import { Poster, PosterSkeleton, ScoreText } from "@/components/subject/Poster";
import type { SearchParams, SearchSort } from "@/lib/api";
import { SUBJECT_LABELS } from "@/lib/model";
import { useRanking, useSearch, useSeason, useTrending } from "@/lib/queries";
import {
  SEASON_NAMES,
  compactNumber,
  currentSeason,
  shiftSeason,
  type SeasonMonth,
} from "@/lib/utils";
import { SUBJECT_TYPES, SubjectType } from "@/types/bgm";

type Tab = "trending" | "season" | "ranking";

export function DiscoverPage({
  active,
  query,
  queryKey,
}: {
  active: boolean;
  query?: string;
  queryKey: number;
}) {
  const [tab, setTab] = useState<Tab>("trending");
  const [type, setType] = useState<SubjectType>(SubjectType.Anime);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState<SearchParams | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 从搜索面板「查看全部结果」跳转过来
  useEffect(() => {
    if (query) {
      setInput(query);
      setSearch((s) => ({ ...(s ?? { types: [], sort: "match" as SearchSort }), keyword: query }));
    }
  }, [query, queryKey]);

  function submit() {
    const kw = input.trim();
    if (!kw) {
      setSearch(null);
      return;
    }
    setSearch((s) => ({ ...(s ?? { types: [], sort: "match" as SearchSort }), keyword: kw }));
  }

  return (
    <PageScroll>
      <PageHeader title="发现" subtitle="热门、季度新番、排行榜，或者直接搜" />
      <form
        className="relative mb-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search className="absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (!e.target.value) setSearch(null);
          }}
          placeholder="搜索动画、书籍、游戏、音乐、三次元…（回车搜索）"
          className="h-12 w-full rounded-[6px] border-2 border-[var(--line-strong)] bg-card pr-12 pl-11 text-[14px] font-medium shadow-[3px_3px_0_var(--hard-shadow)] transition-colors placeholder:text-muted-foreground hover:border-primary"
        />
        {input && (
          <button
            type="button"
            aria-label="清除"
            onClick={() => {
              setInput("");
              setSearch(null);
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 right-3 flex size-7 -translate-y-1/2 items-center justify-center rounded-[4px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </form>

      {search ? (
        <SearchResults params={search} onChange={setSearch} />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--panel-line)]">
            <Segmented
              appearance="line"
              ariaLabel="浏览"
              value={tab}
              onChange={setTab}
              items={[
                { value: "trending", label: "热门", icon: Flame },
                { value: "season", label: "季度新番" },
                { value: "ranking", label: "排行榜" },
              ]}
            />
            {tab !== "season" && (
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_TYPES.map((t) => (
                  <Chip key={t} active={type === t} onClick={() => setType(t)}>
                    {SUBJECT_LABELS[t]}
                  </Chip>
                ))}
              </div>
            )}
          </div>
          {tab === "trending" && <Trending type={type} enabled={active} />}
          {tab === "season" && <SeasonBrowser enabled={active} />}
          {tab === "ranking" && <Ranking type={type} enabled={active} />}
        </>
      )}
    </PageScroll>
  );
}

function Trending({ type, enabled }: { type: SubjectType; enabled: boolean }) {
  const q = useTrending(type, enabled);
  if (q.isPending) return <PosterSkeleton count={18} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="poster-grid">
      {q.data.map((it, i) => (
        <Poster
          key={it.subject.id}
          card={it.subject}
          topLeft={i < 10 ? <RankBadge n={i + 1} hot /> : undefined}
          caption={
            <span className="inline-flex items-center gap-2">
              <ScoreText score={it.subject.score} />
              <span className="inline-flex items-center gap-0.5">
                <Flame className="size-3 text-primary/80" />
                {compactNumber(it.heat)}
              </span>
            </span>
          }
        />
      ))}
    </div>
  );
}

function RankBadge({ n, hot }: { n: number; hot?: boolean }) {
  return (
    <span
      className={
        "flex h-5 min-w-5 items-center justify-center rounded-[3px] border-2 px-1 font-display text-[11px] font-black tabular-nums shadow-[2px_2px_0_var(--hard-shadow)] " +
        (hot && n <= 3
          ? "border-[var(--btn-line)] bg-primary text-primary-foreground"
          : "border-[var(--line-strong)] bg-card text-foreground")
      }
    >
      {n}
    </span>
  );
}

type SeasonSort = "heat" | "score" | "date";

function SeasonBrowser({ enabled }: { enabled: boolean }) {
  const [season, setSeason] = useState(currentSeason);
  const [sort, setSort] = useState<SeasonSort>("heat");
  const q = useSeason(season.year, season.month, enabled);
  const now = currentSeason();
  const isNow = season.year === now.year && season.month === now.month;

  const list = useMemo(() => {
    const arr = (q.data ?? []).slice();
    if (sort === "heat") arr.sort((a, b) => (b.collectionTotal ?? 0) - (a.collectionTotal ?? 0));
    else if (sort === "score") arr.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    else arr.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
    return arr;
  }, [q.data, sort]);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="上一季" onClick={() => setSeason((s) => shiftSeason(s, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <div className="min-w-36 text-center">
            <div className="text-lg font-semibold tabular-nums">
              {season.year} 年{SEASON_NAMES[season.month as SeasonMonth]}季
            </div>
            <div className="text-xs text-muted-foreground">
              {season.month}–{season.month + 2} 月开播{q.data ? ` · ${q.data.length} 部` : ""}
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="下一季" onClick={() => setSeason((s) => shiftSeason(s, 1))}>
            <ChevronRight className="size-4" />
          </Button>
          {!isNow && (
            <Button variant="outline" size="sm" className="ml-2" onClick={() => setSeason(currentSeason())}>
              回到本季
            </Button>
          )}
        </div>
        <Segmented
          size="sm"
          ariaLabel="排序"
          value={sort}
          onChange={setSort}
          items={[
            { value: "heat", label: "人气" },
            { value: "score", label: "评分" },
            { value: "date", label: "开播日期" },
          ]}
        />
      </div>
      {q.isPending ? (
        <PosterSkeleton count={18} />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={SearchX} title="这一季还没有条目" />
      ) : (
        <div className={"poster-grid transition-opacity " + (q.isPlaceholderData ? "opacity-50" : "")}>
          {list.map((s) => (
            <Poster
              key={s.id}
              card={s}
              caption={
                sort === "date" ? (
                  <span>{s.date ? s.date.slice(5).replace("-", "/") + " 开播" : "未定档"}</span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <ScoreText score={s.score} />
                    <span>{compactNumber(s.collectionTotal)} 收藏</span>
                  </span>
                )
              }
            />
          ))}
        </div>
      )}
    </>
  );
}

function Ranking({ type, enabled }: { type: SubjectType; enabled: boolean }) {
  const q = useRanking(type, enabled);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (q.isPending) return <PosterSkeleton count={18} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <>
      <div className="poster-grid">
        {items.map((s) => (
          <Poster
            key={s.id}
            card={s}
            topLeft={s.rank ? <RankBadge n={s.rank} /> : undefined}
            caption={
              <span className="inline-flex items-center gap-2">
                <ScoreText score={s.score} />
                {s.votes ? <span>{compactNumber(s.votes)} 人评</span> : null}
              </span>
            }
          />
        ))}
      </div>
      <LoadMore hasMore={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
    </>
  );
}

const SORTS: { value: SearchSort; label: string }[] = [
  { value: "match", label: "最匹配" },
  { value: "heat", label: "最多收藏" },
  { value: "rank", label: "排名" },
  { value: "score", label: "评分" },
];

function SearchResults({
  params,
  onChange,
}: {
  params: SearchParams;
  onChange: (p: SearchParams) => void;
}) {
  const q = useSearch(params);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.total;
  const [showFilters, setShowFilters] = useState(
    !!(params.yearFrom || params.yearTo || params.minScore),
  );
  const filterCount = [params.yearFrom || params.yearTo, params.minScore].filter(Boolean).length;
  const thisYear = new Date().getFullYear();

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          <Chip active={params.types.length === 0} onClick={() => onChange({ ...params, types: [] })}>
            全部
          </Chip>
          {SUBJECT_TYPES.map((t) => (
            <Chip
              key={t}
              active={params.types.length === 1 && params.types[0] === t}
              onClick={() => onChange({ ...params, types: [t] })}
            >
              {SUBJECT_LABELS[t]}
            </Chip>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Segmented size="sm" ariaLabel="排序" value={params.sort} onChange={(sort) => onChange({ ...params, sort })} items={SORTS} />
          <Button
            variant={showFilters || filterCount ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal className="size-3.5" />
            筛选{filterCount ? ` · ${filterCount}` : ""}
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[6px] border-2 border-[var(--panel-line)] bg-card px-4 py-3 text-sm shadow-[3px_3px_0_var(--hard-shadow)]">
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">年份</span>
            <YearInput value={params.yearFrom} placeholder="不限" onChange={(v) => onChange({ ...params, yearFrom: v })} />
            <span className="text-muted-foreground">至</span>
            <YearInput value={params.yearTo} placeholder={String(thisYear)} onChange={(v) => onChange({ ...params, yearTo: v })} />
          </label>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">最低评分</span>
            <Segmented
              size="sm"
              value={params.minScore ?? 0}
              onChange={(v) => onChange({ ...params, minScore: v || undefined })}
              items={[0, 6, 7, 8, 9].map((n) => ({ value: n, label: n ? `${n}+` : "不限" }))}
            />
          </div>
          {filterCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ ...params, yearFrom: undefined, yearTo: undefined, minScore: undefined })}
            >
              清除筛选
            </Button>
          )}
        </div>
      )}

      {total != null && (
        <div className="mb-4 text-xs text-muted-foreground">找到 {total} 个结果</div>
      )}

      {q.isPending ? (
        <PosterSkeleton count={18} />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={SearchX} title="没有找到相关条目" description="换个关键词，或者放宽筛选条件试试" />
      ) : (
        <>
          <div className="poster-grid">
            {items.map((s) => (
              <Poster
                key={s.id}
                card={s}
                caption={
                  <span className="inline-flex items-center gap-2">
                    <ScoreText score={s.score} />
                    <span>{params.types.length !== 1 ? SUBJECT_LABELS[s.type] : s.date?.slice(0, 4)}</span>
                  </span>
                }
              />
            ))}
          </div>
          <LoadMore hasMore={!!q.hasNextPage} loading={q.isFetchingNextPage} onMore={() => void q.fetchNextPage()} />
        </>
      )}
    </>
  );
}

function YearInput({
  value,
  placeholder,
  onChange,
}: {
  value?: number;
  placeholder: string;
  onChange: (v: number | undefined) => void;
}) {
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => setText(value ? String(value) : ""), [value]);
  function commit() {
    const n = Number(text);
    onChange(text && n >= 1900 && n <= 2100 ? n : undefined);
  }
  return (
    <input
      value={text}
      inputMode="numeric"
      maxLength={4}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className="h-7 w-16 rounded-[4px] border-2 border-[var(--input)] bg-background px-2 text-center font-display text-sm font-bold tabular-nums"
    />
  );
}
