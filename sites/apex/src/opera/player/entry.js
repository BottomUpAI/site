// The only script a play page loads before the visitor asks: it puts the Begin button in the bar (so a reader with scripts off is not offered one) and, on a press, fetches
// the player, the piece and its pictures. Nothing here draws or animates.
import loaders from "virtual:opera";

const root = document.querySelector("[data-opera]");
const bar = root?.querySelector(".op-bar");
const nav = document.querySelector(".site-nav");
if (root instanceof HTMLElement && bar && nav) {
  // The stage fills what the window has left under the header strip (the header's height changes with the width: its links wrap).
  const fit = () => root.style.setProperty("--op-hdr", `${nav.getBoundingClientRect().height}px`);
  fit();
  new ResizeObserver(fit).observe(nav);
  const begin = document.createElement("button");
  begin.type = "button";
  begin.className = "op-begin";
  begin.textContent = "Begin";
  bar.prepend(begin);
  begin.addEventListener("click", async () => {
    if (begin.getAttribute("aria-disabled")) return;
    begin.setAttribute("aria-disabled", "true");
    try {
      const load = loaders[root.dataset["opera"] ?? ""];
      if (!load) throw new Error("no such piece");
      const [player, piece] = await Promise.all([import("./player.js"), load()]);
      await player.begin({ root, begin, piece: piece.default });
    } catch (e) {
      begin.removeAttribute("aria-disabled");
      console.warn("the play did not start", e);
    }
  });
}
