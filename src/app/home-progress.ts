// 追番进度聚合：在看条目 × 剧集逐集状态 → 每部的「下一话 / 落后几话 / 等待更新」。
// 追番页与侧边栏角标共用（TanStack 去重，同一份请求）。剧集未到时先用估算，到达后校正。
import { useMemo } from "react";
import { useEpisodesMany, useWatching } from "@/lib/queries";
import { isEpisodic, type Entry, type Ep } from "@/lib/model";
import {
  bucketOf,
  computeProgress,
  estimateProgress,
  type Progress,
  type ProgressBucket,
} from "@/lib/progress";
import { dayKey } from "@/lib/utils";

export interface ProgressRow {
  entry: Entry;
  eps?: Ep[];
  progress: Progress;
  bucket: ProgressBucket;
  epsLoading: boolean;
}

export function useHomeProgress(enabled = true) {
  const watching = useWatching();
  const entries = enabled ? (watching.data ?? []) : [];
  const episodic = entries.filter((e) => isEpisodic(e.subject.type));
  const others = entries.filter((e) => !isEpisodic(e.subject.type));
  const epsQs = useEpisodesMany(episodic.map((e) => e.subject.id));
  const sig = epsQs.map((q) => q.dataUpdatedAt).join(",");
  const today = dayKey();

  const rows = useMemo<ProgressRow[]>(
    () =>
      episodic.map((entry, i) => {
        const eps = epsQs[i]?.data;
        const progress =
          eps && eps.some((e) => e.type === 0)
            ? computeProgress(eps, entry.subject.eps, today)
            : estimateProgress(entry, today);
        return {
          entry,
          eps,
          progress,
          bucket: bucketOf(progress),
          epsLoading: !!epsQs[i]?.isPending,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watching.data, sig, today],
  );

  const availableCount = rows.filter((r) => r.bucket === "available").length;
  const todayCount = rows.filter((r) => r.progress.airsToday).length;
  const behindEps = rows.reduce((n, r) => n + (r.bucket === "available" ? r.progress.behind : 0), 0);

  return { watching, rows, others, availableCount, todayCount, behindEps };
}
