<p align="center"><img src="public/logo.svg" alt="追番计划" width="96" /></p>

<h1 align="center">追番计划</h1>

<p align="center">
  打开就知道下一话看什么。<br />
  基于 <a href="https://bgm.tv">Bangumi</a> 的 Windows 桌面追番应用。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10%2F11-0078D6?logo=windows&logoColor=white&style=flat-square" />
  <img src="https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white&style=flat-square" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white&style=flat-square" />
  <img src="https://img.shields.io/badge/Tailwind-v4-06B6D4?logo=tailwindcss&logoColor=white&style=flat-square" />
</p>

<p align="center"><img src="image/README/home.webp" alt="追番首页" /></p>

## 功能

- **追番首页**：按「继续观看 / 等待更新 / 已追完 / 在读」分组，下一话、落后几话、今天谁更新一眼可见
- **一键记录**：看完第 N 话、看到这里、撤销——界面即时生效，后台自动同步到 Bangumi
- **条目详情**：评分与评分分布、剧集格子、角色与声优、制作人员、关联作品、相关推荐、吐槽与长评
- **时间表**：一周每日放送，可只看自己收藏的
- **发现**：热门、季度新番、排行榜，支持类型筛选与多条件搜索
- **收藏**：状态与类型筛选、多维排序、海报墙 / 列表双视图
- **统计**：看过的话数与估算时长、我的均分对比大众、评分分布、口味画像

## 界面

| 条目详情 | 时间表 |
| :------: | :----: |
| ![条目详情](image/README/subject.webp) | ![时间表](image/README/schedule.webp) |

| 发现 | 收藏 |
| :--: | :--: |
| ![发现](image/README/discover.webp) | ![收藏](image/README/library.webp) |

<p align="center"><img src="image/README/stats.webp" alt="统计" width="800" /></p>

> 截图使用内置演示模式：条目与封面为真实 Bangumi 数据，用户与观看进度为虚构。

## 下载

到 [Releases](https://github.com/GitZhiQing/anime-watchlist/releases) 下载便携版压缩包，解压即可运行，无需安装。

## 首次使用

1. 在 [Bangumi 开发者平台](https://bgm.tv/dev/app) 创建应用（类型选「应用」，不勾选跨域请求），得到 App ID 与 App Secret
2. 启动应用 →「设置」→ 填入凭据
3. 点击登录，浏览器授权后自动回到应用

## 快捷键

| 按键 | 作用 |
| --- | --- |
| `Ctrl K` / `/` | 全局搜索 |
| `Ctrl 1` – `Ctrl 5` | 切换页面 |
| `Ctrl B` | 收起 / 展开侧边栏 |
| `Alt ←` / 鼠标侧键 | 后退 |
| `Esc` | 关闭详情页 |

## 开发

```bash
npm install
npm run tauri dev    # 开发模式
npm run tauri build  # 构建便携版
npx tsc --noEmit     # 类型检查
npm run icons        # 由矢量源重新生成应用图标
```

演示模式（真实条目 + 虚构进度，离线写操作）：开发模式下在控制台执行 `localStorage.setItem("aw-demo", "1")` 后刷新；删除该键即恢复正常。

## 说明

条目信息、封面、简介、评分等均来自 Bangumi，版权归 Bangumi 及其贡献者所有。你的收藏数据保存在 Bangumi 账户中，本地仅保存 OAuth 凭据与界面偏好。

本应用为第三方开源项目，与 Bangumi 无官方隶属关系。
