# The hover sweep

`packages/site-tools/sweep.ts`, run by each site's `tests/e2e/sweep.spec.ts` (one test per page template).

**Cards.** At 390 and 1280 px (a touch profile keeps its own window) it opens every mark that has a card or a tooltip: anything with
`aria-describedby`, a turn's rail, the check mark, an inline quote, and the drawings' own marks (a climb's flag, a ring's arc). By hover and
focus, or on a touch profile by a tap, then a tap on a bare spot. The card must be shown, hold text, lie wholly in the window, not be clipped
by an ancestor, be the topmost thing at its corners and centre, and not cover its mark. A long run of like marks gives its first and last,
the extremes each way and four spaced between; the console line `sweep <project> <page> <width>: {marks, walked, skipped, unshown, cards, links}` says how
many. A page with cards where none is found fails, and so does a card nothing opens.

**Text.** At 320, 390, 820 and 1280 px: no two texts from different elements overlap (boxes trimmed a fifth top and bottom, so tight
leading is not an overlap; a text under a sticky or fixed opaque header of its own, as a table's cells scroll under a sticky column, is not either; any other text that covers a text is), and no text is wholly or partly cut off by an ancestor that
clips it, unless that ancestor truncates by design (ellipsis, line clamp).

**WebKit.** `webkit-iphone` and `webkit-ipad` run the sweep and the touch tests of `cards.spec.ts` in the Playwright image (which has
WebKit); there are no picture baselines for them.

**Cannot see:** a native `title` tooltip (the browser draws it), the look of a card (colour, contrast: axe and the pictures), text that is
too small to read, a card that is right but wrong in its words, hover on a real iPad pointer, and anything drawn only after a click.
