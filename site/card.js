// The card beside a book under the pointer: the project's GitHub cover, its description and its numbers.
import { highlight } from "./search.js";

const COVERS = "https://opengraph.githubassets.com";
const REST = 60_000; // GitHub limits how many covers one visitor may load, so a refusal earns it a pause.

/** `find` gives the project for a spine, and `matched` the words the search found. */
export function createCard(shelves, find, matched) {
  const card = document.createElement("div");
  card.id = "card";
  card.hidden = true;
  // Everything here is also in the chapters below, where screen readers and keyboards reach it.
  card.setAttribute("aria-hidden", "true");
  document.body.append(card);
  const make = (tag, className, ...content) => { const el = document.createElement(tag); el.className = className; el.append(...content); return el; };
  let current = null, waiting = 0, loading = 0, resumeAt = 0, at = "";

  function loadCover(book, frame) {
    const show = (src, fallback) => {
      const img = new Image();
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.onload = () => { if (current === book) frame.replaceChildren(img); };
      img.onerror = () => fallback?.();
      img.src = src;
    };
    const own = book.tile.querySelector(".picture img")?.src;
    const useOwn = () => { if (own && current === book) show(own); };
    if (Date.now() < resumeAt) { useOwn(); return; }
    // The day of the last push is part of the address, so a cached cover renews with the project.
    show(`${COVERS}/${book.pushed.slice(0, 10) || 1}/${book.tile.dataset.name}`, () => { resumeAt = Date.now() + REST; useOwn(); });
  }

  function place(spine) {
    const r = spine.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, gap = 14, edge = 8;
    let x = r.right + gap, y = r.top;
    if (x + w > innerWidth - edge) x = r.left - gap - w;
    // Too narrow for either side: above the book, or below it.
    if (x < edge) { x = Math.max(edge, Math.min(innerWidth - w - edge, r.left + r.width / 2 - w / 2)); y = r.top - gap - h >= edge ? r.top - gap - h : r.bottom + gap; }
    card.style.left = `${x}px`;
    card.style.top = `${Math.max(edge, Math.min(innerHeight - h - edge, y))}px`;
  }

  function show(spine, touch) {
    const book = find(spine);
    if (!book) return;
    current = book;
    const frame = make("div", "cover", book.tile.querySelector(".specimen").cloneNode(true));
    const about = make("p", "about");
    for (const [piece, hit] of highlight(book.about, matched())) about.append(hit ? make("mark", "", piece) : piece);
    const facts = [book.stars ? `${book.stars.toLocaleString("en")} ${book.stars === 1 ? "star" : "stars"}` : "", book.pushed ? `updated ${book.pushed.slice(0, 10)}` : ""].filter(Boolean).join(", ");
    card.replaceChildren(frame, make("h3", "", book.name), make("p", "quiet", `by ${book.owner}`));
    if (book.about) card.append(about);
    if (facts) card.append(make("p", "love", facts));
    if (touch) card.append(make("p", "quiet", "Tap the book again to open it."));
    card.className = book.chapter;
    card.hidden = false;
    place(spine);
    clearTimeout(loading);
    loading = setTimeout(loadCover, 180, book, frame);
  }

  function hide() {
    clearTimeout(waiting);
    clearTimeout(loading);
    current = null;
    card.hidden = true;
  }

  const spineOf = (e) => e.target.closest?.(".book:not(.leaving)");
  shelves.addEventListener("pointermove", (e) => {
    // Browsers also report a move when books slide under a pointer that rests. Only a real one counts.
    const now = `${e.clientX},${e.clientY}`;
    if (e.pointerType === "touch" || now === at) return;
    at = now;
    const spine = spineOf(e);
    if (!spine || find(spine) === current) return;
    clearTimeout(waiting);
    // The first card waits for the pointer to rest. After that they follow it.
    waiting = setTimeout(show, card.hidden ? 140 : 40, spine, false);
  });
  shelves.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") hide(); });
  // A finger cannot hover, so the first tap shows the card and the second opens the project.
  shelves.addEventListener("click", (e) => {
    const spine = spineOf(e);
    if (e.pointerType !== "touch" || !spine || find(spine) === current) return;
    e.preventDefault();
    show(spine, true);
  });
  document.addEventListener("click", (e) => { if (current && !shelves.contains(e.target)) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  addEventListener("scroll", hide, { passive: true });
  return { hide };
}
