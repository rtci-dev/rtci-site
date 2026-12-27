// Progressive-enhancement UX for rtci.dev:
// 1. 1-click Copy button on every code block
// 2. Instant Cmd+K / Ctrl+K / `/` Command-Palette Search modal (lazy-loads /search-index.json)
// 3. Active scroll-spy on right-rail "On this page" ToC + heading deep-link copy icons
// 4. "Copy Markdown" page utility button (fetches the generated .md twin)
// 5. Accessible tabbed quick-start snippets
// 6. Dark / Light theme toggle persisted in localStorage

(() => {
  "use strict";

  // ---------- 1. Theme toggle ----------
  const root = document.documentElement;
  function syncThemeMeta() {
    const isLight = root.dataset.theme === "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isLight ? "#f7f8fa" : "#0b0d10");
  }
  syncThemeMeta();

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      try {
        localStorage.setItem("rtci-theme", next);
      } catch (_) {
        // Storage unavailable in private mode.
      }
      syncThemeMeta();
    });
  });

  // ---------- 2. 1-click Copy buttons on all code blocks ----------
  async function copyText(str) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(str);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  document.querySelectorAll("pre").forEach((pre) => {
    const code = pre.querySelector("code");
    if (!code || pre.querySelector(".code-copy")) return;
    if (pre.classList.contains("no-copy")) return;
    pre.classList.add("has-copy");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "code-copy";
    btn.setAttribute("aria-label", "Copy code to clipboard");
    btn.textContent = "Copy";
    btn.addEventListener("click", async () => {
      try {
        await copyText(code.textContent || "");
        btn.textContent = "Copied";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("copied");
        }, 1600);
      } catch (_) {
        btn.textContent = "Failed";
        setTimeout(() => {
          btn.textContent = "Copy";
        }, 1600);
      }
    });
    pre.appendChild(btn);
  });

  // ---------- 3. Copy Markdown page utility ----------
  document.querySelectorAll("[data-copy-md]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const url = btn.getAttribute("data-copy-md");
      if (!url) return;
      const orig = btn.textContent;
      btn.textContent = "Copying…";
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await copyText(await res.text());
        btn.textContent = "Copied Markdown";
        btn.classList.add("copied");
      } catch (_) {
        btn.textContent = "Copy failed";
      }
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove("copied");
      }, 1800);
    });
  });

  // ---------- 4. Heading anchor links + Right-rail ToC scroll-spy ----------
  const article = document.querySelector(".article");
  if (article) {
    article.querySelectorAll("h2[id], h3[id]").forEach((h) => {
      if (h.querySelector(".heading-anchor")) return;
      const a = document.createElement("a");
      a.className = "heading-anchor";
      a.href = `#${h.id}`;
      a.setAttribute("aria-label", `Link to section ${h.textContent || h.id}`);
      a.textContent = "#";
      a.addEventListener("click", () => {
        const full = `${location.origin}${location.pathname}#${h.id}`;
        copyText(full).catch(() => {});
      });
      h.appendChild(a);
    });
  }

  const tocLinks = Array.from(document.querySelectorAll(".toc a[href^='#']"));
  if (tocLinks.length > 0 && "IntersectionObserver" in globalThis) {
    const byId = new Map();
    const targets = [];
    for (const link of tocLinks) {
      const id = decodeURIComponent(link.getAttribute("href").slice(1));
      const el = document.getElementById(id);
      if (el) {
        byId.set(id, link);
        targets.push(el);
      }
    }
    if (targets.length > 0) {
      let currentId = targets[0].id;
      const setActive = (id) => {
        if (!byId.has(id)) return;
        currentId = id;
        for (const [k, a] of byId.entries()) {
          a.classList.toggle("is-active", k === id);
        }
      };
      setActive(currentId);
      const visible = new Set();
      const obs = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) visible.add(e.target.id);
            else visible.delete(e.target.id);
          }
          if (visible.size > 0) {
            for (const el of targets) {
              if (visible.has(el.id)) {
                setActive(el.id);
                break;
              }
            }
          }
        },
        { rootMargin: "-80px 0px -65% 0px", threshold: 0 },
      );
      targets.forEach((el) => obs.observe(el));
    }
  }

  // ---------- 5. Accessible Quickstart Tabs ----------
  document.querySelectorAll("[data-tabs]").forEach((group) => {
    const buttons = Array.from(group.querySelectorAll("[role='tab']"));
    const panels = Array.from(group.querySelectorAll("[role='tabpanel']"));
    const activate = (idx) => {
      buttons.forEach((b, i) => {
        const on = i === idx;
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.classList.toggle("is-active", on);
      });
      panels.forEach((p, i) => {
        p.hidden = i !== idx;
      });
    };
    buttons.forEach((b, i) => {
      b.addEventListener("click", () => activate(i));
    });
  });

  // ---------- 6. Cmd+K / Ctrl+K / `/` Command Palette Search ----------
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const kbdHint = document.querySelector(".search-kbd");
  if (kbdHint && !isMac) kbdHint.textContent = "Ctrl K";

  let indexPromise = null;
  function loadSearchIndex() {
    if (!indexPromise) {
      indexPromise = fetch("/search-index.json")
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((list) =>
          list.map((e) => {
            const tl = (e.t || "").toLowerCase();
            return {
              u: e.u,
              p: e.p,
              t: e.t,
              x: e.x || "",
              k: e.k,
              d: e.d || "",
              tl,
              pl: (e.p || "").toLowerCase(),
              xl: (e.x || "").toLowerCase(),
              tw: tl.split(/[^a-z0-9_$]+/).filter(Boolean),
            };
          })
        )
        .catch((err) => {
          indexPromise = null;
          throw err;
        });
    }
    return indexPromise;
  }

  function scoreEntry(e, terms) {
    let total = 0;
    for (const term of terms) {
      let s = 0;
      if (e.tl === term) s += 60;
      else if (e.tw.includes(term)) s += 30;
      else if (e.tw.some((w) => w.startsWith(term))) s += 18;
      else if (e.tl.includes(term)) s += 10;
      if (e.pl.includes(term)) s += 5;
      if (e.xl.includes(term)) s += 2;
      if (s === 0) return 0;
      total += s;
    }
    return total + (e.k === "guide" ? 8 : 0);
  }

  let modal = null;
  let modalInput = null;
  let modalList = null;
  let modalMeta = null;
  let activeIdx = 0;
  let currentHits = [];

  const POPULAR = [
    {
      u: "/docs/getting-started",
      p: "Get Started",
      t: "Getting started",
      k: "guide",
      x: "Build your first peer-to-peer WebRTC connection in Rust",
    },
    {
      u: "/docs/cli",
      p: "Get Started",
      t: "CLI diagnostics (rtci-cli)",
      k: "guide",
      x: "Run rtci-cli doctor, turn-test, sdp-inspect, replay & bench",
    },
    {
      u: "/turn",
      p: "Servers & Edge Ops",
      t: "Drop-in coturn replacement",
      k: "guide",
      x: "Pure-Rust TURN/TURNS server with TLS 1.3 hot-reload & XDP offload",
    },
    {
      u: "/docs/formal-verification",
      p: "Security & Proofs",
      t: "193 Lean 4 formal theorems",
      k: "guide",
      x: "17/17 modules wired into rtci-oracle with 0 sorry & 0 custom axioms",
    },
    {
      u: "/docs/security",
      p: "Security & Proofs",
      t: "Security & external audit packet (#114)",
      k: "guide",
      x: "Entry-point matrix, 740 unsafe sites, 184 fuzz targets, 30/30 ASan+LSan",
    },
    {
      u: "/playground",
      p: "Interactive",
      t: "Live WebRTC & NAT Playground",
      k: "guide",
      x: "Test Cone/Symmetric NAT, SDP inspection & custom TURN/TURNS in your browser",
    },
  ];

  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderHits(hits, query) {
    currentHits = hits;
    activeIdx = 0;
    if (!modalList || !modalMeta) return;
    if (hits.length === 0) {
      modalMeta.textContent = `No matches for "${query}"`;
      modalList.innerHTML =
        `<li class="cmdk-empty">No results. Press Enter to open full search page.</li>`;
      return;
    }
    modalMeta.textContent = query
      ? `${hits.length} top matches · ↑↓ navigate · ↵ open · Esc close`
      : `Quick jumps · type to search 5,500+ guide sections & API symbols`;
    modalList.innerHTML = hits
      .map((h, i) => {
        const badge = h.k === "api" ? (h.d || "api") : "guide";
        const snip = h.x.length > 120 ? `${h.x.slice(0, 120)}…` : h.x;
        return `<li><a class="cmdk-item${i === 0 ? " is-selected" : ""}" href="${
          escHtml(h.u)
        }" data-idx="${i}">
          <span class="cmdk-row">
            <span class="cmdk-title">${escHtml(h.t)}</span>
            <span class="cmdk-badge cmdk-badge-${escHtml(h.k)}">${escHtml(badge)}</span>
          </span>
          <span class="cmdk-page">${escHtml(h.p)}</span>
          ${snip ? `<span class="cmdk-snip">${escHtml(snip)}</span>` : ""}
        </a></li>`;
      })
      .join("");
  }

  function updateSelected(nextIdx) {
    if (!modalList || currentHits.length === 0) return;
    activeIdx = (nextIdx + currentHits.length) % currentHits.length;
    modalList.querySelectorAll(".cmdk-item").forEach((el, i) => {
      const on = i === activeIdx;
      el.classList.toggle("is-selected", on);
      if (on) el.scrollIntoView({ block: "nearest" });
    });
  }

  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("cmdk-open");
  }

  function ensureModal() {
    if (modal) return;
    modal = document.createElement("div");
    modal.className = "cmdk-backdrop";
    modal.hidden = true;
    modal.innerHTML = `
      <div class="cmdk-dialog" role="dialog" aria-modal="true" aria-label="Search rtci documentation">
        <div class="cmdk-head">
          <span class="cmdk-icon" aria-hidden="true">⌕</span>
          <input class="cmdk-input" type="search" placeholder="Search guides, RFCs, structs, crates…" autocomplete="off" spellcheck="false" />
          <kbd class="cmdk-esc">Esc</kbd>
        </div>
        <div class="cmdk-meta"></div>
        <ul class="cmdk-list"></ul>
        <div class="cmdk-foot">
          <a class="cmdk-full" href="/search">Open full search page →</a>
          <span>↑↓ select · ↵ jump</span>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modalInput = modal.querySelector(".cmdk-input");
    modalList = modal.querySelector(".cmdk-list");
    modalMeta = modal.querySelector(".cmdk-meta");
    const fullLink = modal.querySelector(".cmdk-full");

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    modal.querySelector(".cmdk-esc").addEventListener("click", closeModal);

    let seq = 0;
    modalInput.addEventListener("input", async () => {
      const q = modalInput.value.trim();
      fullLink.href = q ? `/search?q=${encodeURIComponent(q)}` : "/search";
      if (!q) {
        renderHits(POPULAR, "");
        return;
      }
      const mySeq = ++seq;
      const terms = [...new Set(q.toLowerCase().split(/[^a-z0-9_$]+/).filter(Boolean))];
      if (terms.length === 0) {
        renderHits(POPULAR, "");
        return;
      }
      modalMeta.textContent = "Searching…";
      try {
        const index = await loadSearchIndex();
        if (mySeq !== seq) return;
        const scored = [];
        for (const e of index) {
          const s = scoreEntry(e, terms);
          if (s > 0) scored.push({ e, s });
        }
        scored.sort((a, b) => b.s - a.s);
        renderHits(scored.slice(0, 14).map((x) => x.e), q);
      } catch (_) {
        modalMeta.textContent = "Search index unavailable — press Enter for /search";
      }
    });

    modalInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        updateSelected(activeIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updateSelected(activeIdx - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const hit = currentHits[activeIdx];
        if (hit) {
          closeModal();
          location.href = hit.u;
        } else {
          const q = modalInput.value.trim();
          closeModal();
          location.href = q ? `/search?q=${encodeURIComponent(q)}` : "/search";
        }
      }
    });
  }

  function openModal(initialQuery) {
    ensureModal();
    modal.hidden = false;
    document.body.classList.add("cmdk-open");
    modalInput.value = initialQuery || "";
    if (!initialQuery) {
      renderHits(POPULAR, "");
    } else {
      modalInput.dispatchEvent(new Event("input"));
    }
    loadSearchIndex().catch(() => {});
    setTimeout(() => modalInput.focus(), 10);
  }

  const headerInput = document.getElementById("site-search-q");
  if (headerInput && !location.pathname.startsWith("/search")) {
    headerInput.addEventListener("focus", (e) => {
      if (globalThis.innerWidth > 560) {
        e.preventDefault();
        headerInput.blur();
        openModal(headerInput.value);
      }
    });
    const kbd = document.querySelector(".search-kbd");
    if (kbd) {
      kbd.style.cursor = "pointer";
      kbd.addEventListener("click", () => openModal(headerInput.value));
    }
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal && !modal.hidden) closeModal();
      else openModal("");
      return;
    }
    if (
      e.key === "/" &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !/INPUT|TEXTAREA|SELECT/.test(
        (document.activeElement && document.activeElement.tagName) || "",
      )
    ) {
      e.preventDefault();
      openModal("");
    }
  });
})();
