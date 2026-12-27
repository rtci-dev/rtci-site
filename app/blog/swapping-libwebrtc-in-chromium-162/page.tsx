import { BlogArticle } from "../../../components/blog.tsx";
import { ChromiumSeamDiagram } from "../../../components/diagrams.tsx";
import { blogPostBySlug } from "../../../lib/blog.ts";

const POST = blogPostBySlug("swapping-libwebrtc-in-chromium-162");

export const metadata = {
  title: POST.title,
  description: POST.description,
};

export default async function ChromiumRtciBlogPost() {
  return await BlogArticle({
    slug: POST.slug,
    url: new URL("./content.md", import.meta.url),
    before: <ChromiumSeamDiagram />,
  });
}
