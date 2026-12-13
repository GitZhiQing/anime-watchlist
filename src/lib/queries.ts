// TanStack Query：数据 hooks 与写操作薄封装。
// 缓存结构：
// - ["library", u]   v0 原始收藏全集（V0UserCollection[]，按更新时间倒序）——全应用「我收藏了没/什么状态」的唯一索引
// - ["watching", u]  在看条目的富数据（Entry[]，p1；失败回退 library 过滤）
// - ["home", id, u]  条目详情聚合（SubjectHome）
// - ["eps", id, u]   条目全部剧集 + 逐集状态
// 写操作见 lib/writes.ts（立即生效 + 按条目串行后台同步 + 覆盖层 + 失败回滚），这里只是薄封装。
import {
  QueryClient,
  keepPreviousData,
  useInfiniteQuery,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AuthExpiredError, BgmError } from "@/lib/bgm";
import {
  fetchCalendar,
  fetchCharacter,
  fetchCharacterCasts,
  fetchComments,
  fetchEpisodes,
  fetchLibrary,
  fetchPerson,
  fetchPersonCasts,
  fetchPersonWorks,
  fetchRanking,
  fetchSeason,
  fetchSubjectHome,
  fetchTrending,
  fetchWatchingP1,
  searchSubjects,
  type SearchParams,
} from "@/lib/api";
import { entryFromV0, type Entry, type SubjectCard } from "@/lib/model";
import { qk } from "@/lib/queries-keys";
import { markEpisodes, saveInterest, type InterestPatch } from "@/lib/writes";
import { useAuthUser } from "@/hooks/useAuthUser";
import {
  CollectionType,
  type EpisodeStatus,
  type SubjectType,
  type V0UserCollection,
} from "@/types/bgm";

export function buildQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 30 * 60_000,
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: (count, err) => {
          if (err instanceof AuthExpiredError) return false;
          if (
            err instanceof BgmError &&
            err.status >= 400 &&
            err.status < 500 &&
            err.status !== 429
          )
            return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export { qk, USER_SCOPED_KEYS } from "@/lib/queries-keys";

// ===== 收藏 =====

export function libraryQueryOptions(username: string) {
  return {
    queryKey: qk.library(username),
    queryFn: () => fetchLibrary(username),
    staleTime: 2 * 60_000,
  };
}

export interface LibraryView {
  entries: Entry[];
  byId: Map<number, Entry>;
}

function toLibraryView(raw: V0UserCollection[]): LibraryView {
  const entries = raw.map(entryFromV0);
  return { entries, byId: new Map(entries.map((e) => [e.subject.id, e])) };
}

export function useLibrary() {
  const { user } = useAuthUser();
  const username = user?.username;
  return useQuery({
    ...libraryQueryOptions(username ?? ""),
    enabled: !!username,
    select: toLibraryView,
  });
}

export function useWatching() {
  const { user } = useAuthUser();
  const username = user?.username ?? "";
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.watching(username),
    enabled: !!username,
    staleTime: 2 * 60_000,
    queryFn: async (): Promise<Entry[]> => {
      try {
        return await fetchWatchingP1();
      } catch (e) {
        if (e instanceof AuthExpiredError) throw e;
        console.warn("[p1] 在看列表失败，回退 v0 收藏全集", e);
        const raw = await qc.fetchQuery(libraryQueryOptions(username));
        return raw.filter((c) => c.type === CollectionType.Doing).map(entryFromV0);
      }
    },
  });
}

// ===== 剧集 / 详情 =====

export function useEpisodes(subjectId: number, enabled = true) {
  const { user } = useAuthUser();
  return useQuery({
    queryKey: qk.eps(subjectId, user?.username),
    queryFn: ({ signal }) => fetchEpisodes(subjectId, !!user, { signal }),
    enabled: enabled && subjectId > 0,
    staleTime: 10 * 60_000,
  });
}

/** 批量拉多个条目的剧集（追番页进度卡用；p1 闸门限并发） */
export function useEpisodesMany(subjectIds: number[]) {
  const { user } = useAuthUser();
  return useQueries({
    queries: subjectIds.map((id) => ({
      queryKey: qk.eps(id, user?.username),
      // 批量预取：后台优先级，前台请求（点击/打开详情）在途时让路
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchEpisodes(id, !!user, { background: true, signal }),
      staleTime: 10 * 60_000,
    })),
  });
}

export function homeQueryOptions(subjectId: number, username?: string, background = false) {
  return {
    queryKey: qk.home(subjectId, username),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchSubjectHome(subjectId, { background, signal }),
    staleTime: 10 * 60_000,
  };
}

export function useSubjectHome(subjectId: number) {
  const { user } = useAuthUser();
  return useQuery(homeQueryOptions(subjectId, user?.username));
}

/** 悬停预取详情 */
export function usePrefetchSubject() {
  const qc = useQueryClient();
  const { user } = useAuthUser();
  // 悬停预取按前台优先级发出：悬停即意图，点开时复用同一个在途请求，
  // 若放进后台队列反而可能排在批量剧集预取后面拖慢真正的打开
  return (subjectId: number) =>
    qc.prefetchQuery(homeQueryOptions(subjectId, user?.username));
}

function pagedInfinite<T>(
  fetcher: (offset: number) => Promise<{ items: T[]; total: number }>,
  cap = Infinity,
) {
  return {
    queryFn: ({ pageParam }: { pageParam: number }) => fetcher(pageParam),
    initialPageParam: 0,
    getNextPageParam: (
      last: { items: T[]; total: number },
      all: Array<{ items: T[] }>,
    ) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return last.items.length > 0 && loaded < last.total && loaded < cap
        ? loaded
        : undefined;
    },
  };
}

export function useComments(subjectId: number, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: qk.comments(subjectId),
    ...pagedInfinite((offset) => fetchComments(subjectId, offset)),
    enabled,
    staleTime: 10 * 60_000,
  });
}

// ===== 发现 =====

export function useCalendar(enabled = true) {
  return useQuery({
    queryKey: qk.calendar(),
    queryFn: fetchCalendar,
    staleTime: 30 * 60_000,
    enabled,
  });
}

export function useTrending(type: SubjectType, enabled = true) {
  return useQuery({
    queryKey: qk.trending(type),
    queryFn: () => fetchTrending(type),
    staleTime: 30 * 60_000,
    enabled,
  });
}

export function useSeason(year: number, month: number, enabled = true) {
  return useQuery({
    queryKey: qk.season(year, month),
    queryFn: () => fetchSeason(year, month),
    staleTime: 30 * 60_000,
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useRanking(type: SubjectType, enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.ranking(type),
    ...pagedInfinite((offset) => fetchRanking(type, offset), 600),
    staleTime: 60 * 60_000,
    enabled,
  });
}

export function useSearch(params: SearchParams | null) {
  return useInfiniteQuery({
    queryKey: qk.search(params ?? { keyword: "", types: [], sort: "match" }),
    ...pagedInfinite((offset) => searchSubjects(params!, offset)),
    enabled: !!params?.keyword,
    staleTime: 5 * 60_000,
  });
}

// ===== 角色 / 人物 =====

export function useCharacter(id: number) {
  return useQuery({
    queryKey: qk.character(id),
    queryFn: () => fetchCharacter(id),
    enabled: id > 0,
    staleTime: 60 * 60_000,
  });
}

export function useCharacterCasts(id: number) {
  return useQuery({
    queryKey: qk.characterCasts(id),
    queryFn: () => fetchCharacterCasts(id),
    staleTime: 60 * 60_000,
  });
}

export function usePerson(id: number) {
  return useQuery({
    queryKey: qk.person(id),
    queryFn: () => fetchPerson(id),
    enabled: id > 0,
    staleTime: 60 * 60_000,
  });
}

export function usePersonCasts(id: number) {
  return useInfiniteQuery({
    queryKey: qk.personCasts(id),
    ...pagedInfinite((offset) => fetchPersonCasts(id, offset)),
    staleTime: 60 * 60_000,
  });
}

export function usePersonWorks(id: number) {
  return useInfiniteQuery({
    queryKey: qk.personWorks(id),
    ...pagedInfinite((offset) => fetchPersonWorks(id, offset)),
    staleTime: 60 * 60_000,
  });
}

// ===== 写操作（立即生效，后台同步） =====

export type { InterestPatch };

/** 改收藏状态/评分/短评/标签/私密/书籍进度：调用即生效，不需要 await */
export function useSaveInterest() {
  const qc = useQueryClient();
  const { user } = useAuthUser();
  const username = user?.username ?? "";
  return {
    save: (card: SubjectCard, patch: InterestPatch) => saveInterest(qc, username, card, patch),
  };
}

/** 标记剧集：调用即生效，同一部番的多次标记后台按顺序同步 */
export function useMarkEpisodes() {
  const qc = useQueryClient();
  const { user } = useAuthUser();
  const username = user?.username ?? "";
  return {
    mark: (card: SubjectCard, ids: number[], status: EpisodeStatus) =>
      markEpisodes(qc, username, card, ids, status),
  };
}

/** 手动刷新：收藏全集 + 在看 + 剧集 + 放送表 */
export function useRefreshMine() {
  const qc = useQueryClient();
  const { user } = useAuthUser();
  return async () => {
    await Promise.all([
      user && qc.invalidateQueries({ queryKey: qk.library(user.username) }),
      user && qc.invalidateQueries({ queryKey: qk.watching(user.username) }),
      qc.invalidateQueries({ queryKey: ["eps"] }),
      qc.invalidateQueries({ queryKey: qk.calendar() }),
    ]);
  };
}
