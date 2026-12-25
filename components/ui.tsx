// Shared, server-only UI for the site. Nothing here is a "use client" island, so every page that
// uses it ships no client JavaScript. The shell (sidebar, article, "On this page" rail) follows
// the denext docs site's layout.

import type { VNodeChildren } from "denext";
import { tocFromVNodes, type TocItem } from "../lib/toc.ts";

/** The docs navigation, grouped into sections. */
export const NAV: { group: string; items: { slug: string; label: string }[] }[] = [
  {
    group: "Start",
    items: [
      { slug: "install", label: "Install & download" },
      { slug: "getting-started", label: "Getting started" },
      { slug: "crates", label: "The crate family" },
      { slug: "migrations", label: "Migrating from other stacks" },
      { slug: "migration-0-9-to-1-0", label: "Upgrading 0.9 → 1.0" },
      { slug: "migration-0-9", label: "Migrating 0.8 → 0.9" },
    ],
  },
  {
    group: "Guides",
    items: [
      { slug: "sans-io", label: "The sans-I/O model" },
      { slug: "peer-connection", label: "Peer connection lifecycle" },
      { slug: "data-channels", label: "Data channels" },
      { slug: "media", label: "Media" },
      { slug: "ice", label: "ICE, STUN, TURN, mDNS" },
      { slug: "crypto", label: "DTLS, SRTP, crypto providers" },
      { slug: "congestion-control", label: "Congestion control & pacing" },
      { slug: "fec", label: "FEC, RTX and RED" },
      { slug: "statistics", label: "Statistics" },
      { slug: "turn-ebpf", label: "Linux eBPF TURN offload" },
      { slug: "voice-ai-gateway", label: "Voice & AI agent gateway" },
      { slug: "recording", label: "Synchronized A/V recording" },
      { slug: "ingest", label: "RTSP, RTMP & SRT ingest" },
      { slug: "sfu-federation", label: "Multi-region SFU federation" },
      { slug: "formal-verification", label: "Lean 4 formal verification" },
      { slug: "rtci-host", label: "Using rtci-host" },
      { slug: "rtci-ffi", label: "rtci-ffi from JavaScript" },
    ],
  },
  {
    group: "Reference",
    items: [
      { slug: "profiles", label: "Behaviour profiles" },
      { slug: "api", label: "API reference" },
      { slug: "conformance", label: "Conformance" },
      { slug: "interop", label: "Interoperability" },
      { slug: "observability", label: "Observability" },
      { slug: "frame-api", label: "Frame-level media API" },
      { slug: "turn-server", label: "TURN server" },
      { slug: "sfu", label: "Building an SFU" },
      { slug: "goog-cc", label: "Congestion control vs GoogCC" },
      { slug: "cnsa-2-0", label: "CNSA 2.0 & FIPS 140-3" },
      { slug: "benchmarks", label: "Benchmarks (v1.0.0)" },
      { slug: "performance", label: "Performance ledger" },
      { slug: "stability", label: "Stability & 1.0 guarantees" },
      { slug: "changelog", label: "Changelog" },
    ],
  },
];

/** A code block (whitespace preserved, HTML escaped). `source` names the file it was copied from. */
export function Code(
  { children, lang, source, href }: {
    children: string;
    lang?: string;
    source?: string;
    href?: string;
  },
) {
  return (
    <figure class="codefig">
      <pre class="code" data-lang={lang}>
        <code>{children}</code>
      </pre>
      {source && (
        <figcaption class="code-source">
          From {href ? <a href={href} rel="noopener">{source}</a> : <code>{source}</code>}
        </figcaption>
      )}
    </figure>
  );
}

/** A callout box for notes and warnings. */
export function Callout(
  { kind = "note", children }: { kind?: "note" | "warn"; children: VNodeChildren },
) {
  return <aside class={`callout ${kind}`}>{children}</aside>;
}

/** Server-rendered HTML (Markdown output) in the article. */
export function Html({ html, class: cls = "md" }: { html: string; class?: string }) {
  return <div class={cls} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A link nested under the active sidebar item (a section's own pages). */
export interface NavChild {
  href: string;
  label: string;
  current?: boolean;
}

/**
 * The docs shell: sidebar, article and an optional "On this page" rail. `active` is the current
 * page's slug. The rail comes from the children's h2/h3 headings, or from `toc` (Markdown pages).
 */
export function DocsShell(
  { active, title, lead, children, toc, navChildren }: {
    active: string;
    title: string;
    lead?: string;
    children: VNodeChildren;
    toc?: TocItem[];
    navChildren?: NavChild[];
  },
) {
  const headings = toc ?? tocFromVNodes(children);
  const childIsCurrent = (navChildren ?? []).some((c) => c.current);
  const showToc = headings.length >= 2;
  return (
    <div class={showToc ? "docs has-toc" : "docs"}>
      <nav class="sidebar" aria-label="Docs">
        <input type="checkbox" id="docnav-toggle" class="nav-check" />
        <label for="docnav-toggle" class="nav-toggle">Menu</label>
        <div class="navgroups">
          {NAV.map((section) => (
            <div key={section.group} class="navgroup">
              <span class="navgroup-title">{section.group}</span>
              <ul>
                {section.items.map((item) => (
                  <li key={item.slug}>
                    <a
                      href={`/docs/${item.slug}`}
                      class={item.slug === active ? "active" : undefined}
                      aria-current={item.slug === active && !childIsCurrent ? "page" : undefined}
                    >
                      {item.label}
                    </a>
                    {item.slug === active && navChildren && navChildren.length
                      ? (
                        <ul class="navsub">
                          {navChildren.map((c) => (
                            <li key={c.href}>
                              <a
                                href={c.href}
                                class={c.current ? "active" : undefined}
                                aria-current={c.current ? "page" : undefined}
                              >
                                {c.label}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )
                      : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <article class="article">
        <header class="article-head">
          <h1>{title}</h1>
          {lead && <p class="lead">{lead}</p>}
        </header>
        {children}
      </article>
      {showToc && (
        <aside class="toc" aria-label="On this page">
          <span class="toc-title">On this page</span>
          <ul>
            {headings.map((h) => (
              <li key={h.id} class={`toc-l${h.level}`}>
                <a href={h.href ?? `#${h.id}`}>{h.text}</a>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
