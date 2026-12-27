// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";

export const metadata = {
  title: "CLI diagnostics (rtci-cli)",
  description:
    "Install and run rtci-cli: dual-STUN NAT classification (doctor), live STUN/TURN/TURNS & RFC 8016 mobility probing (turn-test), SDP analysis (sdp-inspect), FlightRecorder replay (replay), and PQ DTLS 1.3 loopback benchmarks (bench).",
};

export default async function CliGuide() {
  return await MarkdownDoc({ url: new URL("./content.md", import.meta.url) });
}
