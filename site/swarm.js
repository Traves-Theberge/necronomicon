// The swarm: one insect per project, read from the page, settling above its chapter.
(() => {
  // A field of one million specks, split between languages in proportion to their repositories.
  const field = document.querySelector(".field");
  if (field) {
    field.hidden = false;
    const canvas = field.querySelector("canvas"), ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height, total = W * H;
    const langs = [...document.querySelectorAll("tr[data-language]")].map((r) => ({ name: r.dataset.language, count: Number(r.dataset.count) }));
    const sum = langs.reduce((n, l) => n + l.count, 0);
    const px = ctx.createImageData(W, H);
    let i = 0, upTo = 0;
    langs.forEach((l, n) => {
      const from = i;
      upTo += l.count;
      const end = n === langs.length - 1 ? total : Math.round((upTo / sum) * total);
      const base = n % 2 ? [150, 92, 88] : [214, 176, 158];
      for (; i < end; i++) {
        const dim = 0.35 + Math.random() * 0.65;
        px.data.set([base[0] * dim, base[1] * dim, base[2] * dim, 255], i * 4);
      }
      if (((end - from) / total) * canvas.clientHeight > 34) {
        const tag = document.createElement("span");
        tag.textContent = l.name;
        tag.style.top = `calc(${(from / total) * 100}% + 0.5rem)`;
        field.append(tag);
      }
    });
    const bx = Math.round(W * 0.62), by = Math.round(H * 0.3), blood = Math.max(1, Math.round(Number(field.dataset.ppm)));
    for (let k = 0; k < blood; k++) px.data.set([255, 40, 70, 255], (by * W + bx + k) * 4);
    ctx.putImageData(px, 0, 0);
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

  const rows = [...document.querySelectorAll(".tile")];

  // A picture its project has since deleted gives way to the project's insect.
  for (const img of document.querySelectorAll(".picture img")) {
    const replace = () => {
      const tile = img.closest(".tile");
      if (!tile) { img.closest(".plate")?.remove(); return; }
      const box = document.createElement("span");
      box.className = "picture";
      box.append(tile.querySelector(".name .specimen"));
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

  const canvas = document.getElementById("swarm");
  const hero = canvas.parentElement;
  const label = document.getElementById("swarm-label");
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const CELL = 2; // CSS pixels per drawn pixel
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  let w = 0, h = 0, visible = true, frame = 0, last = 0, start = 0;
  const pointer = { x: -999, y: -999 };

  const paths = (tile) => {
    const svg = tile.querySelector(".specimen");
    const get = (q) => [...svg.querySelectorAll(q)].map((p) => [new Path2D(p.getAttribute("d")), p.getAttribute("class")]);
    return { wings: get(".wings path"), body: get(":scope > path") };
  };
  // Loved projects fly as their full insect, the rest as small ones.
  const bugs = rows
    .map((r) => ({ name: r.dataset.name, chapter: r.dataset.chapter, love: Number(r.dataset.love), href: r.querySelector("a").href, tile: r, hue: getComputedStyle(r).getPropertyValue("--hue").trim() }))
    .sort((a, b) => b.love - a.love)
    .map((b) => {
      const scale = b.love >= 30 ? 2 : b.love >= 3 ? 1 : 0;
      const s = b.love ? 2 : 1;
      return { ...b, scale, full: scale, s, art: scale ? paths(b.tile) : null, bw: scale ? 26 * scale : 6 + 3 * s, bh: scale ? 17 * scale : 5 + 2 * s, x: Math.random(), y: Math.random(), vx: 0, vy: 0, phase: Math.random() * 9, tx: 0, ty: 0 };
    });

  function layout() {
    const box = hero.getBoundingClientRect();
    const nw = Math.ceil(box.width / CELL), nh = Math.ceil(box.height / CELL);
    for (const b of bugs) { b.x = w ? (b.x / w) * nw : b.x * nw; b.y = h ? (b.y / h) * nh : b.y * nh; }
    canvas.width = w = nw;
    canvas.height = h = nh;
    for (const a of hero.querySelectorAll("a[data-chapter]")) {
      const n = a.querySelector(".nest").getBoundingClientRect();
      const rx = n.width / 2 / CELL, ry = n.height / 2 / CELL;
      const cx = (n.left - box.left) / CELL + rx, cy = (n.top - box.top) / CELL + ry * 1.18;
      const placed = [];
      for (const b of bugs) {
        if (b.chapter !== a.dataset.chapter) continue;
        // On small screens the biggest insects shrink to fit their window.
        b.scale = Math.min(b.full, rx > 44 ? 2 : 1);
        if (b.scale) { b.bw = 26 * b.scale; b.bh = 17 * b.scale; }
        // Walk outward until there is a free seat inside the window, or share one if it is full.
        let seated = false;
        for (let k = 0; k < 6000 && !seated; k++) {
          const d = 1.4 * Math.sqrt(k), tx = cx + Math.cos(k * GOLDEN) * d, ty = cy + Math.sin(k * GOLDEN) * d;
          if (Math.abs(tx - cx) + b.bw / 2 > rx || Math.abs(ty - cy) + b.bh / 2 > ry * 0.8) continue;
          if (placed.some((p) => Math.abs(p.tx - tx) < (p.bw + b.bw) / 2 && Math.abs(p.ty - ty) < (p.bh + b.bh) / 2)) continue;
          b.tx = tx; b.ty = ty; seated = true;
        }
        if (!seated) { b.tx = cx + (Math.random() - 0.5) * rx * 1.6; b.ty = cy + (Math.random() - 0.5) * ry * 1.4; }
        placed.push(b);
      }
    }
  }

  // The scene behind the swarm: a dithered blood moon, a skyline of spires, and a cathedral whose
  // six lit windows are the chapters. Drawn once per resize.
  const scene = document.createElement("canvas");
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const seeded = (n) => () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);

  function drawScene() {
    scene.width = w; scene.height = h;
    const c = scene.getContext("2d");
    const nests = [...hero.querySelectorAll("a[data-chapter]")].map((a) => {
      const box = hero.getBoundingClientRect(), n = a.querySelector(".nest").getBoundingClientRect();
      return { x: Math.round((n.left - box.left) / CELL), y: Math.round((n.top - box.top) / CELL), w: Math.round(n.width / CELL), h: Math.round(n.height / CELL), hue: getComputedStyle(document.getElementById(a.dataset.chapter)).getPropertyValue("--hue").trim() };
    });
    const eaves = Math.min(...nests.map((n) => n.y));
    const narrow = w < 330;

    // Sky and moon
    const px = c.createImageData(w, h);
    const sky = ["#07060c", "#120914", "#260a16", "#420d18", "#5f1019"].map(rgb);
    const lit = ["#3d0a14", "#7a111d", "#b01c28", "#d63a37", "#f0785a"].map(rgb);
    const mx = w * (narrow ? 0.86 : 0.8), my = narrow ? w * 0.13 : h * 0.27, mr = narrow ? w * 0.24 : Math.min(w * 0.3, h * 0.25);
    const pits = [[-0.35, -0.2, 0.24], [0.28, 0.3, 0.3], [0.1, -0.5, 0.15], [-0.15, 0.45, 0.17], [0.55, -0.15, 0.13]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - mx) / mr, dy = (y - my) / mr, d = Math.hypot(dx, dy), noise = BAYER[(y & 3) * 4 + (x & 3)];
      let ramp = sky, v = Math.pow(y / Math.max(1, eaves + 30), 2) * 3.6 + Math.max(0, 1 - (d - 1) / 1.1) * 1.5;
      if (d < 1) {
        ramp = lit;
        v = 3.9 - d * d * 1.6 - Math.max(0, dx + dy) * 0.9;
        for (const [a, b, r] of pits) v -= Math.max(0, 1 - Math.hypot(dx - a, dy - b) / r) * 1.7;
      }
      const lo = Math.max(0, Math.min(4, Math.floor(v + noise)));
      px.data.set(ramp[lo], (y * w + x) * 4);
      px.data[(y * w + x) * 4 + 3] = 255;
    }
    c.putImageData(px, 0, 0);

    // Spires, far then near
    const spire = (x, base, half, tall, roof) => {
      c.fillRect(x - half, base - tall, half * 2 + 1, tall + h);
      for (let i = 0; i <= roof; i++) { const k = Math.floor(half * (1 - i / roof) + (i < 2 ? 1 : 0)); c.fillRect(x - k, base - tall - i, k * 2 + 1, 1); }
      c.fillRect(x, base - tall - roof - 6, 1, 6);
      c.fillRect(x - 1, base - tall - roof - 4, 3, 1);
    };
    const random = seeded(1928);
    for (const [ink, step, reach] of [["#2b0a14", 26, 0.62], ["#17080f", 34, 0.4]]) {
      for (let x = -10; x < w + 20; x += step * (0.5 + random() * 0.8)) {
        const half = 4 + Math.floor(random() * 8), tall = Math.floor(random() * eaves * 0.3 * reach), roof = Math.floor(half * (2.4 + random() * 2.4) * (reach + 0.3));
        c.fillStyle = ink;
        spire(Math.round(x), eaves + 8, half, tall, roof);
        if (random() < 0.45) { c.fillStyle = "#c9742f"; c.fillRect(Math.round(x), eaves + 8 - tall + 4, 1, 3); }
      }
    }

    // Cathedral front
    const wall = "#0b080e", edge = "#2c1d26", stone = "#4a333c";
    c.fillStyle = wall;
    c.fillRect(0, eaves - 6, w, h);
    c.fillStyle = edge;
    c.fillRect(0, eaves - 6, w, 1);
    for (let x = 3; x < w; x += 8) c.fillRect(x, eaves - 9, 4, 3);
    const rows = new Map();
    for (const n of nests) rows.set(n.y, [...(rows.get(n.y) ?? []), n]);
    const top = rows.get(eaves);
    for (let i = 0; i <= top.length; i++) {
      const gap = top.length > 1 ? top[1].x - top[0].x - top[0].w : 10;
      const x = Math.round(i < top.length ? top[i].x - gap / 2 : top[i - 1].x + top[i - 1].w + gap / 2);
      c.fillStyle = wall;
      spire(x, eaves, 4, 14, 26);
      c.fillStyle = edge;
      c.fillRect(x - 4, eaves - 14, 1, h);
    }
    for (const n of nests) {
      // A lancet: two arcs that meet in a point. half(y) is how far each side is from the middle.
      const R = n.w * 0.8, rise = Math.min(n.h * 0.6, Math.sqrt(R * R - (R - n.w / 2) ** 2)), squash = Math.sqrt(R * R - (R - n.w / 2) ** 2) / rise;
      const half = (y) => (y >= rise ? n.w / 2 : Math.max(0, Math.sqrt(R * R - ((rise - y) * squash) ** 2) - (R - n.w / 2)));
      const hue = rgb(n.hue), mid = n.x + n.w / 2;
      c.fillStyle = stone;
      for (let y = 0; y < n.h; y++) c.fillRect(Math.round(mid - half(y)) - 2, n.y + y - 2, Math.round(half(y) * 2) + 4, 3);
      for (let y = 0; y < n.h; y++) {
        const k = half(y), left = Math.round(mid - k), right = Math.round(mid + k);
        for (let x = left; x < right; x++) {
          const glow = 1.15 - Math.hypot((x - mid) / n.w, (y - n.h * 0.6) / n.h) * 1.7;
          const pane = ((Math.floor((x - n.x) / 9) + Math.floor(y / 11)) & 1) * 0.12;
          const on = glow - pane > BAYER[((y & 3) * 4) + (x & 3)];
          c.fillStyle = `rgb(${hue.map((q) => Math.round(q * (on ? 0.46 : 0.2)))})`;
          c.fillRect(x, n.y + y, 1, 1);
        }
        if (n.w > 60 && y > rise * 0.35) { c.fillStyle = "#0b080e"; for (const m of [0.333, 0.667]) { const x = Math.round(n.x + n.w * m); if (x > left && x < right) c.fillRect(x, n.y + y, 1, 1); } }
      }
      c.fillStyle = stone;
      c.fillRect(n.x - 4, n.y + n.h, n.w + 8, 2);
    }
  }

  // Embers drifting up from the street
  const embers = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), v: 0.15 + Math.random() * 0.35, p: Math.random() * 9 }));

  const ink = (b, kind) => (kind === "b" ? b.hue : kind === "c" ? "#ffc46b" : "#f4e4cf");
  function draw(t) {
    ctx.drawImage(scene, 0, 0);
    if (t) for (const e of embers) {
      ctx.fillStyle = Math.sin(t / 300 + e.p) > 0 ? "#f0785a" : "#8a2a1e";
      ctx.fillRect(Math.round(e.x * w + Math.sin(t / 1400 + e.p) * 9), Math.round(e.y * h), 1, 1);
    }
    for (const b of bugs.toReversed()) {
      const x = Math.round(b.x), y = Math.round(b.y);
      const up = Math.abs(b.vx) + Math.abs(b.vy) > 0.25 && Math.floor(t / 70 + b.phase) % 2 === 0;
      if (b.art) {
        const k = b.scale;
        ctx.setTransform(k, 0, 0, k, x - 16 * k, y - 10 * k);
        for (const [p, kind] of b.art.body) { ctx.fillStyle = ink(b, kind); ctx.fill(p); }
        if (up) ctx.setTransform(k / 2, 0, 0, k, x - 8 * k, y - 10 * k);
        for (const [p, kind] of b.art.wings) { ctx.fillStyle = ink(b, kind); ctx.fill(p); }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        continue;
      }
      const span = up ? 1 : 1 + b.s;
      ctx.fillStyle = b.hue;
      ctx.fillRect(x - span, y - 1, span, 1 + b.s);
      ctx.fillRect(x + 1, y - 1, span, 1 + b.s);
      ctx.fillStyle = b.love ? "#ffc46b" : "#f4e4cf";
      ctx.fillRect(x, y - 2, 1, 4 + b.s);
    }
  }

  function tick(t) {
    frame = 0;
    if (!visible) return;
    const dt = Math.min(2, (t - (last || t)) / 16.7);
    last = t;
    start ||= t;
    const calm = Math.min(1, Math.max(0, (t - start - 900) / 2200));
    for (const e of embers) { e.y -= (e.v * dt) / h; if (e.y < 0) { e.y = 1; e.x = Math.random(); } }
    // Now and then one insect leaves its window and comes back.
    if (calm === 1 && Math.random() < 0.012 * dt && bugs.length) { const b = bugs[Math.floor(Math.random() * bugs.length)]; b.vx += (Math.random() - 0.5) * 22; b.vy -= 8 + Math.random() * 14; }
    for (const b of bugs) {
      const wander = 1 - calm;
      b.vx += (b.tx - b.x) * 0.012 * calm * dt + Math.cos(t / 260 + b.phase * 7) * 0.32 * wander * dt;
      b.vy += (b.ty - b.y) * 0.012 * calm * dt + Math.sin(t / 310 + b.phase * 5) * 0.32 * wander * dt;
      const dx = b.x - pointer.x, dy = b.y - pointer.y, d = Math.hypot(dx, dy);
      if (pointer.startle && d < 60) { b.vx += (dx / (d + 1)) * 6; b.vy += (dy / (d + 1)) * 6; }
      const drag = Math.pow(0.88, dt);
      b.vx *= drag; b.vy *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    pointer.startle = false;
    draw(t);
    wake();
  }
  const wake = () => { if (!frame && visible && !still.matches) frame = requestAnimationFrame(tick); };
  const settle = () => { for (const b of bugs) { b.x = b.tx; b.y = b.ty; b.vx = b.vy = 0; } draw(0); };
  const refresh = () => { layout(); drawScene(); still.matches ? settle() : (last = 0, draw(0), wake()); };

  let shown = null;
  const nearest = (e) => {
    const box = hero.getBoundingClientRect();
    pointer.x = (e.clientX - box.left) / CELL;
    pointer.y = (e.clientY - box.top) / CELL;
    let best = null, bd = 6;
    for (const b of bugs) { const d = Math.hypot(b.x - pointer.x, b.y - pointer.y) - b.bh / 2; if (d < bd) { bd = d; best = b; } }
    return best;
  };
  canvas.addEventListener("pointermove", (e) => {
    const b = nearest(e);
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
    const max = hero.clientWidth - label.offsetWidth - 8;
    label.style.left = Math.max(8, Math.min(max, b.x * CELL + 14)) + "px";
    label.style.top = Math.max(8, Math.min(hero.clientHeight - label.offsetHeight - 8, b.y * CELL - label.offsetHeight - 12)) + "px";
  });
  canvas.addEventListener("pointerleave", () => { label.hidden = true; });
  canvas.addEventListener("click", (e) => {
    const b = nearest(e);
    if (b) { location.href = b.href; return; }
    pointer.startle = true;
    wake();
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }).observe(canvas);
  new ResizeObserver(refresh).observe(hero);
  still.addEventListener("change", refresh);
  document.fonts.ready.then(refresh);
})();
