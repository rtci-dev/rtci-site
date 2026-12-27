// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";
import { SfuTopologyDiagram } from "../../../components/diagrams.tsx";

export const metadata = {
  title: "Multi-region SFU federation",
  description:
    "Pure sans-I/O multi-region SFU federation in rtci-sfu::federation: EWMA link health with hysteresis, loop-free Dijkstra routing, split-horizon HopPath cycle prevention, demand-driven 0->1/1->0 cascading, active-speaker pinning, and automatic failover.",
};

export default async function SfuFederation() {
  return await MarkdownDoc({
    url: new URL("./content.md", import.meta.url),
    before: <SfuTopologyDiagram />,
  });
}
