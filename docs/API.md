# Bangumi API 说明

本文是本项目**全部外部 API 的单一权威文档**，覆盖两个数据 API 来源——**v0 官方 API**（`api.bgm.tv`）与 **p1 私有 API**（`next.bgm.tv`），以及 v0 的认证通道 **OAuth 2.0**（`bgm.tv`）。

## API 来源总览

| 来源 | Base URL | 鉴权 | 用途 |
|---|---|---|---|
| **v0 官方 API** | `https://api.bgm.tv` | `Authorization: Bearer <access_token>`（仅 `/calendar` 公开） | 搜索、条目详情、收藏 CRUD、剧集、用户资料 |
| **OAuth 2.0** | `https://bgm.tv` | client_id / client_secret + 授权码 | v0 的认证前提：授权页跳转、code 换 token、refresh_token 刷新 |
| **p1 私有 API** | `https://next.bgm.tv` | **可选 Bearer**（与 v0 同一个 OAuth token；带上即返回个人数据） | 在看列表（富数据）、条目详情聚合、剧集逐集状态、每周放送、热门、角色/人物 |
| 图片 CDN | `https://lain.bgm.tv` | 无 | 条目封面 / 头像（API 响应返回 URL，`<img>` 直载，**不经 fetch**） |

## 2026-12-13 重新调研结论（v3 重设计的依据）

以官方 v0 OpenAPI（`bangumi/api` master）+ p1 线上规范（`https://next.bgm.tv/p1/openapi.json`，版本 `2026-12-07`）为准，并用真实账号**只读**实测。旧文档中以下说法已过时：

| 旧结论 | 实际情况 | 本应用的用法 |
|---|---|---|
| p1 用户数据需网页登录态，v0 token 返回 401 | p1 安全方案已含 **OAuth2**（scope 与 v0 同源），带 v0 的 Bearer 访问 `/p1/collections/subjects`、`/p1/me` 实测 200 | p1 请求一律 `auth:"optional"`：有 token 就带；被拒时匿名重试，**绝不因 p1 清登录态** |
| 无法读取逐集观看状态 | v0 有 `GET /v0/users/-/collections/{id}/episodes`（limit ≤1000，返回每话 `type` 0/1/2/3）；p1 `/p1/subjects/{id}/episodes` 带 token 时每话含 `collection.status` | 进度卡「下一话 / 落后几话」、剧集格子按真实逐集状态渲染 |
| 只能逐话 PUT 标记 | v0 `PATCH /v0/users/-/collections/{id}/episodes` `{episode_id:[…], type}` **批量**标记，服务端同时重算完成度 | 「看到这里」一次请求；撤销同样批量 |
| 详情要拼 6+ 个请求 | p1 `GET /p1/subjects/{id}/home` 一次返回：条目（含 `airtime.weekday`）+ 我的收藏 `interest` + 前 100 话（含逐集状态）+ 角色/CV + 制作人员 + 关联 + 推荐 + 吐槽 10 条 + 评论 5 篇 | 详情页单请求；超过 100 话再全量拉剧集 |
| 收藏列表按 5 类型分别分页（limit 50） | v0 不传 `subject_type`/`type` 即返回**全部收藏**，按 `updated_at` 倒序；文档写 limit 最大 50，**实测接受 100** | 收藏全集 = 一条分页流（151 条 = 2 个请求，约 1.6KB/条） |
| 搜索只能按匹配度 | v0 搜索 `sort` 支持 `match/heat/rank/score`，`filter` 另有 `meta_tags`（可 `-` 排除）、`rating_count`、`rank` | 发现页搜索提供「最匹配/最多收藏/排名/评分」 |

其他可用但暂未接入：p1 `/p1/collections/subjects?since=`（增量同步）、`/p1/notify/events`（SSE 通知）、`/p1/timeline`、`/p1/me/friends/subject-collections`（好友动态）、`/p1/subjects/{id}/reviews`、`/p1/episodes/{id}/comments`（单话讨论）。

仍然**没有**「删除条目收藏」端点（v0 与 p1 均无），应用内只提供「在 Bangumi 管理/删除」外链。

> - 运行时还有一个**本地**回环服务器（`http://localhost:7359-7369/callback`，Rust tiny_http）接收 OAuth 回调，不是外部服务。
> - 所有 HTTP 请求域名必须在 `src-tauri/src/net.rs` 的 `ALLOWED_HOSTS` 白名单内（上述 4 个域名均已登记），**新增域名需同步更新**，否则 `api_request` 直接拒绝。

---

## 通用约定（HTTP 客户端）

所有对 v0 / OAuth / p1 的请求统一走 `src/lib/bgm.ts` 的 `bgmRequest`（p1 以完整 URL 复用同一封装），底层经 `src/lib/http.ts` → Rust 命令 `api_request`（`src-tauri/src/net.rs`）。

### 传输层：Rust 常驻客户端（2026-12 起，取代 `@tauri-apps/plugin-http`）

WebView 内的 `fetch` 无法设置 User-Agent 且受 CORS 限制，所以请求必须由 Rust 发出。旧版用 `tauri-plugin-http`，但它**每次请求都新建 reqwest Client**（连接池随请求销毁），并且不发 `Accept-Encoding`。实测（经 HTTP 代理）：

| 请求 | 插件 fetch | 常驻客户端（连接复用 + 压缩） |
|---|---|---|
| 写操作 POST 收藏 | 436ms | 270ms |
| 条目详情 home（150KB → br 27KB） | 771ms | 320~440ms |
| 收藏全集一页（158KB → br 42KB） | 695ms | 340~370ms |

现在的 `net.rs`：
- 进程内常驻一个 `reqwest::Client`：连接池 + keep-alive + HTTP/2（Bangumi 三个域名均协商为 h2）+ gzip/brotli/deflate 自动解压；启动时预热到 `api.bgm.tv` / `next.bgm.tv` 的连接
- `api_request` 一次 IPC 往返返回 `{status, body}`；可带 `id`，前端 `AbortSignal` 触发 `api_cancel` 真取消
- 只放行 `api.bgm.tv` / `bgm.tv` / `next.bgm.tv` / `lain.bgm.tv`（https），防 SSRF；不再需要 `http:default` capability
- 封面协议 `cover://` 取图复用同一客户端
- 开发构建会在终端打印每个请求的状态码、耗时、协议版本与正文大小（`[net] 200 320ms HTTP/2.0 …`）
- 错误（连接/超时/取消）以字符串返回，前端包装为 `NetworkError`——**不是**服务端拒绝，不清登录态

**注意 gzip 的坑**：v0 收藏列表对 `Accept-Encoding: gzip` 偶发 1.4s+ 的服务端压缩耗时，br 稳定 ~330ms；reqwest 同时声明 `gzip, deflate, br` 时服务端选 br。勿关闭 brotli。

### User-Agent（必带）

```
GitZhiQing/anime-watchlist/<version> (https://github.com/GitZhiQing/anime-watchlist)
```

前端请求显式携带 `src/lib/bgm.ts` 的 `USER_AGENT`（发版脚本自动同步版本号）；Rust 自发请求（封面、预热）用 `net.rs` 的 `USER_AGENT`，版本号编译期取 `CARGO_PKG_VERSION`（Cargo.toml 同样由发版脚本同步）。

### 不发 `Origin` 头

Bangumi 旧站 `POST https://bgm.tv/oauth/access_token` 对**跨源 Origin** 直接返回 **403 空响应**（2026-11-28 实测）。旧版 `tauri-plugin-http` 会自动注入 `Origin: <webview 源>`，需 `unsafe-headers` + 空值 Origin 抑制。现在的 Rust 客户端不会注入 Origin（2026-12-13 实测：同一个假 code 换 token 返回 `400 invalid_client`，不再是 403），前端仍保留 `NO_ORIGIN` 约定（空值头在 Rust 侧被跳过）作为防御。**若将来改回插件，必须恢复抑制。**

### 请求优先级

`lib/http.ts` 区分前台/后台请求：默认前台（用户点击的写操作、打开的详情页）立即发出；`background: true`（追番页批量预取剧集）走闸门，无前台请求时并发 3，有前台请求在途时收紧到 1。

### 统一请求行为（`bgmRequest`）

- `path` 不以 `http` 开头时自动拼 `API_BASE`；p1 等完整 URL 直接透传
- query 参数自动过滤 `undefined` / `null`
- 非 GET 且有 body → 自动加 `Content-Type: application/json`
- **空 body（204）返回 `undefined`**；**非空但非 JSON（如代理注入页面）抛 `BgmError`**
- 失败抛 `BgmError`（携带 status，message 取服务端 `description`）；认证已失效抛 `AuthExpiredError`（其子类）
- 超时：连接建立 15s（Rust 客户端级）+ 整体超时（API 30s / OAuth 20s / 代理测试 12s）；超时为普通错误，不清登录态

### 401 自动刷新与登录态

- 请求返回 401 → 用 refresh_token 刷新一次 → 换新 token 重试一次，**封顶单周期**（刷新后重试仍 401 视为令牌被持续拒绝）
- Bangumi **每次刷新都会轮换 refresh_token**，并发刷新会互相作废 → 刷新必须串行（in-flight promise 去重锁，`refreshAccessToken`）
- 刷新被服务端明确拒绝（400/401）→ `clearAuth()` + emit `auth-expired` + 抛 `AuthExpiredError`，上层不重试并清除收藏缓存，提示重新认证
- 网络 / 超时错误**保留登录态**，避免断网时把用户无端踢下线
- token 过期判定提前 60s（`isTokenExpired`）；应用启动时 `initAuth` 对临期 token 主动刷新并重取 `/v0/me`

### HTTP 代理（可选）

- 代理在 Rust 常驻客户端里生效：启动时 `net.rs` 直接读 store 落盘的 `config.json` 的 `proxy` 键；设置页保存后 `activateProxy` → `net_set_proxy` 重建客户端（新连接池）并预热，立即生效
- 支持 `http://` / `https://` / `socks5://`，可选 Basic 认证；未配置代理时**显式直连**（不读系统代理环境变量）
- 「测试连接」用独立临时客户端探测 `GET /v0/me`（不带凭据，稳定 401），状态码 < 500 即链路可用，不影响正在使用的连接
- 封面 / 头像图片经 `cover://` 协议同样走代理

---

## 认证：OAuth 2.0 Authorization Code（bgm.tv）

官方原始文档：<https://github.com/bangumi/api/blob/master/docs-raw/How-to-Auth.md>

凭据（client_id / client_secret）由用户在配置页自填，应用不内置；配置页提供 `bgm.tv/dev/app` 注册入口。

### 流程四步

**1. 引导授权**

```
GET https://bgm.tv/oauth/authorize
```

| 参数 | 说明 |
| --- | --- |
| `client_id` | App ID（注册应用时获取） |
| `response_type` | 固定 `code` |
| `redirect_uri` | 回调地址，见下节 |
| `state` | 16 字节随机 hex，防 CSRF（自动模式下校验） |

**2. 用 code 换 token**

```
POST https://bgm.tv/oauth/access_token
Content-Type: application/x-www-form-urlencoded
```

`grant_type=authorization_code`，参数：`client_id`、`client_secret`、`code`、`redirect_uri`。**`code` 有效期 60 秒**。失败处理：4xx（凭据无效 / `redirect_uri_mismatch` 等）为确定性失败不重试；5xx / 网络错误最多重试 2 次（退避 500ms / 1s）。

**3. 刷新 token**（同一端点）

`grant_type=refresh_token`，参数：`client_id`、`client_secret`、`refresh_token`、`redirect_uri`。**`redirect_uri` 必须与当初换 token 时一致**（本应用把每次的 `redirect_uri` 持久化到 store 供刷新读取）。返回新的 access_token + refresh_token（**轮换**，见「401 自动刷新」）。

**4. 访问 API**

```
Authorization: Bearer <access_token>
```

> v0 接口**不允许**用 query string 传 token，必须走 Authorization Header。

token 响应：

```json
{ "access_token": "...", "expires_in": 604800, "token_type": "Bearer",
  "scope": null, "refresh_token": "...", "user_id": 123 }
```

`expires_in` 604800 = 7 天；`user_id` 即 Bangumi 用户 ID。

### 回调地址（redirect_uri）

| 模式 | 行为 | 后台登记 |
| --- | --- | --- |
| **动态端口（默认）** | Rust 从 7359–7369 逐个尝试绑定（每端口先 IPv6 `::1` 后 IPv4 `127.0.0.1`），绑定后 emit `oauth-port` 事件，JS 据此构造 `http://localhost:{port}/callback` 再打开授权页 | **无需登记**（换 token 的 `redirect_uri` 等于授权时用的动态值，Bangumi 实测支持，符合 RFC 8252 loopback OAuth） |
| 固定端口（配置页勾选回退） | 仅试 7359 | 需在开发者后台登记 `http://localhost:7359/callback` |
| 手动粘贴 code | 全部端口被占时的兜底 | — |

> Rust 回调服务器只接受 `/callback` 路径，120s 超时，返回成功 / 失败 HTML 页；取消授权时由 JS 调 `stop_oauth_server` 释放端口。

### 本应用实现

- `src/hooks/useOAuthFlow.ts` — 授权交互状态机：显式阶段 + 120s 倒计时 + 可取消
- `src/lib/auth.ts` — `buildAuthorizeUrl` / `exchangeCodeForToken` / `storeTokens` / `initAuth`（启动时认证状态单一真相源）
- `src-tauri/src/lib.rs` — `start_oauth_server` / `stop_oauth_server`

---

## v0 官方 API（api.bgm.tv）

### 在用端点总表（v3，封装见 `src/lib/api.ts`，写操作一律走 v0）

| 方法 | 路径 | 用途 | 认证 | 封装 |
|---|---|---|---|---|
| GET | `/v0/me` | 当前用户 | Bearer | `getMe`（bgm.ts） |
| GET | `/v0/users/{username}/collections?limit=100` | 收藏全集（全类型/全状态，更新时间倒序） | Bearer | `fetchLibrary` |
| POST | `/v0/users/-/collections/{id}` | 新增或修改收藏（状态/评分/短评/标签/私密/书籍进度） | Bearer | `saveCollection` / `postCollection` |
| PATCH | `/v0/users/-/collections/{id}` | 修改已存在收藏（备份恢复用） | Bearer | `patchCollection` |
| PATCH | `/v0/users/-/collections/{id}/episodes` | **批量**标记剧集 | Bearer | `setEpisodesStatus` |
| GET | `/v0/users/-/collections/{id}/episodes` | 逐集状态（p1 失败时的回退） | Bearer | `fetchEpisodes` 回退分支 |
| GET | `/v0/episodes` | 公开剧集列表（未收藏条目回退） | 公开 | 同上 |
| GET | `/v0/subjects/{id}` | 条目详情（p1 home 失败回退） | 可选 | `fetchSubjectHome` 回退分支 |
| GET | `/v0/subjects?type&year&month` | 季度新番（3 个月并行翻页，默认 sort=date） | 公开 | `fetchSeason` |
| GET | `/v0/subjects?type&sort=rank` | 排行榜 | 公开 | `fetchRanking` |
| POST | `/v0/search/subjects` | 搜索（sort: match/heat/rank/score） | 可选 | `searchSubjects` / `quickSearch` |
| GET | `/calendar` | 每周放送（p1 失败回退） | 公开 | `fetchCalendar` 回退分支 |
| GET | `/p1/collections/subjects?type=3` | 在看（完整条目 + `airtime` + `interest`） | Bearer | `fetchWatchingP1` |
| GET | `/p1/subjects/{id}/home` | 详情聚合 | 可选 | `fetchSubjectHome` |
| GET | `/p1/subjects/{id}/episodes` | 全部剧集 + 逐集状态 | 可选 | `fetchEpisodes` |
| GET | `/p1/subjects/{id}/comments` | 吐槽箱分页 | 公开 | `fetchComments` |
| GET | `/p1/calendar` | 每周放送（含 `watchers` 在看人数） | 公开 | `fetchCalendar` |
| GET | `/p1/trending/subjects` | 热门 | 公开 | `fetchTrending` |
| GET | `/p1/characters/{id}`、`/casts` | 角色 + 出演 | 公开 | `fetchCharacter` / `fetchCharacterCasts` |
| GET | `/p1/persons/{id}`、`/casts`、`/works` | 人物 + 配音角色 + 参与作品 | 公开 | `fetchPerson` / `fetchPersonCasts` / `fetchPersonWorks` |

> p1 形状注意：`/p1/persons/{id}/casts` 的主角/配角在 `relations[].type`；`character.role` 是**角色种类**（角色/机体/舰船/组织），不要当主配角显示。`/p1/subjects/{id}/home` 的 `episodes` 最多 100 条（航海王 1155 话实测只给前 100）。

（以下为 v2 时期的端点细节记录，仍可作行为参考。）

> 路径中的 `-` 代表「当前认证用户」，本应用一律用 `/v0/users/-/…`，不写死 username。

### 端点细节

#### GET /v0/me 当前用户

认证完成后获取用户资料（id / username / nickname / sign / avatar / user_group），存入 store 作为登录态。启动时 `initAuth` 与授权成功后各取一次。

#### GET /calendar 每日放送

**公开接口，无需认证**（`auth: false`）。返回 Legacy 格式 `CalendarDay[]`（weekday + `CalendarSubject[]`，与 v0 新版类型不同，单独建模）。用途：日历页（`Calendar.tsx`）+ p1 热度榜失败时的**兜底数据源**（见下文 p1 章节）。

#### POST /v0/search/subjects 条目搜索

- query：`limit`、`offset`（无限翻页，`useSearchSubjects`）
- body：

```json
{
  "keyword": "搜索词",
  "sort": "match",
  "filter": { "type": [2, 1, 3, 4, 6] }
}
```

`filter.type`：选了具体类型时为 `[subjectType]` 单类型精确搜索；未选时为全部 5 类型 `[2,1,3,4,6]`（动画优先）。**注意 `SubjectType` 枚举无 5**：1=Book、2=Anime、3=Music、4=Game、6=Real。

**高级筛选（2026-10-12 实测确认）**：`filter` 另支持 `air_date` 与 `rating`——**两者均为字符串数组**（传字符串直接 400：`Unmarshal type error: expected=[]string`）：

```json
{ "filter": { "type": [2], "air_date": [">=2015-01-01", "<=2020-12-31"], "rating": [">=8"] } }
```

- `air_date`：单边或双边条件（区间 = 两个元素），实测生效（「物语」动画 320 → >=2015 为 94 → 区间 2015-2020 为 42，结果年份全部落在区间内）
- `rating`：如 `[">=8"]`，实测生效（320 → 17 → `>=8.5` 为 5，结果评分全部达标）
- **`nsfw` 被服务端忽略**：true/false/缺省三态 total 完全一致（「少女」540/540/540、「素人」「魔女」同样），应用不提供 R18 开关

#### GET /v0/subjects/{subject_id} 条目完整详情

**列表接口只返回 `SlimSubject`**（`short_summary` / 顶层 `score`）；`summary`、`rating.score`、`collection`、`total_episodes` 等完整字段**仅此接口有**（`Subject`）。缓存 30min。展开详情（`SubjectDetailView.tsx`）时按需拉取。

#### GET /v0/subjects 条目列表（按年月）

**公开接口，无需认证**（`auth: false`）。query：`type`（**必填**）、`year`、`month`、`limit`（1–50）、`offset`，另有 `cat` / `series` / `platform` / `sort`（`date`|`rank`）。返回 `PagedSubjects`（形状同搜索：`data` / `total` / `limit` / `offset`），**`data` 为完整 `Subject`**（与 `{id}` 详情同构）。

用途：新番页季度视图（`Calendar.tsx`）。`getSeasonSubjects` 按季度聚合：3 个月并行、月内 offset 步进翻页（页数封顶 100），合并按 id 去重。

实测结论（2026-09-21）：

- **`type` 必填**：缺省不报错，静默返回 `{"data":[],"total":0}`
- **必须用默认 `sort=date`**：`sort=rank` 会**静默过滤掉无排名条目**（2026-07 动画 total 从 143 降到 73）
- 响应**无 `air_weekday` 字段**（放送星期只在 infobox 文本里）——季度视图按开播月分 3 组而非按星期
- 2026-07 动画 total=143 ≈ 3 页（limit=50）；同条件 p1 `/p1/subjects` 约 96 条，**口径比 v0 少**，原因未查明
- **季度口径 = 开播月归组**（bgm 官方口径）：1月冬=1-3月、4月春=4-6、7月夏=7-9、10月秋=10-12。3 月底开播的春季番会归入 1 月季，属 bgm 自身口径；v0 无按任意日期边界切季的浏览端点（`POST /v0/search/subjects` 的 `filter.air_date` 范围语法理论上可做，但 keyword 必填、返回 SlimSubject，不适合整季浏览）

#### GET /v0/users/{username}/collections 收藏列表

query：`subject_type`、`limit`（本应用 50）、`offset`。返回 `PagedUserCollections`（`data` / `total` / `limit` / `offset`）。

> **响应条目无 `created_at`**（2026-10-12 公开用户实测，仅 `updated_at` 等）——收藏加入时间不可得，统计页年份维度只能用条目 `date` 开播年份。

`getAllUserCollections` 抓全量策略：先取第 0 页探知 `total`（并信任服务端压低的 `limit`），剩余页**有界并发 2** 拉取（5 类型并行时峰值并发 ≈ 5 + 5×2，兼顾速度与限流），单类型上限 100 页（5000 条 / 类型），结果按 offset 升序拼接。

#### GET /v0/users/{username}/collections/{subject_id} 单条收藏状态

**404 表示未收藏**，封装层捕获并返回 `null`，便于调用方区分「未收藏」（`CollectAction.tsx`）。

#### POST /v0/users/-/collections/{subject_id} 新增收藏

body 只传 `{ "type": <CollectionType>, "private": true }`，其余字段（rate / ep_status / comment / tags）不设置。**本应用收藏一律默认私密**。成功返回 204 无内容。

#### PATCH /v0/users/-/collections/{subject_id} 修改收藏

body 为 `CollectionPatch` 子集：`type`（收藏夹）、`ep_status`、`vol_status`、`rate`、`comment`、`tags`、`private`。本应用用于：切换收藏夹、编辑进度（`ProgressEdit.tsx`）、评分（`Watchlist.tsx`）、备份恢复（`backup.ts`）。

> 官方文档警告「直接修改剧集条目完成度只能用于书籍类条目」，**实测**修改收藏夹与动画进度均可用。**改非 type 字段时也必须带 `private`**（服务端要求）。

> `tags` 字段的接受度**未实测验证**（官方文档未明确列出）：备份恢复路径带 `tags` PATCH 失败时会自动去掉 `tags` 重试一次并计入 `tagsDropped`（`backup.ts` `patchEntry`），待有真实账号实测后在此补记结论。

> **没有「取消收藏」端点**：官方 OpenAPI 对该路径只定义 POST/PATCH，服务端 routes.go 中条目/人物/角色的 DELETE 均因 `TODO: wait for soft delete` 未实现（实测返回框架默认 404「This is default response」）。本应用因此**不提供取消收藏功能**，勿凭文档添加 DELETE 调用。

#### GET /v0/episodes 剧集列表

query：`subject_id`、`type=0`（主篇）、`limit=100`、`offset`。`getEpisodes` 自动翻页（并发 2）拼全量。`Episode` 字段：`id` 为**全局剧集 id**（标记单话时用），`ep` 为条目内序号，另有 `name` / `name_cn` / `airdate` / `duration` / `desc`。用途：进度编辑（`ProgressEdit.tsx`）。

#### PUT /v0/users/-/collections/-/episodes/{episode_id} 标记单话

body：`{ "type": 2 }` 看过 / `{ "type": 0 }` 未收藏。

> **注意：路径中没有 subject_id**，按全局 `episode_id` 定位；且用 PUT 传 type，而非 POST / DELETE。

### 数据模型注记

- **SlimSubject vs Subject**：收藏列表 / 搜索 / 热度榜用 `SlimSubject`（顶层 `score` + `short_summary`）；完整 `Subject` 由 `GET /v0/subjects/{id}`（详情）与 `GET /v0/subjects` 按年月列表（季度视图）返回
- **CollectionType**（收藏夹）1–5：想看 / 看过 / 在看 / 搁置 / 抛弃
- `/calendar` 返回 Legacy `CalendarSubject`（旧格式），与 v0 新版类型分开建模
- p1 的返回为 camelCase，单独建模后映射（见下节）
- 全部类型定义见 `src/types/bgm.ts`

---

## p1 私有 API（next.bgm.tv）

> p1 是 Bangumi Web 新前端（`next.bgm.tv`）使用的后端接口族，**官方文档未公开**（`bangumi.github.io/api` 只覆盖 v0）。本应用使用其中的**热度榜**（找番空态）与**条目角色/关联/推荐**（详情页扩展区块）接口，其余仅记录供参考。**未文档化接口随时可能变更，接入需配套兜底方案**——2026-09 详情三接口就发生过响应形状变更（见下文），`src/lib/p1.ts` 统一解包归一化。

### 概览

| 项 | 说明 |
|---|---|
| 域名 | `https://next.bgm.tv`（与 v0 的 `https://api.bgm.tv` 并存） |
| 鉴权 | 公开接口无需鉴权；用户私有数据接口支持 Cookie 会话**或 OAuth2 Bearer**（2026-12 规范已列 OAuth2，v0 token 实测可用；旧版文档「返回 401」已过时） |
| 字段风格 | **camelCase**（`nameCN` / `metaTags`），与 v0 的 snake_case 不同，接入需映射 |
| 发现途径 | 第三方客户端仓库记录的私有接口文档 + 生成的 p1 OpenAPI 规范（见文末「原始文档」） |

### GET /p1/trending/subjects 热度榜（在用）

Web 端「近期注目」榜（`bangumi.tv/anime/browser/?sort=trends`）的数据源，按**新增热度**排序。本应用用于收藏页空态「热门条目」（`useTrendingSubjects` / `useTrendingFeed`）。

**参数**

| 参数 | 必填 | 说明 |
|---|---|---|
| `type` | ✅ | `SubjectType` 整数枚举：`1=book`、`2=anime`、`3=music`、`4=game`、`6=real` |
| `limit` | | 默认 `20`，最大 `100` |
| `offset` | | 默认 `0`，最小 `0` |

**响应**

```jsonc
{
  "data": [
    {
      "subject": {
        "id": 622206,
        "name": "ヤニねこ",
        "nameCN": "尼古喵喵",
        "type": 2,
        "info": "2026年7月2日 / ...",
        "metaTags": ["TV", "日本", "漫画改"],
        "rating": { "rank": 1964, "score": 7.15, "total": 2933, "count": [/* 分段评分人数 */] },
        "images": { "large": "...", "common": "...", "medium": "...", "small": "...", "grid": "..." }
      },
      "count": 8273   // 新增热度值
    }
  ],
  "total": 20
}
```

**`count` 语义（实证结论，官方未说明）**

- 是 trends 排名的排序键，顺序与 Web 端 `sort=trends` 完全一致
- 是「近期热度」而非静态指标：当季新番霸榜，长篇老番（航海王 / 柯南）不入榜
- **非小时级实时值**：间隔约 2 小时两次快照 20 条 `count` 全部一致 → 服务端强缓存或时间窗在数天以上
- **分区相对值**：动画榜顶 ~8000，书籍榜顶仅 ~200，跨 `type` 不可比
- 最可能含义：最近时间窗内把该条目加入收藏的人数（可能带时间衰减），**未证实，展示时勿当「观看人数 / 总收藏数」**

**p1 → v0 `SlimSubject` 字段映射**（`src/lib/trending.ts` 的 `p1ToSlimSubject`）

| p1 | v0 `SlimSubject` | 备注 |
|---|---|---|
| `nameCN` | `name_cn` | 空时回退 `name` |
| `name` | `name` | |
| `metaTags` | `tags` | 映射为 `{ name, count: 0 }` |
| `rating.score` | `score` | 无 `rating` 时置 0 |
| `rating.rank` | `rank` | |
| `images` | `images` | 键结构相同**但同名键尺寸不同**（见下方实测），尺寸差异由 `coverUrl` 按档位改写原始路径统一修正（`mergeSubjectDetail` 仍回填 v0 `images` 作权威源） |
| — | `short_summary` | **p1 无此字段**，置空字符串 |
| — | `date` | **p1 无此字段**，热度榜行不显示放送日期 |

**同名 `images` 键、不同尺寸（2026-09/2026-10 实测）**

| 来源 | `grid` | `small` | `common` | `medium` | `large` |
|---|---|---|---|---|---|
| v0 `GET /v0/subjects/{id}` | `r/100` | `r/200` | `r/400` | `lain.bgm.tv/r/800/…`（**800px，弹窗大图基准**） | 原图（实测 1200px） |
| v0 用户收藏列表 / 搜索 | `r/100` | `r/200` | `r/400` | `r/800` | 原图（与条目详情同构，2026-10 实测） |
| p1 `/p1/trending/subjects`、`/p1/subjects/{id}/relations` | `r/100x100` | `r/100` | `r/400` | `lain.bgm.tv/r/200/…`（200px 缩略图） | 原图 |
| calendar（legacy 经典路径） | `pic/cover/g/…` | `pic/cover/s/…` | `pic/cover/c/…` | `pic/cover/m/…`（实测仅 100×142） | `pic/cover/l/…`（原图路径） |

`/r/<宽>/` 是 lain.bgm.tv 官方缩放前缀：包在**原始 `l/` 路径**前即得对应宽度缩略图（v0 的 small/common/medium 就是它包原始路径的结果；另有 `r/100x100` 宽x高方形裁切，p1 角色图 `pic/crt/l/` 同理）。应用内取图统一走 `src/lib/cover.ts` 的 `coverUrl(images, 200|400|800)`：把任意 lain 原始路径改写到精确档位（http 顺带归一 https），经典 `s/m/c/g` 是不同尺寸的独立文件不可改写（此类源改写自 `large` 的 `l/` 路径），非 lain 源按档位回退就近字段——p1/calendar 源**无需等 `mergeSubjectDetail` 回填**即可取到正确尺寸的缩略图与放大图。`mergeSubjectDetail` 的 images 回填保留（v0 为权威源，回填后各档位 URL 与 v0 完全一致、跨页共享缓存）。

**兜底策略**：p1 失败时自动切 `/calendar`，按追番人数（`collection.doing`）降序取前 limit（`deriveCalendarTrending`，过滤热度 > 0）。`TrendingItem.source` 区分 `"trends"` / `"calendar"`，UI 可标注数据来源。

### GET /p1/subjects/{id}/characters・relations・recs 条目扩展信息（在用）

详情页底部「角色/CV / 关联条目 / 相关推荐」三区块的数据源（`src/lib/p1.ts`），公开接口无需鉴权。**2026-09 实测响应形状变更**：由「顶层数组」变为 `{data:[...], total}` 包装，且条目本身由扁平变为嵌套（`character` / `subject` 键）。`p1.ts` 统一解包并归一化为扁平类型（宽松兼容旧形状），渲染层不感知。

**响应（三个接口同构）**

```jsonc
{
  "data": [
    // characters：角色 + CV（CV 在 casts[].person 下）
    { "character": { "id": 302, "name": "碇シンジ", "nameCN": "碇真嗣", "images": { "medium": "...", "small": "...", "large": "..." } },
      "casts": [ { "person": { "id": 75303, "name": "绪方惠美", "images": { /* … */ } } /*, lang 等 */ } ],
      "type": 1, "order": 1 },
    // relations：关联条目（relation 由旧版字符串变为对象，cn 优先）
    { "subject": { "id": 114284, "name": "...", "nameCN": "...", "type": 2, "images": { "grid": "...", "medium": "..." }, "rating": { /* … */ } },
      "relation": { "id": 1, "en": "Adaptation", "cn": "改编", "jp": "", "desc": "..." },
      "order": 1 },
    // recs：相关推荐（评分嵌套在 subject.rating.score）
    { "subject": { "id": 6049, "name": "...", "nameCN": "...", "images": { /* … */ }, "rating": { "score": 8.86, /* … */ } },
      "sim": 8, "count": 0 }
  ],
  "total": 20
}
```

**实测结论**

- 部分条目三接口均返回 `{"data":[],"total":0}`（服务端无数据），UI 按空数据隐藏区块，非异常
- 数据完整度不稳定（如 EVA TV 版 characters/recs 为空、relations 有值），三区块需独立降级
- 归一化映射：`character`/`subject` 内层 → 扁平条目；`casts[].person` → `cast[]`；`relation.cn||en` → `relation` 字符串；`subject.rating.score` → `score`
- **characters 未传 limit/offset，响应即服务端给到的全量**（`total` 保留供截断校验，2026-10 接入「查看全部」后待实测大阵容条目是否截断）；条目 `type` 数值语义（1=主角/2=配角/3=客串）为推测映射，待实测确认

### GET /p1/characters/{id}・/p1/persons/{id} 角色/声优详情（在用，2026-10-12 实测）

角色/声优弹窗（`src/components/PersonDetailDialog.tsx`）的数据源，公开接口无需鉴权。两端点同构，**2026-10-12 实测形状**：

```jsonc
{
  "id": 24865, "name": "井上ほの花", "nameCN": "井上穗乃花",
  "role": 1,                    // 仅 character：角色类型（对应列表端点的 type）
  "type": 1,                    // 仅 person
  "infobox": [ { "key": "…", "values": [ { "v": "…" } ] } ],
  "info": "…", "summary": "…",
  "career": ["artist", "seiyu"], // 仅 person：英文职业词（应用侧映射中文显示）
  "comment": 0, "collects": 0, "lock": false, "redirect": 0, "nsfw": false,
  "images": { "large": "…", "medium": "…", "small": "…", "grid": "…" }
}
```

`p1.ts` 的 `normalizePerson` 取 `name`/`nameCN`/`images`/`summary`/`career[]`（career 前端映射 `CAREER_ZH` 中文）；`infobox`/`info`/`collects` 等未使用。

### 其余 p1 接口（参考，未使用）

完整路径来自第三方生成的 p1 OpenAPI 规范（见文末）：

| 分组 | 路径 |
|---|---|
| 热度 | `/p1/trending/subjects`、`/p1/trending/subjects/topics` |
| 条目 | `/p1/subjects`、`/p1/subjects/{subjectID}`、`{id}/comments`、`{id}/episodes`、`{id}/reviews`、`{id}/staffs/persons`、`{id}/staffs/positions`、`{id}/topics`、`/p1/subjects/-/posts/{postID}`、`/p1/subjects/-/topics/{topicID}`(+`/replies`)（`{id}/characters`、`{id}/recs`、`{id}/relations` 已在用，见上文） |
| 角色/人物 | `/p1/characters/{characterID}`(+`/casts`、`/collects`、`/comments`)、`/p1/persons/{personID}`(+`/casts`、`/collects`、`/comments`、`/works`)（`/p1/characters/{id}`、`/p1/persons/{id}` 本体已在用，见上文） |
| 收藏 | `/p1/collections/subjects`、`/p1/collections/subjects/{subjectID}`、`/p1/collections/characters`、`/p1/collections/persons`、`/p1/collections/indexes`、`/p1/collections/episodes/{episodeID}`、`/p1/users/{username}/collections/{subjects\|characters\|persons\|indexes}` |
| 日历 | `/p1/calendar` |
| 用户 | `/p1/me`、`/p1/users/{username}`(+`/followers`、`/friends`、`/groups`、`/indexes`、`/timeline`、`/blogs`)、`/p1/followers`、`/p1/friends` |
| 小组/讨论 | `/p1/groups/{groupName}`(+`/members`、`/topics`)、`/p1/groups/-/posts/{postID}`、`/p1/groups/-/topics/{topicID}`(+`/replies`) |
| 日志/相册 | `/p1/blogs/{entryID}`(+`/comments`、`/photos`、`/subjects`)、`/p1/blogs/-/comments/{commentID}` |
| 时间线 | `/p1/timeline`、`/p1/timeline/{timelineID}`(+`/replies`) |
| 通知 | `/p1/notify`、`/p1/clear-notify` |
| Wiki | `/p1/wiki/subjects`、`/p1/wiki/subjects/{subjectID}`(+`/covers`、`/covers/{imageID}/vote`、`/ep`、`/history-summary`)、`/p1/wiki/ep/{episodeID}`、`/p1/wiki/persons/{personID}`、`/p1/wiki/recent`、`/p1/wiki/lock/subjects`、`/p1/wiki/unlock/subjects` |
| 认证/其他 | `/p1/login`、`/p1/logout`、`/p1/turnstile`（Cloudflare 验证）、`/p1/blocklist`(+`/{id}`)、`/p1/debug` |

> 上面部分接口在 p1 规范中存在，但与 Web 端页面**并非完全等价**（如 `game` 类型热门榜差异较大），接入前需按接口实测。

### 原始文档 URL

| 资源 | URL |
|---|---|
| **p1 OpenAPI 规范**（open-ani/animeko，`p1.yaml`） | <https://github.com/open-ani/animeko/blob/main/datasource/bangumi/p1.yaml> |
| **私有接口接入记录**（bangumi-electron，含 `/p1/trending/subjects` 实测对比） | <https://github.com/CottonCandyZ/bangumi-electron/blob/main/docs/private-api.md> |
| **Web 热度页**（`sort=trends`，服务端渲染，抓取会撞登录墙） | <https://bangumi.tv/anime/browser/?sort=trends> |

---

## 官方文档与参考

- v0 源仓库：<https://github.com/bangumi/api/>
- v0 完整 OpenAPI 规范：<https://github.com/bangumi/api/blob/master/open-api/v0.yaml>
- v0 在线文档：<https://bangumi.github.io/api>
- OAuth How-to-Auth：<https://github.com/bangumi/api/blob/master/docs-raw/How-to-Auth.md>

## 相关代码

| 文件 | 职责 |
|---|---|
| `src/lib/bgm.ts` | 请求封装：UA / NO_ORIGIN / Bearer / 401 刷新锁 / p1 软 401 |
| `src/lib/http.ts` | 传输层：调用 Rust `api_request`、取消、前台/后台优先级 |
| `src-tauri/src/net.rs` | Rust 常驻 HTTP 客户端（连接池/HTTP2/压缩/代理/域名白名单） |
| `src/lib/api.ts` | 全部端点封装 + 数据源选择与回退（p1 优先、v0 兜底） |
| `src/lib/model.ts` | 统一领域模型与 v0/p1 归一化（渲染层只认这里的形状） |
| `src/lib/auth.ts` | OAuth 流程编排原语 + `initAuth` 启动认证 |
| `src/hooks/useOAuthFlow.ts` | 授权交互状态机（阶段 / 倒计时 / 取消） |
| `src/lib/proxy.ts` | 代理配置转换 + 连通性测试 |
| `src/lib/queries.ts` | TanStack Query hooks + 乐观更新 mutation |
| `src/types/bgm.ts` | 原始接口类型（v0 / calendar / p1） |
| `src-tauri/src/lib.rs` | OAuth 本地回环回调服务器（tiny_http，7359–7369） |

