// 底层传输：经 Rust 常驻客户端（src-tauri/src/net.rs）发请求。
// 相比 @tauri-apps/plugin-http 的 fetch：连接复用（免每次代理 CONNECT + TLS 握手）、
// gzip/brotli 压缩、HTTP/2、一次 IPC 往返拿到完整正文。
//
// 优先级：前台请求（用户点击触发的写操作、打开的详情页）直接发出；
// 后台请求（批量预取剧集、悬停预取）经闸门排队——无前台请求时并发 3，
// 有前台请求在途时收紧到 1（让路但不饿死）。
import { invoke } from "@tauri-apps/api/core";
import { demoRespond, isDemo } from "@/lib/demo";

export interface HttpResponse {
  status: number;
  body: string;
}

export interface HttpRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** 后台请求：受并发闸门限制，前台请求在途时让路 */
  background?: boolean;
}

/** 网络层失败（连接/超时/取消）——不是服务端明确拒绝，不应清登录态 */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

let nextId = 1;
let foreground = 0;
let bgActive = 0;
const bgQueue: Array<() => void> = [];

function bgLimit() {
  return foreground > 0 ? 1 : 3;
}

function pumpBackground() {
  while (bgActive < bgLimit() && bgQueue.length > 0) {
    bgActive++;
    bgQueue.shift()!();
  }
}

async function acquireBackground() {
  if (bgActive < bgLimit() && bgQueue.length === 0) {
    bgActive++;
    return;
  }
  await new Promise<void>((resolve) => bgQueue.push(resolve));
}

function releaseBackground() {
  bgActive--;
  pumpBackground();
}

async function send(req: HttpRequest): Promise<HttpResponse> {
  if (req.signal?.aborted) throw new NetworkError("请求已取消");
  const id = nextId++;
  const onAbort = () => void invoke("api_cancel", { id }).catch(() => {});
  req.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await invoke<HttpResponse>("api_request", {
      req: {
        id,
        method: req.method,
        url: req.url,
        headers: Object.entries(req.headers ?? {}),
        body: req.body,
        timeoutMs: req.timeoutMs ?? 30_000,
      },
    });
  } catch (e) {
    throw new NetworkError(
      typeof e === "string" ? e : e instanceof Error ? e.message : String(e),
    );
  } finally {
    req.signal?.removeEventListener("abort", onAbort);
  }
}

export async function httpRequest(req: HttpRequest): Promise<HttpResponse> {
  // 演示模式：真实公开数据 + 虚构用户进度（见 lib/demo）
  if (isDemo()) return demoRespond(req, send);
  if (req.background) {
    await acquireBackground();
    try {
      return await send(req);
    } finally {
      releaseBackground();
    }
  }
  foreground++;
  try {
    return await send(req);
  } finally {
    foreground--;
    pumpBackground();
  }
}

/** 通知 Rust 重建常驻客户端（代理配置变更后调用） */
export function applyProxy(
  proxy: { url: string; username?: string; password?: string } | null,
): Promise<void> {
  return invoke("net_set_proxy", { proxy });
}

/** 用给定代理配置测连通性，返回 HTTP 状态码 */
export function testProxyConnection(proxy: {
  url: string;
  username?: string;
  password?: string;
}): Promise<number> {
  return invoke<number>("net_test_proxy", { proxy });
}
