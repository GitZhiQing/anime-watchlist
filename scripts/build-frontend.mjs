import { execSync } from "child_process";
import { cpSync, rmSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

console.log("Building frontend …");
execSync("npm run build", { cwd: ROOT, stdio: "inherit" });

console.log("Copying dist/ → src-tauri/dist/ …");
const dest = resolve(ROOT, "src-tauri", "dist");
// 先清空目标目录，避免旧构建的带 hash 资源残留进便携包
rmSync(dest, { recursive: true, force: true });
cpSync(resolve(ROOT, "dist"), dest, {
  recursive: true,
});

console.log("Done.");
