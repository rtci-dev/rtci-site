// The docs hub (`/docs`): Stripe/Cloudflare-style "Choose your path" cards + 6-section directory
// with crisp descriptions for every guide and reference page.
import { DocsShell, NAV } from "../../components/ui.tsx";
import { EcosystemMapDiagram } from "../../components/diagrams.tsx";
import { RTCI } from "../../lib/site.ts";

export const metadata = {
  title: "Documentation",
  description:
    "Documentation hub for rtci: choose-your-path guides for Rust WebRTC apps, drop-in coturn TURN servers, eBPF XDP offload, multi-region SFUs, multi-language FFI, 193 Lean 4 proofs, and API reference.",
};

const PATHS: { kicker: string; title: string; body: string; href: string; cta: string }[] = [
  {
    kicker: "App Developers",
    title: "Build WebRTC in Rust",
    body:
      "Install rtci, understand the sans-I/O loop, and exchange encrypted DataChannels & media with browsers in minutes.",
    href: "/docs/getting-started",
    cta: "Getting started →",
  },
  {
    kicker: "Infrastructure & Ops",
    title: "Replace coturn in 60s",
    body:
      "Deploy pure-Rust rtci-turn (+37% faster, 10× less RAM, native turns:5349 TLS hot-reload, graceful drain) + XDP eBPF offload.",
    href: "/turn",
    cta: "Drop-in TURN guide →",
  },
  {
    kicker: "Live Media & SFU",
    title: "Run an SFU or Broadcast Pipeline",
    body:
      "Build multi-core ShardPool SFUs with Dynacast/Last-N/SVC, LL-HLS + crash-safe recording, encrypted SRT/RTMP, or SIP Voice AI.",
    href: "/docs/sfu",
    cta: "SFU architecture →",
  },
  {
    kicker: "Polyglot Teams",
    title: "Use from Python, Swift, JS or C",
    body:
      "Consume prebuilt rtci-ffi bindings across 5 platforms (Python asyncio, Swift, Bun/Node.js, Deno, C99) or link rtci-c.",
    href: "/docs/rtci-ffi",
    cta: "Multi-language FFI →",
  },
  {
    kicker: "Security & Compliance",
    title: "Audit 193 Proofs & Threat Model",
    body:
      "Inspect the #114 External Security Audit Packet, 17/17 Lean 4 oracle modules, 184 fuzzers, 30/30 ASan+LSan, and CNSA 2.0 / FIPS 140-3.",
    href: "/docs/security",
    cta: "Security audit packet →",
  },
  {
    kicker: "Diagnostics",
    title: "Debug NAT, TURN & Traces",
    body:
      "Run rtci-cli doctor / turn-test / sdp-inspect / replay locally, or test live Cone/Symmetric NATs in the browser Playground.",
    href: "/docs/cli",
    cta: "Explore rtci-cli →",
  },
];

export default function DocsIndex() {
  return (
    <DocsShell
      active=""
      title="rtci Documentation"
      lead={`Complete guides, architecture deep-dives, formal verification proofs, and API reference for rtci ${RTCI.version} across all 31 crates. Press ⌘K (or /) anywhere to jump straight to any guide or Rust symbol.`}
    >
      <section class="hub-section">
        <h2 id="choose-your-path">Choose your path</h2>
        <div class="hub-paths">
          {PATHS.map((p) => (
            <a key={p.href} class="hub-card" href={p.href}>
              <span class="hub-kicker">{p.kicker}</span>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
              <span class="hub-cta">{p.cta}</span>
            </a>
          ))}
        </div>
      </section>

      <EcosystemMapDiagram />

      {NAV.map((section) => (
        <section key={section.group} class="hub-section">
          <h2 id={section.group.toLowerCase().replace(/[^a-z0-9]+/g, "-")}>
            {section.group}
          </h2>
          <div class="hub-grid">
            {section.items.map((item) => (
              <a key={item.slug} class="hub-item" href={`/docs/${item.slug}`}>
                <span class="hub-item-head">
                  <strong>{item.label}</strong>
                  {item.badge && <span class="nav-badge">{item.badge}</span>}
                </span>
                <span class="hub-item-desc">{item.summary}</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </DocsShell>
  );
}
