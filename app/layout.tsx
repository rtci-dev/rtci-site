import type { LayoutProps } from "denext/server";
import { SiteSearch } from "../components/search.tsx";
import { cratesIo, FFI, HOST, RTCI, SITE_ORIGIN } from "../lib/site.ts";

const THEME_INIT =
  `(function(){try{var t=localStorage.getItem("rtci-theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(_){}})();`;

export const metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  openGraph: { type: "website", siteName: "rtci", locale: "en_US" },
  twitter: { card: "summary" },
  title: "rtci: a sans-I/O WebRTC implementation in Rust",
  description:
    "Install, download and documentation for rtci, a sans-I/O WebRTC implementation in Rust, and its sibling crates rtci-host and rtci-ffi: guides, behaviour profiles, formal proofs, public API and conformance.",
  head: [
    `<script>${THEME_INIT}</script>`,
    `<link rel="stylesheet" href="/styles.css">`,
    `<link rel="icon" type="image/png" href="/logo.png">`,
    `<link rel="apple-touch-icon" href="/logo-512.png">`,
    `<meta name="theme-color" content="#0b0d10">`,
    `<link rel="alternate" type="application/rss+xml" title="rtci Engineering Blog" href="/blog/feed.xml">`,
    `<script defer src="/docs-ux.js"></script>`,
  ].join(""),
};

export default function RootLayout({ children }: LayoutProps) {
  return (
    <div class="site">
      <header class="topbar">
        <a class="brand" href="/">
          <img
            class="logo"
            src="/logo.png"
            alt=""
            width={24}
            height={24}
            style="width:24px;height:24px;border-radius:6px;vertical-align:middle;object-fit:cover"
          />{" "}
          rtci
        </a>
        <a class="ver" href={cratesIo("rtci", RTCI.version)} title="rtci on crates.io">
          v{RTCI.version}
        </a>
        <nav class="topnav" aria-label="Primary">
          <a href="/docs">Docs</a>
          <a href="/docs/api">API</a>
          <a href="/blog">Blog</a>
          <a href="/docs/security">Security</a>
          <a href="/turn">TURN</a>
          <a href="/playground">Playground</a>
          <a href="https://cloud.rtci.dev" rel="noopener">Cloud</a>
          <a href={RTCI.repo} rel="noopener">GitHub</a>
        </nav>
        <SiteSearch />
        <button
          type="button"
          class="theme-btn"
          data-theme-toggle
          aria-label="Toggle color theme"
          title="Switch light / dark theme"
        >
          <span class="theme-icon-sun" aria-hidden="true">☀</span>
          <span class="theme-icon-moon" aria-hidden="true">☾</span>
        </button>
      </header>
      <main>{children}</main>
      <footer class="sitefoot">
        <div class="sitefoot-inner">
          <div class="sitefoot-cols">
            <div>
              <strong>Learn</strong>
              <a href="/docs">Docs overview</a>
              <a href="/blog">Engineering blog</a>
              <a href="/docs/install">Install &amp; download</a>
              <a href="/docs/getting-started">Getting started</a>
              <a href="/docs/cli">rtci-cli diagnostics</a>
              <a href="/docs/migrations">Migration guides</a>
            </div>
            <div>
              <strong>Platform</strong>
              <a href="/turn">Drop-in coturn</a>
              <a href="/docs/turn-ebpf">eBPF XDP offload</a>
              <a href="/docs/sfu">SFU &amp; federation</a>
              <a href="/playground">Live Playground</a>
              <a href="https://cloud.rtci.dev" rel="noopener">rtci Cloud</a>
            </div>
            <div>
              <strong>Assurance</strong>
              <a href="/docs/security">Security audit packet</a>
              <a href="/docs/formal-verification">193 Lean 4 proofs</a>
              <a href="/docs/conformance">RFC conformance</a>
              <a href="/docs/benchmarks">Benchmarks</a>
              <a href="/docs/api">API reference</a>
            </div>
            <div>
              <strong>Ecosystem</strong>
              <a href={cratesIo("rtci")} rel="noopener">crates.io (31 crates)</a>
              <a href={RTCI.repo} rel="noopener">GitHub (rtci-dev)</a>
              <a href="https://reachmy.dev" rel="noopener">ReachMyDevice</a>
              <a href="https://github.com/rtci-dev/chromium-rtci" rel="noopener">Chromium RTCI</a>
              <a href="/docs/changelog">Changelog</a>
            </div>
          </div>
          <p class="sitefoot-meta">
            Documents rtci {RTCI.version}, rtci-host {HOST.version} and rtci-ffi {FFI.version}{" "}
            as released · MIT OR Apache-2.0 · Brainwires · static-exported with{" "}
            <a href="https://denext.dev" rel="noopener">denext</a> · LLM-ready{" "}
            <a href="/docs.md">Markdown twins</a> · <a href="/blog/feed.xml">RSS</a>
          </p>
        </div>
      </footer>
    </div>
  );
}
