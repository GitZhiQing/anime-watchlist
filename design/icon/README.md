# 应用图标

放送漫画 ON AIR：荧光粉圆角块 + 奶油白电视 + 墨线天线与播放键，与侧边栏 / 设置页的 OnAirMark 同一套简化图形。无外圈描边、星标或进度条，保证任务栏小尺寸清晰。

| 文件 | 用途 |
|---|---|
| `app-icon.svg` | 完整版（≥32px）：微倾的粉色圆角块与奶油白电视 |
| `app-icon-small.svg` | 小尺寸专用版（≤24px）：正置简化电视，加粗轮廓与播放键 |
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
4. 输出 `public/logo.svg`（关于页、favicon）、`public/logo.png`（README）、`public/logo-small.png`

依赖 `@resvg/resvg-js`（devDependency）。
