// 应用内统一领域模型 + v0/p1 → 模型的归一化适配。
// 渲染层只消费本文件的类型；接口形状漂移只需改这里。
import {
  CollectionType,
  EpisodeStatus,
  EpisodeType,
  SubjectType,
} from "@/types/bgm";
import type {
  InfoboxItem,
  P1Character,
  P1Comment,
  P1Episode,
  P1Interest,
  P1Person,
  P1Position,
  P1Review,
  P1SlimSubject,
  P1Subject,
  P1SubjectCharacter,
  P1SubjectRelation,
  P1SubjectStaff,
  SubjectImages,
  V0Episode,
  V0SlimSubject,
  V0Subject,
  V0UserCollection,
} from "@/types/bgm";

// ===== 条目 =====

/** 列表/卡片级条目（各来源字段取并集，缺失即 undefined） */
export interface SubjectCard {
  id: number;
  type: SubjectType;
  name: string;
  nameCn: string;
  images?: SubjectImages;
  /** 开播/发售日期 YYYY-MM-DD */
  date?: string;
  eps?: number;
  volumes?: number;
  score?: number;
  rank?: number;
  /** 评分人数 */
  votes?: number;
  /** 收藏总人数 */
  collectionTotal?: number;
  /** 在看人数 */
  doing?: number;
  /** p1 info 摘要行（「12话 / 2026年10月3日 / 导演…」） */
  info?: string;
  platform?: string;
  nsfw?: boolean;
  summary?: string;
  tags?: string[];
  /** 放送星期 1(一)~7(日) */
  airWeekday?: number;
}

export interface CollectionCounts {
  wish: number;
  done: number;
  doing: number;
  onHold: number;
  dropped: number;
}

/** 详情页级条目 */
export interface SubjectDetail extends SubjectCard {
  summary: string;
  infobox: Array<{ key: string; value: string }>;
  tagList: Array<{ name: string; count: number }>;
  metaTags: string[];
  /** 1~10 分各档人数 */
  ratingCount?: number[];
  counts?: CollectionCounts;
  series?: boolean;
}

/** 当前用户对条目的收藏 */
export interface Interest {
  type: CollectionType;
  rate: number;
  epStatus: number;
  volStatus: number;
  comment: string;
  tags: string[];
  private: boolean;
  /** epoch ms */
  updatedAt: number;
}

export interface Entry {
  subject: SubjectCard;
  interest: Interest;
}

export function titleOf(s: { name: string; nameCn?: string }): string {
  return s.nameCn || s.name;
}

/** 原名与中文名不同才返回原名（用于副标题） */
export function subtitleOf(s: { name: string; nameCn?: string }): string | undefined {
  return s.nameCn && s.nameCn !== s.name ? s.name : undefined;
}

// ----- 解析工具 -----

function normDate(d?: string | null): string | undefined {
  if (!d) return undefined;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(d);
  if (!m) return undefined;
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

/** 从 p1 info 摘要行提取日期：「2026年10月3日」或「2022-09-16」 */
function dateFromInfo(info?: string): string | undefined {
  if (!info) return undefined;
  const a = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(info);
  if (a) return `${a[1]}-${a[2].padStart(2, "0")}-${a[3].padStart(2, "0")}`;
  return normDate(/(\d{4}-\d{1,2}-\d{1,2})/.exec(info)?.[1]);
}

function epsFromInfo(info?: string): number | undefined {
  const m = info ? /(\d+)\s*话/.exec(info) : null;
  return m ? Number(m[1]) : undefined;
}

export function cleanImages(images?: SubjectImages | null): SubjectImages | undefined {
  if (!images) return undefined;
  // 无图条目各字段为空串或 no_icon 占位
  const any = Object.values(images).some(
    (u) => typeof u === "string" && u && !u.includes("no_icon"),
  );
  return any ? images : undefined;
}

export function infoboxToPairs(
  infobox?: InfoboxItem[] | unknown,
): Array<{ key: string; value: string }> {
  if (!Array.isArray(infobox)) return [];
  const out: Array<{ key: string; value: string }> = [];
  for (const item of infobox as InfoboxItem[]) {
    if (!item || typeof item.key !== "string") continue;
    const raw = item.values ?? item.value;
    let value = "";
    if (typeof raw === "string") value = raw;
    else if (Array.isArray(raw)) {
      // 运行时元素也可能是纯字符串（形状多态），按宽类型处理
      value = (raw as Array<{ k?: string; v?: string } | string>)
        // wiki 模板常留空字段（「第二中文名: 」），值为空的子项整个跳过
        .filter((x) => (typeof x === "string" ? x.trim() : x?.v?.trim()))
        .map((x) => (typeof x === "string" ? x : x.k ? `${x.k}: ${x.v}` : x.v))
        .join("、");
    }
    if (value.trim()) out.push({ key: item.key, value: value.trim() });
  }
  return out;
}

function countsFromP1(c?: Record<string, number>): CollectionCounts | undefined {
  if (!c) return undefined;
  return {
    wish: c["1"] ?? 0,
    done: c["2"] ?? 0,
    doing: c["3"] ?? 0,
    onHold: c["4"] ?? 0,
    dropped: c["5"] ?? 0,
  };
}

function totalOf(c?: CollectionCounts): number | undefined {
  return c ? c.wish + c.done + c.doing + c.onHold + c.dropped : undefined;
}

// ----- v0 → 模型 -----

export function cardFromV0Slim(s: V0SlimSubject): SubjectCard {
  return {
    id: s.id,
    type: s.type,
    name: s.name,
    nameCn: s.name_cn ?? "",
    images: cleanImages(s.images),
    date: normDate(s.date),
    eps: s.eps || undefined,
    volumes: s.volumes || undefined,
    score: s.score || undefined,
    rank: s.rank || undefined,
    collectionTotal: s.collection_total,
    summary: s.short_summary || undefined,
    tags: s.tags?.map((t) => t.name),
  };
}

export function detailFromV0(s: V0Subject): SubjectDetail {
  const counts: CollectionCounts | undefined = s.collection
    ? {
        wish: s.collection.wish ?? 0,
        done: s.collection.collect ?? 0,
        doing: s.collection.doing ?? 0,
        onHold: s.collection.on_hold ?? 0,
        dropped: s.collection.dropped ?? 0,
      }
    : undefined;
  return {
    id: s.id,
    type: s.type,
    name: s.name,
    nameCn: s.name_cn ?? "",
    images: cleanImages(s.images),
    date: normDate(s.date),
    eps: s.total_episodes || s.eps || undefined,
    volumes: s.volumes || undefined,
    score: s.rating?.score || undefined,
    rank: s.rating?.rank || undefined,
    votes: s.rating?.total,
    collectionTotal: totalOf(counts),
    doing: counts?.doing,
    platform: s.platform || undefined,
    nsfw: s.nsfw,
    summary: s.summary ?? "",
    tags: s.tags?.slice(0, 12).map((t) => t.name),
    infobox: infoboxToPairs(s.infobox),
    tagList: s.tags ?? [],
    metaTags: s.meta_tags ?? [],
    ratingCount: s.rating?.count
      ? Array.from({ length: 10 }, (_, i) => s.rating!.count[String(i + 1)] ?? 0)
      : undefined,
    counts,
    series: s.series,
  };
}

export function interestFromV0(c: V0UserCollection): Interest {
  return {
    type: c.type,
    rate: c.rate ?? 0,
    epStatus: c.ep_status ?? 0,
    volStatus: c.vol_status ?? 0,
    comment: c.comment ?? "",
    tags: c.tags ?? [],
    private: !!c.private,
    updatedAt: Date.parse(c.updated_at) || 0,
  };
}

export function entryFromV0(c: V0UserCollection): Entry {
  const subject: SubjectCard = c.subject
    ? cardFromV0Slim(c.subject)
    : { id: c.subject_id, type: c.subject_type, name: `#${c.subject_id}`, nameCn: "" };
  return { subject, interest: interestFromV0(c) };
}

// ----- p1 → 模型 -----

export function cardFromP1Slim(s: P1SlimSubject): SubjectCard {
  return {
    id: s.id,
    type: s.type,
    name: s.name,
    nameCn: s.nameCN ?? "",
    images: cleanImages(s.images),
    date: dateFromInfo(s.info),
    eps: epsFromInfo(s.info),
    score: s.rating?.score || undefined,
    rank: s.rating?.rank || undefined,
    votes: s.rating?.total,
    info: s.info,
    platform: s.platform?.typeCN || s.platform?.type,
    nsfw: s.nsfw,
    tags: s.metaTags,
  };
}

export function detailFromP1(s: P1Subject): SubjectDetail {
  const counts = countsFromP1(s.collection);
  const airDate = normDate(s.airtime?.date);
  return {
    ...cardFromP1Slim(s),
    date: airDate ?? dateFromInfo(s.info),
    eps: s.eps || epsFromInfo(s.info),
    volumes: s.volumes || undefined,
    collectionTotal: totalOf(counts),
    doing: counts?.doing,
    summary: s.summary ?? "",
    airWeekday: s.airtime?.weekday || undefined,
    infobox: infoboxToPairs(s.infobox),
    tagList: s.tags ?? [],
    metaTags: s.metaTags ?? [],
    ratingCount: Array.isArray(s.rating?.count) ? s.rating!.count : undefined,
    counts,
    series: s.series,
  };
}

export function interestFromP1(i: P1Interest): Interest {
  return {
    type: i.type,
    rate: i.rate ?? 0,
    epStatus: i.epStatus ?? 0,
    volStatus: i.volStatus ?? 0,
    comment: i.comment ?? "",
    tags: i.tags ?? [],
    private: !!i.private,
    updatedAt: (i.updatedAt ?? 0) * 1000,
  };
}

// ===== 剧集 =====

export interface Ep {
  id: number;
  type: EpisodeType;
  /** 同类内排序/集数 */
  sort: number;
  name: string;
  nameCn: string;
  airdate?: string;
  duration?: string;
  comments: number;
  desc?: string;
  status: EpisodeStatus;
}

export function epFromP1(e: P1Episode): Ep {
  return {
    id: e.id,
    type: e.type ?? EpisodeType.Main,
    sort: e.sort,
    name: e.name ?? "",
    nameCn: e.nameCN ?? "",
    airdate: normDate(e.airdate),
    duration: e.duration || undefined,
    comments: e.comment ?? 0,
    desc: e.desc || undefined,
    status: e.collection?.status ?? EpisodeStatus.None,
  };
}

export function epFromV0(e: V0Episode, status = EpisodeStatus.None): Ep {
  return {
    id: e.id,
    type: e.type ?? EpisodeType.Main,
    sort: e.sort,
    name: e.name ?? "",
    nameCn: e.name_cn ?? "",
    airdate: normDate(e.airdate),
    duration: e.duration || undefined,
    comments: e.comment ?? 0,
    desc: e.desc || undefined,
    status,
  };
}

export function epTitle(e: Ep): string {
  return e.nameCn || e.name;
}

/** 「EP5」「SP1」「OP」 */
export function epCode(e: Ep): string {
  const n = Number.isInteger(e.sort) ? String(e.sort) : e.sort.toFixed(1);
  switch (e.type) {
    case EpisodeType.Main:
      return n;
    case EpisodeType.SP:
      return `SP${n}`;
    case EpisodeType.OP:
      return `OP${n}`;
    case EpisodeType.ED:
      return `ED${n}`;
    default:
      return n;
  }
}

// ===== 人物 / 角色 =====

export interface PersonRef {
  id: number;
  name: string;
  nameCn: string;
  images?: SubjectImages;
}

export interface CharacterItem extends PersonRef {
  /** 1 主角 / 2 配角 / 3 客串 */
  role?: number;
  casts: PersonRef[];
}

export interface StaffItem extends PersonRef {
  positions: string[];
}

export interface RelationItem {
  subject: SubjectCard;
  relation: string;
}

function personRef(p: P1Person | P1Character): PersonRef {
  return {
    id: p.id,
    name: p.name ?? `#${p.id}`,
    nameCn: p.nameCN ?? "",
    images: cleanImages(p.images),
  };
}

export function characterFromP1(c: P1SubjectCharacter): CharacterItem {
  return {
    ...personRef(c.character),
    // 出演关系：1 主角 / 2 配角 / 3 客串（character.role 是角色种类：角色/机体/舰船/组织，勿混用）
    role: c.type,
    casts: (c.casts ?? []).filter((x) => x?.person).map((x) => personRef(x.person)),
  };
}

export function positionNames(ps?: P1Position[]): string[] {
  return (ps ?? [])
    .map((p) => p.type?.cn || p.type?.jp || p.type?.en || "")
    .filter(Boolean);
}

export function staffFromP1(s: P1SubjectStaff): StaffItem {
  return { ...personRef(s.staff), positions: positionNames(s.positions) };
}

export function relationFromP1(r: P1SubjectRelation): RelationItem {
  const rel =
    typeof r.relation === "string"
      ? r.relation
      : r.relation?.cn || r.relation?.en || "";
  return { subject: cardFromP1Slim(r.subject), relation: rel || "关联" };
}

export interface PersonDetail extends PersonRef {
  kind: "character" | "person";
  summary: string;
  info?: string;
  infobox: Array<{ key: string; value: string }>;
  career: string[];
  /** 收藏人数 */
  collects?: number;
}

export function personDetailFromP1(
  p: P1Person | P1Character,
  kind: "character" | "person",
): PersonDetail {
  return {
    ...personRef(p),
    kind,
    summary: p.summary ?? "",
    info: p.info,
    infobox: infoboxToPairs(p.infobox),
    career: "career" in p && Array.isArray(p.career) ? p.career : [],
    collects: p.collects,
  };
}

// ===== 吐槽 / 日志 =====

export interface CommentItem {
  id: number;
  user: { id: number; name: string; avatar?: string; username: string };
  type: CollectionType;
  rate: number;
  text: string;
  time: number;
}

export function commentFromP1(c: P1Comment): CommentItem {
  return {
    id: c.id,
    user: {
      id: c.user?.id,
      username: c.user?.username,
      name: c.user?.nickname || c.user?.username || "匿名",
      avatar: c.user?.avatar?.medium || c.user?.avatar?.small,
    },
    type: c.type,
    rate: c.rate ?? 0,
    text: c.comment ?? "",
    time: (c.updatedAt ?? 0) * 1000,
  };
}

export interface ReviewItem {
  id: number;
  title: string;
  summary: string;
  user: { name: string; avatar?: string };
  replies: number;
  time: number;
}

export function reviewFromP1(r: P1Review): ReviewItem {
  return {
    id: r.entry?.id ?? r.id,
    title: r.entry?.title ?? "",
    summary: r.entry?.summary ?? "",
    user: {
      name: r.user?.nickname || r.user?.username || "",
      avatar: r.user?.avatar?.medium || r.user?.avatar?.small,
    },
    replies: r.entry?.replies ?? 0,
    time: (r.entry?.createdAt ?? 0) * 1000,
  };
}

// ===== 文案 =====

const STATUS_VERB: Record<SubjectType, string> = {
  [SubjectType.Anime]: "看",
  [SubjectType.Real]: "看",
  [SubjectType.Book]: "读",
  [SubjectType.Game]: "玩",
  [SubjectType.Music]: "听",
};

/** 随条目类型变化的状态名：想看/想读/想玩/想听… */
export function statusLabel(
  type: CollectionType,
  subjectType: SubjectType = SubjectType.Anime,
): string {
  const v = STATUS_VERB[subjectType] ?? "看";
  switch (type) {
    case CollectionType.Wish:
      return `想${v}`;
    case CollectionType.Doing:
      return `在${v}`;
    case CollectionType.Done:
      return `${v}过`;
    case CollectionType.OnHold:
      return "搁置";
    case CollectionType.Dropped:
      return "抛弃";
  }
}

export const STATUS_ORDER: CollectionType[] = [
  CollectionType.Doing,
  CollectionType.Wish,
  CollectionType.Done,
  CollectionType.OnHold,
  CollectionType.Dropped,
];

export const SUBJECT_LABELS: Record<SubjectType, string> = {
  [SubjectType.Anime]: "动画",
  [SubjectType.Book]: "书籍",
  [SubjectType.Game]: "游戏",
  [SubjectType.Music]: "音乐",
  [SubjectType.Real]: "三次元",
};

/** Bangumi 评分文案 */
export const RATING_LABELS = [
  "",
  "不忍直视",
  "很差",
  "差",
  "较差",
  "不过不失",
  "还行",
  "推荐",
  "力荐",
  "神作",
  "超神作",
];

export const WEEKDAY_LABELS = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export const ROLE_LABELS: Record<number, string> = { 1: "主角", 2: "配角", 3: "客串" };

export const CAREER_LABELS: Record<string, string> = {
  producer: "制作人员",
  mangaka: "漫画家",
  artist: "音乐人",
  seiyu: "声优",
  writer: "作家",
  illustrator: "绘师",
  actor: "演员",
};

/** 进度能按「话」逐集管理的条目类型 */
export function isEpisodic(type: SubjectType): boolean {
  return type === SubjectType.Anime || type === SubjectType.Real;
}

export function bgmSubjectUrl(id: number): string {
  return `https://bgm.tv/subject/${id}`;
}
