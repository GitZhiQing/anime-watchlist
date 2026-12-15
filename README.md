<p align="center">
  <img src="public/logo.svg" alt="追番计划的电波猫图标" width="88" height="88" />
</p>

<h1 align="center">追番计划</h1>

<p align="center">
  <strong>今天哪部更新了？上次看到第几话？</strong><br />
  在 Windows 桌面查看新番放送、记录观看进度，和 <a href="https://bgm.tv">Bangumi</a> 同步收藏。
</p>

<p align="center">
  <a href="https://github.com/GitZhiQing/anime-watchlist/releases"><strong>下载 Windows 便携版</strong></a> ·
  <a href="#首次使用">首次使用</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#快捷键">快捷键</a> ·
  <a href="#本地开发">本地开发</a>
</p>

[![暗色追番首页：今日更新、待看话数、下一话与观看进度](image/README/home.webp)](image/README/home.webp)

首页把有新一话可看的作品放在「继续观看」，追平的放进「等待更新」。看完一集，点一下 **看完第 N 话**；连看了好几集，打开剧集列表，选中最后看完的那一话，点 **看到这里**。

进度会先显示在界面上，再由应用后台同步。点错了可以在右下角撤销，同步失败时可以重试。

## 首次使用

1. **启动应用**：从 [Releases](https://github.com/GitZhiQing/anime-watchlist/releases) 下载 Windows 便携版 ZIP，完整解压后双击 `anime-watchlist.exe`，保留同目录的 `dist` 文件夹。无需安装，支持 Windows 10 / 11。
2. **先逛逛**：不登录也能看时间表、浏览热门作品和搜索条目。追番计划用于查资料和记进度，不提供视频播放。
3. **连接 Bangumi**：按 `Ctrl + ,` 打开设置。在 [Bangumi 开发者平台](https://bgm.tv/dev/app) 创建应用，把 **App ID** 和 **App Secret** 填进「账号」，点击「登录并授权」，在浏览器中允许授权。
4. **开始追番**：已有的「在看」作品会出现在首页。新用户可以在「时间表」或「发现」中右键点击海报，选择「在看」。

默认使用自动回调，无需登记回调地址。如果授权后没有自动返回，可在「高级选项」中切换为手动授权。仅在启用固定端口时，才需要把界面显示的回调地址登记到开发者平台。

## 界面预览

截图来自当前开发版，使用真实作品资料和虚构的演示账号。支持浅色、暗色和跟随系统；点击图片可查看原图。

### 看作品，也看幕后

| 条目详情 · 十星评分与逐话进度 | 制作团队 · 主创与职务名单 |
| :---: | :---: |
| [![浅色详情页：标题旁的 Bangumi 外链、我的评分和剧集格子](image/README/subject.webp)](image/README/subject.webp) | [![暗色制作页：主创卡片、按职务分组的名单与搜索框](image/README/staff.webp)](image/README/staff.webp) |

- **给收藏打分**：一星一分。悬停或用方向键预览评语，点击、按 `Enter` 或空格确认。再点相同分数不会清空；用旁边的 `×` 清除，改分和清除都可撤销。
- **找人和作品**：在「制作」中按中文名、原名或职务搜索，折叠名单也能搜到。从角色查到声优，再点进其他作品，后退时保留原来的标签页和滚动位置。

### 选下一部番

| 时间表 · 按天或整周浏览 | 发现 · 热门、季度新番与排行榜 |
| :---: | :---: |
| [![浅色时间表：本周放送日历与我收藏的筛选](image/README/schedule.webp)](image/README/schedule.webp) | [![暗色发现页：动画排行榜、类型切换与搜索](image/README/discover.webp)](image/README/discover.webp) |

时间表可以只看「我收藏的」。已经有目标时，按 `Ctrl + K` 同时查找自己的收藏和 Bangumi 条目。右键点击海报、进度卡或收藏列表行，可以改收藏状态、复制标题或打开原站。

### 整理收藏，回顾观看记录

| 收藏 · 海报墙与列表 | 统计 · 观看时长与评分分布 |
| :---: | :---: |
| [![浅色收藏页：按状态、类型筛选和排序](image/README/library.webp)](image/README/library.webp) | [![暗色统计页：看过的话数、估算时长、平均分和常用标签](image/README/stats.webp)](image/README/stats.webp) |

除了动画，也能管理书籍、游戏、音乐和三次元条目。收藏支持按标题或个人标签查找；统计页会把你的平均分与**同一批作品**的站内均分放在一起比较。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 搜索收藏和条目 | `Ctrl + K` 或 `/` |
| 依次切换到追番、时间表、发现、收藏、统计 | `Ctrl + 1` 至 `Ctrl + 5` |
| 收起或展开侧边栏 | `Ctrl + B` |
| 打开设置 | `Ctrl + ,` |
| 后退 / 前进 | `Alt + ←` / `Alt + →` 或鼠标侧键 |
| 后退 / 从详情页返回 | `Backspace` / `Esc` |

## 数据与隐私

- **可见性**：新收藏默认仅自己可见，可在「设置 → 偏好」中调整。已有收藏沿用原来的可见性。也可以在这里屏蔽他人的吐槽和日志评论。
- **存储**：收藏、评分和进度保存在 Bangumi。本地保存登录凭据、代理配置和偏好，并缓存封面图片（上限 200 MiB）。请勿分享 App Secret、令牌或本地配置文件。
- **备份**：在「设置 → 数据」导出 JSON，包含收藏状态、评分、进度、短评、标签和可见性。恢复时可选择「跳过已收藏」或「用备份覆盖」，不会删除其他收藏。

## 本地开发

技术栈：Tauri 2、Rust、React 19、TypeScript、Tailwind CSS v4、shadcn/ui 与 TanStack Query。

准备 Node.js 24（见 [.nvmrc](.nvmrc)）、npm、Rust 和 [Tauri 的 Windows 开发依赖](https://v2.tauri.app/start/prerequisites/)，在项目根目录执行：

```bash
npm ci                 # 按锁文件安装依赖
npm run tauri dev      # 启动桌面开发版，支持热更新
npx tsc --noEmit       # 仅检查类型
npm run build          # 检查类型并构建前端
npm run tauri build    # 构建 Windows 便携版
npm run icons          # 从矢量源重新生成应用图标
```

本地 Windows 构建成功后，可执行文件位于 `src-tauri/target/release/anime-watchlist.exe`。构建脚本会创建或更新桌面上的「追番计划」快捷方式，不生成安装包。

<details>
<summary>用演示账号体验或截图</summary>

仅开发版支持。打开应用开发者工具，在控制台执行：

```js
localStorage.setItem("aw-demo", "1");
location.reload();
```

公开条目与封面仍需联网加载。账号、收藏和进度来自[演示数据](src/lib/demo/data.ts)，打分或标记剧集不会写入真实账号，刷新后恢复示例状态。

退出演示模式：

```js
localStorage.removeItem("aw-demo");
location.reload();
```

</details>

## 许可与致谢

项目代码采用 [MIT 许可](LICENSE)。作品资料、封面和站内评分来自 Bangumi，相关内容版权归各自权利人所有。追番计划是独立的第三方应用，与 Bangumi 无官方隶属关系。
