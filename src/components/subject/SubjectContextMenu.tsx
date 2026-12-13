import type { ReactNode } from "react";
import { Copy, PanelRightOpen } from "lucide-react";
import { toast } from "sonner";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { StatusContextItems } from "@/components/subject/StatusMenu";
import { nav } from "@/app/nav";
import { useMyInterest } from "@/app/library-context";
import { titleOf, type SubjectCard } from "@/lib/model";

/** 任意条目元素的右键菜单：打开详情 / 改收藏状态 / 外链 / 复制标题 */
export function SubjectContextMenu({
  card,
  children,
}: {
  card: SubjectCard;
  children: ReactNode;
}) {
  const interest = useMyInterest(card.id);
  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem onSelect={() => nav.subject(card.id)}>
          <PanelRightOpen className="size-4" />
          打开详情
        </ContextMenuItem>
        <ContextMenuSeparator />
        <StatusContextItems card={card} interest={interest} />
        <ContextMenuItem
          onSelect={() =>
            void navigator.clipboard
              .writeText(titleOf(card))
              .then(() => toast.success("已复制标题"))
          }
        >
          <Copy className="size-4" />
          复制标题
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
