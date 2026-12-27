// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";
import { EbpfTurnDiagram } from "../../../components/diagrams.tsx";

export const metadata = {
  title: "Linux eBPF XDP & TC TURN offload",
  description:
    "Kernel fast-path UDP ChannelData relaying for rtci-turn using Linux XDP and TC ingress hooks (rtci-turn-ebpf): architecture, bpf_fib_lookup, RFC 1624 checksums, setup, metrics, and expiry guarantees.",
};

export default async function TurnEbpf() {
  return await MarkdownDoc({
    url: new URL("./content.md", import.meta.url),
    before: <EbpfTurnDiagram />,
  });
}
