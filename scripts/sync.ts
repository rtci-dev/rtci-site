// Generate the site's data from the RELEASED sources: rtci, rtci-host and rtci-ffi, each read at
// its release tag with `git show` (no checkout, so a clone's branch or local edits never leak in).
//
//   deno task sync         # write vendor/ and data/
//   deno task sync:check   # fail if vendor/ or data/ differ from what the tags say (CI)
//
// Each repository is a git clone that has the tag: `--rtci=<dir>`, `--rtci-host=<dir>`,
// `--rtci-ffi=<dir>` (default `.sources/<name>`, which CI fills with `git clone`).
//
// What it writes:
//   vendor/<repo>/<path>        verbatim copies of the documents the pages render (README,
//                               CHANGELOG, docs/behaviour-profiles.md, ...)
//   data/releases.json          versions, tags, commits, MSRV, licence
//   data/crates.json            every published crate: description, features, docs.rs features
//   data/api.json               each crate's public modules and items (scripts/lib/rust.ts)
//   data/ffi.json               rtci-ffi's exported calls: Rust docs + generated TypeScript types
//   data/profiles.json          docs/behaviour-profiles.md as sections and tables
//   data/conformance.json       docs/conformance/audit/COUNTS.md tables + the spec file count
//
// The site's overrides (`overrides/<repo>/<tag>/`, lib/overrides.ts) are checked against the
// tags here: an override whose section or passage is gone from the tag's document fails the
// run (with --check too); one the tag's document already says is reported. The data derived
// from a document (profiles, the README's Status section) is derived from the revised text.

import { parse as parseToml } from "@std/toml";
import { TaggedSource } from "./lib/git.ts";
import { type ApiCrate, readCrateApi, scanStatements, summary } from "./lib/rust.ts";
import { type MdSection, sections } from "./lib/md.ts";

import { RELEASES } from "./releases.ts";
import { applyOverrides, checkOverride, loadOverrides, type Override } from "../lib/overrides.ts";

type RepoKey = keyof typeof RELEASES;

/** The number of crates the rtci workspace publishes (README "Crates"); checked. */
const RTCI_PUBLISHED = 31;

const ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const args = Object.fromEntries(
  Deno.args.filter((a) => a.startsWith("--") && a.includes("=")).map((a) => {
    const [k, v] = a.slice(2).split("=");
    return [k, v];
  }),
);
const CHECK = Deno.args.includes("--check");

const sources = Object.fromEntries(
  (Object.keys(RELEASES) as RepoKey[]).map((key) => [
    key,
    new TaggedSource(args[key] ?? `${ROOT}/.sources/${key}`, RELEASES[key].tag),
  ]),
) as Record<RepoKey, TaggedSource>;

// ---------------------------------------------------------------------------------------------
// Overrides: site-authored revisions of released documents (lib/overrides.ts).

const overrides = Object.fromEntries(
  (Object.keys(RELEASES) as RepoKey[]).map((k) => [k, loadOverrides(k, RELEASES[k].tag)]),
) as Record<RepoKey, Override[]>;
const atTag = (key: RepoKey, path: string) =>
  `${RELEASES[key].repo}/blob/${RELEASES[key].tag}/${path}`;
const versionOf = (key: RepoKey) => RELEASES[key].tag.replace(/^v/, "");
/** A document at the tag with the site's overrides applied (for data derived from it). */
async function readRevised(key: RepoKey, path: string): Promise<string> {
  return applyOverrides(
    overrides[key],
    path,
    await sources[key].read(path),
    versionOf(key),
    atTag(key, path),
  );
}

/** Everything this run produces: path relative to the repository → content. */
const outputs = new Map<string, string>();
const json = (path: string, value: unknown) =>
  outputs.set(path, JSON.stringify(value, null, 2) + "\n");

// ---------------------------------------------------------------------------------------------
// Vendored documents.

const VENDOR: Record<RepoKey, string[]> = {
  rtci: [
    "README.md",
    "CHANGELOG.md",
    "docs/behaviour-profiles.md",
    "docs/cnsa-2.0.md",
    "docs/federal-compliance.md",
    "docs/conformance.md",
    "docs/conformance-status.md",
    "docs/congestion-control.md",
    "docs/interop.md",
    "docs/media.md",
    "docs/migration-0.9.md",
    "docs/migration-0.9-to-1.0.md",
    "docs/observability.md",
    "docs/performance.md",
    "docs/sfu.md",
    "docs/stability.md",
    "docs/turn-server.md",
    "docs/conformance/audit/COUNTS.md",
    "docs/conformance/audit/OPEN-MUST.md",
    "docs/conformance/audit/RULES.md",
    "examples/stream-driver-loopback/stream-driver-loopback.rs",
  ],
  "rtci-host": ["crates/rtci-host/README.md", "CHANGELOG.md"],
  "rtci-ffi": ["README.md", "CHANGELOG.md"],
};

// ---------------------------------------------------------------------------------------------
// Manifests.

type Toml = Record<string, unknown>;
const tomlAt = async (src: TaggedSource, path: string) => parseToml(await src.read(path)) as Toml;
const obj = (v: unknown) => (v ?? {}) as Toml;

interface CrateInfo {
  name: string;
  repo: RepoKey;
  dir: string;
  version: string;
  description: string;
  rustVersion?: string;
  edition: string;
  license: string;
  defaultFeatures: string[];
  features: Array<{ name: string; enables: string[]; comment?: string }>;
  docsRs: { allFeatures?: boolean; features?: string[] };
  procMacro: boolean;
  libRs: string;
  readme?: string;
}

async function crateInfo(
  src: TaggedSource,
  repo: RepoKey,
  manifestPath: string,
  ws: Toml,
): Promise<CrateInfo & { publish: boolean }> {
  const raw = await src.read(manifestPath);
  const m = parseToml(raw) as Toml;
  const featureDocs = featureComments(raw);
  const pkg = obj(m.package);
  const wsPkg = obj(obj(ws.workspace).package);
  const inherit = (key: string) => {
    const v = pkg[key];
    if (v && typeof v === "object" && (v as Toml).workspace === true) return wsPkg[key] as string;
    return v as string | undefined;
  };
  const dir = manifestPath.includes("/")
    ? manifestPath.slice(0, manifestPath.lastIndexOf("/"))
    : "";
  const features = obj(m.features) as Record<string, string[]>;
  const docsRs = obj(obj(obj(pkg.metadata)["docs"]).rs);
  const lib = obj(m.lib);
  const libRs = (lib.path as string | undefined) ?? "src/lib.rs";
  const readmeKey = pkg.readme === undefined ? "README.md" : pkg.readme;
  const readmePath = typeof readmeKey === "string"
    ? (dir ? `${dir}/${readmeKey}` : readmeKey)
    : undefined;
  return {
    name: pkg.name as string,
    repo,
    dir,
    version: inherit("version")!,
    description: (pkg.description as string ?? "").replace(/\s+/g, " ").trim(),
    rustVersion: inherit("rust-version"),
    edition: inherit("edition")!,
    license: inherit("license")!,
    defaultFeatures: features.default ?? [],
    features: Object.entries(features).filter(([k]) => k !== "default").map(([name, enables]) => ({
      name,
      enables,
      ...(featureDocs[name] ? { comment: featureDocs[name] } : {}),
    })),
    docsRs: {
      ...(docsRs["all-features"] ? { allFeatures: true } : {}),
      ...(Array.isArray(docsRs.features) ? { features: docsRs.features as string[] } : {}),
    },
    procMacro: lib["proc-macro"] === true,
    libRs: dir ? `${dir}/${libRs}` : libRs,
    readme: readmePath && (await src.has(readmePath)) ? readmePath : undefined,
    publish: pkg.publish !== false,
  };
}

/** The `#` comment lines right above each key of a manifest's `[features]` table. */
function featureComments(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  let inFeatures = false;
  let pending: string[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (/^\[.*\]$/.test(t)) {
      inFeatures = t === "[features]";
      pending = [];
      continue;
    }
    if (!inFeatures) continue;
    if (t.startsWith("#")) {
      pending.push(t.replace(/^#\s?/, ""));
      continue;
    }
    const key = /^([A-Za-z0-9_-]+)\s*=/.exec(t)?.[1];
    if (key && pending.length) out[key] = pending.join(" ");
    if (t === "" || key) pending = [];
  }
  return out;
}

const commits = {} as Record<RepoKey, string>;
for (const key of Object.keys(RELEASES) as RepoKey[]) commits[key] = await sources[key].commit();

// rtci: the root package, the workspace members, and the reference driver (a path dependency).
const rtciWs = await tomlAt(sources.rtci, "Cargo.toml");
const members = (obj(rtciWs.workspace).members as string[]) ?? [];
const rtciManifests = [
  "Cargo.toml",
  ...members.map((m) => `${m}/Cargo.toml`),
  "examples/stream-driver/Cargo.toml",
];
const rtciCrates: Array<CrateInfo & { publish: boolean }> = [];
const rtciUnpublished: string[] = [];
for (const path of [...new Set(rtciManifests)]) {
  const info = await crateInfo(sources.rtci, "rtci", path, rtciWs);
  if (info.publish) rtciCrates.push(info);
  else rtciUnpublished.push(info.name);
}
if (rtciCrates.length !== RTCI_PUBLISHED) {
  throw new Error(
    `expected ${RTCI_PUBLISHED} published rtci crates, found ${rtciCrates.length}: ${
      rtciCrates.map((c) => c.name).join(", ")
    }`,
  );
}
const hostWs = await tomlAt(sources["rtci-host"], "Cargo.toml");
const host = await crateInfo(
  sources["rtci-host"],
  "rtci-host",
  "crates/rtci-host/Cargo.toml",
  hostWs,
);
const ffiManifest = await tomlAt(sources["rtci-ffi"], "Cargo.toml");
const ffi = await crateInfo(sources["rtci-ffi"], "rtci-ffi", "Cargo.toml", ffiManifest);

// The crates' README files are vendored with the rest.
for (const c of [...rtciCrates, host, ffi]) {
  if (c.readme && !VENDOR[c.repo].includes(c.readme)) VENDOR[c.repo].push(c.readme);
}

// Dependency lines that show how the siblings pin the engine (for the install page).
const depOf = (m: Toml, name: string) => {
  const d = obj(m.dependencies)[name] ?? obj(obj(m.workspace).dependencies)[name];
  return d;
};

json("data/crates.json", {
  rtci: rtciCrates.map(({ publish: _p, ...c }) => c),
  rtciUnpublished,
  host: (({ publish: _p, ...c }) => c)(host as CrateInfo & { publish: boolean }),
  ffi: (({ publish: _p, ...c }) => c)(ffi as CrateInfo & { publish: boolean }),
  pins: {
    "rtci-host": { rtci: depOf(hostWs, "rtci") },
    "rtci-ffi": { rtci: depOf(ffiManifest, "rtci"), "rtci-host": depOf(ffiManifest, "rtci-host") },
  },
});

const rootPkg = rtciCrates.find((c) => c.name === "rtci")!;
json("data/releases.json", {
  rtci: {
    version: rootPkg.version,
    tag: RELEASES.rtci.tag,
    commit: commits.rtci,
    repo: RELEASES.rtci.repo,
    rustVersion: rootPkg.rustVersion,
    edition: rootPkg.edition,
    license: rootPkg.license,
  },
  "rtci-host": {
    version: host.version,
    tag: RELEASES["rtci-host"].tag,
    commit: commits["rtci-host"],
    repo: RELEASES["rtci-host"].repo,
    rustVersion: host.rustVersion ?? null,
    edition: host.edition,
    license: host.license,
  },
  "rtci-ffi": {
    version: ffi.version,
    tag: RELEASES["rtci-ffi"].tag,
    commit: commits["rtci-ffi"],
    repo: RELEASES["rtci-ffi"].repo,
    rustVersion: ffi.rustVersion ?? null,
    edition: ffi.edition,
    license: ffi.license,
    assets: await ffiAssets(),
  },
});

for (const [key, rel] of Object.entries({ rtci: rootPkg, "rtci-host": host, "rtci-ffi": ffi })) {
  const tagVersion = RELEASES[key as RepoKey].tag.replace(/^v/, "");
  if (rel.version !== tagVersion) {
    throw new Error(`${key}: manifest ${rel.version} at tag ${tagVersion}`);
  }
}

/** The rtci-ffi release's assets and their SHA-256, from the release's own SHA256SUMS. */
async function ffiAssets() {
  const url = `${RELEASES["rtci-ffi"].repo}/releases/download/${
    RELEASES["rtci-ffi"].tag
  }/SHA256SUMS`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = await res.text();
  const files = text.split("\n").map((l) => /^([0-9a-f]{64})\s+\*?(\S+)$/.exec(l.trim())).filter(
    (m): m is RegExpExecArray => !!m,
  ).map((m) => ({ file: m[2], sha256: m[1] }));
  if (!files.length) throw new Error(`${url}: no checksums`);
  return { sha256sums: url, files };
}

// ---------------------------------------------------------------------------------------------
// Public API (scripts/lib/rust.ts).

const api: ApiCrate[] = [];
for (const c of rtciCrates) {
  api.push(await readCrateApi(sources.rtci, { crate: c.name, version: c.version, libRs: c.libRs }));
}
api.push(
  await readCrateApi(sources["rtci-host"], {
    crate: host.name,
    version: host.version,
    libRs: host.libRs,
  }),
);
json("data/api.json", api);

// ---------------------------------------------------------------------------------------------
// rtci-ffi: the `#[dodo_bindgen]` items of src/lib.rs, with the generated TypeScript signature.

interface FfiCall {
  rust: string;
  ts: string;
  kind: "constructor" | "static" | "method" | "function";
  async: boolean;
  params: Array<{ name: string; rust: string; ts?: string }>;
  returns: string;
  doc: string[];
}

async function readFfi(): Promise<FfiCall[]> {
  const src = sources["rtci-ffi"];
  const lib = await src.read("src/lib.rs");
  const bindings = await src.read("bindings/rtci_ffi.ts");
  const camel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  const tsSig = new Map<string, { params: string[]; returns: string }>();
  for (
    const m of bindings.matchAll(
      /^\s{2}(?:static\s+|async\s+)?(\w+)\(([\s\S]*?)\)(?::\s*([^{]+?))?\s*\{/gm,
    )
  ) {
    const params = m[2].split(",").map((p) => p.trim()).filter(Boolean).map((p) =>
      p.replace(/^\w+:\s*/, "")
    );
    tsSig.set(m[1], { params, returns: (m[3] ?? "void").trim() });
  }
  const fnTs = /export function (\w+)\(([\s\S]*?)\)(?::\s*([^{]+?))?\s*\{/.exec(bindings);
  if (fnTs) {
    tsSig.set(`fn:${fnTs[1]}`, {
      params: fnTs[2].split(",").map((p) => p.trim()).filter(Boolean).map((p) =>
        p.replace(/^\w+:\s*/, "")
      ),
      returns: (fnTs[3] ?? "void").trim(),
    });
  }
  const calls: FfiCall[] = [];
  const parseFn = (header: string, docs: string[], attrs: string[], inImpl: boolean) => {
    const m = /^(?:pub\s+)?fn\s+(\w+)\s*\(([\s\S]*?)\)\s*(?:->\s*([^{]+?))?\s*$/.exec(
      header.trim(),
    );
    if (!m) return;
    const [, name, rawParams, ret] = m;
    const params = rawParams.split(/,(?![^<]*>)/).map((p) => p.trim()).filter(Boolean);
    const hasSelf = params[0]?.includes("self");
    const typed = params.filter((p) => !p.includes("self")).map((p) => {
      const [n, ...t] = p.split(":");
      return { name: n.trim(), rust: t.join(":").trim() };
    });
    const ts = name === "new" ? "constructor" : camel(name);
    const sig = inImpl ? tsSig.get(ts) : tsSig.get(`fn:${camel(name)}`);
    typed.forEach((p, i) => {
      if (sig?.params[i]) (p as { ts?: string }).ts = sig.params[i];
    });
    const isAsync = attrs.some((a) => /non_blocking/.test(a));
    calls.push({
      rust: name,
      ts: name === "new" ? "new Engine" : inImpl && !hasSelf ? `Engine.${ts}` : ts,
      kind: !inImpl ? "function" : name === "new" ? "constructor" : hasSelf ? "method" : "static",
      async: isAsync,
      params: typed,
      returns: name === "new" ? "Engine" : sig?.returns ?? (ret ?? "()").trim(),
      doc: docs,
    });
  };
  const top = scanStatements(lib);
  for (const st of top.statements) {
    if (!st.attrs.some((a) => /^#\[\s*dodo_bindgen/.test(a))) continue;
    if (/^(?:pub\s+)?fn\s/.test(st.text)) {
      parseFn(st.text.slice(0, st.text.indexOf("{")), st.docs, st.attrs, false);
    } else if (/^impl\s+Engine\b/.test(st.text)) {
      const body = st.text.slice(st.text.indexOf("{") + 1, st.text.lastIndexOf("}"));
      for (const inner of scanStatements(body).statements) {
        if (!/^(?:pub\s+)?fn\s/.test(inner.text)) continue;
        parseFn(inner.text.slice(0, inner.text.indexOf("{")), inner.docs, inner.attrs, true);
      }
    }
  }
  return calls;
}
const ffiCalls = await readFfi();
const missingTs = ffiCalls.filter((c) =>
  c.kind !== "constructor" && c.params.some((p) => !("ts" in p))
);
if (missingTs.length) {
  throw new Error(
    `rtci-ffi: no TypeScript signature for ${missingTs.map((c) => c.rust).join(", ")}`,
  );
}
json("data/ffi.json", {
  crateDoc: summary(scanStatements(await sources["rtci-ffi"].read("src/lib.rs")).inner),
  calls: ffiCalls,
});

// ---------------------------------------------------------------------------------------------
// Behaviour profiles: docs/behaviour-profiles.md (itself generated from the code's table and
// checked by rtci's CI), as sections and tables, with its own counts cross-checked.

const profilesMd = await readRevised("rtci", "docs/behaviour-profiles.md");
const profileSections = sections(profilesMd, 2);
const governed = profileSections.find((s) => /^1\. Defaults that differ/.test(s.heading));
const governedTable = governed?.blocks.find((b) => b.kind === "table");
if (!governed || !governedTable || governedTable.kind !== "table") {
  throw new Error("behaviour-profiles.md: no section 1 table");
}
const cols = governedTable.table.columns.map((c) => c.replace(/`/g, ""));
const col = (name: string) => {
  const i = cols.indexOf(name);
  if (i === -1) throw new Error(`behaviour-profiles.md: no column ${name} in ${cols.join(", ")}`);
  return i;
};
const [iRfc, iChrome, iStrict, iPerf] = ["Rfc", "Chrome", "StrictRfc", "Performance"].map(col);
const rows = governedTable.table.rows;
const differs = (i: number) => rows.filter((r) => r[i] !== r[iRfc]).length;
const stated =
  /(\d+) governed behaviours: the `Chrome` value differs from `Rfc` in (\d+), the\s+`StrictRfc` value in (\d+), the `Performance` value in (\d+)/
    .exec(
      governed.blocks.filter((b) => b.kind === "text").map((b) => (b as { md: string }).md).join(
        "\n",
      ),
    );
if (!stated) throw new Error("behaviour-profiles.md: section 1 has no count sentence");
const counted = [rows.length, differs(iChrome), differs(iStrict), differs(iPerf)];
if (counted.join() !== stated.slice(1, 5).join()) {
  throw new Error(
    `behaviour-profiles.md says ${stated.slice(1, 5).join("/")}, its table counts ${
      counted.join("/")
    }`,
  );
}
json("data/profiles.json", {
  source: "docs/behaviour-profiles.md",
  counts: {
    governed: rows.length,
    chrome: counted[1],
    strictRfc: counted[2],
    performance: counted[3],
  },
  sections: profileSections.map((s: MdSection) => ({
    heading: s.heading,
    blocks: s.blocks,
  })),
});

// ---------------------------------------------------------------------------------------------
// Conformance: the audit's own counts, and the status page verbatim.

const countsMd = await sources.rtci.read("docs/conformance/audit/COUNTS.md");
const countSections = sections(countsMd, 2);
const tableOf = (heading: string) => {
  const s = countSections.find((x) => x.heading === heading);
  const t = s?.blocks.find((b) => b.kind === "table");
  if (!t || t.kind !== "table") throw new Error(`COUNTS.md: no table under ${heading}`);
  return t.table;
};
const auditFiles = [...await sources.rtci.files()].filter((p) =>
  /^docs\/conformance\/audit\/[^/]+\.md$/.test(p)
);
const NOT_SPECS = /\/(COUNTS|OPEN-MUST|RULES)\.md$|-summary\.md$/;
const specFiles = auditFiles.filter((p) => !NOT_SPECS.test(p)).map((p) => p.split("/").pop()!);
// The status page (docs/conformance-status.md since 0.6.11, the README's "Status" section
// before), without its title.
const STATUS_SOURCE = "docs/conformance-status.md";
const status = (await readRevised("rtci", STATUS_SOURCE)).replace(/^\s*#[ \t]+.+\n+/, "").trim();
if (!status) throw new Error(`${STATUS_SOURCE}: empty`);
const statedSpecs = /against (\d+) specifications/.exec(status)?.[1];
if (!statedSpecs) throw new Error(`${STATUS_SOURCE}: no count of specifications`);
if (Number(statedSpecs) !== specFiles.length) {
  throw new Error(
    `${STATUS_SOURCE} says ${statedSpecs} specifications, the audit has ${specFiles.length} files`,
  );
}
json("data/conformance.json", {
  source: "docs/conformance/audit/COUNTS.md",
  total: tableOf("Total"),
  rfcBehaviour: tableOf("RFC behaviour tested"),
  perFile: tableOf("Per file"),
  specFiles,
  statusSource: STATUS_SOURCE,
  status,
});

// ---------------------------------------------------------------------------------------------
// Write (or check).

for (const key of Object.keys(VENDOR) as RepoKey[]) {
  for (const path of VENDOR[key]) {
    outputs.set(`vendor/${key}/${path}`, await sources[key].read(path));
  }
}
// Every override names a vendored file, and its section or passage must still be in the tag's
// document; one the document already says is reported for deletion.
const overrideErrors: string[] = [];
let overridesApplied = 0;
for (const key of Object.keys(RELEASES) as RepoKey[]) {
  for (const o of overrides[key]) {
    if (!VENDOR[key].includes(o.file)) {
      overrideErrors.push(`${o.source}: ${o.file} is not a vendored file of ${key}`);
      continue;
    }
    const r = checkOverride(o, await sources[key].read(o.file));
    if (r.error) overrideErrors.push(r.error);
    else if (r.identical) console.warn(`override no longer needed: ${r.identical}`);
    else overridesApplied++;
  }
  // Overrides kept for a tag the site no longer documents.
  try {
    for (const e of Deno.readDirSync(`${ROOT}/overrides/${key}`)) {
      if (e.isDirectory && e.name !== RELEASES[key].tag) {
        console.warn(`override directory for an old tag: overrides/${key}/${e.name}; delete it`);
      }
    }
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
  }
}
if (overrideErrors.length) {
  for (const e of overrideErrors) console.error(`override: ${e}`);
  Deno.exit(1);
}

json("vendor/SOURCES.json", {
  note:
    "Verbatim copies of files at the release tags below, written by scripts/sync.ts. Do not edit. Pages apply the site's revisions in overrides/ on top (lib/overrides.ts).",
  repos: Object.fromEntries(
    (Object.keys(RELEASES) as RepoKey[]).map((
      k,
    ) => [k, { ...RELEASES[k], commit: commits[k], files: VENDOR[k] }]),
  ),
});

let stale = 0;
for (const [path, content] of [...outputs].sort(([a], [b]) => a.localeCompare(b))) {
  const abs = `${ROOT}/${path}`;
  let current: string | undefined;
  try {
    current = await Deno.readTextFile(abs);
  } catch {
    current = undefined;
  }
  if (current === content) continue;
  stale++;
  if (CHECK) console.error(`stale: ${path}`);
  else {
    await Deno.mkdir(abs.slice(0, abs.lastIndexOf("/")), { recursive: true });
    await Deno.writeTextFile(abs, content);
    console.log(`wrote ${path}`);
  }
}
// Files under vendor/ and data/ that this run did not produce are stale too.
for (const dir of ["vendor", "data"]) {
  for await (const f of walk(`${ROOT}/${dir}`)) {
    const rel = f.slice(ROOT.length + 1);
    if (outputs.has(rel)) continue;
    stale++;
    if (CHECK) console.error(`not generated: ${rel}`);
    else {
      await Deno.remove(f);
      console.log(`removed ${rel}`);
    }
  }
}
async function* walk(dir: string): AsyncGenerator<string> {
  try {
    for await (const e of Deno.readDir(dir)) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory) yield* walk(p);
      else yield p;
    }
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
  }
}
const apiItems = api.reduce((n, c) => n + c.modules.reduce((m, mod) => m + mod.items.length, 0), 0);
console.log(
  `${
    CHECK ? "check" : "sync"
  }: ${outputs.size} files, ${api.length} crates, ${apiItems} API entries, ${ffiCalls.length} FFI calls, ${rows.length} governed behaviours, ${overridesApplied} overrides; ${stale} ${
    CHECK ? "stale" : "changed"
  }`,
);
if (CHECK && stale) Deno.exit(1);
