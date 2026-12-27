// A guide written in Markdown (`app/docs/<slug>/content.md` with title / lead / slug
// frontmatter), rendered at export time inside the docs shell: no client JavaScript.
//
// Code is never retyped into a guide. A line
//
//     @code rtci README.md "Event Loop Example"        (the first fenced block under that heading)
//     @code rtci README.md "Common Use Cases" 2        (the third one)
//     @file rtci examples/stream-driver-loopback/stream-driver-loopback.rs
//
// is replaced by that block (or file) copied from vendor/<repo>/<path>, the verbatim copy of the
// release tag, with a caption linking the file at the tag. `{{rtci.version}}` and
// `{{rtci.tag}}` are filled from data/releases.json.

import type { VNodeChildren } from "denext";
import { DocsShell, Html } from "./ui.tsx";
import { parseFrontmatter, readVendored, renderMarkdown } from "../lib/markdown.ts";
import { tocFromHtml } from "../lib/toc.ts";
import { blobAt, FFI, HOST, RELEASE, type RepoKey, RTCI } from "../lib/site.ts";

function fill(md: string): string {
  return md.replaceAll("{{rtci.version}}", RTCI.version).replaceAll("{{rtci.tag}}", RTCI.tag)
    .replaceAll("{{rtci.msrv}}", RTCI.rustVersion).replaceAll("{{host.version}}", HOST.version)
    .replaceAll("{{host.tag}}", HOST.tag).replaceAll("{{ffi.version}}", FFI.version)
    .replaceAll("{{ffi.tag}}", FFI.tag);
}

/** The `n`th fenced code block under the heading `heading` of a Markdown document. */
export function extractBlock(
  md: string,
  heading: string,
  n = 0,
): { lang: string; code: string } {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let level = 0;
  let inSection = false;
  let fence: string | null = null;
  let lang = "";
  let buf: string[] = [];
  let seen = 0;
  for (const line of lines) {
    if (fence === null) {
      const h = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
      if (h) {
        if (inSection && h[1].length <= level) break;
        if (h[2] === heading) {
          inSection = true;
          level = h[1].length;
        }
        continue;
      }
      const open = /^(\s*)(`{3,})\s*([\w+-]*)/.exec(line);
      if (open && inSection) {
        fence = open[2];
        lang = open[3];
        buf = [];
      }
      continue;
    }
    if (line.trim().startsWith(fence) && line.trim().replace(/`/g, "") === "") {
      if (seen === n) return { lang: lang || "text", code: buf.join("\n") };
      seen++;
      fence = null;
      continue;
    }
    buf.push(line);
  }
  throw new Error(`no code block ${n} under "${heading}"`);
}

const LANG_OF: Record<string, string> = { rs: "rust", ts: "ts", toml: "toml", md: "markdown" };

async function expand(md: string, slug: string): Promise<string> {
  const out: string[] = [];
  for (const line of md.split("\n")) {
    const code = /^@code\s+(\S+)\s+(\S+)\s+"([^"]+)"(?:\s+(\d+))?\s*$/.exec(line);
    const file = /^@file\s+(\S+)\s+(\S+)\s*$/.exec(line);
    if (code) {
      const [, repo, path, heading, idx] = code;
      const src = await readVendored(repo as RepoKey, path);
      let block;
      try {
        block = extractBlock(src, heading, idx ? Number(idx) : 0);
      } catch (e) {
        throw new Error(`${slug}: ${path}: ${(e as Error).message}`);
      }
      const fenceLen = Math.max(
        3,
        ...[...block.code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1),
      );
      const f = "`".repeat(fenceLen);
      out.push(f + block.lang, block.code, f, "");
      out.push(
        `*From [${path}, “${heading}”](${blobAt(repo as RepoKey, path)}) at ${
          RELEASE[repo as RepoKey].tag
        }.*`,
      );
      continue;
    }
    if (file) {
      const [, repo, path] = file;
      const src = (await readVendored(repo as RepoKey, path)).replace(/\n+$/, "");
      const ext = path.slice(path.lastIndexOf(".") + 1);
      out.push("```" + (LANG_OF[ext] ?? ext), src, "```", "");
      out.push(
        `*The whole of [${path}](${blobAt(repo as RepoKey, path)}) at ${
          RELEASE[repo as RepoKey].tag
        }.*`,
      );
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

export async function MarkdownDoc({ url, before }: { url: URL; before?: VNodeChildren }) {
  const { frontmatter, body } = parseFrontmatter(await Deno.readTextFile(url));
  const html = renderMarkdown(await expand(fill(body), frontmatter.slug ?? String(url)));
  return (
    <DocsShell
      active={frontmatter.slug ?? ""}
      title={frontmatter.title ?? ""}
      lead={frontmatter.lead ? fill(frontmatter.lead) : undefined}
      toc={tocFromHtml(html)}
    >
      {before}
      <Html html={html} />
    </DocsShell>
  );
}
