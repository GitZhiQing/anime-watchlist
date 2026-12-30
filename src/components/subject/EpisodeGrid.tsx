import { useMemo, useState } from "react";
import { Check, CheckCheck, ExternalLink, MessageSquare, Undo2 } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useEpisodeActions } from "@/components/subject/episode-actions";
import { epCode, epTitle, type Ep, type SubjectCard } from "@/lib/model";
import { isAired, mainEpisodes } from "@/lib/progress";
import { cn, dayKey, relativeDay } from "@/lib/utils";
import { EpisodeStatus, EpisodeType } from "@/types/bgm";

const PAGE = 100;

/**
 * 剧集格子：一格一话。
 * 已看 = 品牌色浅底与同色字；已播未看 = 实底描边；未播 = 虚线淡色；今日播出 = 外圈高亮。
 * 点击弹出单话信息 + 「看过 / 看到这里 / 撤销」。长篇按 100 话分页，默认落在下一话所在页。
 */
export function EpisodeGrid({
  card,
  eps,
  readOnly,
  showSpecials = true,
}: {
  card: SubjectCard;
  eps: Ep[];
  readOnly?: boolean;
  showSpecials?: boolean;
}) {
  const main = useMemo(() => mainEpisodes(eps), [eps]);
  const sp = useMemo(
    () => eps.filter((e) => e.type === EpisodeType.SP).sort((a, b) => a.sort - b.sort),
    [eps],
  );
  const firstUnwatched = main.findIndex((e) => e.status !== EpisodeStatus.Done);
  const pages = Math.ceil(main.length / PAGE);
  const [page, setPage] = useState(() =>
    Math.max(0, Math.floor((firstUnwatched < 0 ? main.length - 1 : firstUnwatched) / PAGE)),
  );
  const visible = main.slice(page * PAGE, page * PAGE + PAGE);
  const today = dayKey();

  return (
    <div className="space-y-3">
      {pages > 1 && (
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPage(i)}
              className={cn(
                "h-6 rounded-[4px] border-2 px-2 font-display text-xs font-bold tabular-nums transition-colors",
                i === page
                  ? "border-foreground bg-foreground text-background shadow-[2px_2px_0_var(--onair-pink)]"
                  : "border-transparent text-muted-foreground hover:border-[var(--line-strong)] hover:bg-card hover:text-foreground",
              )}
            >
              {main[i * PAGE]?.sort}–{main[Math.min(main.length, (i + 1) * PAGE) - 1]?.sort}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {visible.map((e) => (
          <EpisodeChip key={e.id} ep={e} all={eps} card={card} today={today} readOnly={readOnly} />
        ))}
      </div>
      {showSpecials && sp.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted-foreground">SP</span>
          {sp.map((e) => (
            <EpisodeChip key={e.id} ep={e} all={eps} card={card} today={today} readOnly={readOnly} />
          ))}
        </div>
      )}
    </div>
  );
}

function EpisodeChip({
  ep,
  all,
  card,
  today,
  readOnly,
}: {
  ep: Ep;
  all: Ep[];
  card: SubjectCard;
  today: string;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { watch, watchUpTo, unwatch } = useEpisodeActions(card);
  const done = ep.status === EpisodeStatus.Done;
  const aired = isAired(ep, today);
  const isToday = ep.airdate === today;
  const label = epCode(ep);
  const main = ep.type === EpisodeType.Main;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`${label} ${epTitle(ep)}`}
          className={cn(
            "relative h-8 min-w-9 rounded-[5px] border-2 px-1.5 font-display text-[12px] font-extrabold tabular-nums transition-[background-color,border-color,transform,box-shadow]",
            done
              ? "border-[var(--btn-line)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--hard-shadow)] hover:bg-[var(--primary-hover)]"
              : aired
                ? "border-[var(--line-strong)] bg-card text-foreground hover:border-primary hover:bg-accent"
                : "border-dashed border-[var(--muted-foreground)]/55 text-muted-foreground hover:border-primary",
            ep.status === EpisodeStatus.Dropped && "line-through",
            isToday && "ring-2 ring-[var(--yellow)] ring-offset-2 ring-offset-background",
            open && "-translate-y-0.5",
          )}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="space-y-2 p-4">
          <div className="flex items-baseline gap-2">
            <span className="rounded-[3px] border-[1.5px] border-[var(--btn-line)] bg-primary px-1.5 py-0.5 font-display text-xs font-extrabold text-primary-foreground tabular-nums">
              {main ? `第 ${label} 话` : label}
            </span>
            {isToday && <span className="text-xs font-medium text-primary">今日播出</span>}
            {!aired && ep.airdate && (
              <span className="text-xs text-muted-foreground">{relativeDay(ep.airdate)}播出</span>
            )}
          </div>
          <div className="selectable">
            <div className="text-sm leading-snug font-medium">{epTitle(ep) || "（暂无标题）"}</div>
            {ep.nameCn && ep.name && ep.nameCn !== ep.name && (
              <div className="mt-0.5 text-xs text-muted-foreground">{ep.name}</div>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {ep.airdate && <span>{ep.airdate}</span>}
            {ep.duration && <span>{ep.duration}</span>}
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3" />
              {ep.comments}
            </span>
          </div>
          {ep.desc && (
            <p className="selectable line-clamp-5 text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
              {ep.desc}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 border-t-2 border-[var(--line)] bg-muted/50 px-3 py-2.5">
          {!readOnly &&
            (done ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  void unwatch(ep);
                }}
              >
                <Undo2 className="size-3.5" />
                撤销看过
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    void watch(ep, all);
                  }}
                >
                  <Check className="size-3.5" />
                  看过
                </Button>
                {main && ep.sort > 1 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setOpen(false);
                      void watchUpTo(ep, all);
                    }}
                  >
                    <CheckCheck className="size-3.5" />
                    看到这里
                  </Button>
                )}
              </>
            ))}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => void openUrl(`https://bgm.tv/ep/${ep.id}`)}
            title="在 Bangumi 查看本话讨论"
          >
            讨论
            <ExternalLink className="size-3" />
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
