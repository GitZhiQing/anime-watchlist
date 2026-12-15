import { useRef, useState, type KeyboardEvent } from "react";
import { Sparkle, Star, X } from "lucide-react";
import { RATING_LABELS } from "@/lib/model";
import { cn } from "@/lib/utils";

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** 只响应主动打分；加载、撤销和同步回滚都不播放。 */
function celebrate(button: HTMLButtonElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  button.querySelector(".lucide-star")?.animate(
    [{ scale: "0.88" }, { scale: "1.28" }, { scale: "1" }],
    { duration: 230, easing: "ease-out" },
  );
  button.querySelectorAll(".lucide-sparkle").forEach((spark, i) => {
    spark.animate(
      [
        { opacity: 0, transform: "translateY(5px) scale(0.4)" },
        { opacity: 1, transform: "translateY(0) scale(1)" },
        { opacity: 0, transform: "translateY(-5px) scale(0.6)" },
      ],
      { duration: 380, delay: i * 65, easing: "ease-out" },
    );
  });
}

/** 十星十分。鼠标或方向键只预览；点击、回车、空格才写入。 */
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
  const group = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(0);
  const [cursor, setCursor] = useState(0);
  const shown = disabled ? value : hover || cursor || value;

  function move(e: KeyboardEvent<HTMLButtonElement>, score: number) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    let next: number;
    switch (e.key) {
      case "ArrowLeft": case "ArrowDown": next = Math.max(1, score - 1); break;
      case "ArrowRight": case "ArrowUp": next = Math.min(10, score + 1); break;
      case "Home": next = 1; break;
      case "End": next = 10; break;
      default: return;
    }
    e.preventDefault();
    setHover(0);
    group.current?.querySelectorAll("button")[next - 1]?.focus();
    setCursor(next);
  }

  return (
    <div className={cn("flex max-w-full flex-wrap items-center gap-x-2 gap-y-1", disabled && "opacity-50")}>
      <div
        ref={group}
        role="radiogroup"
        aria-label="我的评分，满分 10 分，方向键预览，回车或空格确认"
        onPointerLeave={() => setHover(0)}
        className="flex"
      >
        {SCORES.map((score) => (
          <button
            key={score}
            type="button"
            role="radio"
            aria-checked={value === score}
            aria-label={`${score} 分 ${RATING_LABELS[score]}`}
            tabIndex={(cursor || value || 1) === score ? 0 : -1}
            disabled={disabled}
            onPointerEnter={(e) => {
              if (!disabled && e.pointerType !== "touch") setHover(score);
            }}
            onKeyDown={(e) => move(e, score)}
            onBlur={() => setCursor(0)}
            onClick={(e) => {
              setHover(0);
              setCursor(0);
              if (score === value) return;
              onChange(score);
              celebrate(e.currentTarget);
            }}
            className="relative grid h-[34px] w-[26px] place-items-center rounded-md"
          >
            <Star
              aria-hidden
              className={cn(
                "pointer-events-none fill-transparent transition-[color,fill,scale] duration-100",
                size === "sm" ? "size-[17px]" : "size-[20px]",
                score <= shown ? "fill-current text-star" : "text-muted-foreground/65",
                (hover || cursor) === score && "motion-safe:scale-110",
              )}
            />
            {value === score && (
              <span aria-hidden className="absolute bottom-0.5 h-[2px] w-2.5 bg-primary" />
            )}
            {score >= 9 && (
              <span aria-hidden className="pointer-events-none absolute inset-0 text-spark">
                <Sparkle className="absolute -top-1 -right-0.5 size-[10px] fill-current opacity-0" />
                <Sparkle className="absolute top-0 left-0 size-[7px] fill-current opacity-0" />
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <span className="inline-flex w-[90px] items-baseline gap-1.5 text-sm whitespace-nowrap text-muted-foreground tabular-nums">
          {shown ? (
            <>
              <span className="font-medium text-foreground"><b className="text-[17px] font-semibold">{shown}</b> 分</span>
              {RATING_LABELS[shown]}
            </>
          ) : disabled ? "未评分" : "点星评分"}
        </span>
        <button
          type="button"
          title="清除评分"
          aria-label="清除评分"
          disabled={!value || disabled}
          onClick={() => {
            group.current?.querySelector("button")?.focus({ preventScroll: true });
            onChange(0);
          }}
          className="grid size-[26px] place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:invisible"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
