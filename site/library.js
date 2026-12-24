// The library: finds projects as you type, and moves the books that match together.
import { createIndex, highlight } from "./search.js";

const library = document.getElementById("library");
const shelves = library.querySelector(".shelves");
const finder = library.querySelector(".finder");
const box = document.getElementById("q");
const status = document.getElementById("found");
const none = document.getElementById("no-match");
const chapters = [...document.querySelectorAll(".chapter")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const FEW = 12; // With this many books or fewer, they turn to show their covers.
const GLIDE = { duration: 420, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

const spines = new Map([...shelves.querySelectorAll(".book")].map((b) => [b.dataset.name, b]));
const books = [...document.querySelectorAll(".tile")].map((tile) => ({
  tile, spine: spines.get(tile.dataset.name), chapter: tile.dataset.chapter,
  name: tile.querySelector("b").textContent, owner: tile.querySelector("a + .quiet").textContent,
  about: tile.dataset.about ?? tile.querySelector("p:not(.love)")?.textContent ?? "",
  tags: tile.dataset.style, love: Number(tile.dataset.love),
}));
const search = createIndex(books);
const placards = [...shelves.querySelectorAll(".placard")];
const picked = (name) => finder.querySelector(`input[name="${name}"]:checked`).value;

/** Writes a book's cover, with the words that matched marked. */
function drawCover(book, words, scope) {
  let cover = book.spine.querySelector(".cover");
  if (!cover) {
    cover = document.createElement("span");
    cover.className = "cover";
    book.spine.firstElementChild.append(cover);
  }
  const write = (tag, text, marked) => {
    const line = document.createElement(tag);
    for (const [piece, hit] of highlight(text, words)) {
      if (!hit || !marked) { line.append(piece); continue; }
      const mark = document.createElement("mark");
      mark.textContent = piece;
      line.append(mark);
    }
    return line;
  };
  cover.replaceChildren(write("b", book.name, scope !== "about"), write("span", book.about || `By ${book.owner}`, book.about && scope !== "name"));
}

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
  const items = [...placards, ...spines.values()];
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
    if ((!inView(from) && !inView(to)) || (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(from.width - to.width) < 1)) continue;
    // Books from far down the case come in from just below the screen.
    const drop = Math.max(-innerHeight, Math.min(innerHeight, dy));
    const start = { transform: `translate(${dx}px, ${drop}px)` }, end = { transform: "none" };
    // A cover opens out from the width of its spine.
    if (to.width - from.width > 1) { start.clipPath = `inset(-2rem ${to.width - from.width}px -2rem 0)`; end.clipPath = "inset(-2rem -1rem -2rem 0)"; }
    play(el, [start, end], GLIDE);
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

function remember(query, scope, chapter) {
  const url = new URL(location.href);
  for (const [key, value, usual] of [["q", query, ""], ["in", scope, "all"], ["chapter", chapter, "all"]]) {
    if (value === usual) url.searchParams.delete(key); else url.searchParams.set(key, value);
  }
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}

let last = "";
function update() {
  const query = box.value.trim(), scope = picked("in"), chapter = picked("chapter");
  const key = JSON.stringify([query, scope, chapter]);
  if (key === last) return;
  last = key;

  const { hits, words } = search(query, scope);
  const found = hits.map((h) => books[h.index]), shown = found.filter((b) => chapter === "all" || b.chapter === chapter);
  const filtered = query !== "" || chapter !== "all", few = filtered && shown.length <= FEW;
  const counts = new Map();
  for (const b of found) counts.set(b.chapter, (counts.get(b.chapter) ?? 0) + 1);

  if (few) for (const b of shown) drawCover(b, words, scope);
  rearrange(() => {
    const place = new Map(shown.map((b, i) => [b, i]));
    for (const b of books) {
      b.spine.hidden = b.tile.hidden = !place.has(b);
      // The best match stands first. Without a query the books keep their chapters.
      b.spine.style.order = query && place.has(b) ? place.get(b) : "";
    }
    for (const p of placards) p.hidden = query !== "" || (chapter !== "all" && p.dataset.chapter !== chapter);
    shelves.classList.toggle("open", few);
    shelves.hidden = !shown.length;
    for (const c of chapters) c.hidden = filtered && !shown.some((b) => b.chapter === c.id);
  });

  for (const input of finder.querySelectorAll('input[name="chapter"]')) {
    const n = input.value === "all" ? found.length : (counts.get(input.value) ?? 0);
    input.parentElement.querySelector(".count").textContent = n;
    input.parentElement.classList.toggle("bare", !n);
  }
  none.hidden = shown.length > 0;
  status.hidden = !shown.length;
  status.querySelector(".next").hidden = !filtered;
  status.firstElementChild.textContent = `${filtered ? `${shown.length} of ` : ""}${books.length} ${books.length === 1 ? "project" : "projects"}`;
  remember(query, scope, chapter);
}

function clear() {
  box.value = "";
  for (const input of finder.querySelectorAll('input[value="all"]')) input.checked = true;
  update();
}

// A shared link brings its search along.
const asked = new URLSearchParams(location.search);
box.value = asked.get("q") ?? box.value;
for (const name of ["in", "chapter"]) {
  const input = [...finder.querySelectorAll(`input[name="${name}"]`)].find((i) => i.value === asked.get(name));
  if (input) input.checked = true;
}
finder.hidden = false;

let waiting = 0;
finder.addEventListener("input", () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(update); });
for (const b of library.querySelectorAll(".clear")) b.addEventListener("click", () => { clear(); box.focus(); });
// A link to a chapter the search has put away brings everything back first.
document.addEventListener("click", (e) => {
  const chapter = e.target.closest?.("a[data-chapter]")?.dataset.chapter;
  if (chapter && document.getElementById(chapter)?.hidden) clear();
}, true);
update();
