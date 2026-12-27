import { BLOG_POSTS } from "../../lib/blog.ts";
import { RTCI } from "../../lib/site.ts";

export const metadata = {
  title: "Engineering Blog",
  description:
    "Deep-dive engineering posts on rtci: native Linux eBPF/XDP TURN offload, 193 Lean 4 formal proofs with a Rust differential oracle, and swapping C++ libwebrtc inside sandboxed Chromium 162.",
};

export default function BlogIndexPage() {
  return (
    <div class="blog-index-wrap">
      <article class="article blog-index">
        <header class="article-head blog-index-head">
          <nav class="docs-crumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <span class="docs-crumb-cur">Blog</span>
          </nav>
          <h1>Engineering Blog</h1>
          <p class="lead">
            Systems deep dives, reproducible benchmarks, formal-verification postmortems, and
            production lessons from building <code>rtci</code> v{RTCI.version}.
          </p>
          <div class="docs-util">
            <a class="docs-util-btn" href="/blog/feed.xml">RSS feed (XML)</a>
            <a class="docs-util-btn" href="/docs">Documentation hub →</a>
            <a class="docs-util-btn" href={RTCI.repo} rel="noopener">GitHub (rtci-dev)</a>
          </div>
        </header>

        <section class="blog-list" aria-label="Published articles">
          {BLOG_POSTS.map((post) => (
            <a key={post.slug} class="blog-card" href={`/blog/${post.slug}`}>
              <div class="blog-meta">
                <time datetime={post.publishedAt}>{post.publishedAt}</time>
                <span aria-hidden="true">·</span>
                <span>{post.readingTime}</span>
              </div>
              <h2 class="blog-card-title">{post.title}</h2>
              <p class="blog-card-metric">{post.metric}</p>
              <p class="blog-card-desc">{post.description}</p>
              <div class="blog-card-foot">
                <div class="blog-tags">
                  {post.tags.map((t) => <span key={t} class="blog-tag">{t}</span>)}
                </div>
                <span class="blog-card-cta">Read article →</span>
              </div>
            </a>
          ))}
        </section>
      </article>
    </div>
  );
}
