import { readFileSync, writeFileSync, existsSync } from "fs";
import { execSync } from "child_process";
import { resolve, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

export const VERSION_FILES = [
  "package.json",
  "src-tauri/Cargo.toml",
  "src-tauri/tauri.conf.json",
  "src-tauri/Cargo.lock",
  "src/lib/bgm.ts",
];

export const NOTES_DIR = "docs/release-notes";
const CHANGE_SECTIONS = ["✨ 新功能", "🛠 修复与改进"];
const USAGE_SECTION = "📥 使用方式";
const ALLOWED_SECTIONS = [...CHANGE_SECTIONS, USAGE_SECTION];

// ── helpers ──────────────────────────────────────────────────────────

function readJSON(p, root = ROOT) {
  return JSON.parse(readFileSync(resolve(root, p), "utf-8"));
}

function writeJSON(p, obj, root = ROOT) {
  writeFileSync(resolve(root, p), JSON.stringify(obj, null, 2) + "\n");
}

export function parseVersion(v) {
  const m = String(v ?? "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) throw new Error(`Invalid semver: ${v}`);
  return { major: +m[1], minor: +m[2], patch: +m[3] };
}

export function formatVersion({ major, minor, patch }) {
  return `${major}.${minor}.${patch}`;
}

export function incVersion(current, bump) {
  const v = parseVersion(current);
  switch (bump) {
    case "major":
      return formatVersion({ major: v.major + 1, minor: 0, patch: 0 });
    case "minor":
      return formatVersion({ major: v.major, minor: v.minor + 1, patch: 0 });
    case "patch":
      return formatVersion({ major: v.major, minor: v.minor, patch: v.patch + 1 });
    default:
      // explicit version string
      parseVersion(bump); // validate
      return bump;
  }
}

export function parseReleaseTag(tag) {
  const raw = String(tag ?? "").trim();
  const m = raw.match(/^v(\d+\.\d+\.\d+)$/);
  if (!m) throw new Error(`Invalid release tag: ${tag}（应为 vX.Y.Z）`);
  return { tag: `v${m[1]}`, version: m[1] };
}

export function artifactName(tag) {
  return `anime-watchlist_${tag}.zip`;
}

export function notesRelativePath(tag) {
  return `${NOTES_DIR}/${tag}.md`;
}

function readCargoPackageVersion(text) {
  let inPackage = false;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^\[.*\]$/.test(trimmed)) {
      inPackage = trimmed === "[package]";
      continue;
    }
    if (!inPackage) continue;
    const m = trimmed.match(/^version\s*=\s*"([^"]+)"/);
    if (m) return m[1];
  }
  return null;
}

function collectVersionEntries(root = ROOT) {
  const readEntry = (file, field, reader) => {
    try {
      const text = readFileSync(resolve(root, file), "utf-8");
      return { file, field, value: reader(text) };
    } catch {
      return { file, field, value: null };
    }
  };

  return [
    readEntry("package.json", "version", (text) => JSON.parse(text).version ?? null),
    readEntry("src-tauri/Cargo.toml", "package.version", readCargoPackageVersion),
    readEntry("src-tauri/tauri.conf.json", "version", (text) => JSON.parse(text).version ?? null),
    readEntry(
      "src-tauri/Cargo.lock",
      "anime-watchlist version",
      (text) =>
        text.match(/\[\[package\]\]\r?\nname = "anime-watchlist"\r?\nversion = "([^"]*)"/)?.[1] ??
        null,
    ),
    readEntry(
      "src/lib/bgm.ts",
      "USER_AGENT version",
      (text) => text.match(/anime-watchlist\/(\d+\.\d+\.\d+)/)?.[1] ?? null,
    ),
  ];
}

/**
 * Release notes 格式校验：开头一句定位 + ✨ 新功能 / 🛠 修复与改进 分节列点
 * + 📥 使用方式（含实际附件名）+ 末尾 compare 链接。
 */
export function validateNotes(tag, markdown) {
  const errors = [];
  const text = String(markdown ?? "").replace(/\r\n?/g, "\n");
  if (!text.trim()) return ["内容为空"];

  if (text.includes("<!--") || text.includes("-->")) {
    errors.push("仍有未清理的 HTML 注释或草稿标记");
  }

  const lines = text.split("\n");
  let firstSectionIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      firstSectionIndex = i;
      break;
    }
    if (/^#\s+/.test(lines[i])) {
      errors.push(`不应使用 H1 标题：${lines[i].trim()}`);
    }
  }

  const intro = lines
    .slice(0, firstSectionIndex < 0 ? lines.length : firstSectionIndex)
    .map((line) => line.trim())
    .filter(Boolean);
  if (intro.length === 0) errors.push("第一个章节之前需要一段版本摘要");

  if (firstSectionIndex < 0) {
    errors.push("至少需要一个变更章节（✨ 新功能 / 🛠 修复与改进）");
  }

  const sections = [];
  let current = null;
  for (let i = firstSectionIndex < 0 ? lines.length : firstSectionIndex; i < lines.length; i += 1) {
    const line = lines[i];
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = { name: heading[1], lines: [] };
      sections.push(current);
      continue;
    }
    if (/^#\s+/.test(line)) {
      errors.push(`不应使用额外的 H1 标题：${line.trim()}`);
      continue;
    }
    if (current) current.lines.push(line);
  }

  const seen = new Set();
  for (const section of sections) {
    if (!ALLOWED_SECTIONS.includes(section.name)) {
      errors.push(`不支持的章节 "## ${section.name}"；允许：${ALLOWED_SECTIONS.join(" / ")}`);
    }
    if (seen.has(section.name)) {
      errors.push(`章节重复：## ${section.name}`);
    }
    seen.add(section.name);
    if (!section.lines.some((line) => line.trim().length > 0)) {
      errors.push(`章节 "## ${section.name}" 没有内容；未使用的章节请删除`);
    }
  }

  const hasChanges = sections.some(
    (section) =>
      CHANGE_SECTIONS.includes(section.name) && section.lines.some((line) => line.trim().length > 0),
  );
  if (firstSectionIndex >= 0 && !hasChanges) {
    errors.push("至少需要一个非空的变更章节（✨ 新功能 / 🛠 修复与改进）");
  }

  const usage = sections.find((section) => section.name === USAGE_SECTION);
  if (!usage) {
    errors.push(`缺少必需章节 "## ${USAGE_SECTION}"`);
  } else {
    const usageText = usage.lines.join("\n");
    const zip = artifactName(tag);
    if (!usageText.includes(zip)) {
      errors.push(`"## ${USAGE_SECTION}" 缺少附件名 ${zip}`);
    }
  }

  const escapedTag = String(tag).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const compareRe = new RegExp(
    `https://github\\.com/[^\\s>]+/compare/[^\\s>]*\\.\\.\\.${escapedTag}(?![\\d.])`,
  );
  if (!compareRe.test(text)) {
    errors.push(`缺少完整变更 compare 链接（需包含 ...${tag}）`);
  }

  if (/\bTODO\b|待填写|待补充|\bTBD\b/i.test(text)) {
    errors.push("仍有 TODO / 待填写 / 待补充 等占位内容");
  }

  return errors;
}

export function checkRelease({ tag, root = ROOT } = {}) {
  let parsed;
  try {
    parsed = parseReleaseTag(tag);
  } catch (e) {
    return {
      ok: false,
      errors: [e.message],
      tag: String(tag ?? ""),
      version: null,
      notesRel: null,
      notes: null,
    };
  }

  const errors = [];
  for (const entry of collectVersionEntries(root)) {
    if (!entry.value) {
      errors.push(`${entry.file} 的 ${entry.field} 无法读取或缺失`);
    } else if (entry.value !== parsed.version) {
      errors.push(
        `${entry.file} 的 ${entry.field} 是 ${JSON.stringify(entry.value)}，应为 ${parsed.version}`,
      );
    }
  }

  const notesRel = notesRelativePath(parsed.tag);
  let notes = null;
  try {
    notes = readFileSync(resolve(root, notesRel), "utf-8");
  } catch {
    errors.push(`缺少 Release Notes：${notesRel}`);
  }
  if (notes !== null) {
    for (const issue of validateNotes(parsed.tag, notes)) {
      errors.push(`${notesRel}：${issue}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    tag: parsed.tag,
    version: parsed.version,
    notesRel,
    notes,
  };
}

function run(cmd, opts = {}) {
  console.log(`  > ${cmd}`);
  return execSync(cmd, { cwd: ROOT, stdio: "inherit", ...opts });
}

/** 同步 5 处版本号（package.json 为权威源） */
export function updateVersionFiles(next, root = ROOT) {
  console.log("[1/5] Updating package.json …");
  const pkg = readJSON("package.json", root);
  pkg.version = next;
  writeJSON("package.json", pkg, root);

  console.log("[2/5] Updating src-tauri/Cargo.toml …");
  const cargoPath = resolve(root, "src-tauri/Cargo.toml");
  let cargo = readFileSync(cargoPath, "utf-8");
  const cargoRe = /^(version\s*=\s*")[^"]*("[ \t]*\r?)$/m;
  if (!cargoRe.test(cargo)) {
    throw new Error(`Could not find package version in ${cargoPath}`);
  }
  cargo = cargo.replace(cargoRe, `$1${next}$2`);
  writeFileSync(cargoPath, cargo);

  console.log("[3/5] Updating src-tauri/tauri.conf.json …");
  const tauriConf = readJSON("src-tauri/tauri.conf.json", root);
  tauriConf.version = next;
  writeJSON("src-tauri/tauri.conf.json", tauriConf, root);

  console.log("[4/5] Updating src-tauri/Cargo.lock …");
  const lockPath = resolve(root, "src-tauri/Cargo.lock");
  let lock = readFileSync(lockPath, "utf-8");
  const lockRe = /(\[\[package\]\]\r?\nname = "anime-watchlist"\r?\nversion = ")[^"]*(")/;
  if (!lockRe.test(lock)) {
    throw new Error(`Could not find anime-watchlist package version in ${lockPath}`);
  }
  lock = lock.replace(lockRe, `$1${next}$2`);
  writeFileSync(lockPath, lock);

  console.log("[5/5] Updating src/lib/bgm.ts USER_AGENT …");
  const bgmPath = resolve(root, "src/lib/bgm.ts");
  let bgm = readFileSync(bgmPath, "utf-8");
  const uaRe = /(anime-watchlist\/)(\d+\.\d+\.\d+)/;
  if (!uaRe.test(bgm)) {
    throw new Error(`Could not find USER_AGENT version pattern in ${bgmPath}`);
  }
  bgm = bgm.replace(uaRe, `$1${next}`);
  writeFileSync(bgmPath, bgm);
}

function commitVersion(tag, root = ROOT) {
  console.log("\n📦 Committing …");
  run(`git add ${VERSION_FILES.join(" ")}`, { cwd: root });
  run(`git commit -m "chore: bump version to ${tag}"`, { cwd: root });
}

function printErrors(title, errors) {
  console.error(`\n❌ ${title}`);
  for (const issue of errors) console.error(`   - ${issue}`);
}

/**
 * 发版前置检查：release notes 一律发版前手写并入库（CI 不再自动生成）。
 * 缺文件 / 格式不对 / 未提交都在本地拦截，避免 CI 构建数分钟后才在发布步骤失败。
 */
function assertReleaseNotes(tag) {
  const rel = notesRelativePath(tag);
  const p = resolve(ROOT, rel);
  if (!existsSync(p)) {
    console.error(`\n❌ 缺少 release notes 文件：${rel}`);
    console.error(`   发版前须先按 commit 历史撰写精简版 notes 并提交入库：`);
    console.error(`   开头一句定位 + ✨ 新功能 / 🛠 修复与改进 分节（用户视角，只列可感知变化）`);
    console.error(
      `   + 📥 使用方式（含 ${artifactName(tag)}）+ 完整变更 compare 链接；格式参考 docs/release-notes/v2.3.0.md`,
    );
    process.exit(1);
  }
  const issues = validateNotes(tag, readFileSync(p, "utf-8"));
  if (issues.length > 0) {
    printErrors(`${rel} 不符合发布说明格式：`, issues);
    process.exit(1);
  }
  // 文件存在但未提交：tag 会打在不含 notes 的提交上，CI checkout 后将找不到文件
  try {
    execSync(`git ls-files --error-unmatch "${rel}"`, { cwd: ROOT, stdio: "pipe" });
  } catch {
    console.error(`\n❌ ${rel} 尚未提交入库——请先 git add + commit 该文件再运行发版。`);
    process.exit(1);
  }
}

function assertCleanWorktree() {
  const status = execSync("git status --porcelain", { cwd: ROOT, encoding: "utf-8" }).trim();
  if (status) {
    console.error("\n❌ 工作区有未提交改动，请先提交或清理后再发版：");
    for (const line of status.split(/\r?\n/)) console.error(`   ${line}`);
    process.exit(1);
  }
}

function assertVersionConsistency(tag) {
  const result = checkRelease({ tag, root: ROOT });
  if (!result.ok) {
    printErrors(`发布校验失败（${tag}）：`, result.errors);
    process.exit(1);
  }
  return result;
}

function currentBranch() {
  const branch = execSync("git rev-parse --abbrev-ref HEAD", { cwd: ROOT, encoding: "utf-8" }).trim();
  if (!branch || branch === "HEAD") {
    console.error("\n❌ 当前处于 detached HEAD，无法确定要推送的分支；请切回分支后再发版。");
    process.exit(1);
  }
  return branch;
}

function pushRelease(tag) {
  const branch = currentBranch();
  console.log(`\n⬆️ Pushing ${branch} + ${tag} …`);
  run(`git push origin ${branch}`);
  run(`git push origin ${tag}`);
}

// ── main ─────────────────────────────────────────────────────────────

// 模式（「更新版本」和「发布版本」是两件事）：
//   node scripts/release.mjs check <vX.Y.Z>    → 仅校验版本号与 notes（CI validate 用，零副作用）
//   node scripts/release.mjs <bump>            → 发布：bump + 提交 + 打 tag + 推送（触发 CI）
//   node scripts/release.mjs update <bump>     → 仅更新版本：改 5 处 + 提交，不打 tag 不推送
export function main(argv = process.argv.slice(2)) {
  const mode = argv[0];

  if (mode === "check") {
    const tag = argv[1];
    if (!tag) {
      console.error("Usage: node scripts/release.mjs check <vX.Y.Z>");
      process.exit(1);
    }
    const result = checkRelease({ tag, root: ROOT });
    if (!result.ok) {
      printErrors(`发布校验失败（${tag}）：`, result.errors);
      process.exit(1);
    }
    console.log(
      `\n✅ 发布校验通过：${result.tag}（5 处版本一致，${result.notesRel} 格式正常）\n`,
    );
    return;
  }

  const updateOnly = mode === "update";
  const bump = updateOnly ? argv[1] : mode;

  if (!bump) {
    console.error(`Usage:
  node scripts/release.mjs check <vX.Y.Z>                     # 仅校验版本与 release notes（CI validate 用）
  node scripts/release.mjs <major|minor|patch|X.Y.Z>          # 发布（bump + 提交 + tag + 推送，触发 CI）
  node scripts/release.mjs update <major|minor|patch|X.Y.Z>   # 仅更新版本（改 5 处 + 提交，不打 tag 不推送）`);
    process.exit(1);
  }

  const pkg = readJSON("package.json");
  const current = pkg.version;
  const next = incVersion(current, bump);
  const tag = `v${next}`;

  // 仅更新版本：改版本号 + 提交即止
  if (updateOnly) {
    if (next === current) {
      console.log(`\nℹ️  ${current} 已是目标版本，无需更新。\n`);
      process.exit(0);
    }
    console.log(`\n✏️  Updating v${current} → v${next}\n`);
    updateVersionFiles(next);
    commitVersion(tag);
    console.log(`\n✅ 版本已更新并提交为 ${tag}（未打 tag / 未推送）。`);
    console.log(`   确认发布时运行：npm run release ${next}\n`);
    process.exit(0);
  }

  // 版本已一致 → 只打 tag 并推送（首次发布 / 已 bump 后的发布）
  if (next === current) {
    console.log(`\n🏷  Tagging current version ${tag} (no bump needed) …`);
    assertReleaseNotes(tag);
    assertVersionConsistency(tag);
    assertCleanWorktree();
    run(`git tag ${tag}`);
    pushRelease(tag);
    console.log(`\n✅ Tagged ${tag}`);
    console.log(`   GitHub Actions will build and publish the release shortly.\n`);
    process.exit(0);
  }

  // 发版前置：notes + 工作区检查放在任何写操作之前，失败时零副作用
  assertReleaseNotes(tag);
  assertCleanWorktree();

  console.log(`\n🚀 Releasing v${current} → v${next}\n`);
  updateVersionFiles(next);
  assertVersionConsistency(tag);
  commitVersion(tag);

  console.log(`\n🏷  Tagging ${tag} …`);
  run(`git tag ${tag}`);

  pushRelease(tag);

  console.log(`\n✅ Released ${tag}`);
  console.log(`   GitHub Actions will build and publish the release shortly.\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
