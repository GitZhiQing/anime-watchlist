// HTTP 代理配置：代理在 Rust 常驻客户端里生效（src-tauri/src/net.rs）。
// - 启动时 Rust 直接读取 store 落盘的 config.json「proxy」键构建客户端
// - 设置页保存后调用 activateProxy 让 Rust 重建客户端（新连接池），立即生效
// - 测试连接用独立临时客户端，不影响正在使用的连接
import { applyProxy, testProxyConnection } from "@/lib/http";
import type { ProxyConfig } from "@/lib/store";

/** 保存后通知 Rust 重建客户端；null = 关闭代理（直连） */
export async function activateProxy(cfg: ProxyConfig | null): Promise<void> {
  const url = cfg?.url.trim();
  await applyProxy(
    url
      ? {
          url,
          username: cfg?.username?.trim() || undefined,
          password: cfg?.password || undefined,
        }
      : null,
  );
}

/**
 * 用给定代理配置测试是否能连通 Bangumi（不要求先保存）。
 * 探测 /v0/me 不带凭据：稳定返回 401，响应小；状态码 < 500 即链路可用。
 */
export async function testProxy(
  cfg: ProxyConfig,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const url = cfg.url.trim();
  if (!url) return { ok: false, message: "请填写代理地址" };
  try {
    const status = await testProxyConnection({
      url,
      username: cfg.username?.trim() || undefined,
      password: cfg.password || undefined,
    });
    return status < 500
      ? { ok: true }
      : { ok: false, message: `Bangumi 返回状态码 ${status}` };
  } catch (e) {
    return {
      ok: false,
      message: typeof e === "string" ? e : e instanceof Error ? e.message : String(e),
    };
  }
}
