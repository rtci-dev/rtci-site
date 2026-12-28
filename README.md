# rtci-site

The documentation, install and download site for [rtci](https://github.com/rtci-dev/rtci), the
sans-I/O WebRTC implementation in Rust, and its sibling crates
[rtci-host](https://github.com/rtci-dev/rtci-host) and
[rtci-ffi](https://github.com/rtci-dev/rtci-ffi). Canonical URL: https://rtci.dev.

It is a [denext](https://denext.dev) app, static-exported to plain HTML, laid out like the denext
docs site: every page is a Server Component with no client JavaScript, except `/search`, whose
results list is a `"use client"` island.

## Build

```sh
deno task build
```

That is `export` (denext's static export into `out/`), `search-index` (`out/search-index.json`),
`seo` (canonical and Open Graph tags, a Markdown twin of every page as `<path>/index.md` and
`<path>.md`, `sitemap.xml`, `robots.txt`) and `check-links` (every internal link and anchor
resolves). The output directory is **`out/`**, a complete static site. It starts no server.

`deploy/nginx-markdown.conf` is a reference nginx snippet for serving `out/` with the Markdown
twins on `Accept: text/markdown`. Nothing in this repository deploys.

## What is generated, and from where

The site documents the **released** versions only. Their sources are read at the release tags
named in `scripts/releases.ts`:

```sh
deno task sync --rtci=<clone> --rtci-host=<clone> --rtci-ffi=<clone>   # write vendor/ and data/
deno task sync:check                                                    # CI: fail if they differ
```

(each clone needs the tag; the default is `.sources/<name>`). `scripts/sync.ts` reads every file
with `git show <tag>:<path>`, so a clone's branch or local edits never leak in, and writes:

| Output                  | From                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vendor/<repo>/...`     | verbatim copies of the READMEs, CHANGELOGs, `docs/behaviour-profiles.md`, `docs/interop.md`, `docs/conformance.md`, the audit's `COUNTS.md` / `OPEN-MUST.md` / `RULES.md` and one example (`vendor/SOURCES.json` lists them with tag and commit) |
| `data/releases.json`    | versions, tags, commits, MSRV, licence; the rtci-ffi release's assets and SHA-256 from its own `SHA256SUMS`                                                                                                                                      |
| `data/crates.json`      | every published crate from the manifests: description, features and their comments, docs.rs features                                                                                                                                             |
| `data/api.json`         | each crate's public modules and items, read from `lib.rs` along `pub mod` (`scripts/lib/rust.ts`)                                                                                                                                                |
| `data/ffi.json`         | rtci-ffi's `#[dodo_bindgen]` calls (Rust docs) with the generated TypeScript signatures                                                                                                                                                          |
| `data/profiles.json`    | `docs/behaviour-profiles.md` as sections and tables; its stated counts are checked against its table                                                                                                                                             |
| `data/conformance.json` | the audit's `COUNTS.md` tables, the README's Status section, the count of audited specifications                                                                                                                                                 |

### Revisions after a release (`overrides/`)

Where a released document's text was revised after the release (a correction verified against
the tag's code, or a justification restated on its grounds), the site shows the revised text:
`overrides/<repo>/<tag>/*.md`, one file per change, each naming the vendored file and the
section (`replace: section`, `heading: "## ..."`) or exact passage (`replace: text`, with
`<!-- original -->` and `<!-- replacement -->`) it replaces, and a one-line `reason`
(`lib/overrides.ts` documents the format). Pages apply them when they read a vendored document,
and `sync` derives the profiles and conformance data from the revised text; `vendor/` stays a
verbatim copy. Each revised passage carries a visible note and a link to the text as released.
`deno task sync:check` fails when an override's section or passage is no longer in the tag's
document, and reports an override the tag already says (delete it after a release that carries
the fix) or a directory kept for an older tag. `overrides/` is excluded from `deno fmt`: an
original passage must match the tag byte for byte.

The guides (`app/docs/<slug>/content.md`) are written by hand. Their code is not: a line
`@code <repo> <path> "<heading>" [n]` or `@file <repo> <path>` is replaced at build time with the
block (or file) copied from `vendor/`, captioned with a link to the file at the tag.

## Layout

- `app/`: the routes (`app/docs/<slug>/page.tsx`; `app/docs/api/[crate]` and
  `app/docs/changelog/[release]` are generated per crate and per release).
- `components/`: the docs shell, code blocks, the Markdown guide renderer, the search form.
- `lib/`: release facts, Markdown and link rewriting, the API data, the changelog splitter.
- `scripts/`: `sync.ts` (data), `search-index.ts`, `seo.ts`, `check-links.ts`.

## Licence

MIT OR Apache-2.0, as rtci. Parts are adapted from the denext docs site (MIT); see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
