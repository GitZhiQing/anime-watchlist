// 统计聚合（纯函数，零请求）：输入为收藏全集，输出统计页各区块数据。
import { CollectionType, SubjectType, SUBJECT_TYPES } from "@/types/bgm";
import { STATUS_ORDER, SUBJECT_LABELS, statusLabel, type Entry } from "@/lib/model";

export interface Bar {
  key: string;
  label: string;
  value: number;
}

export interface StatsResult {
  total: number;
  byStatus: Bar[];
  byType: Bar[];
  /** 1~10 分各档数量 */
  rateBars: Bar[];
  ratedCount: number;
  myAvg: number | null;
  /** 同一批已评分条目的站内均分（对比口径一致） */
  communityAvg: number | null;
  yearBars: Bar[];
  /** 动画/三次元累计看过的话数（收藏进度之和） */
  episodesWatched: number;
  /** 按 24 分钟/话估算的时长（小时） */
  hoursEstimate: number;
  /** 看过/在看条目里出现最多的标签 */
  topTags: Bar[];
  /** 今年标记看过的数量（按收藏更新时间近似） */
  doneThisYear: number;
}

export function computeStats(entries: Entry[]): StatsResult {
  const byStatus = STATUS_ORDER.map((t) => ({
    key: String(t),
    label: statusLabel(t),
    value: entries.filter((e) => e.interest.type === t).length,
  }));
  const byType = SUBJECT_TYPES.map((t) => ({
    key: String(t),
    label: SUBJECT_LABELS[t],
    value: entries.filter((e) => e.subject.type === t).length,
  })).filter((b) => b.value > 0);

  const rated = entries.filter((e) => e.interest.rate > 0);
  const rateCounts = new Array(11).fill(0) as number[];
  for (const e of rated) rateCounts[Math.min(10, Math.max(1, Math.round(e.interest.rate)))]++;
  const rateBars = Array.from({ length: 10 }, (_, i) => ({
    key: String(i + 1),
    label: String(i + 1),
    value: rateCounts[i + 1],
  }));
  const myAvg = rated.length
    ? rated.reduce((s, e) => s + e.interest.rate, 0) / rated.length
    : null;
  const ratedScored = rated.filter((e) => (e.subject.score ?? 0) > 0);
  const communityAvg = ratedScored.length
    ? ratedScored.reduce((s, e) => s + (e.subject.score ?? 0), 0) / ratedScored.length
    : null;

  const byYear = new Map<number, number>();
  for (const e of entries) {
    const y = e.subject.date ? parseInt(e.subject.date.slice(0, 4), 10) : NaN;
    if (y > 1900 && y < 2100) byYear.set(y, (byYear.get(y) ?? 0) + 1);
  }
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  let yearBars: Bar[] = years.map(([y, n]) => ({ key: String(y), label: String(y), value: n }));
  if (years.length > 20) {
    const cut = years.length - 19;
    const earlier = years.slice(0, cut).reduce((s, [, n]) => s + n, 0);
    yearBars = [{ key: "earlier", label: "更早", value: earlier }, ...yearBars.slice(cut)];
  }

  const episodesWatched = entries
    .filter((e) => e.subject.type === SubjectType.Anime || e.subject.type === SubjectType.Real)
    .reduce(
      (s, e) =>
        s +
        (e.interest.epStatus ||
          (e.interest.type === CollectionType.Done ? (e.subject.eps ?? 0) : 0)),
      0,
    );

  const tagCount = new Map<string, number>();
  for (const e of entries) {
    if (e.interest.type !== CollectionType.Done && e.interest.type !== CollectionType.Doing)
      continue;
    for (const t of (e.subject.tags ?? []).slice(0, 8)) {
      // 过滤年份/季度/媒介/产地这类非口味标签
      if (/^\d{4}|年|月|^TV$|^OVA$|^WEB$|^OAD$|剧场版|日本|中国|美国|漫画改|小说改|原创|动画/.test(t))
        continue;
      tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    }
  }
  const topTags = [...tagCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([t, n]) => ({ key: t, label: t, value: n }));

  const thisYear = new Date().getFullYear();
  const doneThisYear = entries.filter(
    (e) =>
      e.interest.type === CollectionType.Done &&
      e.interest.updatedAt > 0 &&
      new Date(e.interest.updatedAt).getFullYear() === thisYear,
  ).length;

  return {
    total: entries.length,
    byStatus,
    byType,
    rateBars,
    ratedCount: rated.length,
    myAvg,
    communityAvg,
    yearBars,
    episodesWatched,
    hoursEstimate: Math.round((episodesWatched * 24) / 60),
    topTags,
    doneThisYear,
  };
}
