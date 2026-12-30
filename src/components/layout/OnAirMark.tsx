import { cn } from "@/lib/utils";

/**
 * 放送漫画版品牌贴纸：荧光粉电视块 + 墨线 + 硬阴影。
 * 应用图标仍是独立的一套资源（public/logo*、src-tauri/icons），后续统一重做。
 */
export function OnAirMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-grid shrink-0 -rotate-3 place-items-center rounded-[5px] border-2 border-[var(--ink)] bg-[var(--onair-pink)] text-[#16050C] shadow-[3px_3px_0_var(--btn-shadow)]",
        className ?? "size-8",
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="none">
        <rect x="3" y="7.2" width="18" height="12.8" rx="2.2" stroke="currentColor" strokeWidth="2" />
        <path
          d="M8 3l4 4 4-4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M10 10.6v5.2l4.6-2.6L10 10.6Z" fill="currentColor" />
      </svg>
    </span>
  );
}
