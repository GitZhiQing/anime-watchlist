// Bangumi 原始 API 类型（v0 官方 api.bgm.tv + p1 私有 next.bgm.tv）。
// 只描述「接口返回什么」；应用内统一使用 lib/model.ts 的归一化模型，渲染层不直接消费这里的形状。
// 形状依据：v0 OpenAPI（bangumi/api open-api/v0.yaml）+ p1 线上规范（next.bgm.tv/p1/openapi.json），
// 2026-12-13 用真实账号实测核对，详见 docs/API.md。

// ===== 枚举 =====

/** 条目类型（无 5） */
export enum SubjectType {
  Book = 1,
  Anime = 2,
  Music = 3,
  Game = 4,
  Real = 6,
}

/** 动画优先的展示顺序 */
export const SUBJECT_TYPES: SubjectType[] = [
  SubjectType.Anime,
  SubjectType.Book,
  SubjectType.Game,
  SubjectType.Music,
  SubjectType.Real,
];

/** 条目收藏状态 */
export enum CollectionType {
  Wish = 1,
  Done = 2,
  Doing = 3,
  OnHold = 4,
  Dropped = 5,
}

/** 章节收藏状态（0 = 撤销/未看） */
export enum EpisodeStatus {
  None = 0,
  Wish = 1,
  Done = 2,
  Dropped = 3,
}

/** 章节类型 */
export enum EpisodeType {
  Main = 0,
  SP = 1,
  OP = 2,
  ED = 3,
  PV = 4,
  MAD = 5,
  Other = 6,
}

// ===== 通用 =====

export interface SubjectImages {
  small?: string;
  grid?: string;
  large?: string;
  medium?: string;
  common?: string;
}

export interface Tag {
  name: string;
  count: number;
}

export interface Paged<T> {
  data: T[];
  total: number;
  limit?: number;
  offset?: number;
}

/** infobox：v0 为 {key, value: string | {k?,v}[]}，p1 为 {key, values: {k?,v}[]} */
export interface InfoboxItem {
  key: string;
  value?: string | Array<{ k?: string; v: string }>;
  values?: Array<{ k?: string; v: string }>;
}

// ===== v0 =====

/** 收藏列表/搜索中的精简条目 */
export interface V0SlimSubject {
  id: number;
  type: SubjectType;
  name: string;
  name_cn: string;
  short_summary?: string;
  date?: string | null;
  images?: SubjectImages;
  eps?: number;
  volumes?: number;
  collection_total?: number;
  score?: number;
  rank?: number;
  tags?: Tag[];
}

export interface V0Rating {
  rank: number;
  total: number;
  score: number;
  count: Record<string, number>;
}

export interface V0CollectionStat {
  wish: number;
  collect: number;
  doing: number;
  on_hold: number;
  dropped: number;
}

/** 完整条目：/v0/subjects/{id}、/v0/subjects 浏览、/v0/search/subjects */
export interface V0Subject {
  id: number;
  type: SubjectType;
  name: string;
  name_cn: string;
  summary?: string;
  date?: string | null;
  platform?: string;
  images?: SubjectImages;
  infobox?: InfoboxItem[];
  eps?: number;
  total_episodes?: number;
  volumes?: number;
  rating?: V0Rating;
  collection?: V0CollectionStat;
  tags?: Tag[];
  meta_tags?: string[];
  nsfw?: boolean;
  series?: boolean;
}

export interface V0UserCollection {
  subject_id: number;
  subject_type: SubjectType;
  type: CollectionType;
  rate: number;
  tags: string[];
  comment: string | null;
  ep_status: number;
  vol_status: number;
  updated_at: string;
  private: boolean;
  subject?: V0SlimSubject;
}

export interface V0Episode {
  id: number;
  type: EpisodeType;
  name: string;
  name_cn: string;
  sort: number;
  ep?: number;
  airdate: string;
  comment: number;
  duration: string;
  desc: string;
  disc: number;
}

export interface V0UserEpisodeCollection {
  episode: V0Episode;
  type: EpisodeStatus;
  updated_at: number;
}

/** legacy /calendar */
export interface V0CalendarDay {
  weekday: { en: string; cn: string; ja: string; id: number };
  items: Array<{
    id: number;
    type: number;
    name: string;
    name_cn: string;
    air_date: string;
    air_weekday: number;
    images?: SubjectImages;
    eps?: number;
    rating?: { total: number; score: number };
    rank?: number;
    collection?: Partial<V0CollectionStat>;
  }>;
}

export interface BgmUser {
  id: number;
  username: string;
  nickname: string;
  sign: string;
  avatar: { large: string; medium: string; small: string };
  user_group: number;
}

export interface OAuthTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope: string | null;
  refresh_token: string;
  user_id: number;
}

/** Rust start_oauth_server 返回 */
export interface CallbackResult {
  code: string;
  state: string | null;
  port: number;
}

// ===== p1 =====
// 私有接口：形状可能漂移，字段尽量按可选声明，归一化层（lib/model.ts）兜底。

export interface P1Rating {
  rank?: number;
  count?: number[];
  score?: number;
  total?: number;
}

export interface P1Platform {
  id?: number;
  type?: string;
  typeCN?: string;
}

export interface P1Interest {
  id?: number;
  rate: number;
  type: CollectionType;
  comment?: string;
  tags?: string[];
  epStatus?: number;
  volStatus?: number;
  private?: boolean;
  updatedAt?: number;
}

export interface P1SlimSubject {
  id: number;
  name: string;
  nameCN?: string;
  type: SubjectType;
  info?: string;
  metaTags?: string[];
  rating?: P1Rating;
  images?: SubjectImages | null;
  nsfw?: boolean;
  series?: boolean;
  platform?: P1Platform;
  interest?: P1Interest | null;
}

export interface P1Subject extends P1SlimSubject {
  airtime?: { date?: string; month?: number; weekday?: number; year?: number };
  collection?: Record<string, number>;
  eps?: number;
  volumes?: number;
  infobox?: InfoboxItem[];
  summary?: string;
  tags?: Tag[];
}

export interface P1Episode {
  id: number;
  subjectID?: number;
  sort: number;
  type: EpisodeType;
  disc?: number;
  name: string;
  nameCN?: string;
  duration?: string;
  airdate?: string;
  comment?: number;
  desc?: string;
  /** 仅带 Bearer 时返回：当前用户该话的收藏状态 */
  collection?: { status: EpisodeStatus; updatedAt?: number } | null;
}

export interface P1Character {
  id: number;
  name: string;
  nameCN?: string;
  role?: number;
  info?: string;
  summary?: string;
  comment?: number;
  collects?: number;
  infobox?: InfoboxItem[];
  images?: SubjectImages | null;
  nsfw?: boolean;
}

export interface P1Person {
  id: number;
  name: string;
  nameCN?: string;
  type?: number;
  info?: string;
  summary?: string;
  career?: string[];
  comment?: number;
  collects?: number;
  infobox?: InfoboxItem[];
  images?: SubjectImages | null;
  nsfw?: boolean;
}

export interface P1SubjectCharacter {
  character: P1Character;
  casts?: Array<{ person: P1Person; relation?: number; summary?: string }>;
  type?: number;
  order?: number;
}

export interface P1Position {
  type?: { id?: number; en?: string; cn?: string; jp?: string };
  summary?: string;
  appearEps?: string;
}

export interface P1SubjectStaff {
  staff: P1Person;
  positions?: P1Position[];
}

export interface P1SubjectRelation {
  subject: P1SlimSubject;
  relation?: { id?: number; en?: string; cn?: string; jp?: string } | string;
  order?: number;
}

export interface P1SubjectRec {
  subject: P1SlimSubject;
  sim?: number;
  count?: number;
}

export interface P1User {
  id: number;
  username: string;
  nickname: string;
  avatar?: { small?: string; medium?: string; large?: string };
  sign?: string;
}

export interface P1Comment {
  id: number;
  user: P1User;
  type: CollectionType;
  rate: number;
  comment: string;
  updatedAt: number;
}

export interface P1Review {
  id: number;
  user: P1User;
  entry: {
    id: number;
    title: string;
    summary?: string;
    icon?: string;
    replies?: number;
    createdAt?: number;
  };
}

export interface P1SubjectHome {
  subject: P1Subject;
  episodes?: P1Episode[];
  characters?: P1SubjectCharacter[];
  staff?: P1SubjectStaff[];
  relations?: P1SubjectRelation[];
  recs?: P1SubjectRec[];
  comments?: P1Comment[];
  reviews?: P1Review[];
}

export type P1Calendar = Record<string, Array<{ subject: P1SlimSubject; watchers: number }>>;

export interface P1Trending {
  subject: P1SlimSubject;
  count: number;
}

/** /p1/characters/{id}/casts：角色出演的条目 + 该条目里的声优 */
export interface P1CharacterCast {
  subject: P1SlimSubject;
  casts?: Array<{ person: P1Person }>;
  type?: number;
}

/** /p1/persons/{id}/casts：声优配音的角色 + 出处条目 */
export interface P1PersonCast {
  character: P1Character;
  relations?: Array<{ subject: P1SlimSubject; type?: number }>;
}

/** /p1/persons/{id}/works：人物参与的作品 + 职位 */
export interface P1PersonWork {
  subject: P1SlimSubject;
  positions?: P1Position[];
}
