# About (ship-3c)

Data: the timeline's entries (52, dated 2019 to 2026, five tagged ai-safety, 2026-10-16 to 2026-11-15) and the page's own description ("the move into AI safety").

1. Idea 1, the course (`about/idea-1.png`): every entry a dot on one line from 2019; where the ai-safety entries begin the line turns onto a new bearing, drawn at a larger scale, a flag for each of the five at its own date. KEPT: ten-second test ("years of steady work, then a turn, with five marks") and every flag is a link to its entry in the list below.
2. Idea 2, the log line (`about/idea-2.png`): only the five entries, knots on a rope spaced by days. DROPPED: it is the list below it again, drawn thinner.
3. Idea 3, a wind rose of kinds (`about/idea-3.png`): the eight kinds of entry as petals sized by count. DROPPED: handsome but it says what he has done, not the turn the page is about, and the five entries are lost in it.

Built: `AboutCourse.astro`, static SVG at build time (no script); the break in the line marks the change of scale; years are labels, dates are the entries' own; keyboard and tap go to the entry (`#e-<id>`, set on the list item only with LOOK=chart).
