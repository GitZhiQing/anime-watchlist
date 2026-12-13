// 由 design/icon/icon-source.cjs 重新生成全部应用图标（见 design/icon/README.md）
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { Resvg } = require("@resvg/resvg-js");
const { full, tiny } = require(join(ROOT, "design/icon/icon-source.cjs"));

const render = (svg, size) =>
  new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();

// 1. SVG 源
writeFileSync(join(ROOT, "design/icon/app-icon.svg"), full());
writeFileSync(join(ROOT, "design/icon/app-icon-small.svg"), tiny());

// 2. 全平台图标（tauri CLI）
const tmp = mkdtempSync(join(tmpdir(), "aw-icon-"));
const master = join(tmp, "app-icon.png");
writeFileSync(master, render(full(), 1024));
execSync(`npx tauri icon "${master}"`, { cwd: ROOT, stdio: "inherit" });
rmSync(tmp, { recursive: true, force: true });

// 3. Windows ico：小层用小尺寸专用版
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const images = sizes.map((s) => ({ s, png: render(s <= 24 ? tiny() : full(), s) }));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const entries = images.map(({ s, png }) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(s >= 256 ? 0 : s, 0);
  e.writeUInt8(s >= 256 ? 0 : s, 1);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += png.length;
  return e;
});
writeFileSync(
  join(ROOT, "src-tauri/icons/icon.ico"),
  Buffer.concat([header, ...entries, ...images.map((i) => i.png)]),
);

// 4. 应用内资源
writeFileSync(join(ROOT, "public/logo.svg"), full());
writeFileSync(join(ROOT, "public/logo.png"), render(full(), 512));
writeFileSync(join(ROOT, "public/logo-small.png"), render(tiny(), 64));
console.log("icons regenerated");
