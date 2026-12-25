import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { spawn } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";
import assert from "node:assert/strict";

const exec = promisify(execFile);
const root = path.resolve(import.meta.dirname, "..");

test("release version gate accepts aligned sources and matching tag", async () => {
  const { version } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
  const result = await exec(process.execPath, ["scripts/validate-release-version.mjs", "--tag", `v${version}`], { cwd: root });
  assert.match(result.stdout, /consistent/);
});

test("release version gate rejects a mismatched tag", async () => {
  await assert.rejects(
    exec(process.execPath, ["scripts/validate-release-version.mjs", "--tag", "v1.2.3"], { cwd: root }),
    /does not match version/
  );
});

test("release tag resolver accepts lightweight and annotated tags", async () => {
  const resolver = path.join(root, "scripts/resolve-release-tag.mjs");
  const lightweight = await runResolver(resolver, "abc123\trefs/tags/v1.2.5\n");
  assert.equal(lightweight.stdout.trim(), "abc123");

  const annotated = await runResolver(
    resolver,
    "tag456\trefs/tags/v1.2.5\ntag456\trefs/tags/v1.2.5^{}\n"
  );
  assert.equal(annotated.stdout.trim(), "tag456");

  await assert.rejects(runResolver(resolver, ""), /does not resolve to a commit/);
});

test("version bump updates every release source", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mdview-version-"));
  await mkdir(path.join(temp, "src-tauri"));
  await writeFile(path.join(temp, "package.json"), '{"name":"mdview","version":"1.2.4"}\n');
  await writeFile(path.join(temp, "src-tauri/tauri.conf.json"), '{"version":"1.2.4"}\n');
  await writeFile(path.join(temp, "src-tauri/Cargo.toml"), '[package]\nversion = "1.2.4"\n');
  await writeFile(
    path.join(temp, "src-tauri/Cargo.lock"),
    '[[package]]\nname = "mdview"\nversion = "1.2.4"\n'
  );
  await writeFile(
    path.join(temp, "CHANGELOG.md"),
    "# Changelog\n\nAll notable changes to this project will be documented in this file.\n"
  );

  await exec(process.execPath, [
    "scripts/bump-version.mjs", "--version", "1.2.5", "--root", temp
  ], { cwd: root });

  assert.equal(JSON.parse(await readFile(path.join(temp, "package.json"), "utf8")).version, "1.2.5");
  assert.equal(JSON.parse(await readFile(path.join(temp, "src-tauri/tauri.conf.json"), "utf8")).version, "1.2.5");
  assert.match(await readFile(path.join(temp, "src-tauri/Cargo.toml"), "utf8"), /version = "1\.2\.5"/);
  assert.match(await readFile(path.join(temp, "src-tauri/Cargo.lock"), "utf8"), /name = "mdview"\nversion = "1\.2\.5"/);
  assert.match(await readFile(path.join(temp, "CHANGELOG.md"), "utf8"), /## \[1\.2\.5\]/);

  const sourcePaths = ["package.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock", "CHANGELOG.md"];
  const prepared = await Promise.all(sourcePaths.map((file) => readFile(path.join(temp, file), "utf8")));
  await exec(process.execPath, ["scripts/bump-version.mjs", "--version", "1.2.5", "--root", temp], { cwd: root });
  assert.deepEqual(await Promise.all(sourcePaths.map((file) => readFile(path.join(temp, file), "utf8"))), prepared);

  await assert.rejects(
    exec(process.execPath, ["scripts/bump-version.mjs", "--version", "1.2.4", "--root", temp], { cwd: root }),
    /Cannot release 1\.2\.4 over current version 1\.2\.5/
  );
});

test("updater manifest requires matching tag and signed assets", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mdview-release-"));
  await mkdir(path.join(temp, "assets"));
  await writeFile(path.join(temp, "assets", "mdview.AppImage"), "bundle");
  await writeFile(path.join(temp, "assets", "mdview.AppImage.sig"), "signature\n");
  for (const format of ["deb", "rpm"]) {
    await writeFile(path.join(temp, "assets", `mdview.${format}`), "bundle");
    await writeFile(path.join(temp, "assets", `mdview.${format}.sig`), `${format}-signature\n`);
  }
  await writeFile(path.join(temp, "assets", "mdview.exe"), "bundle");
  await writeFile(path.join(temp, "assets", "mdview.exe.sig"), "windows-signature\n");
  await writeFile(path.join(temp, "assets", "mdview.app.tar.gz"), "bundle");
  await writeFile(path.join(temp, "assets", "mdview.app.tar.gz.sig"), "mac-signature\n");
  await writeFile(path.join(temp, "assets", "updater-target-macos.txt"), "darwin-aarch64\n");
  const output = path.join(temp, "latest.json");

  await exec(process.execPath, [
    "scripts/create-updater-manifest.mjs", "--version", "1.2.4", "--tag", "v1.2.4",
    "--repo", "Zburgers/mdview", "--assets-dir", path.join(temp, "assets"), "--output", output
  ], { cwd: root });
  const manifest = JSON.parse(await readFile(output, "utf8"));
  assert.equal(manifest.version, "1.2.4");
  assert.equal(manifest.platforms["linux-x86_64"].signature, "signature");
  for (const format of ["deb", "rpm"]) {
    assert.deepEqual(manifest.platforms[`linux-x86_64-${format}`], {
      signature: `${format}-signature`,
      url: `https://github.com/Zburgers/mdview/releases/download/v1.2.4/mdview.${format}`
    });
  }
  assert.equal(manifest.platforms["windows-x86_64"].signature, "windows-signature");
  assert.equal(manifest.platforms["darwin-aarch64"].signature, "mac-signature");
  assert.equal(
    manifest.platforms["linux-x86_64"].url,
    "https://github.com/Zburgers/mdview/releases/download/v1.2.4/mdview.AppImage"
  );
  assert.equal(
    manifest.platforms["windows-x86_64"].url,
    "https://github.com/Zburgers/mdview/releases/download/v1.2.4/mdview.exe"
  );
  assert.equal(
    manifest.platforms["darwin-aarch64"].url,
    "https://github.com/Zburgers/mdview/releases/download/v1.2.4/mdview.app.tar.gz"
  );

  await assert.rejects(
    exec(process.execPath, [
      "scripts/create-updater-manifest.mjs", "--version", "1.2.3", "--tag", "v1.2.4",
      "--repo", "Zburgers/mdview", "--assets-dir", path.join(temp, "assets"), "--output", path.join(temp, "bad.json")
    ], { cwd: root }),
    /does not match version/
  );
});

test("release workflow validates code before building the version candidate", async () => {
  const workflow = await readFile(path.join(root, ".github/workflows/release-build.yml"), "utf8");
  assert.match(workflow, /workflow_call:[\s\S]*?candidate_sha:[\s\S]*?candidate_version:[\s\S]*?candidate_tree_sha:/);
  assert.match(workflow, /validate:\s*\n\s*name: Validate\s*\n\s*if: inputs\.candidate_sha == ''/);
  assert.match(workflow, /bundle:\s*\n\s*name: Bundle[\s\S]*?if: inputs\.candidate_sha != ''/);
  assert.match(workflow, /Prepare and verify candidate tree\s*\n\s*shell: bash[\s\S]*?EXPECTED_TREE[\s\S]*?git write-tree/);
  assert.match(workflow, /Build Linux bundles[\s\S]*?Build Windows and macOS bundles/);
  assert.match(workflow, /prepare-release-assets:[\s\S]*?Automatically released from merged version branch/);
  assert.match(workflow, /create-updater-manifest\.mjs[\s\S]*?validate-release-version\.mjs --tag "v\$\{VERSION\}" --latest latest\.json/);
  assert.match(workflow, /actions\/upload-artifact@[0-9a-f]{40}/);
  assert.match(workflow, /node --test tests\/release-integrity\.test\.mjs/);
  assert.match(workflow, /Validate prepared release branch version[\s\S]*?validate-release-version\.mjs --tag "v\$\{HEAD_REF\}"/);
  assert.match(workflow, /cancel-in-progress: \$\{\{ inputs\.candidate_sha == '' \}\}/);
  assert.doesNotMatch(workflow, /workflow_dispatch:|tags:\s*\n\s*- "v\*"/);
  assert.doesNotMatch(workflow, /publish-release:/);

  const uses = [...workflow.matchAll(/^\s+- uses: ([^\s]+)(?:\s+#.*)?$/gm)].map((match) => match[1]);
  assert.ok(uses.length > 0);
  assert.ok(uses.every((action) => /@[0-9a-f]{40}$/.test(action)), `Unpinned actions: ${uses.filter((action) => !/@[0-9a-f]{40}$/.test(action)).join(", ")}`);
});

test("merged version branches validate and build before tagging protected main", async () => {
  const workflow = await readFile(path.join(root, ".github/workflows/release-on-merge.yml"), "utf8");
  assert.match(workflow, /types: \[closed\]/);
  assert.match(workflow, /github\.event\.pull_request\.merged == true/);
  assert.match(workflow, /validate-candidate:[\s\S]*?build-candidate:[\s\S]*?needs: validate-candidate[\s\S]*?create-release-source:[\s\S]*?needs: \[validate-candidate, build-candidate\]/);
  assert.ok(workflow.includes('if [[ ! "${HEAD_REF}" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+$ ]]'));
  assert.match(workflow, /git merge-base --is-ancestor "\$\{MERGE_SHA\}" "\$\{base_sha\}"/);
  assert.match(workflow, /git checkout --detach "\$\{base_sha\}"/);
  assert.match(workflow, /node scripts\/bump-version\.mjs --version "\$\{VERSION\}"/);
  assert.match(workflow, /git ls-remote origin "refs\/tags\/\$\{TAG\}"/);
  assert.match(workflow, /push --porcelain origin "\$\{TAG\}"/);
  assert.doesNotMatch(workflow, /HEAD:main|git commit -m/);
  assert.match(workflow, /git diff --cached --quiet[\s\S]*?Commit version source updates in the release PR/);
  assert.match(workflow, /uses: \.\/\.github\/workflows\/release-build\.yml/);
  assert.match(workflow, /Validate prepared release metadata[\s\S]*?validate-release-version\.mjs --tag "\$\{TAG\}" --latest release-assets\/latest\.json/);
  assert.match(workflow, /actions\/download-artifact@[0-9a-f]{40}/);
  assert.match(workflow, /softprops\/action-gh-release@[0-9a-f]{40}/);
  assert.ok(workflow.indexOf("needs: [validate-candidate, build-candidate]") < workflow.indexOf('git tag -a "${TAG}"'));
  assert.ok(workflow.indexOf('git tag -a "${TAG}"') < workflow.indexOf("  publish-release:"));
  assert.doesNotMatch(workflow, /gh workflow run/);
  assert.doesNotMatch(workflow, /actions: write/);

  const releaseScript = await readFile(path.join(root, "release.sh"), "utf8");
  assert.match(releaseScript, /gh pr create --base main/);
  assert.doesNotMatch(releaseScript, /git tag -a|git push origin "\$VERSION"/);

  const uses = [...workflow.matchAll(/^\s+- uses: ([^\s]+)(?:\s+#.*)?$/gm)].map((match) => match[1]);
  assert.ok(uses.length > 0);
  assert.ok(uses.every((action) => /@[0-9a-f]{40}$/.test(action)), `Unpinned actions: ${uses.filter((action) => !/@[0-9a-f]{40}$/.test(action)).join(", ")}`);
});

test("Linux packages ship update signatures and no foreign Wayland libraries", async () => {
  const workflow = await readFile(path.join(root, ".github/workflows/release-build.yml"), "utf8");
  for (const format of ["AppImage", "deb", "rpm"]) assert.ok(workflow.includes(`bundle/**/*.${format}.sig`), format);

  const script = await readFile(path.join(root, "scripts/build-linux-bundles.sh"), "utf8");
  const order = ["pnpm tauri build", "libwayland-{client,cursor,egl,server}.so*", '"$packer" --appdir', "pnpm tauri signer sign"];
  const positions = order.map((step) => script.indexOf(step));
  assert.ok(positions.every((position, index) => position > (positions[index - 1] ?? -1)), JSON.stringify(positions));
});

test("merging a newer version branch does not release an older one it contains", async () => {
  const workflow = await readFile(path.join(root, ".github/workflows/release-on-merge.yml"), "utf8");
  const start = workflow.indexOf('current_version="$(jq');
  const guard = workflow.slice(start, workflow.indexOf("          {\n", start));
  assert.ok(start > workflow.indexOf('git checkout --detach "${base_sha}"'));

  const directory = await mkdtemp(path.join(os.tmpdir(), "mdview-superseded-"));
  await writeFile(path.join(directory, "package.json"), JSON.stringify({ version: "1.3.1" }));
  for (const [branch, skipped] of [["1.3.0", true], ["1.3.1", false], ["1.10.0", false], ["1.2.9", true]]) {
    const output = path.join(directory, `${branch}.out`);
    await writeFile(output, "");
    await exec("bash", ["-euo", "pipefail", "-c", guard], { cwd: directory, env: { ...process.env, HEAD_REF: branch, GITHUB_OUTPUT: output } });
    assert.equal((await readFile(output, "utf8")).includes("should_release=false"), skipped, branch);
  }
});

test("1.2.5 changelog entry produces release-valid notes", async () => {
  const changelog = await readFile(path.join(root, "CHANGELOG.md"), "utf8");
  const heading = "## [1.2.5]";
  const start = changelog.indexOf(heading);
  assert.notEqual(start, -1);

  const afterHeading = changelog.slice(start + heading.length).trimStart();
  const nextHeading = afterHeading.search(/^## \[/m);
  const section = (nextHeading === -1 ? afterHeading : afterHeading.slice(0, nextHeading)).trim();
  const releaseNotes = `# mdview v1.2.5\n\n${section}\n`;

  assert.ok(section.length > 0);
  assert.ok(releaseNotes.split(/\r?\n/).length > 2);
  assert.match(section, /Mermaid SVG remote resources hidden by CSS escapes, comments, and special-scheme URLs/);
  assert.doesNotMatch(section, /Automatically released from merged version branch/);
});

function runResolver(resolver, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [resolver], { cwd: root });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const error = new Error(stderr);
      Object.assign(error, { code, stdout, stderr });
      reject(error);
    });
    child.stdin.end(input);
  });
}
