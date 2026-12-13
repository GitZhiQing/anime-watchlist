// Bangumi 端点封装（v0 官方 + p1 私有）。返回归一化模型（lib/model.ts）。
// 数据源选择原则（2026-12-13 实测，详见 docs/API.md）：
// - 收藏全集：v0 /v0/users/{u}/collections（不传类型即全类型、按更新时间倒序，limit=100，约 1.6KB/条）
// - 在看：p1 /p1/collections/subjects?type=3（完整条目 + airtime.weekday + interest，一次拿全）
// - 详情：p1 /p1/subjects/{id}/home（条目+我的收藏+剧集逐集状态+角色+制作+关联+推荐+吐槽，一次请求）
// - 写操作一律走 v0（官方、有文档）：POST 收藏、PATCH 批量剧集
// p1 请求 auth="optional"：拒绝 token 时匿名降级，绝不清登录态。
// 优先级：默认是前台请求（立即发出）；批量预取类调用传 background，前台请求在途时让路（lib/http.ts）。
import {
  BgmError,
  P1_BASE,
  bgmRequest,
  mapWithConcurrency,
  postCollection,
  type CollectionPatch,
} from "@/lib/bgm";
import {
  EpisodeStatus,
  SUBJECT_TYPES,
  SubjectType,
  type P1Calendar,
  type P1CharacterCast,
  type P1Comment,
  type P1Episode,
  type P1PersonCast,
  type P1PersonWork,
  type P1Character,
  type P1Person,
  type P1Subject,
  type P1SubjectHome,
  type P1Trending,
  type Paged,
  type V0CalendarDay,
  type V0Episode,
  type V0Subject,
  type V0UserCollection,
  type V0UserEpisodeCollection,
} from "@/types/bgm";
import {
  cardFromP1Slim,
  characterFromP1,
  cleanImages,
  commentFromP1,
  detailFromP1,
  detailFromV0,
  epFromP1,
  epFromV0,
  interestFromP1,
  personDetailFromP1,
  positionNames,
  relationFromP1,
  reviewFromP1,
  staffFromP1,
  type CharacterItem,
  type CommentItem,
  type Entry,
  type Ep,
  type Interest,
  type PersonDetail,
  type PersonRef,
  type RelationItem,
  type ReviewItem,
  type StaffItem,
  type SubjectCard,
  type SubjectDetail,
} from "@/lib/model";

export interface FetchOpts {
  /** 后台预取：前台请求在途时让路 */
  background?: boolean;
  signal?: AbortSignal;
}

function p1<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  opts: FetchOpts = {},
) {
  return bgmRequest<T>(`${P1_BASE}${path}`, { auth: "optional", query, ...opts });
}

// ===== 收藏 =====

/** 当前用户全部收藏（全类型、全状态），按更新时间倒序 */
export async function fetchLibrary(username: string): Promise<V0UserCollection[]> {
  const path = `/v0/users/${encodeURIComponent(username)}/collections`;
  const PAGE = 100;
  const first = await bgmRequest<Paged<V0UserCollection>>(path, {
    query: { limit: PAGE, offset: 0 },
  });
  // 信任服务端压低后的 limit（文档写最大 50，实测接受 100）
  const step = first.limit && first.limit < PAGE ? first.limit : PAGE;
  const pages = Math.min(Math.ceil(first.total / step), 200);
  let all = first.data;
  if (pages > 1) {
    const rest = await mapWithConcurrency(
      Array.from({ length: pages - 1 }, (_, i) => (i + 1) * step),
      (offset) =>
        bgmRequest<Paged<V0UserCollection>>(path, { query: { limit: PAGE, offset } }),
      3,
    );
    all = all.concat(rest.flatMap((p) => p.data));
  }
  // 并发翻页期间列表变动会平移 offset，按 subject_id 去重
  const seen = new Set<number>();
  return all.filter((c) => (seen.has(c.subject_id) ? false : (seen.add(c.subject_id), true)));
}

/** 「在看」完整条目（p1，含放送星期/简介/interest），失败由调用方回退 v0 */
export async function fetchWatchingP1(): Promise<Entry[]> {
  const PAGE = 100;
  const out: Entry[] = [];
  for (let offset = 0; offset < 2000; offset += PAGE) {
    const res = await p1<Paged<P1Subject>>("/collections/subjects", {
      type: 3,
      limit: PAGE,
      offset,
    });
    for (const s of res.data ?? []) {
      if (!s.interest) continue;
      out.push({ subject: detailFromP1(s), interest: interestFromP1(s.interest) });
    }
    if (!res.data || res.data.length < PAGE || out.length >= res.total) break;
  }
  return out;
}

/** 新增或修改收藏（官方 POST，存在即修改） */
export function saveCollection(subjectId: number, body: CollectionPatch) {
  return postCollection(subjectId, body);
}

// ===== 剧集 =====

/** 条目全部剧集 + 当前用户逐集状态（p1 带 token 时一并返回），p1 失败回退 v0 */
export async function fetchEpisodes(
  subjectId: number,
  authed: boolean,
  opts: FetchOpts = {},
): Promise<Ep[]> {
  try {
    const PAGE = 500;
    const out: Ep[] = [];
    for (let offset = 0; offset < 5000; offset += PAGE) {
      const res = await p1<Paged<P1Episode>>(
        `/subjects/${subjectId}/episodes`,
        { limit: PAGE, offset },
        opts,
      );
      out.push(...(res.data ?? []).map(epFromP1));
      if (!res.data || res.data.length < PAGE || out.length >= res.total) break;
    }
    return out;
  } catch (e) {
    console.warn("[p1] episodes 失败，回退 v0", e);
    return fetchEpisodesV0(subjectId, authed, opts);
  }
}

async function fetchEpisodesV0(
  subjectId: number,
  authed: boolean,
  opts: FetchOpts,
): Promise<Ep[]> {
  if (authed) {
    try {
      const res = await bgmRequest<Paged<V0UserEpisodeCollection>>(
        `/v0/users/-/collections/${subjectId}/episodes`,
        { query: { limit: 1000, offset: 0 }, ...opts },
      );
      return res.data.map((x) => epFromV0(x.episode, x.type));
    } catch (e) {
      // 未收藏条目 404 → 拉公开剧集列表
      if (!(e instanceof BgmError && (e.status === 404 || e.status === 400))) throw e;
    }
  }
  const res = await bgmRequest<Paged<V0Episode>>("/v0/episodes", {
    ...opts,
    auth: "none",
    query: { subject_id: subjectId, limit: 1000, offset: 0 },
  });
  return res.data.map((e) => epFromV0(e));
}

/** 批量设置剧集状态（官方 PATCH，服务端同时重算条目完成度） */
export function setEpisodesStatus(
  subjectId: number,
  episodeIds: number[],
  status: EpisodeStatus,
): Promise<void> {
  return bgmRequest<void>(`/v0/users/-/collections/${subjectId}/episodes`, {
    method: "PATCH",
    body: { episode_id: episodeIds, type: status },
  });
}

// ===== 条目详情 =====

export interface SubjectHome {
  subject: SubjectDetail;
  interest: Interest | null;
  /** home 接口最多返回前 100 话；超出时剧集另行全量拉取 */
  episodes: Ep[];
  episodesTruncated: boolean;
  characters: CharacterItem[];
  staff: StaffItem[];
  relations: RelationItem[];
  recs: SubjectCard[];
  comments: CommentItem[];
  reviews: ReviewItem[];
  /** 数据来自 p1 聚合（false = v0 回退，只有基础信息） */
  rich: boolean;
}

export async function fetchSubjectHome(
  subjectId: number,
  opts: FetchOpts = {},
): Promise<SubjectHome> {
  try {
    const h = await p1<P1SubjectHome>(`/subjects/${subjectId}/home`, undefined, opts);
    if (!h?.subject?.id) throw new Error("home 响应缺少 subject");
    const subject = detailFromP1(h.subject);
    const episodes = (h.episodes ?? []).map(epFromP1);
    return {
      subject,
      interest: h.subject.interest ? interestFromP1(h.subject.interest) : null,
      episodes,
      episodesTruncated: episodes.length >= 100 || (subject.eps ?? 0) > 100,
      characters: (h.characters ?? []).filter((c) => c?.character).map(characterFromP1),
      staff: (h.staff ?? []).filter((s) => s?.staff).map(staffFromP1),
      relations: (h.relations ?? []).filter((r) => r?.subject).map(relationFromP1),
      recs: (h.recs ?? []).filter((r) => r?.subject).map((r) => cardFromP1Slim(r.subject)),
      comments: (h.comments ?? []).map(commentFromP1),
      reviews: (h.reviews ?? []).map(reviewFromP1),
      rich: true,
    };
  } catch (e) {
    if (e instanceof BgmError && e.status === 404) throw e;
    console.warn("[p1] home 失败，回退 v0", e);
    const s = await bgmRequest<V0Subject>(`/v0/subjects/${subjectId}`, {
      ...opts,
      auth: "optional",
    });
    return {
      subject: detailFromV0(s),
      interest: null,
      episodes: [],
      episodesTruncated: true,
      characters: [],
      staff: [],
      relations: [],
      recs: [],
      comments: [],
      reviews: [],
      rich: false,
    };
  }
}

export async function fetchComments(
  subjectId: number,
  offset: number,
  limit = 30,
): Promise<{ items: CommentItem[]; total: number }> {
  const res = await p1<Paged<P1Comment>>(`/subjects/${subjectId}/comments`, { limit, offset });
  return { items: (res.data ?? []).map(commentFromP1), total: res.total ?? 0 };
}

// ===== 发现 =====

export interface CalendarItem {
  subject: SubjectCard;
  watchers: number;
}

/** 每周放送：key 1(一)~7(日)。p1 带在看人数；失败回退 v0 /calendar */
export async function fetchCalendar(): Promise<Record<number, CalendarItem[]>> {
  try {
    const cal = await p1<P1Calendar>("/calendar");
    const out: Record<number, CalendarItem[]> = {};
    for (const [k, list] of Object.entries(cal ?? {})) {
      const wd = Number(k);
      if (!(wd >= 1 && wd <= 7)) continue;
      out[wd] = (list ?? [])
        .filter((x) => x?.subject)
        .map((x) => ({
          subject: { ...cardFromP1Slim(x.subject), airWeekday: wd },
          watchers: x.watchers ?? 0,
        }));
    }
    if (Object.keys(out).length === 0) throw new Error("p1 calendar 为空");
    return out;
  } catch (e) {
    console.warn("[p1] calendar 失败，回退 v0", e);
    const days = await bgmRequest<V0CalendarDay[]>("/calendar", { auth: "none" });
    const out: Record<number, CalendarItem[]> = {};
    for (const d of days) {
      out[d.weekday.id] = d.items.map((it) => ({
        subject: {
          id: it.id,
          type: it.type as SubjectType,
          name: it.name,
          nameCn: it.name_cn ?? "",
          images: it.images,
          date: it.air_date || undefined,
          eps: it.eps || undefined,
          score: it.rating?.score || undefined,
          votes: it.rating?.total,
          rank: it.rank || undefined,
          airWeekday: d.weekday.id,
        },
        watchers: it.collection?.doing ?? 0,
      }));
    }
    return out;
  }
}

export interface RankedCard {
  subject: SubjectCard;
  /** 热度值（p1 近期新增收藏热度，分区相对值） */
  heat: number;
}

export async function fetchTrending(type: SubjectType, limit = 60): Promise<RankedCard[]> {
  const res = await p1<Paged<P1Trending>>("/trending/subjects", { type, limit, offset: 0 });
  return (res.data ?? [])
    .filter((x) => x?.subject)
    .map((x) => ({ subject: cardFromP1Slim(x.subject), heat: x.count ?? 0 }));
}

/** 季度新番：v0 浏览接口按 3 个开播月并行翻页（完整条目，含收藏统计） */
export async function fetchSeason(year: number, month: number): Promise<SubjectDetail[]> {
  const months = [month, month + 1, month + 2];
  const lists = await Promise.all(
    months.map(async (m) => {
      const out: V0Subject[] = [];
      for (let offset = 0, page = 0; page < 20; page++) {
        const res = await bgmRequest<Paged<V0Subject>>("/v0/subjects", {
          auth: "none",
          // 必须默认 sort=date：sort=rank 会静默丢弃无排名条目
          query: { type: SubjectType.Anime, year, month: m, limit: 50, offset },
        });
        out.push(...res.data);
        if (res.data.length < 50 || out.length >= res.total) break;
        offset += res.data.length;
      }
      return out;
    }),
  );
  const seen = new Set<number>();
  return lists
    .flat()
    .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
    .map(detailFromV0);
}

/** 排行榜（v0 浏览 sort=rank，仅含有排名条目） */
export async function fetchRanking(
  type: SubjectType,
  offset: number,
  limit = 30,
): Promise<{ items: SubjectDetail[]; total: number }> {
  const res = await bgmRequest<Paged<V0Subject>>("/v0/subjects", {
    auth: "none",
    query: { type, sort: "rank", limit, offset },
  });
  return { items: res.data.map(detailFromV0), total: res.total };
}

export type SearchSort = "match" | "heat" | "rank" | "score";

export interface SearchParams {
  keyword: string;
  types: SubjectType[];
  sort: SearchSort;
  yearFrom?: number;
  yearTo?: number;
  minScore?: number;
}

/** 条目搜索（v0，官方支持 match/heat/rank/score 排序；filter 值必须是字符串数组） */
export async function searchSubjects(
  p: SearchParams,
  offset: number,
  limit = 30,
): Promise<{ items: SubjectDetail[]; total: number }> {
  const filter: Record<string, unknown> = {
    type: p.types.length ? p.types : SUBJECT_TYPES,
  };
  const airDate: string[] = [];
  if (p.yearFrom) airDate.push(`>=${p.yearFrom}-01-01`);
  if (p.yearTo) airDate.push(`<=${p.yearTo}-12-31`);
  if (airDate.length) filter.air_date = airDate;
  if (p.minScore) filter.rating = [`>=${p.minScore}`];
  const res = await bgmRequest<Paged<V0Subject>>("/v0/search/subjects", {
    method: "POST",
    auth: "optional",
    query: { limit, offset },
    body: { keyword: p.keyword, sort: p.sort, filter },
  });
  return { items: res.data.map(detailFromV0), total: res.total };
}

/** 搜索面板的轻量联想（前 8 条，匹配度排序） */
export async function quickSearch(keyword: string): Promise<SubjectDetail[]> {
  const res = await searchSubjects(
    { keyword, types: [], sort: "match" },
    0,
    8,
  );
  return res.items;
}

// ===== 角色 / 人物 =====

export async function fetchCharacter(id: number): Promise<PersonDetail> {
  const c = await p1<P1Character>(`/characters/${id}`);
  return personDetailFromP1(c, "character");
}

export async function fetchPerson(id: number): Promise<PersonDetail> {
  const p = await p1<P1Person>(`/persons/${id}`);
  return personDetailFromP1(p, "person");
}

export interface CharacterAppearance {
  subject: SubjectCard;
  casts: PersonRef[];
}

export async function fetchCharacterCasts(id: number): Promise<CharacterAppearance[]> {
  const res = await p1<Paged<P1CharacterCast>>(`/characters/${id}/casts`, { limit: 100 });
  return (res.data ?? [])
    .filter((x) => x?.subject)
    .map((x) => ({
      subject: cardFromP1Slim(x.subject),
      casts: (x.casts ?? [])
        .filter((c) => c?.person)
        .map((c) => ({
          id: c.person.id,
          name: c.person.name,
          nameCn: c.person.nameCN ?? "",
          images: cleanImages(c.person.images),
        })),
    }));
}

export interface VoiceRole {
  character: PersonRef & { role?: number };
  subjects: SubjectCard[];
}

export async function fetchPersonCasts(
  id: number,
  offset: number,
  limit = 40,
): Promise<{ items: VoiceRole[]; total: number }> {
  const res = await p1<Paged<P1PersonCast>>(`/persons/${id}/casts`, { limit, offset });
  return {
    total: res.total ?? 0,
    items: (res.data ?? [])
      .filter((x) => x?.character)
      .map((x) => ({
        character: {
          id: x.character.id,
          name: x.character.name,
          nameCn: x.character.nameCN ?? "",
          images: cleanImages(x.character.images),
          // 主角/配角在出演关系上（relations[].type），character.role 是角色种类
          role: x.relations?.[0]?.type,
        },
        subjects: (x.relations ?? []).filter((r) => r?.subject).map((r) => cardFromP1Slim(r.subject)),
      })),
  };
}

export interface PersonWork {
  subject: SubjectCard;
  positions: string[];
}

export async function fetchPersonWorks(
  id: number,
  offset: number,
  limit = 40,
): Promise<{ items: PersonWork[]; total: number }> {
  const res = await p1<Paged<P1PersonWork>>(`/persons/${id}/works`, { limit, offset });
  return {
    total: res.total ?? 0,
    items: (res.data ?? [])
      .filter((x) => x?.subject)
      .map((x) => ({ subject: cardFromP1Slim(x.subject), positions: positionNames(x.positions) })),
  };
}
