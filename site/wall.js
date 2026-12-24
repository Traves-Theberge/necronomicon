// The wall of pictures: its arrows slide it one screen at a time.
const wall = document.querySelector(".plates"), turns = [...document.querySelectorAll(".ways .turn")];
const still = matchMedia("(prefers-reduced-motion: reduce)");

function mark() {
  const most = wall.scrollWidth - wall.clientWidth;
  for (const b of turns) {
    b.hidden = most < 2;
    b.disabled = b.value < 0 ? wall.scrollLeft < 2 : wall.scrollLeft > most - 2;
  }
}
for (const b of turns) b.addEventListener("click", () => wall.scrollBy({ left: b.value * wall.clientWidth * 0.9, behavior: still.matches ? "auto" : "smooth" }));
wall.addEventListener("scroll", mark, { passive: true });
new ResizeObserver(mark).observe(wall);
// A picture its project has since deleted leaves the wall and shortens it.
for (const img of wall.querySelectorAll("img")) {
  const drop = () => img.closest(".plate").remove();
  if (img.complete && img.currentSrc && !img.naturalWidth) drop(); else img.addEventListener("error", drop);
}
new MutationObserver(mark).observe(wall, { childList: true });
// A banner much wider than its frame is shown whole, not cropped.
for (const img of wall.querySelectorAll("img")) {
  const fit = () => { if (img.naturalWidth > img.naturalHeight * 2.7) img.closest(".picture").classList.add("whole"); };
  if (img.complete) fit(); else img.addEventListener("load", fit, { once: true });
}
