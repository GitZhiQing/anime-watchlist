import * as React from "react"

import { cn } from "@/lib/utils"

// 焦点样式由 globals.css 全局规则统一提供（2px 实线内收边框），此处不再定义 focus 样式
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content flex min-h-16 w-full rounded-[5px] border-2 border-[var(--input)] bg-card px-3 py-2 text-sm shadow-[2px_2px_0_var(--hard-shadow)] transition-colors placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
