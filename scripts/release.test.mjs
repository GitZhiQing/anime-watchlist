import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  artifactName,
  checkRelease,
  incVersion,
  parseReleaseTag,
  updateVersionFiles,
  validateNotes,
  VERSION_FILES,
} from "./release.mjs";

function validNotes(version) {
  const tag = `v${version}`;
  return `本次更新改进了若干体验。

## ✨ 新功能

- **测试功能**：用于校验发布说明。

## 🛠 修复与改进

- **测试修复**：用于校验发布说明。

## 📥 使用方式

下载 \`${artifactName(tag)}\`，完整解压到任意目录，双击运行。

**完整变更**：<https://github.com/GitZhiQing/anime-watchlist/compare/v1.2.2...${tag}>
`;
}

function makeFixture(t, version = "1.2.3") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "aw-release-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "src-tauri"), { recursive: true });
  fs.mkdirSync(path.join(root, "src", "lib"), { recursive: true });
  fs.mkdirSync(path.join(root, "docs", "release-notes"), { recursive: true });

  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ name: "anime-watchlist", version }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "src-tauri", "Cargo.toml"),
    `[package]\nname = "anime-watchlist"\nversion = "${version}"\nedition = "2021"\n\n[dependencies]\nserde = { version = "1" }\n`,
  );
  fs.writeFileSync(
    path.join(root, "src-tauri", "tauri.conf.json"),
    JSON.stringify({ version }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "src-tauri", "Cargo.lock"),
    `[[package]]\nname = "anime-watchlist"\nversion = "${version}"\n\n[[package]]\nname = "serde"\nversion = "1.0.0"\n`,
  );
  fs.writeFileSync(
    path.join(root, "src", "lib", "bgm.ts"),
    `export const USER_AGENT = "anime-watchlist/${version} (test)";\n`,
  );
  fs.writeFileSync(
    path.join(root, "docs", "release-notes", `v${version}.md`),
    validNotes(version),
  );
  return root;
}

test("parseReleaseTag accepts stable vX.Y.Z only", () => {
  assert.deepEqual(parseReleaseTag("v1.2.3"), { tag: "v1.2.3", version: "1.2.3" });
  assert.deepEqual(parseReleaseTag(" v1.2.3 "), { tag: "v1.2.3", version: "1.2.3" });
  for (const bad of ["1.2.3", "v1.2", "v1.2.3-beta", "v1.2.3.4", "", null]) {
    assert.throws(() => parseReleaseTag(bad), /Invalid release tag/);
  }
});

test("incVersion supports patch/minor/major and explicit versions", () => {
  assert.equal(incVersion("1.2.3", "patch"), "1.2.4");
  assert.equal(incVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(incVersion("1.2.3", "major"), "2.0.0");
  assert.equal(incVersion("1.2.3", "2.5.0"), "2.5.0");
  assert.throws(() => incVersion("1.2.3", "2.5"), /Invalid semver/);
});

test("validateNotes accepts standard notes and rejects malformed ones", () => {
  assert.deepEqual(validateNotes("v1.2.3", validNotes("1.2.3")), []);

  const cases = [
    [
      validNotes("1.2.3").replace("本次更新改进了若干体验。\n\n", ""),
      "摘要",
    ],
    [
      validNotes("1.2.3").replace("## 🛠 修复与改进", "## 其他"),
      "不支持的章节",
    ],
    [
      validNotes("1.2.3").replace(/下载 .*/, "下载 zip 解压运行。"),
      "附件名",
    ],
    [
      validNotes("1.2.3").replace(/\n\*\*完整变更\*\*.*\n$/, "\n"),
      "compare",
    ],
    [
      validNotes("1.2.3") + "\n<!-- draft -->\n",
      "注释",
    ],
    [
      validNotes("1.2.3").replace("用于校验发布说明。", "TODO"),
      "TODO",
    ],
  ];
  for (const [notes, expected] of cases) {
    const errors = validateNotes("v1.2.3", notes);
    assert.ok(
      errors.some((error) => error.includes(expected)),
      `expected error containing ${JSON.stringify(expected)}, got: ${JSON.stringify(errors)}`,
    );
  }
});

test("validateNotes requires at least one non-empty change section", () => {
  const notes = `本次仅修复了问题。

## ✨ 新功能

## 🛠 修复与改进

- **修复**：修正了某个问题。

## 📥 使用方式

下载 \`anime-watchlist_v1.2.3.zip\`，解压运行。

**完整变更**：<https://github.com/GitZhiQing/anime-watchlist/compare/v1.2.2...v1.2.3>
`;
  const errors = validateNotes("v1.2.3", notes);
  assert.ok(errors.some((error) => error.includes('章节 "## ✨ 新功能" 没有内容')));
});

test("checkRelease validates versions and notes together", (t) => {
  const root = makeFixture(t);
  const ok = checkRelease({ tag: "v1.2.3", root });
  assert.equal(ok.ok, true, ok.errors.join("\n"));
  assert.equal(ok.version, "1.2.3");

  fs.writeFileSync(
    path.join(root, "src", "lib", "bgm.ts"),
    'export const USER_AGENT = "anime-watchlist/9.9.9";\n',
  );
  const bad = checkRelease({ tag: "v1.2.3", root });
  assert.equal(bad.ok, false);
  assert.ok(
    bad.errors.some((error) => error.includes("src/lib/bgm.ts") && error.includes("9.9.9")),
    bad.errors.join("\n"),
  );
});

test("checkRelease rejects invalid tags and missing notes", (t) => {
  const invalid = checkRelease({ tag: "1.2.3" });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some((error) => error.includes("Invalid release tag")));

  const root = makeFixture(t);
  fs.rmSync(path.join(root, "docs", "release-notes", "v1.2.3.md"));
  const missing = checkRelease({ tag: "v1.2.3", root });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => error.includes("缺少 Release Notes")));
});

test("updateVersionFiles syncs all five version locations only", (t) => {
  const root = makeFixture(t, "1.2.3");
  updateVersionFiles("2.0.0", root);

  assert.equal(VERSION_FILES.length, 5);
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version,
    "2.0.0",
  );
  assert.match(
    fs.readFileSync(path.join(root, "src-tauri", "Cargo.toml"), "utf8"),
    /^version = "2\.0\.0"$/m,
  );
  assert.match(
    fs.readFileSync(path.join(root, "src-tauri", "Cargo.toml"), "utf8"),
    /serde = \{ version = "1" \}/,
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "src-tauri", "tauri.conf.json"), "utf8")).version,
    "2.0.0",
  );
  const lock = fs.readFileSync(path.join(root, "src-tauri", "Cargo.lock"), "utf8");
  assert.match(lock, /name = "anime-watchlist"\nversion = "2\.0\.0"/);
  assert.match(lock, /name = "serde"\nversion = "1\.0\.0"/);
  assert.match(
    fs.readFileSync(path.join(root, "src", "lib", "bgm.ts"), "utf8"),
    /anime-watchlist\/2\.0\.0/,
  );
});
