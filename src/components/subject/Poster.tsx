import type { ReactNode } from "react";
import { Heart, Star } from "lucide-react";
import { Cover } from "@/components/subject/Cover";
import { StatusPill, useSetStatus } from "@/components/subject/StatusMenu";
import { SubjectContextMenu } from "@/components/subject/SubjectContextMenu";
import { SUBJECT_ICONS } from "@/components/subject/meta";
import { useMyInterest } from "@/app/library-context";
import { nav } from "@/app/nav";
import { useHoverPrefetch } from "@/hooks/useHoverPrefetch";
import { titleOf, type SubjectCard } from "@/lib/model";
import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { CollectionType } from "@/types/bgm";

/**
 * 海报卡片：封面为主、文字最少。
 * - 点击 → 详情页；右键 → 完整操作菜单；悬停 → 预取详情 + 「想看」一键收藏
 * - 已收藏：封面左下角状态标记
 */
export function Poster({
  card,
  caption,
  topLeft,
  className,
}: {
  card: SubjectCard;
  /** 标题下的一行说明（评分/热度/进度…）；缺省显示评分与年份 */
  caption?: ReactNode;
  /** 封面左上角标记（排名、今日更新…） */
  topLeft?: ReactNode;
  className?: string;
}) {
  const interest = useMyInterest(card.id);
  const setStatus = useSetStatus();
  const hover = useHoverPrefetch(card.id);
  const [prefs] = usePrefs();
  const title = titleOf(card);

  return (
    <SubjectContextMenu card={card}>
      <div className={cn("group relative min-w-0", className)} {...hover}>
        <button
          type="button"
          onClick={() => nav.subject(card.id)}
          className="peer block w-full rounded-md text-left"
          title={title}
        >
          <div className="relative">
            <Cover
              images={card.images}
              alt={title}
              width={400}
              blur={card.nsfw && prefs.blurNsfw}
              fallbackIcon={SUBJECT_ICONS[card.type]}
              className="aspect-[5/7] w-full rounded-lg shadow-poster ring-1 ring-border transition-shadow group-hover:ring-primary/65"
              imgClassName="motion-safe:transition-[opacity,filter,scale] motion-safe:duration-300 motion-safe:group-hover:scale-[1.035] motion-reduce:scale-100"
            />
            {topLeft && <div className="absolute top-1.5 left-1.5 flex gap-1">{topLeft}</div>}
            {interest && (
              <StatusPill
                type={interest.type}
                subjectType={card.type}
                overlay
                className="absolute bottom-2 left-2"
              />
            )}
          </div>
          <div className="mt-2.5 line-clamp-2 text-[14px] leading-[1.45] font-semibold transition-colors group-hover:text-primary">{title}</div>
          <div className="mt-1 truncate text-[12px] leading-4 text-muted-foreground tabular-nums">
            {caption ?? <DefaultCaption card={card} />}
          </div>
        </button>
        {!interest && (
          <button
            type="button"
            title="加入想看"
            aria-label="加入想看"
            onClick={(e) => {
              e.stopPropagation();
              setStatus(card, CollectionType.Wish, null);
            }}
            className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-sm bg-black/65 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 peer-focus-visible:opacity-100 hover:bg-primary hover:text-primary-foreground focus-visible:opacity-100"
          >
            <Heart className="size-3.5" />
          </button>
        )}
      </div>
    </SubjectContextMenu>
  );
}

export function ScoreText({ score, className }: { score?: number; className?: string }) {
  if (!score) return <span className={cn("text-muted-foreground/60", className)}>暂无评分</span>;
  return (
    <span className={cn("inline-flex items-center gap-0.5 tabular-nums", className)}>
      <Star className="size-3 fill-star text-star" />
      {score.toFixed(1)}
    </span>
  );
}

function DefaultCaption({ card }: { card: SubjectCard }) {
  const year = card.date?.slice(0, 4);
  return (
    <span className="inline-flex items-center gap-2">
      <ScoreText score={card.score} />
      {year && <span>{year}</span>}
    </span>
  );
}

/** 海报栅格骨架 */
export function PosterSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="poster-grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="aspect-[5/7] animate-pulse rounded-lg bg-muted" />
          <div className="mt-2 h-3.5 w-4/5 animate-pulse rounded bg-muted" />
          <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
