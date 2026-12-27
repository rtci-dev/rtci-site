// Building an SFU: rtci's docs/sfu.md at the release tag, rendered verbatim (vendored by scripts/sync.ts), with
// its relative links pointed at GitHub at the tag.
import { Callout, DocsShell, Html } from "../../../components/ui.tsx";
import { SfuTopologyDiagram } from "../../../components/diagrams.tsx";
import { readVendored, renderVendored, stripTitle } from "../../../lib/markdown.ts";
import { tocFromHtml } from "../../../lib/toc.ts";
import { blobAt, RTCI } from "../../../lib/site.ts";

export const metadata = {
  title: "Building an SFU",
  description:
    "Building an SFU on rtci: one UDP port for every connection, simulcast and SVC layer switching into one continuous stream, WHIP and WHEP (rtci-whip), and examples/sfu: the release's docs/sfu.md.",
};

const SRC = "docs/sfu.md";

export default async function Sfu() {
  const html = renderVendored(stripTitle(await readVendored("rtci", SRC)), "rtci", SRC);
  return (
    <DocsShell
      active="sfu"
      title="Building an SFU"
      lead={`One port for every peer connection, layer switching at key frames, WHIP and WHEP: rtci's ${SRC} at ${RTCI.tag}, verbatim.`}
      toc={tocFromHtml(html).filter((t) => t.level === 2)}
    >
      <p class="generated-note">
        Rendered from <a href={blobAt("rtci", SRC)} rel="noopener">{SRC}</a> at {RTCI.tag}.
      </p>
      <Callout>
        <strong>Multi-region federation:</strong>{" "}
        for geo-distributed rooms with health-weighted Dijkstra routing, demand-driven cascading,
        active-speaker pinning, and automatic relay failover, see{" "}
        <a href="/docs/sfu-federation">Multi-region SFU federation</a>.
      </Callout>
      <SfuTopologyDiagram />
      <Html html={html} />
    </DocsShell>
  );
}
