import * as React from "react"

import { cn } from "@/lib/utils"

// 焦点样式由 globals.css 全局规则统一提供（2px 实线内收边框），此处不再定义 focus 样式
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-[5px] border-2 border-[var(--input)] bg-card px-3 py-1 text-base shadow-[2px_2px_0_var(--hard-shadow)] transition-colors selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-bold file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
