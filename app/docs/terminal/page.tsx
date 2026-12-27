// Authored in Markdown: see ./content.md, rendered through the docs shell at export time.
import { MarkdownDoc } from "../../../components/markdown.tsx";

export const metadata = {
  title: "Ambient & robotics fabric (rtci-terminal)",
  description:
    "Pure-Rust sans-I/O rtci-terminal crate: Semantic UI with UiPatch diffs, SurfaceManager Move/Mirror handoff, MultiRoomMicArbiter, RFC 9266 DTLS-bound TrustGate, MAVLink v2 & ROS 2 CDR telemetry, and optional rtci-moq fanout.",
};

export default async function TerminalGuide() {
  return await MarkdownDoc({ url: new URL("./content.md", import.meta.url) });
}
