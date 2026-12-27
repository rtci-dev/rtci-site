// Check every internal link of the exported site: the page exists in out/, and its `#anchor`
// (if any) is an id on that page. Run after `deno task export`; exits 1 on a broken link.

const OUT = new URL("../out", import.meta.url).pathname;

async function* walk(dir: string): AsyncGenerator<string> {
  for await (const e of Deno.readDir(dir)) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory) yield* walk(p);
    else if (e.name.endsWith(".html")) yield p;
  }
}

const pathOf = (f: string) => {
  const r = f.slice(OUT.length).replace(/\/index\.html$/, "").replace(/\.html$/, "");
  return r === "" ? "/" : r;
};

const ids = new Map<string, Set<string>>();
const links: Array<{ from: string; href: string }> = [];
for await (const f of walk(OUT)) {
  const html = await Deno.readTextFile(f);
  const page = pathOf(f);
  ids.set(page, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  for (const m of html.matchAll(/\shref="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, "&");
    if (href.startsWith("/") && !href.startsWith("//")) links.push({ from: page, href });
    else if (href.startsWith("#")) links.push({ from: page, href: page + href });
  }
}

const assets = new Set([
  "/styles.css",
  "/docs-ux.js",
  "/playground.js",
  "/favicon.svg",
  "/logo.png",
  "/logo-512.png",
  "/search-index.json",
  "/sitemap.xml",
  "/blog/feed.xml",
]);
const broken: string[] = [];
for (const { from, href } of links) {
  const [raw, anchor] = href.split("#");
  const path = decodeURIComponent(raw.split("?")[0]).replace(/\/$/, "") || "/";
  if (assets.has(path) || path.startsWith("/_denext/")) continue;
  if (path.endsWith(".md")) {
    try {
      const stat = Deno.statSync(OUT + path);
      if (stat.isFile) continue;
    } catch {
      // Fall through to broken report.
    }
  }
  const target = ids.get(path);
  if (!target) broken.push(`${from} -> ${href} (no page)`);
  else if (anchor && !target.has(decodeURIComponent(anchor))) {
    broken.push(`${from} -> ${href} (no #${anchor})`);
  }
}
const unique = [...new Set(broken)];
for (const b of unique) console.error(b);
console.log(`check-links: ${links.length} internal links, ${unique.length} broken`);
if (unique.length) Deno.exit(1);
