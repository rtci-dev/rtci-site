import type { LayoutProps } from "denext/server";
import { SiteSearch } from "../components/search.tsx";
import { cratesIo, FFI, HOST, RTCI, SITE_ORIGIN } from "../lib/site.ts";

export const metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  openGraph: { type: "website", siteName: "rtci", locale: "en_US" },
  twitter: { card: "summary" },
  title: "rtci: a sans-I/O WebRTC implementation in Rust",
  description:
    "Install, download and documentation for rtci, a sans-I/O WebRTC implementation in Rust, and its sibling crates rtci-host and rtci-ffi: guides, behaviour profiles, public API and conformance.",
  head: [
    `<link rel="stylesheet" href="/styles.css">`,
    `<link rel="icon" type="image/png" href="/logo.png">`,
    `<link rel="apple-touch-icon" href="/logo-512.png">`,
    `<meta name="theme-color" content="#0b0d10">`,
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
        <nav class="topnav">
          <a href="/docs/install">Install</a>
          <a href="/turn">TURN</a>
          <a href="/playground">Playground</a>
          <a href="/docs/getting-started">Docs</a>
          <a href="/docs/profiles">Profiles</a>
          <a href="/docs/api">API</a>
          <a href="https://cloud.rtci.dev" rel="noopener">Cloud</a>
          <a href={RTCI.repo} rel="noopener">GitHub</a>
        </nav>
        <SiteSearch />
      </header>
      <main>{children}</main>
      <footer class="sitefoot">
        Documents rtci {RTCI.version}, rtci-host {HOST.version} and rtci-ffi {FFI.version}{" "}
        as released · MIT OR Apache-2.0 · Brainwires · built with{" "}
        <a href="https://denext.dev" rel="noopener">denext</a>, static-exported ·{" "}
        <a href={cratesIo("rtci")} rel="noopener">crates.io</a> ·{" "}
        <a href="https://cloud.rtci.dev" rel="noopener">rtci Cloud</a> ·{" "}
        <a href="https://reachmy.dev" rel="noopener">ReachMyDevice</a> ·{" "}
        <a href={RTCI.repo} rel="noopener">GitHub</a>
      </footer>
    </div>
  );
}
