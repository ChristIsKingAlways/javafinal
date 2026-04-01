/**
 * ReelFind — searches OMDb (Open Movie Database).
 * https://www.omdbapi.com/
 */

// --- OMDb API (base URL + key) ---
const OMDB_API_KEY = "b829a766";
const OMDB_BASE = "https://www.omdbapi.com/";
const SKELETON_COUNT = 6;
const SEARCH_DEBOUNCE_MS = 350;
/** Shown on first load so the page isn’t empty — change to any title you like. */
const DEFAULT_STARTUP_QUERY = "Batman";

const resultsEl = document.getElementById("results");
const statusEl = document.getElementById("status");
const searchInput = document.getElementById("search");
const sortSelect = document.getElementById("sort");

/** Last successful search results (OMDb returns max 10 per request without &page=). */
let lastSearch = [];

const setStatus = (msg) => {
  statusEl.textContent = msg ?? "";
};

const setLoading = (on) => {
  resultsEl.classList.toggle("is-loading", on);
  resultsEl.setAttribute("aria-busy", String(on));
};

const skeletonCardHtml = `
  <div class="skeleton-poster"></div>
  <div class="skeleton-lines">
    <div class="skeleton-line skeleton-line--medium"></div>
    <div class="skeleton-line skeleton-line--short"></div>
  </div>
`;

const showSkeleton = () => {
  const wrap = document.createElement("div");
  const ul = document.createElement("ul");
  ul.className = "card-grid";
  for (let i = 0; i < SKELETON_COUNT; i++) {
    const li = document.createElement("li");
    li.className = "skeleton-card";
    li.setAttribute("aria-hidden", "true");
    li.innerHTML = skeletonCardHtml;
    ul.appendChild(li);
  }
  const spin = document.createElement("div");
  spin.className = "skeleton-spinner-wrap";
  spin.innerHTML = '<span class="skeleton-spinner" aria-hidden="true"></span><span>Loading…</span>';
  wrap.appendChild(ul);
  wrap.appendChild(spin);
  resultsEl.replaceChildren(wrap);
  setLoading(true);
};

const showMessage = (extraClass, text) => {
  const div = document.createElement("div");
  div.className = extraClass ? `message ${extraClass}` : "message";
  div.textContent = text;
  div.setAttribute("role", "status");
  resultsEl.replaceChildren(div);
  setLoading(false);
};

// Builds the request URL: ?s=search+terms&apikey=... (OMDb "search" endpoint)
const searchUrl = (query) =>
  `${OMDB_BASE}?s=${encodeURIComponent(query)}&apikey=${OMDB_API_KEY}`;

const parseYear = (yearStr) => {
  const m = String(yearStr ?? "").match(/\d{4}/);
  return m ? parseInt(m[0], 10) : 0;
};

const sortItems = (items, how) => {
  const copy = [...items];
  const byTitle = (a, b) =>
    (a.Title ?? "").localeCompare(b.Title ?? "", undefined, { sensitivity: "base" });

  switch (how) {
    case "title-desc":
      copy.sort((a, b) => byTitle(b, a));
      break;
    case "year-asc":
      copy.sort((a, b) => parseYear(a.Year) - parseYear(b.Year));
      break;
    case "year-desc":
      copy.sort((a, b) => parseYear(b.Year) - parseYear(a.Year));
      break;
    case "title-asc":
    default:
      copy.sort((a, b) => byTitle(a, b));
  }
  return copy;
};

const makeCard = (item) => {
  const li = document.createElement("li");
  li.className = "card";

  const posterWrap = document.createElement("div");
  posterWrap.className = "card__poster";

  const url = item.Poster && item.Poster !== "N/A" ? item.Poster : null;
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = item.Title ? `Poster: ${item.Title}` : "";
    img.loading = "lazy";
    img.addEventListener(
      "error",
      () => {
        img.remove();
        posterWrap.classList.add("card__poster--empty");
        posterWrap.textContent = "\ud83c\udfac";
      },
      { once: true },
    );
    posterWrap.appendChild(img);
  } else {
    posterWrap.classList.add("card__poster--empty");
    posterWrap.textContent = "\ud83c\udfac";
  }

  const body = document.createElement("div");
  body.className = "card__body";

  const h2 = document.createElement("h2");
  h2.className = "card__title";
  h2.textContent = item.Title ?? "Unknown title";

  const meta = document.createElement("p");
  meta.className = "card__meta";
  meta.textContent = item.Year ?? "—";

  const typeEl = document.createElement("span");
  typeEl.className = "card__type";
  typeEl.textContent = (item.Type ?? "title").toUpperCase();

  body.append(h2, meta, typeEl);
  li.append(posterWrap, body);
  return li;
};

const renderResults = (items) => {
  if (!items.length) {
    showMessage("", "No titles matched. Try different words.");
    setStatus("");
    return;
  }

  const ul = document.createElement("ul");
  ul.className = "card-grid";
  for (const item of items) {
    ul.appendChild(makeCard(item));
  }
  resultsEl.replaceChildren(ul);
  setLoading(false);
  const note = items.length >= 10 ? " (OMDb returns up to 10 per request)" : "";
  setStatus(`${items.length} result${items.length === 1 ? "" : "s"}${note}`);
};

const applySortAndDraw = () => {
  renderResults(sortItems(lastSearch, sortSelect.value));
};

let searchTimer = null;
const runSearch = async () => {
  const q = searchInput.value.trim();
  if (!q) {
    lastSearch = [];
    showMessage(
      "",
      "Type a movie or TV show name and pause — results come from OMDb.",
    );
    setStatus("");
    return;
  }

  showSkeleton();
  setStatus("Searching OMDb…");

  try {
    // <-- HERE: call the OMDb API over the network
    const res = await fetch(searchUrl(q));
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();

    if (data.Response === "False") {
      const err = data.Error ?? "Unknown error";
      if (/invalid api key/i.test(err)) {
        showMessage(
          "message--error",
          "OMDb rejected the API key. Confirm the activation email from OMDb, wait a few minutes, or paste a new key into OMDB_API_KEY in app.js.",
        );
      } else if (/too many results/i.test(err)) {
        showMessage(
          "",
          "Too many matches — type a more specific title.",
        );
      } else if (/not found/i.test(err)) {
        lastSearch = [];
        showMessage("", "No results for that search.");
        setStatus("");
      } else {
        showMessage("message--error", err);
      }
      setLoading(false);
      return;
    }

    lastSearch = Array.isArray(data.Search) ? data.Search : [];
    applySortAndDraw();
  } catch (e) {
    showMessage(
      "message--error",
      e?.message ?? "Network error — check your connection.",
    );
    setLoading(false);
  }
};

const debouncedSearch = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, SEARCH_DEBOUNCE_MS);
};

searchInput.addEventListener("input", debouncedSearch);
sortSelect.addEventListener("change", () => {
  if (lastSearch.length) applySortAndDraw();
});

// First paint: fill the page with a default OMDb search (not an empty state)
searchInput.value = DEFAULT_STARTUP_QUERY;
void runSearch();
