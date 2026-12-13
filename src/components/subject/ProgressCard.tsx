import { Check, CheckCheck, ExternalLink, Loader2, Minus, MoreHorizontal, PanelRightOpen, Plus } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Cover } from "@/components/subject/Cover";
import { SubjectContextMenu } from "@/components/subject/SubjectContextMenu";
import { useEpisodeActions } from "@/components/subject/episode-actions";
import { useSetStatus } from "@/components/subject/StatusMenu";
import { STATUS_VISUAL, SUBJECT_ICONS } from "@/components/subject/meta";
import { nav } from "@/app/nav";
import type { ProgressRow } from "@/app/home-progress";
import { useHoverPrefetch } from "@/hooks/useHoverPrefetch";
import {
  STATUS_ORDER,
  WEEKDAY_LABELS,
  bgmSubjectUrl,
  epCode,
  epTitle,
  statusLabel,
  titleOf,
  type Entry,
} from "@/lib/model";
import { isAired, mainEpisodes } from "@/lib/progress";
import { useSaveInterest } from "@/lib/queries";
import { useSyncing } from "@/lib/writes";
import { usePrefs } from "@/lib/prefs";
import { cn, dayKey, relativeDay } from "@/lib/utils";
import { CollectionType, EpisodeStatus, SubjectType } from "@/types/bgm";

/** 三层进度条：底轨 / 已播出 / 已看 */
export function ProgressBar({
  watched,
  aired,
  total,
  className,
}: {
  watched: number;
  aired: number;
  total: number;
  className?: string;
}) {
  const t = Math.max(total, watched, 1);
  return (
    <div className={cn("relative h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-primary/25"
        style={{ width: `${Math.min(100, (Math.max(aired, watched) / t) * 100)}%` }}
      />
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-500"
        style={{ width: `${Math.min(100, (watched / t) * 100)}%` }}
      />
    </div>
  );
}

function Badge({ tone, children }: { tone: "primary" | "amber" | "muted" | "green"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] leading-4 font-medium",
        tone === "primary" && "bg-primary/15 text-primary",
        tone === "amber" && "bg-st-hold/15 text-st-hold",
        tone === "green" && "bg-st-done/15 text-st-done",
        tone === "muted" && "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** 追番进度卡（动画/三次元） */
export function ProgressCard({ row }: { row: ProgressRow }) {
  const { entry, eps, progress: p } = row;
  const card = entry.subject;
  const title = titleOf(card);
  const hover = useHoverPrefetch(card.id);
  const [prefs] = usePrefs();
  const { watch, watchUpTo } = useEpisodeActions(card);
  const syncing = useSyncing(card.id);
  const { save } = useSaveInterest();
  const next = p.next;
  const today = dayKey();

  let line: React.ReactNode;
  if (p.finished) line = "已全部看完";
  else if (next) {
    line = (
      <>
        <span className="font-medium text-foreground/90">第 {epCode(next)} 话</span>
        {epTitle(next) && <span className="ml-1.5">{epTitle(next)}</span>}
      </>
    );
  } else if (!p.exact && p.total) line = `看到第 ${p.watched} 话`;
  else line = p.watched ? `看到第 ${p.watched} 话` : "尚未开始";

  const lastAired = eps
    ? [...mainEpisodes(eps)].reverse().find((e) => isAired(e, today) && e.status !== EpisodeStatus.Done)
    : undefined;

  return (
    <SubjectContextMenu card={card}>
      <div
        {...hover}
        className={cn(
          "group relative flex gap-3.5 rounded-xl border bg-card p-3 transition-colors hover:border-primary/35",
          p.airsToday && !p.finished && "border-primary/30",
        )}
      >
        <button type="button" onClick={() => nav.subject(card.id)} className="shrink-0" aria-label={title}>
          <Cover
            images={card.images}
            width={200}
            alt={title}
            blur={card.nsfw && prefs.blurNsfw}
            fallbackIcon={SUBJECT_ICONS[card.type]}
            className="aspect-[5/7] w-[72px] rounded-md shadow-poster"
          />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-1">
            <button
              type="button"
              onClick={() => nav.subject(card.id)}
              className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold hover:text-primary"
              title={title}
            >
              {title}
            </button>
            <CardMenu entry={entry} onWatchLatest={lastAired && p.behind > 1 ? () => eps && void watchUpTo(lastAired, eps) : undefined} />
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{line}</div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {p.airsToday && !p.finished && <Badge tone="primary">今日更新</Badge>}
            {row.bucket === "available" && p.behind > 1 && <Badge tone="amber">落后 {p.behind} 话</Badge>}
            {row.bucket === "waiting" && p.nextAirdate && (
              <Badge tone="muted">
                {card.airWeekday ? `${WEEKDAY_LABELS[card.airWeekday]}更新 · ` : ""}
                {relativeDay(p.nextAirdate)}
              </Badge>
            )}
            {p.finished && <Badge tone="green">追完了</Badge>}
          </div>
          <div className="mt-auto pt-2.5">
            <ProgressBar watched={p.watched} aired={p.aired} total={p.total} />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                {p.watched} / {p.total || "?"} 话
                {syncing && (
                  <span title="正在同步到 Bangumi" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground/70">
                    <Loader2 className="size-3 animate-spin" />
                    同步中
                  </span>
                )}
              </span>
              {p.finished ? (
                <Button size="sm" variant="secondary" onClick={() => void save(card, { type: CollectionType.Done })}>
                  <CheckCheck className="size-3.5" />
                  标为看过
                </Button>
              ) : next && eps ? (
                <Button
                  size="sm"
                  variant={p.nextAired ? "default" : "outline"}
                  onClick={() => watch(next, eps)}
                  title={p.nextAired ? undefined : "这一话还没播出，仍可提前标记"}
                >
                  <Check className="size-3.5" />
                  看完第 {epCode(next)} 话
                </Button>
              ) : row.epsLoading ? (
                <Button size="sm" variant="outline" disabled>
                  <Loader2 className="size-3.5 animate-spin" />
                  读取剧集
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => nav.subject(card.id)}>
                  打开详情
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </SubjectContextMenu>
  );
}

function CardMenu({ entry, onWatchLatest }: { entry: Entry; onWatchLatest?: () => void }) {
  const setStatus = useSetStatus();
  const card = entry.subject;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="更多操作"
          className="-mt-0.5 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={() => nav.subject(card.id)}>
          <PanelRightOpen />
          打开详情
        </DropdownMenuItem>
        {onWatchLatest && (
          <DropdownMenuItem onSelect={onWatchLatest}>
            <CheckCheck />
            标记到最新一话
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>改为</DropdownMenuLabel>
        {STATUS_ORDER.filter((t) => t !== entry.interest.type).map((t) => {
          const V = STATUS_VISUAL[t];
          return (
            <DropdownMenuItem key={t} onSelect={() => setStatus(card, t, entry.interest)}>
              <V.icon className={V.text} />
              {statusLabel(t, card.type)}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void openUrl(bgmSubjectUrl(card.id))}>
          <ExternalLink />
          在 Bangumi 打开
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 书籍/游戏等非按话条目：计数器卡片（书籍话数/卷数 ±1） */
export function CounterCard({ entry }: { entry: Entry }) {
  const card = entry.subject;
  const it = entry.interest;
  const title = titleOf(card);
  const { save } = useSaveInterest();
  const [prefs] = usePrefs();
  const isBook = card.type === SubjectType.Book;
  return (
    <SubjectContextMenu card={card}>
      <div className="group flex gap-3.5 rounded-xl border bg-card p-3 transition-colors hover:border-primary/35">
        <button type="button" onClick={() => nav.subject(card.id)} className="shrink-0" aria-label={title}>
          <Cover
            images={card.images}
            width={200}
            alt={title}
            blur={card.nsfw && prefs.blurNsfw}
            fallbackIcon={SUBJECT_ICONS[card.type]}
            className="aspect-[5/7] w-[64px] rounded-md shadow-poster"
          />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-1">
            <button
              type="button"
              onClick={() => nav.subject(card.id)}
              className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold hover:text-primary"
            >
              {title}
            </button>
            <CardMenu entry={entry} />
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">{statusLabel(it.type, card.type)}</div>
          {isBook ? (
            <div className="mt-auto space-y-1.5 pt-2">
              <Counter
                label="话"
                value={it.epStatus}
                total={card.eps}
                onChange={(v) => void save(card, { epStatus: v })}
              />
              <Counter
                label="卷"
                value={it.volStatus}
                total={card.volumes}
                onChange={(v) => void save(card, { volStatus: v })}
              />
            </div>
          ) : (
            <div className="mt-auto flex justify-end pt-2">
              <Button size="sm" variant="secondary" onClick={() => void save(card, { type: CollectionType.Done })}>
                <CheckCheck className="size-3.5" />
                {statusLabel(CollectionType.Done, card.type)}
              </Button>
            </div>
          )}
        </div>
      </div>
    </SubjectContextMenu>
  );
}

function Counter({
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
      <span className="min-w-[4.5rem] text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        第 {value}
        {total ? `/${total}` : ""} {label}
      </span>
      <ProgressBar watched={value} aired={value} total={total || Math.max(value, 1)} className="flex-1" />
      <div className="flex">
        <button
          type="button"
          aria-label={`${label}数 -1`}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
          className="flex size-6 items-center justify-center rounded-l-md border text-muted-foreground hover:bg-muted disabled:opacity-40"
        >
          <Minus className="size-3" />
        </button>
        <button
          type="button"
          aria-label={`${label}数 +1`}
          disabled={!!total && value >= total}
          onClick={() => onChange(value + 1)}
          className="flex size-6 items-center justify-center rounded-r-md border border-l-0 text-muted-foreground hover:bg-muted disabled:opacity-40"
        >
          <Plus className="size-3" />
        </button>
      </div>
    </div>
  );
}

/** 进度卡骨架 */
export function ProgressCardSkeleton() {
  return (
    <div className="flex gap-3.5 rounded-xl border bg-card p-3">
      <div className="aspect-[5/7] w-[72px] animate-pulse rounded-md bg-muted" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
        <div className="mt-auto h-1.5 animate-pulse rounded bg-muted" />
        <div className="flex justify-between">
          <div className="h-3 w-12 animate-pulse rounded bg-muted" />
          <div className="h-7 w-24 animate-pulse rounded-md bg-muted" />
        </div>
      </div>
    </div>
  );
}
