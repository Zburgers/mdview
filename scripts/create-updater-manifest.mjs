#!/usr/bin/env node
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
  args.set(process.argv[index], process.argv[index + 1]);
}

const version = required("--version");
const repo = required("--repo");
const tag = required("--tag");
const assetsDir = required("--assets-dir");
const output = required("--output");

if (!isSemver(version)) {
  throw new Error(`Invalid version: ${version}`);
}
if (tag !== `v${version}`) {
  throw new Error(`Tag ${tag} does not match version ${version}`);
}

const files = await listFiles(assetsDir);
const platforms = {};

await addPlatform("linux-x86_64", (file) => file.endsWith(".AppImage"));
// Installed packages look for their own format first and cannot use the AppImage.
await addPlatform("linux-x86_64-deb", (file) => file.endsWith(".deb"));
await addPlatform("linux-x86_64-rpm", (file) => file.endsWith(".rpm"));
await addPlatform("windows-x86_64", (file) => file.endsWith(".exe"));

const macTargetFile = files.find((file) => path.basename(file) === "updater-target-macos.txt");
const macTarget = macTargetFile ? (await readFile(macTargetFile, "utf8")).trim() : "darwin-x86_64";
await addPlatform(macTarget, (file) => file.endsWith(".app.tar.gz"));

const manifest = {
  version,
  notes: `mdview ${tag}`,
  pub_date: new Date().toISOString(),
  platforms
};

if (Object.keys(platforms).length === 0) {
  throw new Error("No signed updater assets were found");
}

await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`);

function required(name) {
  const value = args.get(name);
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

function isSemver(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value);
  if (!match) return false;
  return !(match[4] ?? "").split(".").some((part) => /^\d+$/.test(part) && part.length > 1 && part.startsWith("0"));
}

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
    })
  );
  return nested.flat();
}

async function addPlatform(target, predicate) {
  const asset = files.find((file) => predicate(file) && !file.endsWith(".sig"));
  if (!asset) {
    return;
  }

  const signaturePath = `${asset}.sig`;
  if (!files.includes(signaturePath)) {
    throw new Error(`Missing signature for ${asset}`);
  }

  const assetName = path.basename(asset);
  platforms[target] = {
    signature: (await readFile(signaturePath, "utf8")).trim(),
    url: `https://github.com/${repo}/releases/download/${tag}/${assetName}`
  };
}
