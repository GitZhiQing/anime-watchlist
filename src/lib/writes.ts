// 写操作引擎：界面不等网络。
//
// 1. 立即：把变更写进所有相关缓存（收藏全集 / 在看 / 详情 / 剧集），界面当帧更新
// 2. 后台：网络请求按条目串行排队（同一部番连点多话，请求严格按点击顺序到达服务端）
// 3. 覆盖层：写入完成前，任何后台重拉回来的旧数据都会被重新叠加本地变更（不会「闪回」）
// 4. 失败：只回滚这一次改动涉及的字段（不整表快照还原，避免抹掉并发的其他修改），提示可重试
//
// 不用 TanStack useMutation：它是「一个 hook 一个在途 mutation」的模型，表达不了
// 「按条目排队 + 跨组件共享 + 覆盖层」；这里用模块级状态 + 订阅实现。
import { useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AuthExpiredError, type CollectionPatch } from "@/lib/bgm";
import { saveCollection, setEpisodesStatus, type SubjectHome } from "@/lib/api";
import { entryFromV0, type Entry, type Ep, type Interest, type SubjectCard } from "@/lib/model";
import { getPrefs } from "@/lib/prefs";
import { qk } from "@/lib/queries-keys";
import { CollectionType, EpisodeStatus, EpisodeType, type V0UserCollection } from "@/types/bgm";

// ===== 覆盖层：未落地的本地变更 =====

/** subjectId → 未落地的收藏字段（多次写入合并，后写覆盖先写） */
/** 本地新建、服务端尚未确认存在的收藏：其后续写入必须带 type（POST 才能建出来） */
const creating = new Set<number>();
const pendingInterest = new Map<number, { card: SubjectCard; fields: Partial<Interest>; refs: number }>();
/** subjectId → episodeId → 未落地的剧集状态 */
const pendingEps = new Map<number, Map<number, { status: EpisodeStatus; refs: number }>>();

// ===== 串行队列 + 在途计数（供 UI 显示「同步中」） =====

const chains = new Map<number, Promise<unknown>>();
const inflight = new Map<number, number>();
const listeners = new Set<() => void>();

function bump() {
  listeners.forEach((l) => l());
}

function enqueue<T>(subjectId: number, job: () => Promise<T>): Promise<T> {
  const prev = chains.get(subjectId) ?? Promise.resolve();
  inflight.set(subjectId, (inflight.get(subjectId) ?? 0) + 1);
  bump();
  const run = prev.catch(() => {}).then(job);
  const tail = run.finally(() => {
    const n = (inflight.get(subjectId) ?? 1) - 1;
    if (n <= 0) inflight.delete(subjectId);
    else inflight.set(subjectId, n);
    if (chains.get(subjectId) === tail) chains.delete(subjectId);
    bump();
  });
  // tail 只用于排队（下一次写入接在它后面），失败已由调用方经 run 处理；
  // 这里吞掉它的 rejection，否则「最后一次写入失败」会成为未处理的 Promise 拒绝
  tail.catch(() => {});
  chains.set(subjectId, tail);
  return run;
}

/** 某条目是否有未同步完成的写入（UI 可显示轻量「同步中」标记） */
export function useSyncing(subjectId: number): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (inflight.get(subjectId) ?? 0) > 0,
    () => false,
  );
}

/** 是否有任何写入在途（关闭窗口前提示等） */
export function hasPendingWrites() {
  return inflight.size > 0;
}

// ===== 缓存读写工具 =====

export function knownInterest(qc: QueryClient, username: string, subjectId: number): Interest | null {
  const home = qc.getQueryData<SubjectHome>(qk.home(subjectId, username));
  if (home?.interest) return home.interest;
  const raw = qc.getQueryData<V0UserCollection[]>(qk.library(username));
  const hit = raw?.find((c) => c.subject_id === subjectId);
  if (hit) return entryFromV0(hit).interest;
  const watching = qc.getQueryData<Entry[]>(qk.watching(username));
  return watching?.find((e) => e.subject.id === subjectId)?.interest ?? null;
}

function emptyInterest(type: CollectionType): Interest {
  return {
    type,
    rate: 0,
    epStatus: 0,
    volStatus: 0,
    comment: "",
    tags: [],
    private: getPrefs().defaultPrivate,
    updatedAt: Date.now(),
  };
}

function cardToV0(card: SubjectCard, it: Interest): V0UserCollection {
  return {
    subject_id: card.id,
    subject_type: card.type,
    type: it.type,
    rate: it.rate,
    tags: it.tags,
    comment: it.comment || null,
    ep_status: it.epStatus,
    vol_status: it.volStatus,
    updated_at: new Date(it.updatedAt).toISOString(),
    private: it.private,
    subject: {
      id: card.id,
      type: card.type,
      name: card.name,
      name_cn: card.nameCn,
      short_summary: card.summary,
      date: card.date ?? null,
      images: card.images,
      eps: card.eps,
      volumes: card.volumes,
      collection_total: card.collectionTotal,
      score: card.score,
      rank: card.rank,
      tags: card.tags?.map((name) => ({ name, count: 0 })),
    },
  };
}

function applyToV0(row: V0UserCollection, f: Partial<Interest>): V0UserCollection {
  return {
    ...row,
    ...(f.type !== undefined && { type: f.type }),
    ...(f.rate !== undefined && { rate: f.rate }),
    ...(f.epStatus !== undefined && { ep_status: f.epStatus }),
    ...(f.volStatus !== undefined && { vol_status: f.volStatus }),
    ...(f.comment !== undefined && { comment: f.comment || null }),
    ...(f.tags !== undefined && { tags: f.tags }),
    ...(f.private !== undefined && { private: f.private }),
    ...(f.updatedAt !== undefined && { updated_at: new Date(f.updatedAt).toISOString() }),
  };
}

/** 把一条收藏状态写进全部相关缓存（library / watching / home） */
function writeInterest(qc: QueryClient, username: string, card: SubjectCard, next: Interest, moveToTop = true) {
  qc.setQueryData<V0UserCollection[]>(qk.library(username), (old) => {
    if (!old) return old;
    const idx = old.findIndex((c) => c.subject_id === card.id);
    const row = idx >= 0 ? applyToV0(old[idx], next) : cardToV0(card, next);
    if (!moveToTop && idx >= 0) {
      const copy = old.slice();
      copy[idx] = row;
      return copy;
    }
    const rest = idx >= 0 ? [...old.slice(0, idx), ...old.slice(idx + 1)] : old;
    return [row, ...rest];
  });
  qc.setQueryData<Entry[]>(qk.watching(username), (old) => {
    if (!old) return old;
    const idx = old.findIndex((e) => e.subject.id === card.id);
    if (next.type !== CollectionType.Doing) {
      return idx >= 0 ? [...old.slice(0, idx), ...old.slice(idx + 1)] : old;
    }
    if (idx >= 0) {
      const copy = old.slice();
      copy[idx] = { ...copy[idx], interest: next };
      return copy;
    }
    return [{ subject: card, interest: next }, ...old];
  });
  qc.setQueryData<SubjectHome>(qk.home(card.id, username), (old) =>
    old ? { ...old, interest: next } : old,
  );
}

/** 从缓存中移除一条收藏（新建收藏失败的回滚） */
function removeInterest(qc: QueryClient, username: string, subjectId: number) {
  qc.setQueryData<V0UserCollection[]>(qk.library(username), (old) =>
    old?.filter((c) => c.subject_id !== subjectId),
  );
  qc.setQueryData<Entry[]>(qk.watching(username), (old) =>
    old?.filter((e) => e.subject.id !== subjectId),
  );
  qc.setQueryData<SubjectHome>(qk.home(subjectId, username), (old) =>
    old ? { ...old, interest: null } : old,
  );
}

function patchEps(list: Ep[] | undefined, changes: Map<number, EpisodeStatus>) {
  if (!list) return list;
  let changed = false;
  const out = list.map((e) => {
    const s = changes.get(e.id);
    if (s === undefined || s === e.status) return e;
    changed = true;
    return { ...e, status: s };
  });
  return changed ? out : list;
}

function writeEps(qc: QueryClient, username: string, subjectId: number, changes: Map<number, EpisodeStatus>) {
  qc.setQueryData<Ep[]>(qk.eps(subjectId, username), (old) => patchEps(old, changes));
  qc.setQueryData<SubjectHome>(qk.home(subjectId, username), (old) => {
    if (!old) return old;
    const eps = patchEps(old.episodes, changes)!;
    return eps === old.episodes ? old : { ...old, episodes: eps };
  });
}

function knownEps(qc: QueryClient, username: string, subjectId: number): Ep[] {
  return (
    qc.getQueryData<Ep[]>(qk.eps(subjectId, username)) ??
    qc.getQueryData<SubjectHome>(qk.home(subjectId, username))?.episodes ??
    []
  );
}

function countWatched(list: Ep[]): number {
  return list.filter((e) => e.type === EpisodeType.Main && e.status === EpisodeStatus.Done).length;
}

// ===== 覆盖层登记 =====

function holdInterest(card: SubjectCard, fields: Partial<Interest>) {
  const cur = pendingInterest.get(card.id);
  pendingInterest.set(card.id, {
    card,
    fields: { ...(cur?.fields ?? {}), ...fields },
    refs: (cur?.refs ?? 0) + 1,
  });
}

function releaseInterest(subjectId: number) {
  const cur = pendingInterest.get(subjectId);
  if (!cur) return;
  if (cur.refs <= 1) pendingInterest.delete(subjectId);
  else cur.refs--;
}

function holdEps(subjectId: number, changes: Map<number, EpisodeStatus>) {
  const m = pendingEps.get(subjectId) ?? new Map();
  for (const [id, status] of changes) {
    const cur = m.get(id);
    m.set(id, { status, refs: (cur?.refs ?? 0) + 1 });
  }
  pendingEps.set(subjectId, m);
}

function releaseEps(subjectId: number, ids: Iterable<number>) {
  const m = pendingEps.get(subjectId);
  if (!m) return;
  for (const id of ids) {
    const cur = m.get(id);
    if (!cur) continue;
    if (cur.refs <= 1) m.delete(id);
    else cur.refs--;
  }
  if (m.size === 0) pendingEps.delete(subjectId);
}

/**
 * 缓存订阅：任何查询拉回数据后，若该条目还有未落地的写入，立即把本地变更重新叠上去。
 * 解决「写入在途时后台重拉回来的旧数据把乐观值冲掉」导致的闪回。
 */
export function installWriteOverlay(qc: QueryClient, getUsername: () => string | undefined) {
  return qc.getQueryCache().subscribe((ev) => {
    if (ev.type !== "updated" || ev.action.type !== "success") return;
    if (ev.action.manual) return; // setQueryData 自己写的，不再处理
    const username = getUsername();
    if (!username) return;
    const key = ev.query.queryKey as readonly unknown[];
    const kind = key[0];
    if (kind === "library" || kind === "watching") {
      for (const [, p] of pendingInterest) {
        const base = knownInterest(qc, username, p.card.id) ?? emptyInterest(CollectionType.Wish);
        writeInterest(qc, username, p.card, { ...base, ...p.fields }, false);
      }
    } else if (kind === "home" || kind === "eps") {
      const subjectId = key[1] as number;
      const eps = pendingEps.get(subjectId);
      if (eps) writeEps(qc, username, subjectId, new Map([...eps].map(([id, v]) => [id, v.status])));
      const p = pendingInterest.get(subjectId);
      if (p && kind === "home") {
        qc.setQueryData<SubjectHome>(qk.home(subjectId, username), (old) =>
          old ? { ...old, interest: { ...(old.interest ?? emptyInterest(CollectionType.Wish)), ...p.fields } } : old,
        );
      }
    }
  });
}

// ===== 对外操作 =====

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export type InterestPatch = Partial<
  Pick<Interest, "type" | "rate" | "comment" | "tags" | "private" | "epStatus" | "volStatus">
>;

/**
 * 改收藏（状态/评分/短评/标签/私密/书籍进度）。立即生效；返回的 Promise 在服务端落地后 resolve，
 * 调用方一般不需要等待。失败时自动回滚并提示，可重试。
 */
export function saveInterest(
  qc: QueryClient,
  username: string,
  card: SubjectCard,
  patch: InterestPatch,
): Promise<boolean> {
  const prev = knownInterest(qc, username, card.id);
  const now = Date.now();
  const next: Interest = { ...(prev ?? emptyInterest(patch.type ?? CollectionType.Wish)), ...patch, updatedAt: now };
  const fields: Partial<Interest> = { ...patch, updatedAt: now };
  if (!prev) Object.assign(fields, next);
  // 新建收藏（或前一次新建尚未确认）时，服务端必须收到 type
  const isNew = !prev || creating.has(card.id);
  if (!prev) creating.add(card.id);
  const body: CollectionPatch = {};
  if (patch.type !== undefined) body.type = patch.type;
  else if (isNew) body.type = next.type;
  if (patch.rate !== undefined) body.rate = patch.rate;
  if (patch.comment !== undefined) body.comment = patch.comment;
  if (patch.tags !== undefined) body.tags = patch.tags;
  if (patch.epStatus !== undefined) body.ep_status = patch.epStatus;
  if (patch.volStatus !== undefined) body.vol_status = patch.volStatus;
  // 服务端要求带 private；已有收藏沿用原值，绝不把网页端公开的收藏改回私密
  body.private = patch.private ?? prev?.private ?? getPrefs().defaultPrivate;

  writeInterest(qc, username, card, next);
  holdInterest(card, fields);

  return enqueue(card.id, () => saveCollection(card.id, body))
    .then(() => {
      creating.delete(card.id);
      releaseInterest(card.id);
      // 新进入「在看」：后台补拉在看富数据（放送星期等 p1 字段）；当前缓存里已有乐观条目
      if (patch.type === CollectionType.Doing && prev?.type !== CollectionType.Doing) {
        void qc.invalidateQueries({ queryKey: qk.watching(username), refetchType: "none" });
      }
      return true;
    })
    .catch((e) => {
      releaseInterest(card.id);
      // 只回滚本次改动的字段（基于当前缓存，保留其他并发修改）
      if (!prev) {
        creating.delete(card.id);
        removeInterest(qc, username, card.id);
      }
      else {
        const cur = knownInterest(qc, username, card.id) ?? prev;
        const reverted = { ...cur } as Interest;
        for (const k of Object.keys(patch) as (keyof InterestPatch)[]) {
          (reverted as unknown as Record<string, unknown>)[k] = prev[k];
        }
        writeInterest(qc, username, card, reverted, false);
      }
      if (!(e instanceof AuthExpiredError)) {
        toast.error(`「${card.nameCn || card.name}」保存失败`, {
          description: errMsg(e),
          action: { label: "重试", onClick: () => void saveInterest(qc, username, card, patch) },
        });
      }
      return false;
    });
}

/** 标记为看过时是否需要先把收藏转为在看（未收藏/想看/搁置） */
function needsPromote(status: EpisodeStatus, prev: Interest | null) {
  return (
    status === EpisodeStatus.Done &&
    (!prev || prev.type === CollectionType.Wish || prev.type === CollectionType.OnHold)
  );
}

/**
 * 标记剧集（单话 / 批量 / 撤销）。立即生效；未收藏或想看的条目自动转为在看。
 * 同一部番的多次标记在后台按顺序发送。
 */
export function markEpisodes(
  qc: QueryClient,
  username: string,
  card: SubjectCard,
  ids: number[],
  status: EpisodeStatus,
): Promise<boolean> {
  const prev = knownInterest(qc, username, card.id);
  const before = new Map(knownEps(qc, username, card.id).map((e) => [e.id, e.status]));
  const changes = new Map(ids.map((id) => [id, status]));
  // 前一次新建尚未确认时也要先 POST（排在队列里的那次 POST 可能失败）
  const promote = needsPromote(status, prev) || creating.has(card.id);
  if (!prev) creating.add(card.id);

  writeEps(qc, username, card.id, changes);
  holdEps(card.id, changes);
  const full = knownEps(qc, username, card.id);
  const now = Date.now();
  const fields: Partial<Interest> = {
    ...(promote ? { type: CollectionType.Doing } : {}),
    ...(full.length ? { epStatus: countWatched(full) } : {}),
    updatedAt: now,
  };
  const next: Interest = { ...(prev ?? emptyInterest(CollectionType.Doing)), ...fields };
  if (!prev) Object.assign(fields, next);
  writeInterest(qc, username, card, next);
  holdInterest(card, fields);

  return enqueue(card.id, async () => {
    if (promote) {
      await saveCollection(card.id, {
        type: CollectionType.Doing,
        private: prev?.private ?? getPrefs().defaultPrivate,
      });
    }
    await setEpisodesStatus(card.id, ids, status);
  })
    .then(() => {
      creating.delete(card.id);
      releaseEps(card.id, ids);
      releaseInterest(card.id);
      if (promote) void qc.invalidateQueries({ queryKey: qk.watching(username), refetchType: "none" });
      return true;
    })
    .catch((e) => {
      releaseEps(card.id, ids);
      releaseInterest(card.id);
      // 回滚本次涉及的剧集与收藏字段
      writeEps(qc, username, card.id, new Map(ids.map((id) => [id, before.get(id) ?? EpisodeStatus.None])));
      if (!prev) {
        creating.delete(card.id);
        removeInterest(qc, username, card.id);
      }
      else {
        const eps = knownEps(qc, username, card.id);
        const cur = knownInterest(qc, username, card.id) ?? prev;
        writeInterest(
          qc,
          username,
          card,
          {
            ...cur,
            ...(promote ? { type: prev.type } : {}),
            epStatus: eps.length ? countWatched(eps) : prev.epStatus,
          },
          false,
        );
      }
      if (!(e instanceof AuthExpiredError)) {
        toast.error(`「${card.nameCn || card.name}」进度同步失败`, {
          description: errMsg(e),
          action: { label: "重试", onClick: () => void markEpisodes(qc, username, card, ids, status) },
        });
      }
      return false;
    });
}

