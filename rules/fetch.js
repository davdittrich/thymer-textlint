// Downloads the files of sources.json into rules/cache/, compares checksums and unpacks archives.
// Everything it downloads is untrusted data: nothing here runs or imports it.
//   node rules/fetch.js                     download what is missing, check all files
//   node rules/fetch.js --record <source>   download one source once and write its checksums
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ARCHIVE = /\.(tar\.gz|tgz|zip)$/;
const LIST_ZIP = `
import json, stat, sys, zipfile
print(json.dumps([[i.filename, stat.S_ISLNK(i.external_attr >> 16)] for i in zipfile.ZipFile(sys.argv[1]).infolist()]))
`;

const unpacked = (archive) => `${archive}.d`;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const command = (name, args) => execFileSync(name, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// The path below the cache mirrors the URL. The URL parser has already resolved all "." and ".." parts.
function cachePath(cache, url) {
  const { protocol, host, pathname } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:") throw new Error(`not a web address: ${url}`);
  return join(cache, host.replace(":", "_"), pathname);
}

// [name, is it anything but a plain file or folder]
function members(archive) {
  if (archive.endsWith(".zip")) return JSON.parse(command("python3", ["-I", "-c", LIST_ZIP, archive]));
  const names = command("tar", ["-tf", archive]).split("\n");
  const long = command("tar", ["-tvf", archive]).split("\n");
  return names.slice(0, -1).map((name, i) => [name, !/^[-d]/.test(long[i])]);
}

function unpack(archive, folder) {
  for (const [name, special] of members(archive)) {
    if (name.startsWith("/") || name.split("/").includes("..")) throw new Error(`unsafe path "${name}" in ${archive}`);
    if (special) throw new Error(`link or special file "${name}" in ${archive}`);
  }
  // Unpack aside and rename, so a partial folder never counts as done.
  const part = `${folder}.part`;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part);
  if (archive.endsWith(".zip")) command("python3", ["-I", "-m", "zipfile", "-e", archive, part]);
  else command("tar", ["-xf", archive, "-C", part, "--no-same-owner"]);
  renameSync(part, folder);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

const CACHE = fileURLToPath(new URL("cache", import.meta.url));

/** The text of a downloaded file, or of the file `path` in a downloaded archive. A file that is not in UTF-8 is in Latin-1. */
export function readCached(url, path, cache = CACHE) {
  const file = cachePath(cache, url);
  const bytes = readFileSync(ARCHIVE.test(file) ? join(unpacked(file), path) : file);
  return bytes.toString(isUtf8(bytes) ? "utf8" : "latin1");
}

export async function fetchSources({
  sourcesFile = fileURLToPath(new URL("sources.json", import.meta.url)),
  cache = CACHE,
  record,
  log = console.log,
} = {}) {
  const sources = JSON.parse(readFileSync(sourcesFile, "utf8"));
  const chosen = record === undefined ? sources : sources.filter((source) => source.name === record);
  if (record !== undefined && chosen.length === 0) throw new Error(`no source "${record}" in ${sourcesFile}`);
  const done = new Set();
  let downloads = 0;
  for (const source of chosen) {
    for (const file of source.files ?? []) {
      const path = cachePath(cache, file.url);
      const folder = unpacked(path);
      const cached = record === undefined && existsSync(path);
      if (record === undefined && !file.sha256) throw new Error(`no checksum for ${file.url}: run --record ${source.name}`);
      // Two entries can share one file, and --record downloads it once.
      const bytes = cached || done.has(path) ? readFileSync(path) : await download(file.url);
      const sum = sha256(bytes);
      if (record === undefined && sum !== file.sha256) {
        throw new Error(`checksum differs for ${cached ? path : file.url}: expected ${file.sha256}, got ${sum}`);
      }
      if (record !== undefined) {
        if (file.sha256 && file.sha256 !== sum) log(`CHANGED ${file.url}: ${file.sha256} -> ${sum}`);
        file.sha256 = sum;
      }
      if (!cached && !done.has(path)) {
        mkdirSync(dirname(path), { recursive: true });
        rmSync(folder, { recursive: true, force: true });
        writeFileSync(path, bytes);
        downloads++;
      }
      done.add(path);
      if (ARCHIVE.test(path) && !existsSync(folder)) unpack(path, folder);
    }
  }
  if (record !== undefined) writeFileSync(sourcesFile, `${JSON.stringify(sources, null, 2)}\n`);
  log(`${done.size} files checked, ${downloads} downloaded`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [flag, name, ...rest] = process.argv.slice(2);
  try {
    if (flag !== undefined && (flag !== "--record" || !name || rest.length)) throw new Error("usage: node rules/fetch.js [--record <source>]");
    await fetchSources({ record: name });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
