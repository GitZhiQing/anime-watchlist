// 常驻 HTTP 客户端与 api_request 命令。
//
// 为什么不用 tauri-plugin-http 的 fetch：插件每次请求都 `ClientBuilder::new().build()`，
// 连接池随请求销毁——每个请求都要重走「代理 CONNECT + TLS 握手」（实测 +170ms），
// 且不发 Accept-Encoding（JSON 不压缩，体积 3~5 倍）。正文还要再分块走 IPC 多轮。
//
// 本模块：进程内常驻一个 reqwest::Client（连接池 + keep-alive + HTTP/2 + gzip/brotli），
// 一次 invoke 返回 {status, body}；代理变更时重建客户端；封面协议也复用同一个客户端。
// 仅放行 Bangumi 域名（防 SSRF，与原 capability 白名单一致）。

use std::collections::HashMap;
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use tauri::{AppHandle, Manager, State};
use tokio::sync::oneshot;

/// 默认 UA（封面取图、预热等 Rust 自发请求用）。版本号编译期取自 Cargo.toml，随发版脚本自动同步；
/// 前端请求显式携带 bgm.ts 的 USER_AGENT（同源同值）。
pub const USER_AGENT: &str = concat!(
    "GitZhiQing/anime-watchlist/",
    env!("CARGO_PKG_VERSION"),
    " (https://github.com/GitZhiQing/anime-watchlist)"
);

const ALLOWED_HOSTS: [&str; 4] = ["api.bgm.tv", "bgm.tv", "next.bgm.tv", "lain.bgm.tv"];

/// 代理配置（与前端 ProxyConfig / store 中 "proxy" 键同构）
#[derive(serde::Deserialize, Clone, Default, PartialEq)]
pub struct ProxyCfg {
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
}

pub struct Net {
    client: RwLock<reqwest::Client>,
    /// 进行中的可取消请求：id → 取消信号
    inflight: Mutex<HashMap<u64, oneshot::Sender<()>>>,
}

pub type NetState = Arc<Net>;

fn build_client(proxy: Option<&ProxyCfg>) -> reqwest::Client {
    let mut b = reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .connect_timeout(Duration::from_secs(15))
        .pool_idle_timeout(Duration::from_secs(90))
        .pool_max_idle_per_host(8)
        .tcp_keepalive(Duration::from_secs(30))
        .http2_adaptive_window(true)
        .gzip(true)
        .brotli(true)
        .deflate(true);
    if let Some(cfg) = proxy.filter(|c| !c.url.trim().is_empty()) {
        match reqwest::Proxy::all(cfg.url.trim()) {
            Ok(p) => {
                let p = match (&cfg.username, &cfg.password) {
                    (Some(u), Some(pw)) if !u.is_empty() || !pw.is_empty() => p.basic_auth(u, pw),
                    _ => p,
                };
                b = b.proxy(p);
            }
            Err(e) => eprintln!("[net] 代理地址无效，改为直连：{e}"),
        }
    } else {
        // 未配置代理时显式直连，不读系统代理环境变量（与旧版行为一致，可预期）
        b = b.no_proxy();
    }
    b.build().unwrap_or_else(|e| {
        eprintln!("[net] 构建 HTTP 客户端失败，使用默认客户端：{e}");
        reqwest::Client::new()
    })
}

/// 读取 store 落盘的代理配置（直接解析 config.json，兼容 data/config 两个基准目录）
pub fn read_proxy_cfg(app: &AppHandle) -> Option<ProxyCfg> {
    for base in [app.path().app_data_dir(), app.path().app_config_dir()] {
        let Ok(base) = base else { continue };
        let Ok(text) = std::fs::read_to_string(base.join("config.json")) else {
            continue;
        };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        if let Some(cfg) = json.get("proxy").filter(|v| v.is_object()) {
            if let Ok(cfg) = serde_json::from_value::<ProxyCfg>(cfg.clone()) {
                if !cfg.url.trim().is_empty() {
                    return Some(cfg);
                }
            }
        }
    }
    None
}

impl Net {
    pub fn new(app: &AppHandle) -> Self {
        Net {
            client: RwLock::new(build_client(read_proxy_cfg(app).as_ref())),
            inflight: Mutex::new(HashMap::new()),
        }
    }

    pub fn client(&self) -> reqwest::Client {
        // reqwest::Client 内部是 Arc，clone 只是引用计数（共享同一个连接池）
        self.client.read().unwrap().clone()
    }

    fn rebuild(&self, proxy: Option<&ProxyCfg>) {
        *self.client.write().unwrap() = build_client(proxy);
    }
}

/// 启动后预热：提前建立到 api / next 的连接（TLS 握手与代理 CONNECT 前置），
/// 首个真实请求即可复用。HEAD 请求不带凭据，结果忽略。
pub fn warm_up(net: NetState) {
    tauri::async_runtime::spawn(async move {
        let client = net.client();
        for url in ["https://api.bgm.tv/", "https://next.bgm.tv/p1/"] {
            let c = client.clone();
            tauri::async_runtime::spawn(async move {
                let _ = c.head(url).timeout(Duration::from_secs(10)).send().await;
            });
        }
    });
}

fn host_allowed(url: &reqwest::Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| ALLOWED_HOSTS.contains(&h))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiRequest {
    method: String,
    url: String,
    #[serde(default)]
    headers: Vec<(String, String)>,
    body: Option<String>,
    timeout_ms: Option<u64>,
    /// 可取消请求的标识（前端生成）；配合 api_cancel 使用
    id: Option<u64>,
}

#[derive(serde::Serialize)]
pub struct ApiResponse {
    status: u16,
    body: String,
}

/// 发起请求：一次 IPC 往返返回状态码与完整正文（已自动解压）。
/// 错误（网络/超时/取消）返回 Err(字符串)，由前端归类为网络错误（不清登录态）。
#[tauri::command]
pub async fn api_request(net: State<'_, NetState>, req: ApiRequest) -> Result<ApiResponse, String> {
    let url = reqwest::Url::parse(&req.url).map_err(|e| format!("URL 无效：{e}"))?;
    if !host_allowed(&url) {
        return Err(format!(
            "不允许访问的地址：{}",
            url.host_str().unwrap_or("")
        ));
    }
    let method = reqwest::Method::from_bytes(req.method.to_uppercase().as_bytes())
        .map_err(|_| format!("不支持的请求方法：{}", req.method))?;

    let mut headers = HeaderMap::new();
    for (k, v) in req.headers {
        // 空值视为「删除该头」（兼容前端旧的 NO_ORIGIN 约定）；reqwest 默认本就不发 Origin
        if v.is_empty() {
            continue;
        }
        if let (Ok(name), Ok(value)) = (HeaderName::try_from(k.as_str()), HeaderValue::try_from(v))
        {
            headers.insert(name, value);
        }
    }

    let client = net.inner().client();
    let mut builder = client
        .request(method, url)
        .headers(headers)
        .timeout(Duration::from_millis(req.timeout_ms.unwrap_or(30_000)));
    if let Some(body) = req.body {
        builder = builder.body(body);
    }

    #[cfg(debug_assertions)]
    let (t0, label) = (
        std::time::Instant::now(),
        format!("{} {}", req.method, req.url),
    );
    let work = async move {
        let res = builder.send().await.map_err(describe)?;
        let status = res.status().as_u16();
        #[cfg(debug_assertions)]
        let version = res.version();
        let body = res.text().await.map_err(describe)?;
        // 仅开发构建：打印每个请求的耗时与协议版本，便于核对连接复用/压缩效果
        #[cfg(debug_assertions)]
        eprintln!(
            "[net] {status} {:>5}ms {:?} {:>7}B  {}",
            t0.elapsed().as_millis(),
            version,
            body.len(),
            label.chars().take(110).collect::<String>()
        );
        Ok::<ApiResponse, String>(ApiResponse { status, body })
    };

    match req.id {
        None => work.await,
        Some(id) => {
            let (tx, rx) = oneshot::channel::<()>();
            net.inflight.lock().unwrap().insert(id, tx);
            let result = tokio::select! {
                r = work => r,
                _ = rx => Err("请求已取消".to_string()),
            };
            net.inflight.lock().unwrap().remove(&id);
            result
        }
    }
}

/// 取消进行中的请求（前端 AbortSignal 触发）
#[tauri::command]
pub fn api_cancel(net: State<'_, NetState>, id: u64) {
    if let Some(tx) = net.inflight.lock().unwrap().remove(&id) {
        let _ = tx.send(());
    }
}

/// 代理配置变更：重建客户端（新连接池）并预热
#[tauri::command]
pub fn net_set_proxy(net: State<'_, NetState>, proxy: Option<ProxyCfg>) {
    net.rebuild(proxy.as_ref());
    warm_up(net.inner().clone());
}

/// 用给定代理配置做一次连通性测试（独立临时客户端，不影响常驻客户端）
#[tauri::command]
pub async fn net_test_proxy(proxy: ProxyCfg) -> Result<u16, String> {
    let client = build_client(Some(&proxy));
    let res = client
        .get("https://api.bgm.tv/v0/me")
        .timeout(Duration::from_secs(12))
        .send()
        .await
        .map_err(describe)?;
    Ok(res.status().as_u16())
}

fn describe(e: reqwest::Error) -> String {
    if e.is_timeout() {
        "请求超时".into()
    } else if e.is_connect() {
        format!("无法连接：{}", root_cause(&e))
    } else {
        root_cause(&e)
    }
}

fn root_cause(e: &dyn std::error::Error) -> String {
    let mut cur: &dyn std::error::Error = e;
    while let Some(next) = cur.source() {
        cur = next;
    }
    cur.to_string()
}
