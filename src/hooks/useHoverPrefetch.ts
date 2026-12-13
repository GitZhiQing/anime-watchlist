import { useRef } from "react";
import { usePrefetchSubject } from "@/lib/queries";

/** 悬停 280ms 预取条目详情（点开时零等待）；快速划过不触发 */
export function useHoverPrefetch(subjectId: number) {
  const prefetch = usePrefetchSubject();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return {
    onMouseEnter: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void prefetch(subjectId), 280);
    },
    onMouseLeave: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
  };
}
