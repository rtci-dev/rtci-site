import { BlogArticle } from "../../../components/blog.tsx";
import { VerificationPipelineDiagram } from "../../../components/diagrams.tsx";
import { blogPostBySlug } from "../../../lib/blog.ts";

const POST = blogPostBySlug("lean4-oracle-and-9-bugs");

export const metadata = {
  title: POST.title,
  description: POST.description,
};

export default async function Lean4OracleBlogPost() {
  return await BlogArticle({
    slug: POST.slug,
    url: new URL("./content.md", import.meta.url),
    before: <VerificationPipelineDiagram />,
  });
}
