// Bangumi HTTP 客户端核心。
// 经 Rust 常驻客户端发请求（lib/http.ts → src-tauri/src/net.rs：连接复用 + gzip + HTTP/2），
// 统一注入 UA + Bearer token，处理 401 自动刷新（刷新加锁、失败清登录态）。
// 具体端点封装见 lib/api.ts。
import { emit } from "@tauri-apps/api/event";
import { httpRequest } from "@/lib/http";
import { StoreKeys, clearAuth, getStore, setStores } from "@/lib/store";
import type { BgmUser, CollectionType, OAuthTokenResponse } from "@/types/bgm";

export const API_BASE = "https://api.bgm.tv";
export const P1_BASE = "https://next.bgm.tv/p1";
export const OAUTH_BASE = "https://bgm.tv";
export const WEB_BASE = "https://bgm.tv";
// 用 localhost（符合 RFC 8252 loopback OAuth 推荐）；Rust 侧监听 IPv6 ::1。
export const REDIRECT_URI = "http://localhost:7359/callback";
export const USER_AGENT =
  "GitZhiQing/anime-watchlist/2.0.1 (https://github.com/GitZhiQing/anime-watchlist)";

/**
 * 不发 Origin 头。Bangumi 旧站 POST /oauth/access_token 对跨源 Origin 直接返回 403 空响应。
 * Rust 常驻客户端（net.rs）本就不会注入 Origin，空值头会被跳过；保留此约定作为防御
 * （旧版 tauri-plugin-http 会自动注入 webview Origin，是 2026-11 换 token 403 的根因）。
 */
export const NO_ORIGIN = { Origin: "" } as const;

export class BgmError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "BgmError";
  }
}

/** 认证已失效：刷新令牌也失败（Bangumi 明确拒绝），登录态已被清理。 */
export class AuthExpiredError extends BgmError {
  constructor(message = "认证已失效，请重新登录") {
    super(401, message);
    this.name = "AuthExpiredError";
  }
}

async function getAccessToken(): Promise<string | undefined> {
  return getStore<string>(StoreKeys.accessToken);
}

/** 判断 token 是否已过期（提前 60s 视为过期）。 */
export async function isTokenExpired(): Promise<boolean> {
  const token = await getStore<string>(StoreKeys.accessToken);
  if (!token) return true;
  const expiresAt = await getStore<number>(StoreKeys.expiresAt);
  if (!expiresAt) return true;
  return Date.now() >= expiresAt - 60_000;
}

/** 令牌被服务端明确拒绝（应清登录态）；网络/5xx 不算，避免断网误踢下线。 */
export function isTokenDefinitivelyRejected(e: unknown): boolean {
  return e instanceof BgmError && (e.status === 400 || e.status === 401);
}

// 并发刷新去重：Bangumi 每次刷新都会轮换 refresh_token，并发刷新会互相作废，必须串行。
let refreshPromise: Promise<void> | null = null;

async function doRefresh(): Promise<void> {
  const clientId = await getStore<string>(StoreKeys.clientId);
  const clientSecret = await getStore<string>(StoreKeys.clientSecret);
  const refreshToken = await getStore<string>(StoreKeys.refreshToken);
  if (!clientId || !clientSecret || !refreshToken) {
    throw new BgmError(401, "缺少刷新令牌所需凭据，请重新登录");
  }
  // 刷新时传的 redirect_uri 必须与换 token 时一致（动态端口下尤其关键）
  const redirectUri =
    (await getStore<string>(StoreKeys.redirectUri)) ?? REDIRECT_URI;
  const res = await httpRequest({
    method: "POST",
    url: `${OAUTH_BASE}/oauth/access_token`,
    headers: {
      "User-Agent": USER_AGENT,
      "Content-Type": "application/x-www-form-urlencoded",
      ...NO_ORIGIN,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      redirect_uri: redirectUri,
    }).toString(),
    timeoutMs: 20_000,
  });
  if (res.status < 200 || res.status >= 300) {
    let msg = "刷新令牌失败，请重新登录";
    try {
      if (res.body) {
        const err = JSON.parse(res.body);
        if (err?.error_description || err?.error) {
          msg = `${msg}：${err.error_description ?? err.error}`;
        }
      }
    } catch {
      /* body 非 JSON，保持默认文案 */
    }
    throw new BgmError(res.status, msg);
  }
  let token: OAuthTokenResponse;
  try {
    token = JSON.parse(res.body) as OAuthTokenResponse;
  } catch {
    throw new BgmError(res.status, "刷新令牌响应不是有效 JSON");
  }
  // token 三键强关联，批量单次落盘（分次写盘中断会留下「新 access + 已作废旧 refresh」）
  await setStores([
    [StoreKeys.accessToken, token.access_token],
    [StoreKeys.refreshToken, token.refresh_token],
    [StoreKeys.expiresAt, Date.now() + token.expires_in * 1000],
  ]);
}

/** 用 refresh_token 刷新 access_token（并发安全）。 */
export async function refreshAccessToken(): Promise<void> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = doRefresh().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export interface BgmRequestOpts {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /**
   * 认证方式：
   * - "required"（默认）：带 token，401 → 刷新一次重试，仍失败清登录态（v0 用户接口）
   * - "optional"：有 token 就带，401 时**不刷新不清登录态**，去掉 token 匿名重试一次
   *   （p1 私有接口：其对 token 的接受策略不受我们控制，绝不能因它把用户踢下线）
   * - "none"：不带 token（公开接口）
   */
  auth?: "required" | "optional" | "none";
  /** 后台请求（批量预取等）：前台请求在途时让路 */
  background?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** 统一请求。path 不以 http 开头时拼 v0 API_BASE。 */
export async function bgmRequest<T>(
  path: string,
  opts: BgmRequestOpts = {},
): Promise<T> {
  const { method = "GET", body, query, auth = "required", background, signal, timeoutMs } = opts;
  let url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) qs.set(k, String(v));
    }
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    ...NO_ORIGIN,
  };
  if (body !== undefined && method !== "GET") {
    headers["Content-Type"] = "application/json";
  }
  if (auth !== "none") {
    const token = await getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const payload =
    body !== undefined && method !== "GET" ? JSON.stringify(body) : undefined;
  const doFetch = () =>
    httpRequest({
      method,
      url,
      headers,
      body: payload,
      timeoutMs: timeoutMs ?? 30_000,
      signal,
      background,
    });

  let res = await doFetch();

  if (res.status === 401 && auth === "optional" && headers["Authorization"]) {
    // p1：不碰登录态，匿名重试一次（公开端点即可降级拿到数据）
    delete headers["Authorization"];
    res = await doFetch();
  } else if (res.status === 401 && auth === "required") {
    // 401 → 刷新一次再重试一次（封顶单周期，避免与上层 retry 叠加触发二次刷新）
    try {
      await refreshAccessToken();
      const fresh = await getAccessToken();
      if (fresh) headers["Authorization"] = `Bearer ${fresh}`;
      res = await doFetch();
    } catch (e) {
      if (e instanceof AuthExpiredError) throw e;
      if (isTokenDefinitivelyRejected(e)) {
        await clearAuth();
        await emit("auth-expired");
        throw new AuthExpiredError();
      }
      throw e; // 网络/超时：保留登录态
    }
    if (res.status === 401) {
      await clearAuth();
      await emit("auth-expired");
      throw new AuthExpiredError("刷新后令牌仍被拒绝，请重新登录");
    }
  }

  if (res.status < 200 || res.status >= 300) {
    let msg = `请求失败 (${res.status})`;
    try {
      if (res.body) {
        const j = JSON.parse(res.body);
        msg = j?.description ?? j?.message ?? j?.error ?? msg;
      }
    } catch {
      /* ignore */
    }
    throw new BgmError(res.status, msg);
  }
  // 204 / 空 body → undefined；非空但非 JSON（代理注入页面等）显式抛错
  const text = res.body;
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new BgmError(
      res.status,
      `响应不是有效 JSON（前 80 字符：${text.slice(0, 80)}）`,
    );
  }
}

/** 有界并发 map：结果按输入顺序返回；任一失败停止派发后整体 reject。 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  fn: (item: T) => Promise<R>,
  concurrency: number,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let error: unknown;
  const workers = Array.from(
    { length: Math.max(1, Math.min(concurrency, items.length)) },
    async () => {
      for (;;) {
        const i = next++;
        if (i >= items.length || error) return;
        try {
          results[i] = await fn(items[i]);
        } catch (e) {
          error ??= e;
          next = items.length;
          return;
        }
      }
    },
  );
  await Promise.all(workers);
  if (error) throw error;
  return results;
}

// ===== 被认证流程与备份恢复直接依赖的基础端点 =====

export function getMe(): Promise<BgmUser> {
  return bgmRequest<BgmUser>("/v0/me");
}

/** 收藏写入字段（POST/PATCH body）。服务端要求改非 type 字段时也带 private。 */
export interface CollectionPatch {
  type?: CollectionType;
  ep_status?: number;
  vol_status?: number;
  rate?: number;
  comment?: string;
  tags?: string[];
  private?: boolean;
}

/** 新增或修改收藏（POST：不存在则创建，存在则修改） */
export function postCollection(
  subjectId: number,
  body: CollectionPatch,
): Promise<void> {
  return bgmRequest<void>(`/v0/users/-/collections/${subjectId}`, {
    method: "POST",
    body,
  });
}

/** 修改已存在的收藏（未收藏时 404） */
export function patchCollection(
  subjectId: number,
  patch: CollectionPatch,
): Promise<void> {
  return bgmRequest<void>(`/v0/users/-/collections/${subjectId}`, {
    method: "PATCH",
    body: patch,
  });
}
