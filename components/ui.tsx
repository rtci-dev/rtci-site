// Shared, server-only UI for the site. Progressive-enhancement interactions (Cmd+K command
// palette, 1-click code copy, ToC scroll-spy, theme toggle) live in /docs-ux.js; every link,
// sidebar menu, search form and pager works cleanly even with JavaScript disabled.

import type { VNodeChildren } from "denext";
import { tocFromVNodes, type TocItem } from "../lib/toc.ts";

export interface NavItem {
  slug: string;
  label: string;
  summary: string;
  badge?: string;
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

/** The docs navigation, grouped into 6 task-oriented sections. */
export const NAV: NavGroup[] = [
  {
    group: "Get Started",
    items: [
      {
        slug: "install",
        label: "Install & download",
        summary: "Cargo dependencies, feature flags, crypto backends, and prebuilt binaries.",
      },
      {
        slug: "getting-started",
        label: "Getting started",
        summary: "Build your first peer-to-peer WebRTC DataChannel connection in Rust.",
      },
      {
        slug: "cli",
        label: "CLI diagnostics (rtci-cli)",
        summary:
          "Probe NAT mapping, test TURN/TURNS & RFC 8016 mobility, inspect SDP, and replay traces.",
        badge: "New",
      },
      {
        slug: "crates",
        label: "The crate family",
        summary: "How all 31 workspace crates, rtci-host, and rtci-ffi fit together.",
      },
      {
        slug: "migrations",
        label: "Migrating from other stacks",
        summary:
          "Side-by-side guides from webrtc-rs, str0m, Pion, libwebrtc, coturn, and LiveKit/mediasoup.",
      },
    ],
  },
  {
    group: "Core WebRTC Engine",
    items: [
      {
        slug: "sans-io",
        label: "The sans-I/O model",
        summary: "Own every socket, thread, and clock — deterministic replay without sleeps.",
      },
      {
        slug: "peer-connection",
        label: "PeerConnection lifecycle",
        summary: "JSEP offer/answer, Perfect Negotiation, rollback, and SDP-less DirectApi.",
      },
      {
        slug: "data-channels",
        label: "Data channels",
        summary:
          "Ordered, unordered, and partially reliable SCTP data channels with I-DATA interleaving.",
      },
      {
        slug: "ice",
        label: "ICE, STUN, TURN & mDNS",
        summary:
          "Trickle ICE, continuous renomination, RFC 8016 TURN mobility, HTTP/SOCKS5/WS proxies, and DNS-SD.",
      },
      {
        slug: "crypto",
        label: "DTLS, SRTP & crypto",
        summary:
          "DTLS 1.3 + ML-KEM post-quantum exchange, AES-GCM, Cryptex, SFrame E2EE, and pluggable providers.",
      },
      {
        slug: "media",
        label: "Media, HDR10 & 4:4:4",
        summary: "RTP/RTCP tracks, simulcast/SVC, 10-bit P010 HDR10, 4:4:4 I444, and HW codecs.",
      },
      {
        slug: "frame-api",
        label: "Frame-level media API",
        summary:
          "Whole encoded frames in and out with packetization, depacketization, and descriptors.",
      },
      {
        slug: "congestion-control",
        label: "Congestion control & pacing",
        summary: "GCC with OLS Trendline, LossBasedBweV2, L4S Prague ECN-CE, TWCC, and RFC 8888.",
      },
      {
        slug: "fec",
        label: "FEC, RTX & RED",
        summary: "FlexFEC (RFC 8627), ULPFEC, retransmission, and redundant audio recovery.",
      },
      {
        slug: "profiles",
        label: "Behaviour profiles",
        summary: "90 governed RFC vs. Chrome/libwebrtc defaults configurable in one call.",
      },
      {
        slug: "statistics",
        label: "W3C Statistics",
        summary:
          "W3C WebRTC getStats() transport reports without fabricated encoder/decoder metrics.",
      },
    ],
  },
  {
    group: "Servers & Edge Ops",
    items: [
      {
        slug: "turn-server",
        label: "Drop-in TURN server",
        summary:
          "Pure-Rust RFC 8656 TURN/TURNS with TLS 1.3 hot-reload, draining, and Prometheus /metrics.",
      },
      {
        slug: "turn-ebpf",
        label: "Linux eBPF TURN offload",
        summary:
          "Native XDP/TC kernel fast path hitting 4.82 Gbps at 0% userspace CPU (IPv4 & IPv6).",
      },
      {
        slug: "sfu",
        label: "Building an SFU",
        summary:
          "Multi-room routing, Dynacast, Last-N, SVC/simulcast rewriting, and SO_REUSEPORT ShardPool.",
      },
      {
        slug: "sfu-federation",
        label: "Multi-region SFU federation",
        summary:
          "DirectApi cascading, loop-free HopPath routing, graceful draining, and migration directives.",
      },
      {
        slug: "observability",
        label: "Observability & FlightRecorder",
        summary:
          "Bounded RTCIFLT1 ring buffer, deterministic replay, Chrome webrtc-internals JSON, and PCAPNG DSB.",
      },
    ],
  },
  {
    group: "Broadcast, Media & AI",
    items: [
      {
        slug: "recording",
        label: "Recording, LL-HLS & captions",
        summary:
          "Crash-safe WebM/fMP4 streaming, PCI-DSS SHA-256 audit log, CMAF LL-HLS, and WebVTT/CEA-608.",
      },
      {
        slug: "ingest",
        label: "RTSP, RTMP, SRT & MoQ",
        summary:
          "Encrypted SRT/RTMP ingest & egress, RTSP Digest, MPEG-TS mux/demux, and no_std MoQ draft-12.",
      },
      {
        slug: "voice-ai-gateway",
        label: "Voice AI, telephony & SIP",
        summary:
          "RFC 3261 SIP, RFC 4568 SDES, G.722, N-minus-1 mixer, and OpenAI/Gemini/Deepgram/ElevenLabs adapters.",
      },
      {
        slug: "terminal",
        label: "Ambient & robotics fabric",
        summary:
          "rtci-terminal semantic UI handoff, RFC 9266 TrustGate, MAVLink v2, and ROS 2 CDR telemetry.",
        badge: "New",
      },
    ],
  },
  {
    group: "Multi-Language Runtimes",
    items: [
      {
        slug: "rtci-host",
        label: "Using rtci-host",
        summary: "Tokio socket/timer host layer for browser embedders and JS runtimes.",
      },
      {
        slug: "rtci-ffi",
        label: "Multi-language FFI",
        summary:
          "Prebuilt C99, Python (asyncio), Swift, Bun/Node.js, and Deno bindings across 5 platforms.",
      },
    ],
  },
  {
    group: "Security, Proofs & Reference",
    items: [
      {
        slug: "security",
        label: "Security & audit packet",
        summary:
          "External audit scope (#114), 24/31 forbid(unsafe_code), 184 fuzz targets, and 30/30 ASan+LSan.",
        badge: "New",
      },
      {
        slug: "formal-verification",
        label: "Lean 4 formal verification",
        summary:
          "193 machine-checked theorems across 17/17 oracle-wired modules (0 sorry, 0 custom axioms).",
      },
      {
        slug: "cnsa-2-0",
        label: "CNSA 2.0 & FIPS 140-3",
        summary: "Pure ML-KEM-1024 (0x0202), ML-DSA-87, AES-256-GCM, aws-lc-fips, and key erasure.",
      },
      {
        slug: "federal-compliance",
        label: "Federal, DoD & rtci-gov",
        summary:
          "Fail-closed FIPS 140-3, CycloneDX 1.6 CBOM, SCIF builds, NIST 800-53 & rtci-gov pack.",
        badge: "New",
      },
      {
        slug: "conformance",
        label: "RFC conformance audit",
        summary: "Clause-by-clause MUST/SHOULD verification across 114 specifications.",
      },
      {
        slug: "interop",
        label: "Browser & stack interop",
        summary: "CI interop gate across 6 browsers, 6 independent stacks, and 3 external SFUs.",
      },
      {
        slug: "benchmarks",
        label: "Benchmarks",
        summary:
          "Reproducible #1 results across 7 WebRTC stacks, TailRTC, coturn, mediasoup, LiveKit & Chrome.",
      },
      {
        slug: "performance",
        label: "Performance ledger",
        summary: "Release-by-release capacity measurements and optimization history.",
      },
      {
        slug: "goog-cc",
        label: "Congestion control vs GoogCC",
        summary: "Detailed architectural comparison of rtci's GCC against libwebrtc's GoogCC.",
      },
      {
        slug: "stability",
        label: "Stability & SemVer",
        summary: "Semantic Versioning 2.0.0 guarantees across all 31 crates.",
      },
      {
        slug: "api",
        label: "API reference",
        summary: "Public modules, structs, traits, and feature flags across all 33 crates.",
      },
      {
        slug: "changelog",
        label: "Changelog",
        summary: "Release notes for rtci, rtci-host, and rtci-ffi.",
      },
      {
        slug: "migration-0-9-to-1-0",
        label: "Upgrading 0.9 → 1.0",
        summary: "Step-by-step migration guide for pre-1.0 users.",
      },
      {
        slug: "migration-0-9",
        label: "Migrating 0.8 → 0.9",
        summary: "Historical migration notes for 0.8.x codebases.",
      },
    ],
  },
];

const FLAT_NAV: (NavItem & { group: string })[] = NAV.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.group }))
);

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
 * The docs shell: sidebar, breadcrumbs, utility bar, article, prev/next pager, and an optional
 * "On this page" rail. `active` is the current page's slug.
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
  const idx = active ? FLAT_NAV.findIndex((item) => item.slug === active) : -1;
  const currentMeta = idx >= 0 ? FLAT_NAV[idx] : null;
  const prevItem = idx > 0 ? FLAT_NAV[idx - 1] : null;
  const nextItem = idx >= 0 && idx + 1 < FLAT_NAV.length ? FLAT_NAV[idx + 1] : null;
  const mdHref = active ? `/docs/${active}.md` : "/docs.md";

  return (
    <div class={showToc ? "docs has-toc" : "docs"}>
      <nav class="sidebar" aria-label="Docs">
        <input type="checkbox" id="docnav-toggle" class="nav-check" />
        <label for="docnav-toggle" class="nav-toggle">Docs menu</label>
        <div class="navgroups">
          <div class="navgroup navgroup-hub">
            <ul>
              <li>
                <a
                  href="/docs"
                  class={active === "" ? "active" : undefined}
                  aria-current={active === "" ? "page" : undefined}
                >
                  Docs overview
                </a>
              </li>
            </ul>
          </div>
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
                      <span>{item.label}</span>
                      {item.badge && <span class="nav-badge">{item.badge}</span>}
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
          {currentMeta && (
            <nav class="docs-crumbs" aria-label="Breadcrumb">
              <a href="/docs">Docs</a>
              <span aria-hidden="true">/</span>
              <span>{currentMeta.group}</span>
              <span aria-hidden="true">/</span>
              <span class="docs-crumb-cur">{currentMeta.label}</span>
            </nav>
          )}
          <h1>{title}</h1>
          {lead && <p class="lead">{lead}</p>}
          {active && (
            <div class="docs-util" data-md-url={mdHref}>
              <a
                class="docs-util-btn"
                href={mdHref}
                title="View raw LLM-ready Markdown for this page"
              >
                View as Markdown
              </a>
              <button
                type="button"
                class="docs-util-btn"
                data-copy-md={mdHref}
                title="Copy this page as clean Markdown"
              >
                Copy Markdown
              </button>
              <a
                class="docs-util-btn"
                href={`https://github.com/rtci-dev/rtci-site/tree/main/app/docs/${active}`}
                rel="noopener"
              >
                Edit on GitHub
              </a>
            </div>
          )}
        </header>
        {children}
        {(prevItem || nextItem) && (
          <nav class="docs-pager" aria-label="Adjacent documentation pages">
            {prevItem
              ? (
                <a class="docs-pager-card" href={`/docs/${prevItem.slug}`} rel="prev">
                  <span class="docs-pager-dir">← Previous</span>
                  <span class="docs-pager-title">{prevItem.label}</span>
                  <span class="docs-pager-group">{prevItem.group}</span>
                </a>
              )
              : <span />}
            {nextItem && (
              <a class="docs-pager-card next" href={`/docs/${nextItem.slug}`} rel="next">
                <span class="docs-pager-dir">Next →</span>
                <span class="docs-pager-title">{nextItem.label}</span>
                <span class="docs-pager-group">{nextItem.group}</span>
              </a>
            )}
          </nav>
        )}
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
