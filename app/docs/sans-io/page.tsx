// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";
import { SansIoPipelineDiagram } from "../../../components/diagrams.tsx";

export const metadata = {
  title: "The sans-I/O model",
  description:
    "How to drive the rtci engine: datagrams and streams in, packets, events and deadlines out, and time passed in by the caller.",
};

export default async function SansIo() {
  return await MarkdownDoc({
    url: new URL("./content.md", import.meta.url),
    before: <SansIoPipelineDiagram />,
  });
}
