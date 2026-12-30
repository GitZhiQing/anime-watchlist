import {
  BookOpen,
  Check,
  Clapperboard,
  Clock,
  Gamepad2,
  Heart,
  Music,
  Pause,
  Play,
  Trash2,
  Tv,
  type LucideIcon,
} from "lucide-react";
import { CollectionType, SubjectType } from "@/types/bgm";

export interface StatusVisual {
  icon: LucideIcon;
  /** 文字色 */
  text: string;
  /** 浅底 + 同色字（收藏按钮） */
  soft: string;
  /** 小圆点 */
  dot: string;
}

export const STATUS_VISUAL: Record<CollectionType, StatusVisual> = {
  [CollectionType.Wish]: {
    icon: Heart,
    text: "text-st-wish",
    soft: "bg-st-wish/10 text-st-wish",
    dot: "bg-st-wish",
  },
  [CollectionType.Doing]: {
    icon: Play,
    text: "text-st-doing",
    soft: "bg-primary text-primary-foreground",
    dot: "bg-st-doing",
  },
  [CollectionType.Done]: {
    icon: Check,
    text: "text-st-done",
    soft: "bg-st-done/10 text-st-done",
    dot: "bg-st-done",
  },
  [CollectionType.OnHold]: {
    icon: Pause,
    text: "text-st-hold",
    soft: "bg-st-hold/10 text-st-hold",
    dot: "bg-st-hold",
  },
  [CollectionType.Dropped]: {
    icon: Trash2,
    text: "text-st-drop",
    soft: "bg-st-drop/10 text-st-drop",
    dot: "bg-st-drop",
  },
};

export const SUBJECT_ICONS: Record<SubjectType, LucideIcon> = {
  [SubjectType.Anime]: Clapperboard,
  [SubjectType.Book]: BookOpen,
  [SubjectType.Game]: Gamepad2,
  [SubjectType.Music]: Music,
  [SubjectType.Real]: Tv,
};

export const WaitingIcon = Clock;
