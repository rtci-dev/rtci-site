// Engineering blog catalog — single source of truth for /blog, /blog/<slug>,
// prev/next article navigation, and the generated RSS 2.0 feed (/blog/feed.xml).

export interface BlogPost {
  slug: string;
  title: string;
  shortTitle: string;
  publishedAt: string; // YYYY-MM-DD
  readingTime: string;
  metric: string;
  tags: string[];
  description: string;
  relatedDocs: Array<{ href: string; label: string }>;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "ebpf-xdp-turn-replacing-coturn",
    title:
      "Replacing coturn in Pure Rust (+37% Faster) and Offloading TURN to Native Linux XDP at 4.82 Gbps",
    shortTitle: "Replacing coturn in Rust + Linux XDP TURN Offload",
    publishedAt: "2026-12-27",
    readingTime: "8 min read",
    metric: "4.82 Gbps XDP · 99.93% live offload · 10.1× less RAM",
    tags: ["eBPF / XDP", "TURN", "Rust", "Performance"],
    description:
      "Head-to-head benchmarks replacing coturn with pure-Rust rtci-turn (+37% UDP, 10.1× less RAM), native Linux XDP/TC offload with in-kernel RATE_LIMITS max_bps policing & ROUTE_STATS per-route metering, a real CAP_BPF Spectre v1 verifier catch, and live trans-Atlantic soak numbers.",
    relatedDocs: [
      { href: "/docs/turn-server", label: "Drop-in TURN server guide" },
      { href: "/docs/turn-ebpf", label: "Linux eBPF TURN offload" },
      { href: "/turn", label: "Migrate from coturn" },
    ],
  },
  {
    slug: "lean4-oracle-and-9-bugs",
    title:
      "193 Lean 4 Theorems + a Differential Oracle on a Rust WebRTC Stack (and the 9 Bugs Our Audit & Fuzzer Actually Caught)",
    shortTitle: "193 Lean 4 Theorems + Differential Oracle & 9 Real Bugs",
    publishedAt: "2026-12-27",
    readingTime: "9 min read",
    metric: "193 Lean 4 theorems · 17/17 oracle-wired · 9 real bugs fixed",
    tags: ["Lean 4", "Formal Verification", "Fuzzing", "Rust"],
    description:
      "What belongs in Rust data-carrying enums, what belongs in Lean 4, how rtci-oracle prevents proof-to-code drift across 150,000+ differential ops, and the 9 concrete bugs our audit and libFuzzer actually caught in production code.",
    relatedDocs: [
      { href: "/docs/formal-verification", label: "Formal verification architecture" },
      { href: "/docs/security", label: "Security audit packet (#114)" },
    ],
  },
  {
    slug: "swapping-libwebrtc-in-chromium-162",
    title: "Swapping Out C++ libwebrtc Inside Sandboxed Chromium 162 for Pure-Rust rtci",
    shortTitle: "Swapping C++ libwebrtc in Sandboxed Chromium 162",
    publishedAt: "2026-12-27",
    readingTime: "7 min read",
    metric: "2.26× faster call setup · 1.94× DC throughput · Seatbelt sandboxed",
    tags: ["Chromium", "WebRTC", "Security", "Post-Quantum"],
    description:
      "Replacing C++ libwebrtc behind a 4-file Blink seam in Chromium 162 with pure-Rust sans-I/O rtci (DTLS 1.3 + X25519MLKEM768) while staying inside Chromium's Seatbelt renderer sandbox via Mojo P2PSocketManager, dead-stripping libwebrtc, and benchmarking side-by-side.",
    relatedDocs: [
      { href: "/docs/sans-io", label: "The sans-I/O model" },
      { href: "/docs/crypto", label: "DTLS 1.3 & ML-KEM post-quantum" },
      { href: "/docs/benchmarks", label: "Full benchmark ledger" },
    ],
  },
];

export function blogPostBySlug(slug: string): BlogPost {
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) throw new Error(`Unknown blog post slug: ${slug}`);
  return post;
}
