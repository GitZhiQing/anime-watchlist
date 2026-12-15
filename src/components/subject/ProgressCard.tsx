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
    <div aria-hidden className={cn("relative h-[4px] overflow-hidden rounded-xs bg-foreground/10", className)}>
      <div
        className="absolute inset-y-0 left-0 bg-track/30"
        style={{ width: `${Math.min(100, (Math.max(aired, watched) / t) * 100)}%` }}
      />
      <div
        className="absolute inset-y-0 left-0 bg-track transition-[width] duration-300"
        style={{ width: `${Math.min(100, (watched / t) * 100)}%` }}
      />
    </div>
  );
}

const cardFrame = "group flex min-h-[140px] min-w-0 gap-4 rounded-xl bg-card pr-4 shadow-panel ring-1 ring-border/50 transition-shadow hover:ring-primary/45 focus-within:ring-primary/45";
const coverButton = "relative w-[100px] shrink-0 self-stretch overflow-hidden rounded-l-xl";
const coverClass = "absolute inset-0 size-full";
const cardBody = "flex min-w-0 flex-1 flex-col py-3.5";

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
      <div {...hover} className={cardFrame}>
        <button type="button" onClick={() => nav.subject(card.id)} className={coverButton} aria-label={title}>
          <Cover
            images={card.images}
            width={200}
            alt={title}
            blur={card.nsfw && prefs.blurNsfw}
            fallbackIcon={SUBJECT_ICONS[card.type]}
            className={coverClass}
            imgClassName="motion-safe:transition-[opacity,filter,scale] motion-safe:hover:scale-105"
          />
        </button>
        <div className={cardBody}>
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
          <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{line}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-4 text-muted-foreground tabular-nums empty:hidden">
            {p.airsToday && !p.finished && (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                <span className="size-[5px] rounded-full bg-current" />今日更新
              </span>
            )}
            {row.bucket === "available" && p.behind > 1 && <span className="text-st-hold">落后 {p.behind} 话</span>}
            {row.bucket === "waiting" && p.nextAirdate && (
              <span>
                {card.airWeekday ? `${WEEKDAY_LABELS[card.airWeekday]}更新 · ` : ""}
                {relativeDay(p.nextAirdate)}
              </span>
            )}
            {p.finished && <span className="text-st-done">追完了</span>}
          </div>
          <div className="mt-auto pt-2.5">
            <ProgressBar watched={p.watched} aired={p.aired} total={p.total} />
            <div className="mt-2.5 flex items-center justify-between gap-1.5">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] whitespace-nowrap text-muted-foreground tabular-nums">
                <span><strong className="font-semibold text-foreground">{p.watched}</strong> / {p.total || "?"} 话</span>
                {syncing && (
                  <span title="正在同步到 Bangumi" className="inline-flex min-w-0 items-center gap-1 text-[11px]">
                    <Loader2 className="size-3 shrink-0 animate-spin" />
                    <span className="truncate">同步中</span>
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
                  variant={p.nextAired ? "accent" : "outline"}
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
      <div className={cardFrame}>
        <button type="button" onClick={() => nav.subject(card.id)} className={coverButton} aria-label={title}>
          <Cover
            images={card.images}
            width={200}
            alt={title}
            blur={card.nsfw && prefs.blurNsfw}
            fallbackIcon={SUBJECT_ICONS[card.type]}
            className={coverClass}
            imgClassName="motion-safe:transition-[opacity,filter,scale] motion-safe:hover:scale-105"
          />
        </button>
        <div className={cardBody}>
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
    <div className={cardFrame}>
      <div className={cn(coverButton, "animate-pulse bg-muted")} />
      <div className={cn(cardBody, "gap-2")}>
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
        <div className="mt-auto h-[4px] animate-pulse bg-muted" />
        <div className="flex justify-between">
          <div className="h-3 w-12 animate-pulse rounded bg-muted" />
          <div className="h-7 w-24 animate-pulse rounded-md bg-muted" />
        </div>
      </div>
    </div>
  );
}
