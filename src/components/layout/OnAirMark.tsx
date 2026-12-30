import { cn } from "@/lib/utils";

/**
 * 放送漫画版品牌贴纸：荧光粉块 + 墨线 + 硬阴影 + 奶油白小电视。
 * 简化电视图形与 design/icon/icon-source.cjs 的小尺寸版保持一致。
 */
export function OnAirMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-grid shrink-0 -rotate-3 place-items-center rounded-[5px] border-2 border-[var(--ink)] bg-[var(--onair-pink)] shadow-[3px_3px_0_var(--btn-shadow)]",
        className ?? "size-8",
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[70%]" fill="none">
        <path
          d="M12 8.4 9.3 5.4M12 8.4 14.7 5.4"
          stroke="#15141b"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <rect
          x="3.2"
          y="7.8"
          width="17.6"
          height="11.8"
          rx="2.6"
          fill="#fff6ea"
          stroke="#15141b"
          strokeWidth="2"
        />
        <path
          d="M10.2 10.7 10.2 16.1 15 13.4Z"
          fill="#15141b"
          stroke="#15141b"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
