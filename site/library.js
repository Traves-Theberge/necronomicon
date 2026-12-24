// The library: finds projects as you type, and moves the books that match together.
import { createCard } from "./card.js";
import { createIndex } from "./search.js";

const library = document.getElementById("library");
const shelves = library.querySelector(".shelves");
const finder = library.querySelector(".finder");
const box = document.getElementById("q");
const scopes = document.getElementById("scope"), orders = document.getElementById("order");
const status = document.getElementById("found"), pictures = finder.querySelector(".next"), clearer = finder.querySelector(".clear");
const none = document.getElementById("no-match");
const chapters = [...document.querySelectorAll(".chapter")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const GLIDE = { duration: 420, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

const spines = new Map([...shelves.querySelectorAll(".book")].map((b) => [b.dataset.name, b]));
const books = [...document.querySelectorAll(".tile")].map((tile) => ({
  tile, spine: spines.get(tile.dataset.name), chapter: tile.dataset.chapter,
  name: tile.querySelector("b").textContent, owner: tile.querySelector("a + .quiet").textContent,
  about: tile.dataset.about ?? tile.querySelector("p:not(.love)")?.textContent ?? "",
  tags: tile.dataset.style, love: Number(tile.dataset.love),
  stars: Number(tile.dataset.stars), pushed: tile.dataset.pushed,
}));
const search = createIndex(books);
const placards = [...shelves.querySelectorAll(".placard")];
// Equal books keep the order the search gave them.
const ORDERS = { love: (a, b) => b.love - a.love, new: (a, b) => (a.pushed < b.pushed) - (a.pushed > b.pushed) };
const ribbons = [...finder.querySelectorAll('input[name="chapter"]')];
let words = new Set();
const bySpine = new Map(books.map((b) => [b.spine, b]));
const card = createCard(shelves, (spine) => bySpine.get(spine), () => words);

const inView = (r) => r.width > 0 && r.bottom > -100 && r.top < innerHeight + 100;
const rects = (items) => new Map(items.filter((el) => !el.hidden).map((el) => [el, el.getBoundingClientRect()]));

let leaving = [], gliding = [];
function settleNow() {
  for (const a of gliding) a.cancel();
  for (const el of leaving) { el.classList.remove("leaving"); el.removeAttribute("style"); el.hidden = true; }
  gliding = [];
  leaving = [];
}

/** Runs `change`, then plays every visible book from where it was to where it now stands. */
function rearrange(change) {
  const frame = shelves.getBoundingClientRect();
  if (still.matches || !shelves.animate || !inView(frame)) { settleNow(); change(); return; }
  const items = [...shelves.children];
  const before = rects(items.filter((el) => !leaving.includes(el)));
  settleNow();
  change();
  const after = rects(items), now = shelves.getBoundingClientRect();
  const play = (el, frames, timing) => { const a = el.animate(frames, timing); gliding.push(a); return a; };

  for (const [el, to] of after) {
    const from = before.get(el);
    if (!from) { if (inView(to)) play(el, [{ opacity: 0, transform: "translateY(1.5rem)" }, { opacity: 1, transform: "none" }], GLIDE); continue; }
    // Measured against the shelf, which may itself have moved on the screen.
    const dx = from.left - frame.left - (to.left - now.left), dy = from.top - frame.top - (to.top - now.top);
    if ((!inView(from) && !inView(to)) || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) continue;
    // Books from far down the case come in from just below the screen.
    const drop = Math.max(-innerHeight, Math.min(innerHeight, dy));
    play(el, [{ transform: `translate(${dx}px, ${drop}px)` }, { transform: "none" }], GLIDE);
  }
  for (const [el, from] of before) {
    if (after.has(el) || !inView(from)) continue;
    el.hidden = false;
    el.classList.add("leaving");
    el.style.left = `${from.left - frame.left}px`;
    el.style.top = `${from.top - frame.top - shelves.clientTop}px`;
    leaving.push(el);
    play(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(2.5rem)" }], { duration: 200, easing: "ease-in", fill: "forwards" });
  }
  // Only the part of the case on screen has a height worth showing.
  const most = Math.max(now.height, innerHeight - frame.top + 100);
  const tall = Math.min(frame.height, most);
  if (Math.abs(tall - now.height) > 1) play(shelves, [{ height: `${tall}px`, overflow: "clip" }, { height: `${now.height}px`, overflow: "clip" }], GLIDE);
  const mine = gliding;
  Promise.all(mine.map((a) => a.finished)).then(() => { if (gliding === mine) settleNow(); }, () => {});
}

function remember(query, scope, chapter, sort) {
  const url = new URL(location.href);
  for (const [key, value, usual] of [["q", query, ""], ["in", scope, "all"], ["chapter", chapter, "all"], ["sort", sort, "best"]]) {
    if (value === usual) url.searchParams.delete(key); else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

let last = "";
function update() {
  const query = box.value.trim(), scope = scopes.value, chapter = ribbons.find((r) => r.checked).value, sort = orders.value;
  const key = JSON.stringify([query, scope, chapter, sort]);
  if (key === last) return;
  last = key;
  card.hide();

  const { hits, words: matched } = search(query, scope);
  words = matched;
  const found = hits.map((h) => books[h.index]), shown = found.filter((b) => chapter === "all" || b.chapter === chapter);
  if (ORDERS[sort]) shown.sort(ORDERS[sort]);
  // Shelved by chapter, or in one run across all of them.
  const run = query !== "" || sort !== "best";
  const filtered = query !== "" || chapter !== "all";
  const counts = new Map();
  for (const b of found) counts.set(b.chapter, (counts.get(b.chapter) ?? 0) + 1);

  rearrange(() => {
    const place = new Map(shown.map((b, i) => [b, i]));
    for (const b of books) {
      b.spine.hidden = b.tile.hidden = !place.has(b);
      b.spine.style.order = run && place.has(b) ? place.get(b) : "";
    }
    for (const p of placards) p.hidden = run || (chapter !== "all" && p.dataset.chapter !== chapter);
    shelves.hidden = !shown.length;
    for (const c of chapters) c.hidden = filtered && !shown.some((b) => b.chapter === c.id);
  });

  for (const r of ribbons) {
    const n = r.value === "all" ? found.length : (counts.get(r.value) ?? 0);
    r.parentElement.querySelector(".count").textContent = n;
    r.parentElement.classList.toggle("bare", !n);
  }
  none.hidden = shown.length > 0;
  clearer.hidden = !filtered;
  pictures.hidden = !filtered || !shown.length;
  status.textContent = `${filtered ? `${shown.length} of ` : ""}${books.length} ${books.length === 1 ? "project" : "projects"}`;
  remember(query, scope, chapter, sort);
}

function clear() {
  box.value = "";
  scopes.value = "all";
  ribbons[0].checked = true;
  update();
}

// A shared link brings its search along.
const asked = new URLSearchParams(location.search);
box.value = asked.get("q") ?? box.value;
for (const [name, list] of [["in", scopes], ["sort", orders]]) if ([...list.options].some((o) => o.value === asked.get(name))) list.value = asked.get(name);
(ribbons.find((r) => r.value === asked.get("chapter")) ?? ribbons.find((r) => r.checked) ?? ribbons[0]).checked = true;
finder.hidden = false;

let waiting = 0;
finder.addEventListener("input", () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(update); });
clearer.addEventListener("click", () => { clear(); box.focus(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.target.closest?.('input:not([type="radio"]), textarea, select, [contenteditable]')) return;
  e.preventDefault();
  box.focus({ preventScroll: true });
  box.select();
  library.scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
});
// A link to a chapter the search has put away brings everything back first.
document.addEventListener("click", (e) => {
  const chapter = e.target.closest?.("a[data-chapter]")?.dataset.chapter;
  if (chapter && document.getElementById(chapter)?.hidden) clear();
}, true);
update();
