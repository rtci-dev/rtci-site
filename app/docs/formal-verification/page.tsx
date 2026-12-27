// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";
import { VerificationPipelineDiagram } from "../../../components/diagrams.tsx";

export const metadata = {
  title: "Lean 4 formal verification & differential oracle",
  description:
    "193 machine-checked Lean 4 headline theorems across 17 modules (0 sorry, 0 custom axioms, zero Mathlib) with all 17/17 wired into rtci-oracle (150,000+ Rust differential oracle ops across 12 crates), end-to-end RTCPeerConnection trace conformance, 17 Kani harnesses, 184 fuzz targets across 21 fuzz crates, and 30/30 ASan+LSan coverage.",
};

export default async function FormalVerification() {
  return await MarkdownDoc({
    url: new URL("./content.md", import.meta.url),
    before: <VerificationPipelineDiagram />,
  });
}
