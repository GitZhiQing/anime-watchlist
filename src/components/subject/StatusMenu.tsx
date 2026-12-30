import { ChevronDown, ExternalLink, Plus } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { STATUS_VISUAL } from "@/components/subject/meta";
import { nav } from "@/app/nav";
import { useAuthUser } from "@/hooks/useAuthUser";
import {
  STATUS_ORDER,
  bgmSubjectUrl,
  statusLabel,
  titleOf,
  type Interest,
  type SubjectCard,
} from "@/lib/model";
import { useSaveInterest } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type { CollectionType } from "@/types/bgm";

/** 改收藏状态（含登录检查 + 撤销 toast） */
export function useSetStatus() {
  const { user } = useAuthUser();
  const { save } = useSaveInterest();
  return (card: SubjectCard, type: CollectionType, prev: Interest | null) => {
    if (!user) {
      toast("登录 Bangumi 后才能收藏", {
        action: { label: "去登录", onClick: () => nav.root("settings") },
      });
      return;
    }
    if (prev?.type === type) return;
    // 立即生效、立即提示；同步失败时写引擎会回滚并单独提示重试
    void save(card, { type });
    toast.success(`《${titleOf(card)}》 → ${statusLabel(type, card.type)}`, {
      id: `status-${card.id}`,
      action: prev
        ? { label: "撤销", onClick: () => void save(card, { type: prev.type }) }
        : undefined,
    });
  };
}

function openOnBangumi(id: number) {
  void openUrl(bgmSubjectUrl(id)).catch(() => toast.error("打开浏览器失败"));
}

/** 收藏状态下拉按钮（详情页、进度卡） */
export function StatusDropdown({
  card,
  interest,
  size = "default",
  className,
}: {
  card: SubjectCard;
  interest: Interest | null;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  const setStatus = useSetStatus();
  const vis = interest ? STATUS_VISUAL[interest.type] : null;
  const Icon = vis?.icon ?? Plus;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          size={size}
          variant={interest ? "secondary" : "default"}
          className={cn(interest && vis?.soft, className)}
        >
          <Icon className="size-4" />
          {interest ? statusLabel(interest.type, card.type) : "收藏"}
          <ChevronDown className="size-3.5 opacity-80" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>标记为</DropdownMenuLabel>
        {STATUS_ORDER.map((t) => {
          const V = STATUS_VISUAL[t];
          const active = interest?.type === t;
          return (
            <DropdownMenuItem
              key={t}
              onSelect={() => setStatus(card, t, interest)}
              className={cn(active && "bg-muted font-medium")}
            >
              <V.icon className={cn("size-4", V.text)} />
              {statusLabel(t, card.type)}
              {active && <span className={cn("ml-auto size-1.5 rounded-full", V.dot)} />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openOnBangumi(card.id)}>
          <ExternalLink className="size-4" />
          {interest ? "在 Bangumi 管理/删除" : "在 Bangumi 打开"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 右键菜单里的状态项（与下拉同一套） */
export function StatusContextItems({
  card,
  interest,
}: {
  card: SubjectCard;
  interest: Interest | null;
}) {
  const setStatus = useSetStatus();
  return (
    <>
      <ContextMenuLabel>标记为</ContextMenuLabel>
      {STATUS_ORDER.map((t) => {
        const V = STATUS_VISUAL[t];
        const active = interest?.type === t;
        return (
          <ContextMenuItem
            key={t}
            onSelect={() => setStatus(card, t, interest)}
            className={cn(active && "bg-muted font-medium")}
          >
            <V.icon className={cn("size-4", V.text)} />
            {statusLabel(t, card.type)}
            {active && <span className={cn("ml-auto size-1.5 rounded-full", V.dot)} />}
          </ContextMenuItem>
        );
      })}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => openOnBangumi(card.id)}>
        <ExternalLink className="size-4" />在 Bangumi 打开
      </ContextMenuItem>
    </>
  );
}

/** 海报上统一用中性底保证可读性，语义色只落在图标上。列表里直接显示状态。 */
export function StatusPill({
  type,
  subjectType,
  className,
  overlay,
}: {
  type: CollectionType;
  subjectType?: number;
  className?: string;
  overlay?: boolean;
}) {
  const V = STATUS_VISUAL[type];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] leading-4 font-bold whitespace-nowrap",
        overlay
          ? "rounded-[3px] border-2 border-[var(--panel-line)] bg-card px-1.5 py-[2px] text-card-foreground shadow-[2px_2px_0_var(--hard-shadow)]"
          : V.text,
        className,
      )}
    >
      <V.icon className={cn("size-3", V.text)} strokeWidth={2.25} />
      {statusLabel(type, subjectType)}
    </span>
  );
}
