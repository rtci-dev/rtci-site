import { BlogArticle } from "../../../components/blog.tsx";
import { EbpfTurnDiagram } from "../../../components/diagrams.tsx";
import { blogPostBySlug } from "../../../lib/blog.ts";

const POST = blogPostBySlug("ebpf-xdp-turn-replacing-coturn");

export const metadata = {
  title: POST.title,
  description: POST.description,
};

export default async function EbpfTurnBlogPost() {
  return await BlogArticle({
    slug: POST.slug,
    url: new URL("./content.md", import.meta.url),
    before: <EbpfTurnDiagram />,
  });
}
