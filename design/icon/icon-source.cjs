// 电波猫：海盐薄荷色猫头、播放眼和眨眼，轮廓兼作深浅桌面上的贴纸描边。
// 24px 以下和侧边栏去掉装饰，放大眼睛，让轮廓在任务栏里仍然清楚。
const ink = "#14192e";
const head = "M56 214 74 90Q79 56 108 75L198 133Q256 122 314 133L404 75Q433 56 438 90L456 214C483 253 494 316 470 360C443 411 374 437 256 437S69 411 42 360C18 316 29 253 56 214Z";

function full(id = "F") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="mint${id}" x2=".25" y2="1">
      <stop stop-color="#bbfff0"/>
      <stop offset=".63" stop-color="#60f5cf"/>
      <stop offset="1" stop-color="#27d4cf"/>
    </linearGradient>
    <path id="cat${id}" d="${head}"/>
    <path id="star${id}" d="M423 36Q435 36 438 57Q444 89 477 96Q510 105 477 116Q444 124 438 155Q423 196 408 155Q402 124 369 116Q336 105 369 96Q402 89 408 57Q411 36 423 36Z"/>
  </defs>
  <g transform="rotate(-6 256 256)" fill="${ink}" stroke-linejoin="round" stroke-linecap="round">
    <use href="#cat${id}" stroke="#f5ffff" stroke-width="39"/>
    <use href="#cat${id}" fill="url(#mint${id})" stroke="${ink}" stroke-width="21"/>
    <path d="M41 313C56 389 157 398 256 398S456 389 471 313C465 397 366 425 256 425S47 397 41 313Z" fill="#079ea9" opacity=".48"/>
    <path d="M108 126 155 155 100 181Z" fill="${ink}" stroke="${ink}" stroke-width="10"/>
    <path d="M129 237Q129 217 148 226L219 266Q237 276 219 287L148 327Q129 336 129 316Z"/>
    <path d="M376 241 308 276 376 311" fill="none" stroke="${ink}" stroke-width="34"/>
    <path d="M216 330Q229 356 256 331Q283 356 296 330" fill="none" stroke="${ink}" stroke-width="15"/>
    <path d="M85 309 104 300M403 312 422 303" stroke="#fff" stroke-width="13"/>
  </g>
  <use href="#star${id}" fill="#ffeb77" stroke="${ink}" stroke-width="14"/>
</svg>`;
}

function tiny() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <path d="M2 15 4 5Q4.4 2.7 6.4 4L12 7.6Q16 7 20 7.6L25.6 4Q27.6 2.7 28 5L30 15Q34 28 16 28T2 15Z" fill="#5ef2cf" stroke="${ink}" stroke-width="1.5"/>
  <path d="M7 12.8Q7 11.5 8.3 12.3L14.5 16Q15.5 16.6 14.5 17.2L8.3 20.9Q7 21.7 7 20.4Z" fill="${ink}"/>
  <path d="M24 13.8 19 16.6 24 19.4" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M13.8 21.2Q14.5 23.3 16 21.6Q17.5 23.3 18.2 21.2" fill="none" stroke="${ink}" stroke-width="1.35" stroke-linecap="round"/>
</svg>`;
}

module.exports = { full, tiny };
