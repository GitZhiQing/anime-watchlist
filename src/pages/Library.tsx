import { useMemo, useState } from "react";
import { ArrowDownWideNarrow, Bookmark, LogIn, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Chip,
  EmptyState,
  ErrorState,
  PageHeader,
  PageScroll,
  Segmented,
} from "@/components/page";
import { Cover } from "@/components/subject/Cover";
import { Poster, PosterSkeleton, ScoreText } from "@/components/subject/Poster";
import { StatusPill } from "@/components/subject/StatusMenu";
import { SubjectContextMenu } from "@/components/subject/SubjectContextMenu";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { nav } from "@/app/nav";
import { useHoverPrefetch } from "@/hooks/useHoverPrefetch";
import { useAuthUser } from "@/hooks/useAuthUser";
import {
  STATUS_ORDER,
  SUBJECT_LABELS,
  statusLabel,
  subtitleOf,
  titleOf,
  type Entry,
} from "@/lib/model";
import { usePrefs, type Prefs } from "@/lib/prefs";
import { useLibrary } from "@/lib/queries";
import { cn, timeAgo } from "@/lib/utils";
import { CollectionType, SUBJECT_TYPES, type SubjectType } from "@/types/bgm";

const SORT_LABELS: Record<Prefs["librarySort"], string> = {
  updated: "最近更新",
  rate: "我的评分",
  score: "站内评分",
  date: "开播日期",
  name: "名称",
};

function sortEntries(list: Entry[], key: Prefs["librarySort"]) {
  const arr = list.slice();
  switch (key) {
    case "rate":
      return arr.sort((a, b) => b.interest.rate - a.interest.rate || b.interest.updatedAt - a.interest.updatedAt);
    case "score":
      return arr.sort((a, b) => (b.subject.score ?? 0) - (a.subject.score ?? 0));
    case "date":
      return arr.sort((a, b) => (b.subject.date ?? "").localeCompare(a.subject.date ?? ""));
    case "name":
      return arr.sort((a, b) => titleOf(a.subject).localeCompare(titleOf(b.subject), "zh-Hans-CN"));
    default:
      return arr.sort((a, b) => b.interest.updatedAt - a.interest.updatedAt);
  }
}

export function LibraryPage({ active: _active }: { active: boolean }) {
  const { user, loading } = useAuthUser();
  if (loading) return null;
  if (!user)
    return (
      <PageScroll>
        <PageHeader title="收藏" />
        <EmptyState
          icon={Bookmark}
          title="登录后查看你的 Bangumi 收藏"
          description="想看、在看、看过……所有收藏、评分和进度都和 Bangumi 网页实时同步。"
          action={
            <Button onClick={() => nav.root("settings")}>
              <LogIn className="size-4" />
              登录 Bangumi
            </Button>
          }
        />
      </PageScroll>
    );
  return <MyLibrary />;
}

function MyLibrary() {
  const lib = useLibrary();
  const [prefs, setPrefs] = usePrefs();
  const [status, setStatus] = useState<CollectionType | 0>(0);
  const [type, setType] = useState<SubjectType | 0>(0);
  const [kw, setKw] = useState("");

  const all = lib.data?.entries ?? [];
  const byStatus = useMemo(
    () => (status ? all.filter((e) => e.interest.type === status) : all),
    [all, status],
  );
  const typeCounts = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of byStatus) m.set(e.subject.type, (m.get(e.subject.type) ?? 0) + 1);
    return m;
  }, [byStatus]);
  const list = useMemo(() => {
    const k = kw.trim().toLowerCase();
    const filtered = byStatus.filter(
      (e) =>
        (!type || e.subject.type === type) &&
        (!k ||
          e.subject.nameCn.toLowerCase().includes(k) ||
          e.subject.name.toLowerCase().includes(k) ||
          e.interest.tags.some((t) => t.toLowerCase().includes(k))),
    );
    return sortEntries(filtered, prefs.librarySort);
  }, [byStatus, type, kw, prefs.librarySort]);

  const statusItems = [
    { value: 0 as const, label: "全部", count: all.length },
    ...STATUS_ORDER.map((t) => ({
      value: t,
      label: statusLabel(t),
      count: all.filter((e) => e.interest.type === t).length,
    })),
  ];

  return (
    <PageScroll>
      <PageHeader
        title="收藏"
        subtitle={lib.data ? `共 ${all.length} 部 · 与 Bangumi 实时同步` : "读取中…"}
        actions={
          <>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <ArrowDownWideNarrow className="size-3.5" />
                  {SORT_LABELS[prefs.librarySort]}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36">
                <DropdownMenuLabel>排序</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={prefs.librarySort}
                  onValueChange={(v) => setPrefs({ librarySort: v as Prefs["librarySort"] })}
                >
                  {(Object.keys(SORT_LABELS) as Prefs["librarySort"][]).map((k) => (
                    <DropdownMenuRadioItem key={k} value={k}>
                      {SORT_LABELS[k]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <Segmented
              size="sm"
              ariaLabel="视图"
              value={prefs.libraryView}
              onChange={(v) => setPrefs({ libraryView: v })}
              items={[
                { value: "grid", label: "网格" },
                { value: "list", label: "列表" },
              ]}
            />
          </>
        }
      />

      <div className="sticky top-0 z-10 -mx-8 mb-4 space-y-3 bg-background/95 px-8 pb-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3 border-b-2 border-[var(--panel-line)]">
          <Segmented appearance="line" ariaLabel="收藏状态" value={status} onChange={setStatus} items={statusItems} />
          <div className="relative my-1 ml-auto w-56">
            <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder="查找收藏"
              className="h-8 w-full rounded-[4px] border-2 border-[var(--input)] bg-card pr-7 pl-8 text-[13px] shadow-[2px_2px_0_var(--hard-shadow)] transition-colors hover:border-primary"
            />
            {kw && (
              <button
                type="button"
                aria-label="清除"
                onClick={() => setKw("")}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-[3px] p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip active={type === 0} onClick={() => setType(0)} count={byStatus.length}>
            全部类型
          </Chip>
          {SUBJECT_TYPES.filter((t) => typeCounts.get(t)).map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)} count={typeCounts.get(t)}>
              {SUBJECT_LABELS[t]}
            </Chip>
          ))}
        </div>
      </div>

      {lib.error && !lib.data ? (
        <ErrorState error={lib.error} onRetry={() => void lib.refetch()} />
      ) : lib.isPending ? (
        <PosterSkeleton count={18} />
      ) : list.length === 0 ? (
        <EmptyState icon={Bookmark} title={kw ? "没有匹配的收藏" : "这里还是空的"} />
      ) : prefs.libraryView === "grid" ? (
        <div className="poster-grid">
          {list.map((e) => (
            <Poster key={e.subject.id} card={e.subject} caption={<EntryCaption e={e} />} />
          ))}
        </div>
      ) : (
        <div className="onair-panel overflow-hidden">
          {list.map((e, i) => (
            <LibraryRow key={e.subject.id} e={e} odd={i % 2 === 1} />
          ))}
        </div>
      )}
    </PageScroll>
  );
}

function EntryCaption({ e }: { e: Entry }) {
  const it = e.interest;
  if (it.type === CollectionType.Doing && e.subject.eps)
    return <span className="tabular-nums">看到 {it.epStatus}/{e.subject.eps} 话</span>;
  if (it.rate > 0)
    return (
      <span className="inline-flex items-center gap-0.5 font-bold text-foreground/85">
        <Star className="size-3 fill-star text-star" />我 {it.rate}
      </span>
    );
  return <ScoreText score={e.subject.score} />;
}

function LibraryRow({ e, odd }: { e: Entry; odd: boolean }) {
  const s = e.subject;
  const it = e.interest;
  const hover = useHoverPrefetch(s.id);
  const [prefs] = usePrefs();
  return (
    <SubjectContextMenu card={s}>
      <button
        type="button"
        {...hover}
        onClick={() => nav.subject(s.id)}
        className={cn(
          "grid w-full grid-cols-[40px_minmax(0,1fr)_72px_80px_96px_96px_88px] items-center gap-4 px-4 py-2 text-left text-[13px] transition-colors hover:bg-accent/70",
          odd && "bg-muted/50",
        )}
      >
        <Cover
          images={s.images}
          width={200}
          alt=""
          blur={s.nsfw && prefs.blurNsfw}
          fallbackIcon={SUBJECT_ICONS[s.type]}
          className="aspect-[5/7] w-10 rounded-[3px] border-2 border-[var(--line-strong)]"
        />
        <div className="min-w-0">
          <div className="truncate font-display font-extrabold">{titleOf(s)}</div>
          <div className="truncate text-xs text-muted-foreground">
            {subtitleOf(s) ?? (s.date ? s.date : "")}
          </div>
        </div>
        <span className="text-xs text-muted-foreground">{SUBJECT_LABELS[s.type]}</span>
        <StatusPill type={it.type} subjectType={s.type} className="justify-self-start" />
        <span className="text-xs">
          {it.rate > 0 ? (
            <span className="inline-flex items-center gap-1 font-bold">
              <Star className="size-3 fill-star text-star" />
              {it.rate}
            </span>
          ) : (
            <span className="text-muted-foreground">未评分</span>
          )}
          <span className="ml-2 text-muted-foreground">
            <ScoreText score={s.score} />
          </span>
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {s.eps ? `${it.epStatus}/${s.eps} 话` : it.epStatus ? `${it.epStatus} 话` : "—"}
        </span>
        <span className="text-right text-xs text-muted-foreground">{timeAgo(it.updatedAt)}</span>
      </button>
    </SubjectContextMenu>
  );
}
