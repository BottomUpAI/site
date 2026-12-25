# Learning: three ideas (ship-3a)

Real data: `sites/apex/src/data/learning/feed.json` (4,266 events, 481 reviewed cards, 3,384 reviews on 43 days, Nov 5 to Dec 22, 2026). Mocks are throwaway pictures at 390 px.

1. **Threads (kept; built as `Threads.astro`).** Every card is one line across the days; its height is the days to its next review after each review day. A remembered card climbs, a miss drops it to the floor. Dropped: nothing; it is the only picture that shows what spaced repetition does and the one a ten-second look reads as "things growing upward, with red falls".
2. **Towers.** A stack of squares per subject coloured by state now. Dropped: it is the subjects table's state bars again, only bigger (idea-2.png).
3. **Daily drill.** A bar a day split by grade (good, hard, again). Dropped: a plain bar chart, and the stacked-area chart under it already says "how much, when" (idea-3.png).
