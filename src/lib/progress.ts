// 观看进度计算（纯函数）：由剧集列表（含逐集状态）推导「下一话 / 落后几话 / 今日更新 / 等待更新」。
// 剧集未加载时用收藏进度 + 开播日期做估算，保证首帧即可渲染、加载后无缝校正。
import { EpisodeStatus, EpisodeType } from "@/types/bgm";
import type { Entry, Ep } from "@/lib/model";
import { dayKey, daysBetween, isoWeekday, parseDay } from "@/lib/utils";

export interface Progress {
  /** 主篇总话数（已知最大值） */
  total: number;
  /** 已看话数 */
  watched: number;
  /** 已播出话数 */
  aired: number;
  /** 第一个未看的主篇话（按序） */
  next?: Ep;
  /** 下一话是否已播出（可以看了） */
  nextAired: boolean;
  /** 已播出但未看的话数 */
  behind: number;
  /** 今天有新一话播出 */
  airsToday: boolean;
  /** 下一次播出的日期（等待更新时有值） */
  nextAirdate?: string;
  /** 全部看完 */
  finished: boolean;
  /** 最新一话可看剧集的播出日（排序用：越新越靠前） */
  freshest?: string;
  /** 基于真实剧集列表计算（false = 估算） */
  exact: boolean;
}

export function isAired(e: Ep, today = dayKey()): boolean {
  // 无播出日期的剧集视为已播（老番 wiki 常缺日期；未来话通常已填日期）
  return !e.airdate || e.airdate <= today;
}

export function mainEpisodes(eps: Ep[]): Ep[] {
  return eps
    .filter((e) => e.type === EpisodeType.Main)
    .sort((a, b) => a.sort - b.sort);
}

export function computeProgress(
  eps: Ep[],
  fallbackTotal = 0,
  today = dayKey(),
): Progress {
  const main = mainEpisodes(eps);
  const total = Math.max(main.length, fallbackTotal);
  let watched = 0;
  let aired = 0;
  let behind = 0;
  let next: Ep | undefined;
  let upcoming: Ep | undefined;
  let freshest: string | undefined;
  let airsToday = false;
  for (const e of main) {
    const done = e.status === EpisodeStatus.Done;
    const skipped = e.status === EpisodeStatus.Dropped;
    const a = isAired(e, today);
    if (done) watched++;
    if (a) aired++;
    if (!done && !skipped && !next) next = e;
    if (!done && !skipped && a) {
      behind++;
      if (e.airdate && (!freshest || e.airdate > freshest)) freshest = e.airdate;
    }
    if (e.airdate === today) airsToday = true;
    if (!upcoming && e.airdate && e.airdate > today) upcoming = e;
  }
  const nextAired = !!next && isAired(next, today);
  return {
    total,
    watched,
    aired,
    next,
    nextAired,
    behind,
    airsToday,
    nextAirdate: !nextAired ? (next?.airdate ?? upcoming?.airdate) : undefined,
    finished: total > 0 && watched >= total,
    freshest,
    exact: true,
  };
}

/** 无剧集列表时的估算：按开播日 + 每周一话推算已播话数 */
export function estimateProgress(entry: Entry, today = dayKey()): Progress {
  const { subject, interest } = entry;
  const total = subject.eps ?? 0;
  const watched = interest.epStatus;
  let aired = total;
  let nextAirdate: string | undefined;
  const start = subject.date;
  if (start && start > today) {
    aired = 0;
    nextAirdate = start;
  } else if (start && total) {
    const weeks = Math.floor(daysBetween(start, today) / 7) + 1;
    aired = Math.min(total, Math.max(0, weeks));
    if (aired < total) {
      const d = parseDay(start);
      if (d) {
        d.setDate(d.getDate() + aired * 7);
        nextAirdate = dayKey(d);
      }
    }
  }
  const behind = Math.max(0, aired - watched);
  const airing = !!start && start <= today && aired < total;
  return {
    total,
    watched,
    aired,
    nextAired: behind > 0 || (!total && !start),
    behind,
    airsToday:
      !!subject.airWeekday &&
      subject.airWeekday === isoWeekday() &&
      (airing || aired === total) &&
      !!start &&
      daysBetween(start, today) < total * 7 + 7,
    nextAirdate: behind > 0 ? undefined : nextAirdate,
    finished: total > 0 && watched >= total,
    exact: false,
  };
}

export type ProgressBucket = "available" | "waiting" | "finished";

export function bucketOf(p: Progress): ProgressBucket {
  if (p.finished) return "finished";
  if (p.behind > 0 || p.nextAired) return "available";
  if (p.nextAirdate || (p.total > 0 && p.aired < p.total)) return "waiting";
  return "available";
}
