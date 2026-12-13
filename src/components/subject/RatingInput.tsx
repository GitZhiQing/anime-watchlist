import { useState } from "react";
import { Star, X } from "lucide-react";
import { RATING_LABELS } from "@/lib/model";
import { cn } from "@/lib/utils";

/**
 * 我的评分：5 颗星 10 档（每半颗 1 分），悬停预览 + Bangumi 评语。
 * 再点当前分数或点 × 清除评分（rate=0）。
 */
export function RatingInput({
  value,
  onChange,
  disabled,
  size = "default",
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  size?: "sm" | "default";
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const px = size === "sm" ? "size-4" : "size-5";
  return (
    <div className="flex items-center gap-2">
      <div
        className={cn("flex items-center", disabled && "pointer-events-none opacity-50")}
        onMouseLeave={() => setHover(0)}
        role="radiogroup"
        aria-label="我的评分"
      >
        {[1, 2, 3, 4, 5].map((i) => {
          const full = shown >= i * 2;
          const half = !full && shown === i * 2 - 1;
          return (
            <span key={i} className={cn("relative", px)}>
              <Star className={cn(px, "text-muted-foreground/30")} />
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: full ? "100%" : half ? "50%" : "0%" }}
              >
                <Star className={cn(px, "fill-star text-star")} />
              </span>
              {[i * 2 - 1, i * 2].map((v, k) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={value === v}
                  aria-label={`${v} 分 ${RATING_LABELS[v]}`}
                  onMouseEnter={() => setHover(v)}
                  onClick={() => onChange(value === v ? 0 : v)}
                  className={cn("absolute inset-y-0 w-1/2", k === 0 ? "left-0" : "right-0")}
                />
              ))}
            </span>
          );
        })}
      </div>
      <span className="min-w-16 text-sm tabular-nums">
        {shown > 0 ? (
          <>
            <span className="font-semibold">{shown}</span>
            <span className="ml-1.5 text-muted-foreground">{RATING_LABELS[shown]}</span>
          </>
        ) : (
          <span className="text-muted-foreground">未评分</span>
        )}
      </span>
      {value > 0 && !hover && !disabled && (
        <button
          type="button"
          onClick={() => onChange(0)}
          className="rounded p-0.5 text-muted-foreground/60 hover:bg-muted hover:text-foreground"
          title="清除评分"
          aria-label="清除评分"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
