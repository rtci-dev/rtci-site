// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";

export const metadata = {
  title: "Lean 4 formal verification & differential oracle",
  description:
    "141 machine-checked Lean 4 headline theorems across 12 modules (0 sorry, 0 custom axioms, zero Mathlib), 131,000+ Rust differential oracle ops across 11 crates, end-to-end RTCPeerConnection trace conformance, 17 Kani harnesses, and 170 fuzz targets.",
};

export default async function FormalVerification() {
  return await MarkdownDoc({ url: new URL("./content.md", import.meta.url) });
}
