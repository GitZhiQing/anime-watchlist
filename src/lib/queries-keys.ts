// 查询键（独立模块：queries.ts 与 writes.ts 共用，避免循环依赖）
import type { SearchParams } from "@/lib/api";
import type { SubjectType } from "@/types/bgm";

export const qk = {
  library: (u: string) => ["library", u] as const,
  watching: (u: string) => ["watching", u] as const,
  eps: (id: number, u?: string) => ["eps", id, u ?? ""] as const,
  home: (id: number, u?: string) => ["home", id, u ?? ""] as const,
  calendar: () => ["calendar"] as const,
  trending: (t: SubjectType) => ["trending", t] as const,
  season: (y: number, m: number) => ["season", y, m] as const,
  ranking: (t: SubjectType) => ["ranking", t] as const,
  search: (p: SearchParams) => ["search", p] as const,
  comments: (id: number) => ["comments", id] as const,
  character: (id: number) => ["character", id] as const,
  characterCasts: (id: number) => ["character-casts", id] as const,
  person: (id: number) => ["person", id] as const,
  personCasts: (id: number) => ["person-casts", id] as const,
  personWorks: (id: number) => ["person-works", id] as const,
};

/** 用户私有缓存（注销/会话失效时清除） */
export const USER_SCOPED_KEYS = ["library", "watching", "eps", "home"];
