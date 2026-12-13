import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 系统是否开启「减弱动效」 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// ===== 日期（一律按本地日历日处理，避免 new Date("YYYY-MM-DD") 的 UTC 偏差） =====

/** 本地日期 → "YYYY-MM-DD" */
export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "YYYY-MM-DD" → 本地零点 Date */
export function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** b - a 相差的日历天数 */
export function daysBetween(a: string, b: string): number {
  const da = parseDay(a);
  const db = parseDay(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** 今天是星期几：1(一)~7(日) */
export function isoWeekday(d: Date = new Date()): number {
  return d.getDay() === 0 ? 7 : d.getDay();
}

/** 「今天 / 明天 / 3 天后 / 12月20日」 */
export function relativeDay(day: string, today = dayKey()): string {
  const n = daysBetween(today, day);
  if (n === 0) return "今天";
  if (n === 1) return "明天";
  if (n === -1) return "昨天";
  if (n > 1 && n <= 6) return `${n} 天后`;
  if (n < -1 && n >= -6) return `${-n} 天前`;
  const d = parseDay(day);
  if (!d) return day;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return sameYear
    ? `${d.getMonth() + 1}月${d.getDate()}日`
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 毫秒时间戳 → 「刚刚 / 5 分钟前 / 3 小时前 / 2 天前 / 2026-10-12」 */
export function timeAgo(ms: number): string {
  if (!ms) return "";
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 天前`;
  return dayKey(new Date(ms));
}

export function fmtDateTime(input: number | string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(input));
}

/** 12345 → 「1.2万」 */
export function compactNumber(n?: number): string {
  if (n == null) return "";
  if (n >= 10_000) return `${(n / 10_000).toFixed(n >= 100_000 ? 0 : 1)}万`;
  return String(n);
}

/** 季度：1月冬 / 4月春 / 7月夏 / 10月秋 */
export type SeasonMonth = 1 | 4 | 7 | 10;
export const SEASON_NAMES: Record<SeasonMonth, string> = {
  1: "冬",
  4: "春",
  7: "夏",
  10: "秋",
};

export function currentSeason(d = new Date()): { year: number; month: SeasonMonth } {
  const m = d.getMonth() + 1;
  const month = (m <= 3 ? 1 : m <= 6 ? 4 : m <= 9 ? 7 : 10) as SeasonMonth;
  return { year: d.getFullYear(), month };
}

export function shiftSeason(
  s: { year: number; month: SeasonMonth },
  delta: number,
): { year: number; month: SeasonMonth } {
  const idx = s.year * 4 + (s.month - 1) / 3 + delta;
  return { year: Math.floor(idx / 4), month: ((idx % 4) * 3 + 1) as SeasonMonth };
}
