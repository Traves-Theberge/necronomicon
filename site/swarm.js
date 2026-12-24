// The swarm: one insect per project, read from the page, settling above its chapter.
import { createScene, lancet } from "./scene.js";

// A field of one million specks, split between languages in proportion to their repositories.
// Drawn a slice at a time, so it never holds up a frame.
async function growField(field) {
  const breath = () => new Promise((go) => (window.requestIdleCallback ?? setTimeout)(go));
  const canvas = field.querySelector("canvas"), ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, total = W * H;
  const langs = [...document.querySelectorAll("tr[data-language]")].map((r) => ({ name: r.dataset.language, count: Number(r.dataset.count) }));
  const sum = langs.reduce((n, l) => n + l.count, 0);
  const image = ctx.createImageData(W, H), px = new Uint32Array(image.data.buffer);
  const ink = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;
  let i = 0, upTo = 0;
  for (const [n, l] of langs.entries()) {
    const from = i;
    upTo += l.count;
    const end = n === langs.length - 1 ? total : Math.round((upTo / sum) * total);
    const base = n % 2 ? [150, 92, 88] : [214, 176, 158];
    const shades = Array.from({ length: 64 }, (_, k) => { const dim = 0.35 + (k / 63) * 0.65; return ink(...base.map((v) => Math.round(v * dim))); });
    while (i < end) {
      for (const stop = Math.min(end, i + 50_000); i < stop; i++) px[i] = shades[(Math.random() * 64) | 0];
      await breath();
    }
    if (((end - from) / total) * canvas.clientHeight > 34) {
      const tag = document.createElement("span");
      tag.textContent = l.name;
      tag.style.top = `calc(${(from / total) * 100}% + 0.5rem)`;
      field.append(tag);
    }
  }
  const bx = Math.round(W * 0.62), by = Math.round(H * 0.3), blood = Math.max(1, Math.round(Number(field.dataset.ppm)));
  for (let k = 0; k < blood; k++) px[by * W + bx + k] = ink(255, 40, 70);
  ctx.putImageData(image, 0, 0);
  const lens = document.createElement("canvas");
  lens.className = "lens";
  lens.width = lens.height = 21;
  lens.getContext("2d").drawImage(canvas, bx - 10, by - 10, 21, 21, 0, 0, 21, 21);
  lens.style.left = (bx / W) * 100 + "%";
  lens.style.top = (by / H) * 100 + "%";
  const name = document.createElement("span");
  name.className = "lens-name";
  name.textContent = "Blood, magnified";
  field.append(lens, name);
}
const field = document.querySelector(".field");
if (field) {
  field.hidden = false;
  new IntersectionObserver(([e], seen) => { if (e.isIntersecting) { seen.disconnect(); growField(field); } }, { rootMargin: "1200px" }).observe(field);
}

const rows = [...document.querySelectorAll(".tile")];

// A picture its project has since deleted gives way to the project's insect.
for (const img of document.querySelectorAll(".picture img")) {
  const replace = () => {
    const tile = img.closest(".tile");
    if (!tile) { img.closest(".plate")?.remove(); return; }
    const box = document.createElement("span");
    box.className = "picture";
    box.append(tile.querySelector(".specimen"));
    img.closest(".picture").replaceWith(box);
  };
  if (img.complete && img.currentSrc && !img.naturalWidth) replace(); else img.addEventListener("error", replace);
}

// Search
const box = document.getElementById("q");
box.parentElement.hidden = false;
const none = document.getElementById("no-match");
box.addEventListener("input", () => {
  const words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const r of rows) {
    const text = (r.textContent + " " + r.dataset.name + " " + r.dataset.style).toLowerCase();
    r.hidden = !words.every((w) => text.includes(w));
    if (!r.hidden) shown++;
  }
  for (const c of document.querySelectorAll(".chapter")) c.hidden = words.length > 0 && !c.querySelector(".tile:not([hidden])");
  none.hidden = shown > 0;
});

// Every tile is laid out once at full size before the ones out of view may be skipped, so chapter links land where they should.
let settling = 0, settledWidth = 0;
function settle() {
  if (innerWidth === settledWidth) return;
  settledWidth = innerWidth;
  document.documentElement.classList.remove("settled");
  clearTimeout(settling);
  settling = setTimeout(() => document.documentElement.classList.add("settled"), 400);
}
document.fonts.ready.then(settle);
addEventListener("resize", settle);

const canvas = document.getElementById("swarm");
const hero = canvas.parentElement;
const label = document.getElementById("swarm-label");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
let w = 0, h = 0, visible = true, frame = 0, last = 0, start = 0, calm = 0;
const pointer = { x: 0, y: 0, startle: false }, lean = { x: 0, y: 0, tx: 0, ty: 0 };

// Every project flies as its own insect. The more it is loved, the bigger it is.
const bugs = rows
  .map((tile) => {
    const svg = tile.querySelector(".specimen"), love = Number(tile.dataset.love);
    const get = (q) => [...svg.querySelectorAll(q)].map((p) => [new Path2D(p.getAttribute("d")), p.getAttribute("class")]);
    return {
      tile, love, name: tile.dataset.name, chapter: tile.dataset.chapter, href: tile.querySelector("a").href,
      hue: getComputedStyle(tile).getPropertyValue("--hue").trim(), art: { wings: get(".wings path"), body: get(":scope > path") },
      tier: love >= 30 ? 0 : love >= 3 ? 1 : 2, scale: 1, x: Math.random(), y: Math.random(), vx: 0, vy: 0, tx: 0, ty: 0,
      phase: Math.random() * 9, beat: 0, flap: 1, tilt: 0,
    };
  })
  .sort((a, b) => b.love - a.love);
// The smallest are drawn first, so the most loved stay on top.
const drawn = [...bugs].reverse();

/** Seats insects from the middle of a window outward. False when they do not all fit. */
function seat(group, n, sizes) {
  const { half } = lancet(n.w, n.h), cx = n.x + n.w / 2, cy = n.y + n.h * 0.6, placed = [];
  const most = (Math.hypot(n.w / 2, n.h * 0.6) / 3) ** 2;
  let from = 0, size = 0, fits = true;
  for (const b of group) {
    b.scale = sizes[b.tier];
    const bw = 27 * b.scale, bh = 18 * b.scale;
    // Same-sized insects never find a seat closer in than the last one did.
    if (b.scale !== size) { size = b.scale; from = 0; }
    let seated = false;
    for (let k = from; k < most && !seated; k++) {
      const d = 3 * Math.sqrt(k), x = cx + Math.cos(k * GOLDEN) * d, y = cy + Math.sin(k * GOLDEN) * d;
      if (y + bh / 2 > n.y + n.h - 6 || Math.abs(x - cx) + bw / 2 > half(y - bh / 2 - n.y) - 3) continue;
      if (placed.some((p) => Math.abs(p.tx - x) < 13.5 * (p.scale + size) && Math.abs(p.ty - y) < 9 * (p.scale + size))) continue;
      b.tx = x; b.ty = y; seated = true; from = k + 1;
    }
    if (!seated) { fits = false; from = most; b.tx = cx + (Math.random() - 0.5) * n.w * 0.7; b.ty = cy + (Math.random() - 0.4) * n.h * 0.5; }
    placed.push(b);
  }
  return fits;
}

function layout() {
  const box = hero.getBoundingClientRect(), nw = box.width, nh = box.height;
  for (const b of bugs) { b.x = w ? (b.x / w) * nw : b.x * nw; b.y = h ? (b.y / h) * nh : b.y * nh; }
  w = nw; h = nh;
  return [...hero.querySelectorAll("a[data-chapter]")].map((a) => {
    const r = a.querySelector(".nest").getBoundingClientRect();
    const n = { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height, hue: getComputedStyle(document.getElementById(a.dataset.chapter)).getPropertyValue("--hue").trim() };
    const group = bugs.filter((b) => b.chapter === a.dataset.chapter);
    for (const sizes of [[4, 2, 1], [3, 1.5, 1], [2, 1, 0.75], [2, 1, 0.5], [1.5, 0.75, 0.5], [1.5, 0.5, 0.375], [1, 0.375, 0.3]]) if (seat(group, n, sizes)) break;
    return n;
  });
}

let scene = createScene(canvas);
if (!scene) canvas.classList.add("unlit");

// Drops the drawing resolution when frames arrive late, and keeps that only if it helps.
const pace = { quality: 1, times: [], before: 0, done: false };
function sizeCanvas() {
  const density = Math.min(devicePixelRatio || 1, 2) * pace.quality;
  canvas.width = Math.round(w * density);
  canvas.height = Math.round(h * density);
}
function keepPace(ms) {
  if (pace.done || pace.times.push(ms) < 90) return;
  const typical = pace.times.sort((a, b) => a - b)[45];
  pace.times = [];
  if (pace.before && typical > pace.before * 0.88) { pace.quality /= 0.7; pace.done = true; sizeCanvas(); return; }
  if (typical < 9.5 || pace.quality < 0.5) { pace.done = true; return; }
  pace.before = typical;
  pace.quality *= 0.7;
  sizeCanvas();
}

function step(t, dt) {
  const wander = 1 - calm, drag = Math.pow(0.88, dt), ease = 1 - Math.pow(0.9, dt);
  for (const b of bugs) {
    b.vx += ((b.tx - b.x) * 0.012 * calm + Math.cos(t / 260 + b.phase * 7) * 0.64 * wander) * dt;
    b.vy += ((b.ty - b.y) * 0.012 * calm + Math.sin(t / 310 + b.phase * 5) * 0.64 * wander) * dt;
    if (pointer.startle) {
      const dx = b.x - pointer.x, dy = b.y - pointer.y, d = Math.hypot(dx, dy);
      if (d < 150) { b.vx += (dx / (d + 1)) * 16; b.vy += (dy / (d + 1)) * 16; }
    }
    b.vx *= drag; b.vy *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt;
    // In flight the wings beat fast. At rest they open and close like breathing.
    const speed = Math.min(1, Math.hypot(b.vx, b.vy) / 1.6);
    b.beat += (0.022 + speed * 0.62) * dt;
    b.flap = 1 - (0.5 - 0.5 * Math.cos(b.beat + b.phase)) * (0.16 + speed * 0.5);
    b.tilt += (Math.max(-0.45, Math.min(0.45, b.vx * 0.055)) - b.tilt) * ease;
  }
  pointer.startle = false;
  lean.x += (lean.tx - lean.x) * ease * 0.5;
  lean.y += (lean.ty - lean.y) * ease * 0.5;
}

function tick(t) {
  frame = 0;
  if (!visible || !scene) return;
  const ms = last ? t - last : 0, dt = Math.min(3, ms / 16.7);
  last = t;
  start ||= t;
  calm = Math.min(1, Math.max(0, (t - start - 900) / 2200));
  // Now and then one insect leaves its window and comes back.
  if (calm === 1 && bugs.length && Math.random() < 0.014 * dt) { const b = bugs[Math.floor(Math.random() * bugs.length)]; b.vx += (Math.random() - 0.5) * 44; b.vy -= 16 + Math.random() * 28; }
  step(t, dt);
  scene.draw(t / 1000, lean.x, lean.y);
  if (calm === 1 && ms) keepPace(ms);
  wake();
}
const wake = () => { if (!frame && visible && scene && !still.matches) frame = requestAnimationFrame(tick); };

function refresh() {
  const nests = layout();
  if (!scene) return;
  sizeCanvas();
  scene.paint(w, h, nests, drawn, Math.min(devicePixelRatio || 1, 2));
  last = 0;
  if (still.matches) for (const b of bugs) { b.x = b.tx; b.y = b.ty; b.vx = b.vy = b.tilt = 0; b.flap = 1; }
  scene.draw(still.matches ? 40 : performance.now() / 1000, lean.x, lean.y);
  wake();
}

let shown = null;
const nearest = (e) => {
  const box = hero.getBoundingClientRect();
  pointer.x = e.clientX - box.left;
  pointer.y = e.clientY - box.top;
  let best = null, bd = 9;
  for (const b of bugs) { const d = Math.hypot(b.x - pointer.x, b.y - pointer.y) - 9 * b.scale; if (d < bd) { bd = d; best = b; } }
  return best;
};
// Insects sit on top of the chapter links. Under a finger they are too small to choose, so there the link wins.
const aimed = (e) => (e.target === canvas || (e.pointerType !== "touch" && e.target.closest(".nest, a[data-chapter]")) ? nearest(e) : null);
if (scene) {
  hero.addEventListener("pointermove", (e) => {
    lean.tx = (e.clientX / innerWidth - 0.5) * -26;
    lean.ty = (e.clientY / innerHeight - 0.5) * -12;
    const b = aimed(e);
    canvas.style.cursor = b ? "pointer" : "";
    label.hidden = !b;
    if (!b) { shown = null; return; }
    if (b !== shown) {
      shown = b;
      label.textContent = b.name + (b.love ? `, ${b.love} ${b.love === 1 ? "star" : "stars"}` : "");
      label.className = "swarm-label " + b.chapter;
      const picture = b.tile.querySelector(".picture").cloneNode(true);
      picture.querySelector("img")?.removeAttribute("loading");
      label.append(picture);
    }
    const x = Math.max(8, Math.min(hero.clientWidth - label.offsetWidth - 8, b.x + 14));
    const y = Math.max(8, Math.min(hero.clientHeight - label.offsetHeight - 8, b.y - label.offsetHeight - 14));
    label.style.transform = `translate(${x}px, ${y}px)`;
  });
  hero.addEventListener("pointerleave", () => { label.hidden = true; });
  hero.addEventListener("click", (e) => {
    // The keyboard and modified clicks keep what the link under them does.
    const b = e.detail && !e.ctrlKey && !e.metaKey && !e.shiftKey ? aimed(e) : null;
    if (b) { e.preventDefault(); location.href = b.href; return; }
    if (e.target !== canvas) return;
    nearest(e);
    pointer.startle = true;
    wake();
  });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); scene = null; });
  canvas.addEventListener("webglcontextrestored", () => { scene = createScene(canvas); refresh(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }).observe(canvas);
  new ResizeObserver(refresh).observe(hero);
  still.addEventListener("change", refresh);
  document.fonts.ready.then(refresh);
}
