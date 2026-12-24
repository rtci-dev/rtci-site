// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";

export const metadata = {
  title: "Benchmarks (v1.0.0)",
  description:
    "Reproducible WebRTC benchmarks for rtci: #1 across all 7 WebRTC stacks on loopback, 5,000-pair scale, tc-netem WAN, TailRTC (C11) remote-desktop head-to-head, multi-shard SFU Room 10p scaling (36.6 ms to 4.44 ms p99 at 90k pps, 8.2x lower tail latency), TURN vs coturn, Linux eBPF XDP/TC TURN offload, live 3-way SFU vs mediasoup & LiveKit, Post-Quantum/CNSA 2.0/FIPS 140-3, SFrame, Audio DSP, VideoToolbox HW codecs, Chromium getStats(), Chrome 159 Browser Drop-In Preview (~38x lower per-PC RSS growth, +21.1% DC throughput), DoS resilience, and 10-minute churn soak.",
};

export default async function Benchmarks() {
  return await MarkdownDoc({ url: new URL("./content.md", import.meta.url) });
}
