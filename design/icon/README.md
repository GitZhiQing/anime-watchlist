# 应用图标

电波猫：薄荷色猫头，一只眼睛是播放键，另一只眼睛眨起来。透明底，图形本身就是图标轮廓。

| 文件 | 用途 |
|---|---|
| `app-icon.svg` | 完整版（≥32px）：微倾的贴纸轮廓、耳侧四芒星与下缘阴影 |
| `app-icon-small.svg` | 小尺寸专用版（≤24px、侧边栏）：正置、无星饰，放大播放键和眨眼线条 |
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
