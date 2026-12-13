# 应用图标

粉色渐变圆角底板 + 白色电视（天线）+ 屏内播放键 + 底部观看进度条——「追番 / 看到哪了」。

| 文件 | 用途 |
|---|---|
| `app-icon.svg` | 完整版（≥32px）：带进度条、柔和投影与高光 |
| `app-icon-small.svg` | 小尺寸专用版（≤24px、侧边栏 28px）：去进度条与投影，电视放大、天线加粗，保证任务栏/标题栏可辨 |
| `icon-source.cjs` | 两个 SVG 的生成源码（几何参数集中在这里改） |

## 重新生成全部图标

`src-tauri/icons/*`、`public/logo*.{png,svg}` 都由 SVG 直出，改了设计后执行：

```bash
npm run icons
```

脚本（`scripts/icons.mjs`）会：
1. 由 `icon-source.cjs` 重新输出两个 SVG
2. 渲染 1024px 母版，调用 `tauri icon` 生成全平台图标
3. 重建 Windows `icon.ico`：16/20/24 层用小尺寸专用版，32~256 用完整版（全部矢量直出，不缩放位图）
4. 输出 `public/logo.svg`（关于页、favicon）、`public/logo.png`（README）、`public/logo-small.png`（侧边栏）

依赖 `@resvg/resvg-js`（devDependency）。
