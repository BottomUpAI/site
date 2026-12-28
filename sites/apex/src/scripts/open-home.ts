// Home's opening, as its own entry (HomeStage.astro): it imports nothing but opening.ts and styled.ts, so it runs as soon as its two kilobytes are in, and opens when the page has its styles.
import { openStage } from "./opening.ts";
import { styled } from "./styled.ts";

styled(document)
  .then(() => openStage(document, window))
  .catch(() => document.getElementById("stage")?.classList.add("now", "dressed", "draped", "hung", "up")); // whatever went wrong, the stage is whole
