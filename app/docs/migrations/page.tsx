// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";

export const metadata = {
  title: "Competitor migration guides",
  description:
    "Side-by-side migration guides for teams moving to rtci from webrtc-rs, str0m, Pion WebRTC, C++ libwebrtc, coturn, and LiveKit / mediasoup.",
};

export default async function Migrations() {
  return await MarkdownDoc({ url: new URL("./content.md", import.meta.url) });
}
