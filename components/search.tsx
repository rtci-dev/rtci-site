// The header search box — works as a plain HTML form (0-JS fallback navigating to /search?q=…),
// and progressively enhances via /docs-ux.js into an instant Cmd+K / Ctrl+K / `/` command palette
// backed by /search-index.json.

export function MagnifierIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      aria-hidden="true"
      fill="none"
    >
      <circle
        cx="10.5"
        cy="10.5"
        r="6.5"
        stroke="currentColor"
        stroke-width="2"
      />
      <path
        d="M15.5 15.5 21 21"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}

export function ClearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      aria-hidden="true"
      fill="none"
    >
      <path
        d="M6 6l12 12M18 6 6 18"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}

/** The site-wide search form in the header (progressively enhanced with Cmd+K palette). */
export function SiteSearch() {
  return (
    <form class="search" role="search" action="/search" method="get">
      <label
        class="search-open"
        for="site-search-q"
        aria-label="Search the docs"
      >
        <MagnifierIcon />
      </label>
      <span class="search-icon">
        <MagnifierIcon />
      </span>
      <input
        id="site-search-q"
        class="search-input"
        type="search"
        name="q"
        placeholder="Search docs & API…"
        autocomplete="off"
        spellcheck={false}
        aria-label="Search the docs"
      />
      <kbd class="search-kbd" aria-hidden="true">⌘K</kbd>
      <button type="reset" class="search-clear" aria-label="Clear search">
        <ClearIcon />
      </button>
    </form>
  );
}
