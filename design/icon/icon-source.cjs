// 放送漫画 ON AIR 图标：荧光粉圆角块 + 奶油白电视 + 墨线天线与播放键。
// 与侧边栏 / 设置页的 OnAirMark 同一套简化图形，无外圈描边、星标或进度条，确保任务栏小尺寸清晰。
const ink = "#15141b";
const cream = "#fff6ea";
const pink = "#ff3d8b";

function full() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <g transform="rotate(-3 256 256)">
    <rect x="48" y="48" width="416" height="416" rx="92" fill="${pink}" stroke="${ink}" stroke-width="32" stroke-linejoin="round"/>
    <path d="M256 201 214 155M256 201 298 155" fill="none" stroke="${ink}" stroke-width="28" stroke-linecap="round"/>
    <rect x="120" y="192" width="272" height="182" rx="40" fill="${cream}" stroke="${ink}" stroke-width="30"/>
    <path d="M228 236 228 320 303 278Z" fill="${ink}" stroke="${ink}" stroke-width="14" stroke-linejoin="round"/>
  </g>
</svg>`;
}

function tiny() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="1.4" y="1.4" width="29.2" height="29.2" rx="7.5" fill="${pink}" stroke="${ink}" stroke-width="2.4"/>
  <path d="M16 9.2 12.5 5.4M16 9.2 19.5 5.4" fill="none" stroke="${ink}" stroke-width="2.1" stroke-linecap="round"/>
  <rect x="6.6" y="8.8" width="18.8" height="14" rx="3" fill="${cream}" stroke="${ink}" stroke-width="2.2"/>
  <path d="M13.2 12.2 13.2 19.2 19.4 15.7Z" fill="${ink}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`;
}

module.exports = { full, tiny };
