// Whether the play runs, the stage draws and the sound is heard: one rule, from the five things that can stop it, so that no button, dialog,
// tab or scroll leaves the play stopped under a Hold label or sounding unseen. Every change of any of them asks this again (player.js `apply`).
//   held: the reader pressed Hold; credits: the Credits dialog is open; hidden: the tab is hidden; out: the stage is scrolled out of sight;
//   ended: the clock is at the end; sound: the Sound button is pressed.
// The clock runs only when none of held, credits, out and ended holds; a hidden tab keeps it "running" but asks for no frames (the browser
// gives none). The sound is heard only while the clock runs in a shown tab, and only if it is on.
/** @param {{ held: boolean, credits: boolean, hidden: boolean, out: boolean, ended: boolean, sound: boolean }} s */
export const decide = ({ held, credits, hidden, out, ended, sound }) => {
  const playing = !held && !credits && !out && !ended;
  return { playing, frames: playing && !hidden, audible: !!sound && playing && !hidden };
};
