// Server-only shell for /blog/<slug> engineering articles.
// Reuses `.article` and `.toc` so search indexing, SEO meta injection, `.md` twins,
// 1-click code Copy, and ToC scroll-spy all work identically to /docs/*.

import type { VNodeChildren } from "denext";
import { Html } from "./ui.tsx";
import { parseFrontmatter, renderMarkdown } from "../lib/markdown.ts";
import { tocFromHtml } from "../lib/toc.ts";
import { BLOG_POSTS, blogPostBySlug } from "../lib/blog.ts";
import { RTCI } from "../lib/site.ts";

function fillTokens(md: string): string {
  return md
    .replaceAll("{{rtci.version}}", RTCI.version)
    .replaceAll("{{rtci.tag}}", RTCI.tag);
}

export async function BlogArticle(
  { slug, url, before }: { slug: string; url: URL; before?: VNodeChildren },
) {
  const post = blogPostBySlug(slug);
  const { body } = parseFrontmatter(await Deno.readTextFile(url));
  const html = renderMarkdown(fillTokens(body));
  const toc = tocFromHtml(html);
  const showToc = toc.length >= 2;
  const idx = BLOG_POSTS.findIndex((p) => p.slug === slug);
  const prevPost = idx > 0 ? BLOG_POSTS[idx - 1] : null;
  const nextPost = idx >= 0 && idx + 1 < BLOG_POSTS.length ? BLOG_POSTS[idx + 1] : null;
  const mdHref = `/blog/${slug}.md`;

  return (
    <div class={showToc ? "blog-shell has-toc" : "blog-shell"}>
      <article class="article blog-article">
        <header class="article-head blog-head">
          <nav class="docs-crumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <a href="/blog">Blog</a>
            <span aria-hidden="true">/</span>
            <span class="docs-crumb-cur">{post.tags[0]}</span>
          </nav>
          <div class="blog-meta">
            <time datetime={post.publishedAt}>{post.publishedAt}</time>
            <span aria-hidden="true">·</span>
            <span>{post.readingTime}</span>
            <span aria-hidden="true">·</span>
            <span class="blog-metric-inline">{post.metric}</span>
          </div>
          <h1>{post.title}</h1>
          <p class="lead">{post.description}</p>
          <div class="blog-tags">
            {post.tags.map((t) => <span key={t} class="blog-tag">{t}</span>)}
          </div>
          <div class="docs-util" data-md-url={mdHref}>
            <a
              class="docs-util-btn"
              href={mdHref}
              title="View raw LLM-ready Markdown for this article"
            >
              View as Markdown
            </a>
            <button
              type="button"
              class="docs-util-btn"
              data-copy-md={mdHref}
              title="Copy this article as clean Markdown"
            >
              Copy Markdown
            </button>
            <a class="docs-util-btn" href="/blog/feed.xml">
              RSS feed
            </a>
            <a
              class="docs-util-btn"
              href={`https://github.com/rtci-dev/rtci-site/tree/main/app/blog/${slug}`}
              rel="noopener"
            >
              Edit on GitHub
            </a>
          </div>
        </header>

        {before}
        <Html html={html} />

        {post.relatedDocs.length > 0 && (
          <section class="blog-related" aria-label="Related documentation">
            <h2>Related documentation</h2>
            <div class="blog-related-links">
              {post.relatedDocs.map((d) => (
                <a key={d.href} class="docs-util-btn" href={d.href}>{d.label} →</a>
              ))}
            </div>
          </section>
        )}

        {(prevPost || nextPost) && (
          <nav class="docs-pager" aria-label="More engineering articles">
            {prevPost
              ? (
                <a class="docs-pager-card" href={`/blog/${prevPost.slug}`} rel="prev">
                  <span class="docs-pager-dir">← Newer post</span>
                  <span class="docs-pager-title">{prevPost.shortTitle}</span>
                  <span class="docs-pager-group">{prevPost.readingTime}</span>
                </a>
              )
              : <span />}
            {nextPost && (
              <a class="docs-pager-card next" href={`/blog/${nextPost.slug}`} rel="next">
                <span class="docs-pager-dir">Older post →</span>
                <span class="docs-pager-title">{nextPost.shortTitle}</span>
                <span class="docs-pager-group">{nextPost.readingTime}</span>
              </a>
            )}
          </nav>
        )}
      </article>

      {showToc && (
        <aside class="toc" aria-label="On this page">
          <span class="toc-title">On this page</span>
          <ul>
            {toc.map((h) => (
              <li key={h.id} class={`toc-l${h.level}`}>
                <a href={h.href ?? `#${h.id}`}>{h.text}</a>
              </li>
            ))}
          </ul>
          <div class="blog-toc-back">
            <a href="/blog">← All articles</a>
          </div>
        </aside>
      )}
    </div>
  );
}
