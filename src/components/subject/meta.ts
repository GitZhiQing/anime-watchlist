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
  /** 实心底（白字） */
  solid: string;
  /** 浅底 + 同色字（胶囊） */
  soft: string;
  /** 小圆点 */
  dot: string;
}

export const STATUS_VISUAL: Record<CollectionType, StatusVisual> = {
  [CollectionType.Wish]: {
    icon: Heart,
    text: "text-st-wish",
    solid: "bg-st-wish text-white",
    soft: "bg-st-wish/15 text-st-wish",
    dot: "bg-st-wish",
  },
  [CollectionType.Doing]: {
    icon: Play,
    text: "text-st-doing",
    solid: "bg-st-doing text-white dark:text-primary-foreground",
    soft: "bg-st-doing/15 text-st-doing",
    dot: "bg-st-doing",
  },
  [CollectionType.Done]: {
    icon: Check,
    text: "text-st-done",
    solid: "bg-st-done text-white",
    soft: "bg-st-done/15 text-st-done",
    dot: "bg-st-done",
  },
  [CollectionType.OnHold]: {
    icon: Pause,
    text: "text-st-hold",
    solid: "bg-st-hold text-black/80",
    soft: "bg-st-hold/15 text-st-hold",
    dot: "bg-st-hold",
  },
  [CollectionType.Dropped]: {
    icon: Trash2,
    text: "text-st-drop",
    solid: "bg-st-drop text-white",
    soft: "bg-st-drop/15 text-st-drop",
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
