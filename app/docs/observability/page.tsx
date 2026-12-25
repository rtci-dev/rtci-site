// Observability: rtci's docs/observability.md at the release tag, rendered verbatim (vendored by
// scripts/sync.ts), with its relative links pointed at GitHub at the tag.
import { Callout, DocsShell, Html } from "../../../components/ui.tsx";
import { readVendored, renderVendored, stripTitle } from "../../../lib/markdown.ts";
import { tocFromHtml } from "../../../lib/toc.ts";
import { blobAt, RTCI } from "../../../lib/site.ts";

export const metadata = {
  title: "Observability",
  description:
    "Production FlightRecorder (RTCIFLT1) and deterministic incident replay, Chrome webrtc-internals JSON export, Wireshark PCAPNG Decryption Secrets Block (DSB), tracing spans, event log, and plaintext capture — all within sans-I/O rules.",
};

const SRC = "docs/observability.md";

export default async function Observability() {
  const html = renderVendored(stripTitle(await readVendored("rtci", SRC)), "rtci", SRC);
  return (
    <DocsShell
      active="observability"
      title="Observability"
      lead={`Production FlightRecorder (RTCIFLT1), deterministic replay, Chrome webrtc-internals JSON, Wireshark PCAPNG DSB, spans/events, and event log — plus ${SRC} at ${RTCI.tag}, verbatim.`}
      toc={tocFromHtml(html).filter((t) => t.level === 2)}
    >
      <Callout>
        <strong>
          New on <code>master</code> (1.4+ line): Production Flight-Recorder &amp; Incident Replay.
        </strong>{" "}
        <code>rtci::observability::FlightRecorder</code> keeps a bounded-memory{" "}
        <code>RTCIFLT1</code>{" "}
        ring buffer (pinned SDP/signaling prefix + rolling datagrams/BWE samples with optional
        payload scrubbing and IEEE CRC-32 footer). Snapshot any live call to replay it
        deterministically offline via{" "}
        <code>FlightReplayer::replay_into_peer_connection</code>, export Chrome{" "}
        <code>webrtc-internals</code>{" "}
        JSON for visual graphing, or write Wireshark PCAPNG files with embedded Decryption Secrets
        Blocks (DSB) and <code>SSLKEYLOGFILE</code> entries.
      </Callout>
      <p class="generated-note">
        Rendered from <a href={blobAt("rtci", SRC)} rel="noopener">{SRC}</a> at {RTCI.tag}.
      </p>
      <Html html={html} />
    </DocsShell>
  );
}
