// fruit grove app — data is data/fruits.json (same json as Fruityvice /api/fruit/all; live api is blocked by cors from localhost)

const DATA_URL = "data/fruits.json";
const SKELETON_COUNT = 8; // how many fake cards to show while loading
const SEARCH_DEBOUNCE_MS = 120; // dont run search on every single keypress
const INTERACTION_DELAY_MS = 1000; // wait 1 sec before showing results after search/sort (loading feel)

// emoji map - fruityvice image urls didnt work for me so i used these
const FRUIT_EMOJI = {
  persimmon: "\ud83c\udf4a",
  strawberry: "\ud83c\udf53",
  banana: "\ud83c\udf4c",
  tomato: "\ud83c\udf45",
  pear: "\ud83c\udf50",
  durian: "\ud83c\udf4a",
  blackberry: "\ud83e\uded0",
  lingonberry: "\ud83e\uded0",
  kiwi: "\ud83e\udd65",
  lychee: "\ud83c\udf52",
  pineapple: "\ud83c\udf4d",
  fig: "\ud83c\udf47",
  gooseberry: "\ud83e\uded0",
  passionfruit: "\ud83c\udf48",
  plum: "\ud83c\udf51",
  orange: "\ud83c\udf4a",
  greenapple: "\ud83c\udf4f",
  raspberry: "\ud83e\uded0",
  watermelon: "\ud83c\udf49",
  lemon: "\ud83c\udf4b",
  mango: "\ud83e\udd6d",
  blueberry: "\ud83e\uded0",
  apple: "\ud83c\udf4e",
  guava: "\ud83c\udf4a",
  apricot: "\ud83c\udf51",
  melon: "\ud83c\udf48",
  tangerine: "\ud83c\udf4a",
  pitahaya: "\ud83c\udf53",
  lime: "\ud83c\udf4b",
  pomegranate: "\ud83c\udf53",
  dragonfruit: "\ud83c\udf53",
  grape: "\ud83c\udf47",
  morus: "\ud83c\udf47",
  feijoa: "\ud83e\udd65",
  avocado: "\ud83e\udd51",
  kiwifruit: "\ud83e\udd65",
  cranberry: "\ud83e\uded0",
  cherry: "\ud83c\udf52",
  peach: "\ud83c\udf51",
  jackfruit: "\ud83c\udf4d",
  hornedmelon: "\ud83c\udf48",
  hazelnut: "\ud83c\udf30",
  pomelo: "\ud83c\udf4a",
  mangosteen: "\ud83c\udf51",
  pumpkin: "\ud83c\udf83",
  japanesepersimmon: "\ud83c\udf4a",
  papaya: "\ud83c\udf47",
  annona: "\ud83c\udf4d",
  ceylongooseberry: "\ud83e\uded0",
};

const FRUIT_EMOJI_FALLBACK = [
  "\ud83c\udf4e",
  "\ud83c\udf4f",
  "\ud83c\udf4a",
  "\ud83c\udf4b",
  "\ud83c\udf4c",
  "\ud83c\udf4d",
  "\ud83c\udf47",
  "\ud83c\udf48",
  "\ud83c\udf49",
  "\ud83c\udf50",
  "\ud83c\udf51",
  "\ud83c\udf52",
  "\ud83c\udf53",
  "\ud83e\uded0",
  "\ud83e\udd65",
  "\ud83e\udd6d",
  "\ud83e\udd51",
  "\ud83c\udf45",
  "\ud83c\udf83",
];

// grab elements from the html
const resultsEl = document.getElementById("results");
const statusEl = document.getElementById("status");
const searchInput = document.getElementById("search");
const sortSelect = document.getElementById("sort");

let allFruits = null; // holds the json array after we load it once
let searchTimer = null;
let waitTimer = null;

// helper for sorting numbers (nutrition fields can be weird sometimes)
const num = (v) => (typeof v === "number" && !Number.isNaN(v) ? v : 0);

// pick an emoji for the card - lookup table or random-ish fallback from name
const fruitEmoji = (name) => {
  const key = String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (FRUIT_EMOJI[key]) return FRUIT_EMOJI[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return FRUIT_EMOJI_FALLBACK[Math.abs(hash) % FRUIT_EMOJI_FALLBACK.length];
};

// search box - checks name, family, genus
const filterFruits = (list, searchText) => {
  const q = searchText.trim().toLowerCase();
  if (!q) return list.slice();
  return list.filter((f) => {
    const name = (f.name ?? "").toLowerCase();
    const family = (f.family ?? "").trim().toLowerCase();
    const genus = (f.genus ?? "").toLowerCase();
    return name.includes(q) || family.includes(q) || genus.includes(q);
  });
};

// sort dropdown values match the case names below
const sortFruits = (list, how) => {
  const copy = [...list];
  const byName = (a, b) => (a.name ?? "").localeCompare(b.name ?? "", undefined, { sensitivity: "base" });

  switch (how) {
    case "name-desc":
      copy.sort((a, b) => byName(b, a));
      break;
    case "calories-asc":
      copy.sort((a, b) => num(a.nutritions?.calories) - num(b.nutritions?.calories));
      break;
    case "calories-desc":
      copy.sort((a, b) => num(b.nutritions?.calories) - num(a.nutritions?.calories));
      break;
    case "sugar-asc":
      copy.sort((a, b) => num(a.nutritions?.sugar) - num(b.nutritions?.sugar));
      break;
    case "sugar-desc":
      copy.sort((a, b) => num(b.nutritions?.sugar) - num(a.nutritions?.sugar));
      break;
    case "name-asc":
    default:
      copy.sort((a, b) => byName(a, b));
  }
  return copy;
};

// little text under the toolbar ("showing x fruits")
const setStatus = (msg) => {
  statusEl.textContent = msg ?? "";
};

// tells screen readers we are busy + adds css class for skeleton
const setLoading = (isBusy) => {
  resultsEl.classList.toggle("is-loading", isBusy);
  resultsEl.setAttribute("aria-busy", String(isBusy));
};

const skeletonHtml = `
  <div class="skeleton-card__thumb skeleton-card__thumb--spin" aria-hidden="true"><span class="skeleton-spinner"></span></div>
  <div class="skeleton-card__lines">
    <div class="skeleton-block skeleton-line skeleton-line--medium"></div>
    <div class="skeleton-block skeleton-line skeleton-line--short"></div>
    <div class="skeleton-block skeleton-line skeleton-line--tiny"></div>
  </div>
`;

// fake cards + spinner while waiting
const showSkeleton = () => {
  const ul = document.createElement("ul");
  ul.className = "card-grid";
  for (let k = 0; k < SKELETON_COUNT; k++) {
    const li = document.createElement("li");
    li.className = "skeleton-card";
    li.setAttribute("aria-hidden", "true");
    li.innerHTML = skeletonHtml;
    ul.appendChild(li);
  }
  resultsEl.replaceChildren(ul);
  setLoading(true);
  setStatus("Loading fruits…");
};

// errors or "no results" message
const showMessage = (extraClass, msg) => {
  const box = document.createElement("div");
  box.className = extraClass ? `message ${extraClass}` : "message";
  box.textContent = msg;
  box.setAttribute("role", "status");
  resultsEl.replaceChildren(box);
  setLoading(false);
};

// one fruit card in the list
const makeCard = (fruit) => {
  const n = fruit.nutritions ?? {};
  const li = document.createElement("li");
  li.className = "card";

  const pic = document.createElement("div");
  pic.className = "card__media card__media--empty";
  pic.textContent = fruitEmoji(fruit.name);
  pic.title = fruit.name ?? "";
  pic.setAttribute("aria-hidden", "true");

  const body = document.createElement("div");
  body.className = "card__body";

  const h2 = document.createElement("h2");
  h2.className = "card__title";
  h2.textContent = fruit.name ?? "Unknown";

  const sub = document.createElement("p");
  sub.className = "card__meta";
  const bits = [fruit.family?.trim(), fruit.genus].filter(Boolean);
  sub.textContent = bits.length ? bits.join(" · ") : "—";

  const dl = document.createElement("dl");
  dl.className = "card__nutrition";

  const rows = [
    ["Calories", n.calories != null ? String(n.calories) : "—", ""],
    ["Sugar", n.sugar != null ? String(n.sugar) : "—", " g"],
    ["Carbs", n.carbohydrates != null ? String(n.carbohydrates) : "—", " g"],
    ["Protein", n.protein != null ? String(n.protein) : "—", " g"],
  ];
  for (const [label, val, unit] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = `${val}${unit}`;
    dl.append(dt, dd);
  }

  body.append(h2, sub, dl);
  li.append(pic, body);
  return li;
};

// redraw the whole grid
const drawFruits = (arr) => {
  if (arr.length === 0) {
    showMessage(
      "",
      "No fruits match your search. Try another word or clear the box to see everything.",
    );
    setStatus("");
    return;
  }

  const ul = document.createElement("ul");
  ul.className = "card-grid";
  for (const item of arr) {
    ul.appendChild(makeCard(item));
  }
  resultsEl.replaceChildren(ul);
  setLoading(false);
  setStatus(`Showing ${arr.length} fruit${arr.length === 1 ? "" : "s"}`);
};

// run filter + sort + draw (main update)
const refresh = () => {
  if (!allFruits) return;
  const filtered = filterFruits(allFruits, searchInput.value);
  const sorted = sortFruits(filtered, sortSelect.value);
  drawFruits(sorted);
};

// show skeleton first, then wait INTERACTION_DELAY_MS, then actually refresh
const refreshAfterWait = () => {
  if (!allFruits) return;
  clearTimeout(waitTimer);
  showSkeleton();
  setStatus("Updating…");
  waitTimer = setTimeout(() => {
    waitTimer = null;
    refresh();
  }, INTERACTION_DELAY_MS);
};

// wrapper so search doesnt fire 100 times while typing
const debounce = (fn, ms) => () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fn, ms);
};

const onSearchInput = debounce(refreshAfterWait, SEARCH_DEBOUNCE_MS);

// page load - fetch json then fill the list
const start = async () => {
  showSkeleton();
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error(`Could not load (${res.status})`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error("Bad data");
    allFruits = data;
    refresh();
  } catch (err) {
    const msg =
      err?.message ??
      "Missing data/fruits.json — add that file (copy from Fruityvice GET /api/fruit/all).";
    showMessage("message--error", msg);
    setStatus("");
  }
};

// events
searchInput.addEventListener("input", onSearchInput);
sortSelect.addEventListener("change", refreshAfterWait);

void start().catch(() => {}); // just in case
