// US Federal, Defense & Regulated Compliance: rtci's docs/federal-compliance.md at the release
// tag, rendered verbatim (vendored by scripts/sync.ts), with relative links routed to site pages.
import { DocsShell, Html } from "../../../components/ui.tsx";
import { readVendored, renderVendored, stripTitle } from "../../../lib/markdown.ts";
import { tocFromHtml } from "../../../lib/toc.ts";
import { blobAt, RTCI } from "../../../lib/site.ts";

export const metadata = {
  title: "US Federal, Defense & Regulated Compliance (CNSA 2.0 · FIPS 140-3 · CBOM)",
  description:
    "Fail-closed FIPS 140-3, pure FIPS 203 ML-KEM-1024 (0x0202), hardened TURN mTLS & SHA-256-only auth, CycloneDX 1.6 CBOM, air-gapped SCIF vendored builds, NIST SP 800-53 mapping, and rtci-gov.",
};

const SRC = "docs/federal-compliance.md";

export default async function FederalCompliance() {
  const html = renderVendored(stripTitle(await readVendored("rtci", SRC)), "rtci", SRC);
  return (
    <DocsShell
      active="federal-compliance"
      title="Federal, DoD & Regulated Compliance"
      lead={`NSA CNSA 2.0 pure PQC (ML-KEM-1024 0x0202 + ML-DSA-87 0x0906), fail-closed FIPS 140-3, CycloneDX 1.6 CBOM, air-gapped SCIF builds, NIST SP 800-53 mapping, and companion rtci-gov: rtci's ${SRC} at ${RTCI.tag}.`}
      toc={tocFromHtml(html).filter((t) => t.level === 2)}
    >
      <p class="generated-note">
        Rendered from <a href={blobAt("rtci", SRC)} rel="noopener">{SRC}</a> at {RTCI.tag}.{" "}
        Turnkey DoD PKI CRL/OCSP &amp; SHA-384 SIEM audit trails:{" "}
        <a href="https://github.com/rtci-dev/rtci-gov" rel="noopener">rtci-dev/rtci-gov</a>{" "}
        (AGPL-3.0-only or self-serve commercial license:{" "}
        <a href="https://buy.stripe.com/00w14obfI5X2dbVf4VcQU03" rel="noopener">
          Federal Contractor $10k/yr
        </a>{" "}
        &middot;{" "}
        <a href="https://buy.stripe.com/7sYbJ25Vo5X27RBe0RcQU02" rel="noopener">
          Defense Prime $35k/yr
        </a>).
      </p>
      <Html html={html} />
    </DocsShell>
  );
}
