// 演示模式：localStorage["aw-demo"] === "1" 且开发构建时开启。
//
// 原则：番剧数据一律真实（匿名读取 Bangumi 公开接口），只有用户与收藏行为是虚构的。
// - 用户资料、收藏列表、观看进度、评分短评 → 本地虚构（lib/demo/data.ts）
// - 条目详情、封面、角色、评论、时间表、热门、排行、搜索 → 真实公开数据
// - 写操作（改状态/评分/进度）→ 本地返回成功，绝不发送到 Bangumi
//
// 用途：README 截图、界面走查、无凭据体验。
import type { HttpRequest, HttpResponse } from "@/lib/http";
import { DEMO_ENTRIES, DEMO_USER, entryById, interestOf } from "./data";

export function isDemo(): boolean {
  return import.meta.env.DEV && localStorage.getItem("aw-demo") === "1";
}

type Send = (req: HttpRequest) => Promise<HttpResponse>;

/** 匿名读取真实公开数据（不带任何凭据） */
async function real<T>(send: Send, url: string): Promise<T> {
  const r = await send({ method: "GET", url, headers: {} });
  if (r.status >= 400) throw new Error(`demo 真实数据请求失败 ${r.status}: ${url}`);
  return (r.body ? JSON.parse(r.body) : undefined) as T;
}

const paged = <T,>(data: T[], limit = 100, offset = 0) => ({
  data: data.slice(offset, offset + limit),
  total: data.length,
  limit,
  offset,
});
const ok = (data: unknown): HttpResponse => ({ status: 200, body: JSON.stringify(data) });

const subjectCache = new Map<number, Promise<any>>();
const homeCache = new Map<number, Promise<any>>();

function realSubject(send: Send, id: number) {
  if (!subjectCache.has(id)) {
    subjectCache.set(id, real(send, `https://api.bgm.tv/v0/subjects/${id}`));
  }
  return subjectCache.get(id)!;
}

function realHome(send: Send, id: number) {
  if (!homeCache.has(id)) {
    homeCache.set(id, real(send, `https://next.bgm.tv/p1/subjects/${id}/home`));
  }
  return homeCache.get(id)!;
}

/** 把真实条目 + 虚构进度合成一条收藏记录（v0 形状） */
async function collectionRow(send: Send, entry: (typeof DEMO_ENTRIES)[number]) {
  const s = await realSubject(send, entry.id);
  return {
    subject_id: s.id,
    subject_type: s.type,
    type: entry.status,
    rate: entry.rate,
    tags: entry.tags,
    comment: entry.comment ?? null,
    ep_status: entry.watched,
    vol_status: 0,
    updated_at: new Date(Date.now() - entry.daysAgo * 86400_000).toISOString(),
    private: false,
    subject: {
      id: s.id,
      type: s.type,
      name: s.name,
      name_cn: s.name_cn,
      short_summary: s.summary?.slice(0, 120) ?? "",
      date: s.date ?? null,
      images: s.images,
      eps: s.eps,
      volumes: s.volumes,
      collection_total: s.collection
        ? Object.values(s.collection).reduce((a: number, b) => a + (b as number), 0)
        : undefined,
      score: s.rating?.score,
      rank: s.rating?.rank,
      tags: s.tags,
    },
  };
}

/** 剧集列表叠加虚构的逐集状态：主篇中「已播出」的前 N 话（续作编号承接上季，不能用 sort 比较） */
function withProgress(eps: any[], watched: number) {
  const today = new Date().toISOString().slice(0, 10);
  let airedSeen = 0;
  return (eps ?? []).map((e) => {
    if (e.type !== 0) return { ...e, collection: null };
    const aired = !e.airdate || e.airdate <= today;
    if (!aired) return { ...e, collection: null };
    airedSeen++;
    return {
      ...e,
      collection: airedSeen <= watched ? { status: 2, updatedAt: Math.floor(Date.now() / 1000) } : null,
    };
  });
}

export async function demoRespond(req: HttpRequest, send: Send): Promise<HttpResponse> {
  const { method, url } = req;
  const u = new URL(url);
  const p = u.pathname;
  const q = u.searchParams;

  if (method !== "GET" && !(method === "POST" && p === "/v0/search/subjects")) {
    return { status: 204, body: "" }; // 写操作只本地生效，绝不发送到 Bangumi
  }
  if (p === "/v0/me") return ok(DEMO_USER);

  // 虚构的收藏与进度
  if (/^\/v0\/users\/[^/]+\/collections$/.test(p)) {
    const rows = await Promise.all(
      [...DEMO_ENTRIES]
        .sort((a, b) => a.daysAgo - b.daysAgo)
        .map((e) => collectionRow(send, e)),
    );
    return ok(paged(rows, Number(q.get("limit") ?? 100), Number(q.get("offset") ?? 0)));
  }
  let m = /^\/v0\/users\/[^/]+\/collections\/(\d+)$/.exec(p);
  if (m) {
    const e = entryById(Number(m[1]));
    return ok(e ? await collectionRow(send, e) : null);
  }
  if (p === "/p1/collections/subjects") {
    const doing = DEMO_ENTRIES.filter((e) => e.status === 3);
    const data = await Promise.all(
      doing.map(async (e) => {
        const h = await realHome(send, e.id);
        return { ...h.subject, interest: interestOf(e) };
      }),
    );
    return ok(paged(data, 100));
  }
  m = /^\/p1\/subjects\/(\d+)\/home$/.exec(p);
  if (m) {
    const id = Number(m[1]);
    const h = await realHome(send, id);
    const e = entryById(id);
    return ok({
      ...h,
      subject: { ...h.subject, interest: e ? interestOf(e) : null },
      episodes: withProgress(h.episodes, e?.watched ?? 0),
    });
  }
  m = /^\/p1\/subjects\/(\d+)\/episodes$/.exec(p);
  if (m) {
    const id = Number(m[1]);
    const data = await real<{ data: any[] }>(send, `https://next.bgm.tv/p1/subjects/${id}/episodes?limit=500`);
    return ok({ ...data, data: withProgress(data.data, entryById(id)?.watched ?? 0) });
  }

  // 其余接口：真实公开数据（时间表 / 热门 / 排行 / 搜索 / 季度 / 角色 / 人物 / 评论…）
  return send({ ...req, headers: {} });
}
