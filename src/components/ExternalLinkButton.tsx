import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * 统一的站外打开按钮：方形图标按钮 + 悬停提示（与条目详情标题旁的按钮一致）。
 * 放在实体标题 / 昵称旁，不再使用带长文案的描边按钮。
 */
export function ExternalLinkButton({
  url,
  label = "在 Bangumi 打开",
  size = "icon-sm",
  className,
}: {
  url: string;
  label?: string;
  size?: "icon-sm" | "icon-xs";
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={size}
          aria-label={label}
          onClick={() => void openUrl(url).catch(() => toast.error("打开浏览器失败"))}
          className={cn(
            "shrink-0 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:text-accent-foreground",
            size === "icon-xs" ? "size-7" : "size-[32px]",
            className,
          )}
        >
          <ExternalLink className={size === "icon-xs" ? "size-3.5" : "size-[17px]"} aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
