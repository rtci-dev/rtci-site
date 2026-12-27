// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";
import { VerificationPipelineDiagram } from "../../../components/diagrams.tsx";

export const metadata = {
  title: "Security & external audit packet",
  description:
    "rtci security architecture, external audit packet (#114), 24/31 #![forbid(unsafe_code)] crates, 740 documented unsafe sites by risk tier, 30/30 ASan+LSan coverage, 184 fuzz targets, OSS-Fuzz readiness, and 193 Lean 4 formal proofs.",
};

export default async function SecurityGuide() {
  return await MarkdownDoc({
    url: new URL("./content.md", import.meta.url),
    before: <VerificationPipelineDiagram />,
  });
}
