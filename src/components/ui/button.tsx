import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 border-2 border-transparent text-sm font-bold whitespace-nowrap transition-[background-color,color,transform,box-shadow,border-color] outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // 主操作：荧光粉贴纸块 + 墨线 + 硬偏移阴影；按下时阴影收起、块体下沉
        default:
          "border-[var(--btn-line)] bg-primary text-primary-foreground shadow-[3px_3px_0_var(--btn-shadow)] hover:bg-[var(--primary-hover)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        // 次级强调：浅粉底，悬停变实心粉
        accent:
          "border-[var(--btn-line)] bg-accent font-extrabold text-accent-foreground shadow-[2px_2px_0_var(--btn-shadow)] hover:bg-primary hover:text-primary-foreground active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        destructive:
          "border-[var(--btn-line)] bg-destructive text-destructive-foreground shadow-[2px_2px_0_var(--btn-shadow)] hover:bg-destructive/90 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        outline:
          "border-[var(--line-strong)] bg-card text-foreground shadow-[2px_2px_0_var(--hard-shadow)] hover:border-primary hover:bg-accent hover:text-accent-foreground active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
        secondary:
          "border-[var(--btn-line)] bg-accent text-accent-foreground shadow-[2px_2px_0_var(--btn-shadow)] hover:bg-primary hover:text-primary-foreground active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 rounded-[5px] px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 rounded-[4px] px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-[4px] px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-[5px] px-6 has-[>svg]:px-4",
        icon: "size-9 rounded-[5px]",
        "icon-xs": "size-6 rounded-[4px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-[4px]",
        "icon-lg": "size-10 rounded-[5px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
