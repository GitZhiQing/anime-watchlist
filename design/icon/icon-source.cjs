// 最终图标：粉色渐变圆角方底 + 白色电视（天线）+ 屏内播放键 + 底部进度条（约 2/3 已看）
// 由 scripts/icons.mjs 调用生成全部图标（npm run icons）。两个版本：
//  - full：≥32px，带进度条、柔和投影与高光
//  - tiny：≤24px（任务栏小图标、标题栏），去进度条/投影，电视放大，天线加粗

const PINK_A = "#ff86a5";
const PINK_B = "#e0456f";
const INK = "#e0456f";

/** 等边三角形（指向右）三个角统一圆角，重心落在 (cx,cy)，视觉中心再右移 4% */
function roundedPlay(cx, cy, size, radius, fill) {
  const h = size; // 三角形高（竖直边长）
  const w = (h * Math.sqrt(3)) / 2; // 水平宽度
  // 重心在距竖直边 w/3 处；整体右移 w*0.04 做视觉补偿
  const gx = cx + w * 0.04;
  const A = [gx - w / 3, cy - h / 2]; // 左上
  const B = [gx + (2 * w) / 3, cy]; // 右尖
  const C = [gx - w / 3, cy + h / 2]; // 左下
  const pts = [A, B, C];
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  // 每个角：从顶点沿两边各退 d，用二次贝塞尔以顶点为控制点连接
  let d = "";
  for (let i = 0; i < 3; i++) {
    const P = pts[i], prev = pts[(i + 2) % 3], next = pts[(i + 1) % 3];
    const k1 = radius / dist(P, prev), k2 = radius / dist(P, next);
    const a = lerp(P, prev, k1), b = lerp(P, next, k2);
    d += (i === 0 ? `M${a[0].toFixed(2)} ${a[1].toFixed(2)}` : ` L${a[0].toFixed(2)} ${a[1].toFixed(2)}`) +
      ` Q${P[0].toFixed(2)} ${P[1].toFixed(2)} ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
  }
  return `<path d="${d} Z" fill="${fill}"/>`;
}

const gradient = (id, x1 = 0.15, x2 = 0.85) => `
    <linearGradient id="bg${id}" x1="${x1}" y1="0" x2="${x2}" y2="1">
      <stop offset="0" stop-color="${PINK_A}"/>
      <stop offset="1" stop-color="${PINK_B}"/>
    </linearGradient>`;

function full(id = "F") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>${gradient(id)}
    <linearGradient id="sh${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
      <stop offset="0.55" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="ds${id}" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#8a1238" flood-opacity="0.28"/>
    </filter>
  </defs>
  <rect x="32" y="32" width="448" height="448" rx="104" fill="url(#bg${id})"/>
  <rect x="32" y="32" width="448" height="448" rx="104" fill="url(#sh${id})"/>
  <g filter="url(#ds${id})">
    <g stroke="#fff" stroke-width="24" stroke-linecap="round">
      <line x1="214" y1="150" x2="184" y2="112"/>
      <line x1="298" y1="150" x2="328" y2="112"/>
    </g>
    <rect x="112" y="152" width="288" height="236" rx="60" fill="#fff"/>
  </g>
  ${roundedPlay(256, 244, 96, 14, INK)}
  <rect x="160" y="326" width="192" height="16" rx="8" fill="${INK}" fill-opacity="0.18"/>
  <rect x="160" y="326" width="128" height="16" rx="8" fill="${INK}"/>
</svg>`;
}

function tiny(id = "T") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>${gradient(id)}</defs>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg${id})"/>
  <g stroke="#fff" stroke-width="40" stroke-linecap="round">
    <line x1="206" y1="136" x2="172" y2="92"/>
    <line x1="306" y1="136" x2="340" y2="92"/>
  </g>
  <rect x="84" y="138" width="344" height="292" rx="76" fill="#fff"/>
  ${roundedPlay(256, 284, 150, 20, INK)}
</svg>`;
}

module.exports = { full, tiny };
