import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchSources, readCached } from "../rules/fetch.js";

const sha = (b) => createHash("sha256").update(b).digest("hex");

// A server with the given files, a sources.json and an empty cache.
async function setup(t, files, entries) {
  const dir = mkdtempSync(join(tmpdir(), "prose-fetch-"));
  const hits = [];
  const server = createServer((req, res) => {
    hits.push(req.url);
    const body = files[req.url];
    res.writeHead(body === undefined ? 404 : 200).end(body);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const list = entries(base);
  const sourcesFile = join(dir, "sources.json");
  writeFileSync(sourcesFile, JSON.stringify(list));
  const cache = join(dir, "cache");
  const at = (path) => join(cache, new URL(base).host.replace(":", "_"), path);
  const run = (opts) => fetchSources({ sourcesFile, cache, log: () => {}, ...opts });
  return { dir, hits, run, at, sourcesFile };
}

const one = (files) => (base) => [{ name: "a", files: Object.entries(files).map(([path, body]) => ({ url: base + path, sha256: sha(body) })) }];

test("an empty cache downloads all files, a full cache downloads none", async (t) => {
  const files = { "/x/a.txt": "alpha", "/y/a.txt": "beta" };
  const s = await setup(t, files, one(files));
  await s.run();
  assert.equal(readFileSync(s.at("x/a.txt"), "utf8"), "alpha");
  assert.equal(readFileSync(s.at("y/a.txt"), "utf8"), "beta");
  assert.equal(s.hits.length, 2);
  await s.run();
  assert.equal(s.hits.length, 2);
});

test("a download with a wrong checksum stops, names the file and is not kept", async (t) => {
  const s = await setup(t, { "/a.txt": "alpha", "/b.txt": "beta" }, (base) => [
    { name: "a", files: [{ url: `${base}/a.txt`, sha256: sha("other") }, { url: `${base}/b.txt`, sha256: sha("beta") }] },
  ]);
  await assert.rejects(s.run(), /checksum.*a\.txt/s);
  assert.equal(existsSync(s.at("a.txt")), false);
  assert.deepEqual(s.hits, ["/a.txt"]);
});

test("a cached file with a wrong checksum stops and names the file", async (t) => {
  const files = { "/a.txt": "alpha" };
  const s = await setup(t, files, one(files));
  await s.run();
  writeFileSync(s.at("a.txt"), "changed");
  await assert.rejects(s.run(), /checksum.*a\.txt/s);
  assert.equal(s.hits.length, 1);
});

test("a file without a checksum stops", async (t) => {
  const s = await setup(t, { "/a.txt": "alpha" }, (base) => [{ name: "a", files: [{ url: `${base}/a.txt` }] }]);
  await assert.rejects(s.run(), /--record a/);
  assert.equal(existsSync(s.at("a.txt")), false);
});

test("an HTTP error stops", async (t) => {
  const s = await setup(t, {}, (base) => [{ name: "a", files: [{ url: `${base}/gone`, sha256: sha("") }] }]);
  await assert.rejects(s.run(), /404.*gone/s);
});

test("--record writes the checksums of one source and reports a change", async (t) => {
  const s = await setup(t, { "/a.txt": "alpha", "/b.txt": "beta" }, (base) => [
    { name: "a", files: [{ url: `${base}/a.txt`, sha256: sha("old") }] },
    { name: "b", files: [{ url: `${base}/b.txt` }] },
  ]);
  const lines = [];
  await s.run({ record: "a", log: (l) => lines.push(l) });
  const [a, b] = JSON.parse(readFileSync(s.sourcesFile, "utf8"));
  assert.equal(a.files[0].sha256, sha("alpha"));
  assert.equal(b.files[0].sha256, undefined);
  assert.deepEqual(s.hits, ["/a.txt"]);
  assert.match(lines.join("\n"), new RegExp(`CHANGED.*${sha("old")}.*${sha("alpha")}`));
  await assert.rejects(s.run({ record: "nope" }), /nope/);
});

// The archives below need python3, and "npm test" must also pass without it.
const skip = spawnSync("python3", ["--version"]).error ? "no python3" : false;

// Archive with the given members: [name, content] or [name, linkTarget, "sym"|"hard"].
function archive(dir, kind, members) {
  const out = join(dir, `made.${kind}`);
  execFileSync("python3", ["-I", "-c", `
import io, json, stat, sys, tarfile, zipfile
out, members = sys.argv[1], json.loads(sys.argv[2])
if out.endswith(".zip"):
    with zipfile.ZipFile(out, "w") as z:
        for name, data, *link in members:
            info = zipfile.ZipInfo(name)
            info.external_attr = ((stat.S_IFLNK if link else stat.S_IFREG) | 0o644) << 16
            z.writestr(info, data)
else:
    with tarfile.open(out, "w:gz") as t:
        for name, data, *link in members:
            info = tarfile.TarInfo(name)
            if link:
                info.type = tarfile.SYMTYPE if link[0] == "sym" else tarfile.LNKTYPE
                info.linkname = data
                t.addfile(info)
            else:
                info.size = len(data.encode())
                t.addfile(info, io.BytesIO(data.encode()))
`, out, JSON.stringify(members)]);
  return readFileSync(out);
}

async function unpack(t, kind, members) {
  const made = mkdtempSync(join(tmpdir(), "prose-arc-"));
  t.after(() => rmSync(made, { recursive: true, force: true }));
  const body = archive(made, kind, members);
  const name = `/p.${kind}`;
  return { made, ...(await setup(t, { [name]: body }, one({ [name]: body }))) };
}

for (const kind of ["tar.gz", "tgz", "zip"]) {
  test(`a .${kind} archive is unpacked into its own folder, also after a full cache`, { skip }, async (t) => {
    const s = await unpack(t, kind, [["pkg/list.txt", "word"]]);
    await s.run();
    assert.equal(readFileSync(s.at(`p.${kind}.d/pkg/list.txt`), "utf8"), "word");
    rmSync(s.at(`p.${kind}.d`), { recursive: true });
    await s.run();
    assert.equal(readFileSync(s.at(`p.${kind}.d/pkg/list.txt`), "utf8"), "word");
    assert.equal(s.hits.length, 1);
  });
}

const hostile = {
  "a parent path": [["../escaped.txt", "x"]],
  "a parent path inside": [["pkg/../../escaped.txt", "x"]],
  "an absolute path": [["/tmp/prose-escaped.txt", "x"]],
};
const links = {
  "a symbolic link": [["pkg/l", "/etc/hostname", "sym"]],
  "a hard link": [["pkg/a", "x"], ["pkg/l", "pkg/a", "hard"]],
};
for (const [kind, cases] of [["tar.gz", { ...hostile, ...links }], ["zip", { ...hostile, "a symbolic link": links["a symbolic link"] }]]) {
  for (const [what, members] of Object.entries(cases)) {
    test(`a .${kind} archive with ${what} is refused and nothing is unpacked`, { skip }, async (t) => {
      const s = await unpack(t, kind, [["ok.txt", "x"], ...members]);
      await assert.rejects(s.run(), what.includes("link") ? /link.*p\./s : /unsafe path.*p\./s);
      assert.equal(existsSync(s.at(`p.${kind}.d`)), false);
      assert.deepEqual(readdirSync(s.at(".")), [`p.${kind}`]);
    });
  }
}

test("a file that is not in UTF-8 is read as Latin-1", () => {
  const cache = mkdtempSync(join(tmpdir(), "prose-fetch-"));
  for (const encoding of ["utf8", "latin1"]) {
    mkdirSync(join(cache, encoding));
    writeFileSync(join(cache, encoding, "de"), "größer, daß", encoding);
    assert.equal(readCached(`https://${encoding}/de`, "de", cache), "größer, daß", encoding);
  }
  rmSync(cache, { recursive: true });
});

test("sources.json: each entry has a version, checksums, a count and notices, in stage order", () => {
  const sources = JSON.parse(readFileSync(new URL("../rules/sources.json", import.meta.url), "utf8"));
  const stages = ["1", "5b", "5c", "5d", "5e", "6"];
  assert.equal(new Set(sources.map((s) => s.name)).size, sources.length);
  let last = 0;
  for (const s of sources) {
    const stage = stages.indexOf(s.stage);
    assert.ok(stage >= last, `${s.name}: stage order`);
    last = stage;
    assert.ok(s.version && s.notices.length, s.name);
    for (const n of s.notices) assert.ok(n.licence && n.file && n.copyright, s.name);
    for (const f of s.files) assert.match(f.sha256, /^[0-9a-f]{64}$/, f.url);
    // An entry without a reader serves for its notice alone.
    if (s.reader) assert.ok(s.count > 0 && s.files.length && s.language, s.name);
  }
});
