# AGENTS.md

追番计划 — 基于 Bangumi API 的 Windows 桌面追番软件。Tauri 2 + React 19 + TypeScript + Tailwind v4 + shadcn/ui（radix-ui）+ TanStack Query。v3 为整体产品重设计（2026-12），旧版交互决策已全部作废，以本文件为准。

## 常用命令

```bash
npm install              # 安装依赖
npm run tauri dev        # 开发（Vite HMR + Tauri 窗口）
npm run tauri build      # 生产构建（便携 exe；bundle.active=false 不产 NSIS/MSI 安装包）；成功后自动在桌面生成/覆盖快捷方式 追番计划.lnk（scripts/tauri.mjs 转发包装 + make-shortcut.mjs，指向 target/release 产物；CI 环境自动跳过；dev 等其余子命令行为不变）
npx tsc --noEmit         # 仅类型检查
npm run test:release     # 发布脚本单测（版本号同步 / notes 格式 / check 校验）
npm run bump minor       # 仅更新版本并提交（不打 tag 不推送）
npm run release patch    # 发布（更新 + 提交 + 打 tag + 推送，触发 CI）
```

## 架构（v3 重设计，2026-12）

```
src/
  main.tsx                # 入口：initTheme + QueryClientProvider + TooltipProvider + Toaster
  App.tsx                 # 外壳：Sidebar + TitleBar + 一级页面保活 + 详情页叠加 + 全局快捷键/鼠标侧键
  globals.css             # 设计令牌：Bangumi 粉 primary、状态色 st-wish/doing/done/hold/drop、star、poster-grid
  app/
    nav.ts                # 导航历史栈（前进/后退、详情页滚动与标签页记忆 useScrollMemo/useEntryState）
    dev-start.ts          # 仅开发期：指定启动路由（无交互截图核验用），提交前必须为 null
    library-context.tsx   # 收藏索引 Context：App 订阅一次收藏全集，任意卡片 O(1) 查我的收藏状态
    home-progress.ts      # 追番进度聚合（在看 × 剧集逐集状态 → 下一话/落后/等待），首页与侧边栏角标共用
  components/
    layout/               # Sidebar / TitleBar（后退前进+搜索入口+主题+窗口键）/ CommandPalette（Ctrl+K）/ ThemedToaster
    subject/              # Cover / Poster / ProgressCard+CounterCard / EpisodeGrid / StatusMenu / SubjectContextMenu
                          # / RatingInput / RichText / episode-actions（看过/看到这里/撤销）/ meta（状态色与图标）
    page.tsx              # PageScroll / PageHeader / Section / Segmented / Chip / EmptyState / ErrorState / LoadMore
    Lightbox.tsx          # 全局大图（全应用唯一的遮罩层）
    ui/                   # shadcn 原语（button/dialog/dropdown-menu/context-menu/popover/switch/…）
  lib/
    http.ts               # 传输层：invoke Rust api_request（取消、前台/后台优先级闸门）
    bgm.ts                # 请求封装（UA/NO_ORIGIN/Bearer/401 刷新锁/p1 软 401）
    api.ts                # 端点封装 + 数据源选择与回退（见 docs/API.md「2026-12-13 重新调研」）
    model.ts              # 统一领域模型（SubjectCard/SubjectDetail/Interest/Entry/Ep/…）+ v0/p1 归一化 + 文案
    progress.ts           # 进度计算（computeProgress 精确 / estimateProgress 估算 / bucketOf 分组）
    queries.ts            # 数据 hooks + 写操作薄封装（useSaveInterest / useMarkEpisodes）
    queries-keys.ts       # 查询键（queries.ts 与 writes.ts 共用，避免循环依赖）
    writes.ts             # 写引擎：立即写缓存 → 按条目串行后台同步 → 覆盖层防闪回 → 失败按字段回滚 + 重试
    prefs.ts / theme.ts   # 偏好单例（Store 持久化）/ 主题（localStorage，首帧同步）
    auth.ts proxy.ts store.ts cover.ts backup.ts stats.ts utils.ts
  hooks/                  # useAuthUser / useOAuthFlow / useHoverPrefetch
  pages/                  # Home（追番）/ Schedule（时间表）/ Discover（发现）/ Library（收藏）/ Stats / Settings
                          # / Subject（条目详情页）/ Person（角色·人物页）
  types/bgm.ts            # 原始接口类型（v0 + p1）
src-tauri/
  src/lib.rs              # 插件注册（store/opener/dialog/window-state）、OAuth 回环服务器、write/read_text_file、cover:// 封面协议
  src/net.rs              # 常驻 HTTP 客户端：api_request / api_cancel / net_set_proxy / net_test_proxy（取代 tauri-plugin-http）
```

## 关键设计决策（v3）

- **信息架构**：侧边栏 5 个一级页面——追番（Ctrl+1）/ 时间表 / 发现 / 收藏 / 统计，底部用户卡 + 设置（Ctrl+,）。追番/时间表/发现/收藏常驻保活（`invisible` 隐藏，保留滚动与状态），统计/设置按需挂载
- **详情是页面不是弹窗**：条目/角色/人物详情压在一级页面之上，可无限层级跳转（角色→声优→作品），后退返回且恢复滚动位置与标签页；全应用只有大图查看与搜索面板两种遮罩层，**勿再引入详情弹窗或弹窗套弹窗**
- **追番页 = 进度驱动**：在看条目按「继续观看 / 等待更新 / 已追完 / 在读·在玩」分组；进度卡一个主按钮「看完第 N 话」，落后话数、今日更新、下次更新日期直接可见；最后一话看完提示「标为看过」。剧集未到时先用 `estimateProgress` 估算渲染，到达后由 `computeProgress` 校正
- **写操作不等网络**（`lib/writes.ts`）：点击当帧写入全部相关缓存、立即弹出带「撤销」的提示，按钮**不转圈不禁用**可连点；网络请求按条目串行排队在后台发送（同一部番连点几话严格按顺序到达）；进度卡/详情页只显示轻量「同步中」。写入在途期间后台重拉回来的旧数据由**覆盖层**（`installWriteOverlay`，订阅 QueryCache）重新叠加本地变更，不闪回；失败只回滚本次改动的字段/剧集（不整表快照还原，避免抹掉并发修改），提示「重试」。本地新建、服务端未确认的收藏，其后续排队写入一律带 `type`（`creating` 集合），防止新建失败后后续 POST 400。关窗时若有写入在途最多等 5 秒再关（`core:window:allow-destroy`）。**不做确认弹窗、勿改回 await 后再提示**；行为有单测思路可参考：即时生效 / 串行顺序 / 防闪回 / 字段级回滚 / 新建失败链
- **右键菜单无处不在**：任何海报/进度卡/列表行右键 = 打开详情 / 改收藏状态 / 在 Bangumi 打开 / 复制标题（`SubjectContextMenu`）；海报悬停出现「加入想看」一键按钮
- **数据源（详见 docs/API.md）**：收藏全集走 v0 一条分页流（`["library", u]` 存原始 V0UserCollection，`select` 归一化）；在看富数据走 p1（`["watching", u]`，失败回退 library 过滤）；详情走 p1 home 聚合（`["home", id, u]`，失败回退 v0 只有基础信息）；剧集走 p1 带逐集状态（`["eps", id, u]`）；**写操作只用 v0 官方端点**
- **p1 请求一律 `auth:"optional"`**：带 token 拿个人数据，被拒时匿名重试一次，**绝不因 p1 401 刷新令牌或清登录态**
- **请求优先级**（`lib/http.ts`）：默认前台（点击写入、打开详情、悬停预取——悬停即意图）立即发出；追番页批量预取剧集传 `background: true`，无前台请求时并发 3、有前台请求在途时收紧到 1
- **缓存写入点**：`writeInterest` 同时写 library / watching / home 三处；剧集标记同时写 eps 与 home.episodes 并重算 epStatus。写操作成功后**不整表重拉**（新进入「在看」只把 watching 标为 stale，下次进入再拉）
- **标记剧集自动转在看**：对未收藏/想看/搁置的条目标记看过，先 POST 为在看再批量 PATCH 剧集；撤销（改回未看）不改收藏状态
- **私密**：新收藏默认私密由偏好「新收藏默认仅自己可见」控制（默认开）；已有收藏一律沿用原 `private`，**勿把网页端公开的收藏改回私密**
- **视觉语言**：暗色为深蓝灰底（非纯黑），Bangumi 粉为品牌色；收藏状态固定语义色（想看 sky / 在看 粉 / 看过 emerald / 搁置 amber / 抛弃 zinc，`STATUS_VISUAL`）；状态名随条目类型变化（想看/想读/想玩/想听，`statusLabel`）；海报 5:7，方形/横版图自动 contain + 同图模糊垫底；人物头像 `portrait` 裁顶保脸
- **手指光标**：`globals.css` 全局规则统一给可点击元素（button、a[href]、复选/开关所在 label、role=tab/radio/switch/menuitem 等）设 `cursor: pointer`，禁用态 `not-allowed`；shadcn 菜单项已从 `cursor-default` 改为 `cursor-pointer`。新增「非 button 却可点」的元素请用 `<button>` 或加 role，**勿手写 cursor-pointer、勿用 div+onClick**
- **侧边栏**（`Sidebar.tsx`）：收起 64 / 展开 212（**px 写死**：根字号 14px，Tailwind rem 档位会缩成 0.875 倍，曾使收起宽度只有 56px、图标偏右）。收起态每行 `justify-center` 居中（不靠左内边距推算）；展开态左对齐，图标列与收起中线一致；**不做过渡动画**（用户明确要求，勿加宽度动画/滑动指示器/淡入淡出）。选中项为底块 + 图标品牌色（**无左缘短线**，用户明确去掉），在详情页时底块减弱；导航图标：追番 PlayCircle / 时间表 CalendarDays / 发现 Compass / 收藏 Bookmark / 统计 ChartPie；收起时每项右侧提示名称与快捷键。**没有单独的「设置」导航项**：展开时底部账号卡 = 头像 + 昵称 + 右侧齿轮，整体一个按钮进入设置页；收起时只显示头像，点头像进入设置。收起态点 logo 展开、展开态悬停顶部出现收起按钮，Ctrl+B 切换
- **应用图标**：放送漫画 ON AIR 简化标——荧光粉圆角块 + 奶油白电视 + 墨线天线与播放键，无外圈白色描边、星标或进度条（任务栏小尺寸优先）；与侧边栏 / 设置页 `OnAirMark` 同一套图形。源码 `design/icon/icon-source.cjs`（完整版 + ≤24px 小尺寸专用版），`npm run icons` 重新生成 `src-tauri/icons/*`、`public/logo.svg|png`、`public/logo-small.png`。ico 的 16/20/24 层是小尺寸专用版，勿用 `tauri icon` 单独覆盖；`build.rs` 监听 `icons` 目录，重生成后 `tauri build` 会自动重嵌 exe 图标
- **快捷键**：Ctrl+K 或 / 搜索面板（本地收藏即时匹配 + Bangumi 远程联想 + 跳转）；Ctrl+1–5 切页；Ctrl+B 收起/展开侧边栏；Alt+←/→、鼠标侧键前进后退；Backspace 后退；Esc 仅在详情页关闭返回
- **界面核验**：开发期改 `src/app/dev-start.ts` 指定启动路由，HMR 重载后用 `PrintWindow` 离屏截图——**不要用模拟鼠标键盘的方式操作用户桌面**

## 底层约束（v2 沿用，技术正确性所需，勿改）

- **数据不落库**：业务数据实时调 API，本地只存凭据/token/代理/偏好（Store 插件 `config.json`）；新偏好键为 `prefs.v3`
- **网络一律经 Rust 常驻客户端**（`net.rs`，2026-12 取代 `tauri-plugin-http`）：WebView fetch 设不了 UA 且受 CORS，所以请求由 Rust 发；插件 fetch 每请求新建 Client（无连接复用、不压缩）是旧版慢的主因（写操作 436→270ms，详情 771→~350ms）。常驻 `reqwest::Client` 连接池 + HTTP/2 + gzip/brotli，启动预热，`api_request` 一次 IPC 拿完整正文；域名白名单 `ALLOWED_HOSTS`（新增域名改这里）。**勿改回插件、勿关 brotli**（v0 收藏列表 gzip 偶发 1.4s+）。开发构建终端打印每请求耗时（`[net] …`）
- **不发 Origin**：Bangumi `POST /oauth/access_token` 对跨源 Origin 返回 403 空响应。reqwest 默认不发 Origin（2026-12-13 实测换 token 恢复为正常的 400 invalid_client）；前端仍带 `NO_ORIGIN`（空值头被跳过）作防御，新增请求照带
- **OAuth**：本地回环服务器动态端口 7359–7369（先 `::1` 后 `127.0.0.1`），换/刷新 token 的 `redirect_uri` 与授权时一致并持久化；JS 先 `await listen("oauth-port")` 再 invoke 启动服务器；CSRF `state` 校验；全部被占回退手动粘贴 code；可选固定端口 7359
- **token 三键原子落盘**：access/refresh/expiresAt 经 `setStores` 单次写盘（刷新会轮换 refresh_token）；刷新串行去重锁；刷新被明确拒绝才清登录态，网络错误保留登录态
- **HTTP 代理**：Rust 启动时读 store 落盘的 `proxy` 键构建客户端；设置页保存后 `activateProxy` → `net_set_proxy` 重建客户端并预热；测试连接用独立临时客户端（`net_test_proxy`）；cover:// 取图共用同一客户端。未配置时显式直连（不读系统代理环境变量）
- **封面 cover:// 协议**：lain.bgm.tv 图片统一经 `resolveCoverSrc` 走 Rust 自定义协议（磁盘缓存 200MB 上限 + 代理取图，仅放行 lain.bgm.tv）；`coverUrl(images, 200|400|800)` 按 `/r/<宽>/` 前缀改写档位
- **缓存策略**：全局 gcTime 30min、关闭 focus/reconnect 重拉；收藏全集/在看 2min，剧集/详情 10min，放送/热门/季度 30min，人物 1h
- **备份恢复**：`backup.ts` 文件格式 schemaVersion 1（按 subject_type 分组，与 v2 兼容）；读写文件走自有命令 `write_text_file`/`read_text_file`，勿引入 fs 插件

## 版本更新与发布（两件事）

**版本号以 `package.json` 为单一权威源**，其余 4 处由 `scripts/release.mjs` 自动同步：

| 文件                          | 字段                                              |
| ----------------------------- | ------------------------------------------------- |
| `package.json`              | `version`（权威源）                             |
| `src-tauri/Cargo.toml`      | `package.version`                               |
| `src-tauri/tauri.conf.json` | `version`                                       |
| `src-tauri/Cargo.lock`      | `anime-watchlist` 包 `version`                |
| `src/lib/bgm.ts`            | `USER_AGENT` 中的 `anime-watchlist/<version>` |

前端 `src/pages/About.tsx` 通过 Vite `define` 在构建时注入版本号（`vite.config.ts` 读取 `package.json` 的 `version` → `import.meta.env.VITE_APP_VERSION`），无需硬编码。

「更新版本」≠「发布版本」，是两步：

- **更新版本**（只改版本号 + 提交，**不打 tag 不推送**）：
  ```bash
  npm run bump <patch|minor|major|X.Y.Z>
  ```
- **发布版本**（更新（如需）+ 提交 + **打 tag vX.Y.Z 并推送** → 触发 CI 构建发布）：
  ```bash
  npm run release <patch|minor|major|X.Y.Z>
  ```

  已用 `npm run bump` 更新过 → 直接 `npm run release X.Y.Z`（脚本只打 tag + 推送）。

**发版前置检查（三步，缺一不可）**：
1. **写 release notes**：按 commit 历史（`git log <上一tag>..HEAD --oneline`）撰写 `docs/release-notes/vX.Y.Z.md` 并**提交入库**——开头一句定位 + 「✨ 新功能 / 🛠 修复与改进」分节列点（用户视角，只列可感知变化，不逐条贴 commit）+ 「📥 使用方式」固定段（须含附件名 `anime-watchlist_vX.Y.Z.zip`）+ 末尾 compare 链接（`...vX.Y.Z`），格式参考 `docs/release-notes/v2.3.0.md`。`scripts/release.mjs` 打 tag 前强制校验该文件存在、格式正确且已提交；CI `validate` 用同一套校验（`node scripts/release.mjs check vX.Y.Z`）。
2. **确认工作区与分支状态**：`git fetch && git status -sb`，发版要求工作区干净；发布脚本会把当前分支与 tag 推送到 `origin`，notes 文件必须在 tag 所指提交内。
3. 然后才 `npm run release <版本>`。

**CI 触发**：`.github/workflows/release.yml` 仅在推送 `v*` tag 时触发（`on: push: tags: v*`），推 `main` 不会触发；`.github/workflows/verify.yml` 另在 PR 与 main push 时执行验证。**发布 = 打 tag 推送，不是推 main。**

Release 流水线（`.github/workflows/release.yml`）：
`validate`（ubuntu，`node scripts/release.mjs check <tag>` 校验 5 处版本号与 notes 格式）→ `verify`（调用 `verify.yml`：前端 `npm run build` + `npm run test:release`，Rust `cargo fmt --check` / `clippy -D warnings` / `cargo test`）→ `build`（windows-latest：`npm run tauri build` → `scripts/package-windows.ps1` 打包便携 zip 并生成 `SHA256SUMS.txt` → 上传 artifact）→ `publish`（ubuntu：下载 artifact、`sha256sum -c` 校验 → draft-first 创建/更新 Release 后转正式并校验 `isDraft=false`；已正式发布则拒绝覆盖）。**release notes 不再自动生成**，直接使用入库的 `docs/release-notes/v<tag>.md`（`validate` 与 `publish` 均会拦截缺失）。

详情见 `docs/dev/release.md`。

## 注意

- **提交纪律（用户明确要求）**：**严禁改一次提交一次、不得主动提交**——只有用户明确说「提交」时才执行 git commit；视觉/UI 迭代先与用户确认定稿，多个小改攒批合并提交，避免历史冗余（2026-10-12 曾因此重整过 6 个提交）
- **提交信息规范（用户明确要求，2026-10-13 v2.0.0 反馈定稿）**：首行 `<emoji> <type>: <主题>` 保持简短（约 30 字内讲清一句话主题，type 用 feat/fix/refactor/style/docs/chore/perf）；需要细节时放 **body** 以 `- ` 短句列点，**勿把全部细节堆进首行单行**——v2.0.0 之前的单行超长 commit 与自动生成的 release 全量罗列均被用户点名糟糕，勿再犯。**Release notes 不自动生成**：发版前手写 `docs/release-notes/vX.Y.Z.md` 入库（写法见上方「发版前置检查」第 1 步），CI 直接使用该文件；本地 release.mjs 强制校验，勿绕过
- **端口**：开发用 3000（HMR 3001），host 固定 127.0.0.1。本机 Windows 保留 1390-1489 等段，不能用那些段
- **204/空 body**：`bgmRequest` 统一用 `res.text()` 读取，空则返回 undefined，避免 JSON 解析报错
- **模型分层**：`types/bgm.ts` 只描述接口原始形状，渲染层只消费 `lib/model.ts` 的归一化模型；接口形状漂移只改 model.ts 的适配函数
- **infobox 形状多态**：Bangumi 部分条目 infobox 缺 `values` 或整体非数组，归一化时容错（`model.ts` 的 `infoboxToPairs`，并跳过空值子项）；详情树包 ErrorBoundary，数据异常只降级单区块不白屏
- **p1 私有接口**（next.bgm.tv，线上规范 `/p1/openapi.json`）：形状会漂移，类型除 id/name 外按可选声明、归一化兜底；`/p1/persons/{id}/casts` 的主/配角在 `relations[].type`，`character.role` 是角色种类勿当主配角；home 接口剧集最多 100 话
- **收藏私密**：新收藏的 private 取偏好 `defaultPrivate`（默认 true）；修改已有收藏时 private 一律取原值（`useSaveInterest` 的 prev），备份恢复透传备份里的 private
- **不提供「取消收藏」**：Bangumi v0 API 无取消收藏条目端点——官方 OpenAPI 对 `/v0/users/-/collections/{subject_id}` 只定义 post/patch，服务端 routes.go 相关 DELETE 注释为 `TODO: wait for soft delete`（人物/角色同理），实测 DELETE 返回框架默认 404。相关调用代码已移除，勿凭文档加回
- **Bangumi API base**：`https://api.bgm.tv`（v0），OAuth 用 `https://bgm.tv`
