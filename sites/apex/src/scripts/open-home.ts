// Home's opening, as its own entry (HomeStage.astro): it imports nothing but opening.ts, so it runs as soon as its two kilobytes are in.
import { openStage } from "./opening.ts";

try {
  openStage(document, window);
} catch {
  document.getElementById("stage")?.classList.add("now", "dressed", "draped", "hung", "up"); // whatever went wrong, the stage is whole
}
