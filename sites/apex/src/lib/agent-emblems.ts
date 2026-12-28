// The nine agents' emblems: one plain mark each on the masthead's tile (48 by 48; em-fill is the paper tone, em-cut
// the tile's dark). Static strings of our own, never built from data. Rook's is in the page file.
const svg = (inner: string) => `<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true" focusable="false">${inner}</svg>`;
export const EMBLEMS: Record<string, string> = {
  lintel: svg('<path class="em-fill" d="M4 10h40v7H4ZM8 17h8v27H8ZM32 17h8v27h-8Z"/><path class="em-cut" d="M20 44V25h8v19Z"/>'),
  tickwright: svg('<circle class="em-fill" cx="24" cy="24" r="19"/><path class="em-cut" d="M23 10h2v14l8 5-1 2-9-6Z"/><path class="em-cut" d="M11 22h3v4h-3ZM34 22h3v4h-3Z"/>'),
  detent: svg('<path class="em-fill" d="M24 4l4 6 7-2 1 7 7 2-3 6 5 5-6 4 1 7-7 0-3 6-5-5-5 5-3-6-7 0 1-7-6-4 5-5-3-6 7-2 1-7 7 2Z"/><circle class="em-cut" cx="24" cy="25" r="8"/>'),
  isobath: svg('<ellipse class="em-fill" cx="24" cy="25" rx="20" ry="15"/><ellipse class="em-cut" cx="24" cy="25" rx="14" ry="9.5"/><ellipse class="em-fill" cx="24" cy="25" rx="8" ry="4.5"/>'),
  collator: svg('<circle class="em-fill" cx="20" cy="20" r="14"/><circle class="em-cut" cx="20" cy="20" r="9"/><path class="em-fill" d="M29 30l4-4 12 12-4 4Z"/>'),
  hindcast: svg('<path class="em-fill" d="M22 4h4v6h5l2 4v14H15V14l2-4h5ZM11 32h26v4H11ZM21 36h6v8h-6Z"/><rect class="em-cut" x="19" y="14" width="10" height="11" rx="2"/>'),
  halfrung: svg('<path class="em-fill" d="M12 4h5v40h-5ZM31 4h5v40h-5ZM17 12h14v4H17ZM17 22h14v4H17ZM17 32h14v4H17Z"/>'),
  concordator: svg('<path class="em-fill" d="M4 10c8-3 15-2 19 2v28c-4-4-11-5-19-2ZM44 10c-8-3-15-2-19 2v28c4-4 11-5 19-2Z"/><path class="em-cut" d="M8 17h11v2H8ZM8 24h11v2H8ZM8 31h11v2H8Z"/>'),
  cartulary: svg('<path class="em-fill" d="M4 12c8-4 15-3 20 1 5-4 12-5 20-1v28c-8-4-15-3-20 1-5-4-12-5-20-1Z"/><path class="em-cut" d="M23 13h2v28h-2ZM9 19h11v2H9ZM9 26h11v2H9ZM28 19h11v2H28ZM28 28h11v2H28Z"/>'),
  stet: svg('<path class="em-fill" d="M24 4c-3 0-5 2-5 5v3c-5 3-7 9-7 15v4h24v-4c0-6-2-12-7-15V9c0-3-2-5-5-5ZM8 33h32v3H8ZM21 36h6v4a3 3 0 0 1-6 0Z"/><path class="em-cut" d="M10 44h28v2H10Z"/>'),
  sightline: svg('<path class="em-fill" d="M4 10h8v28H4ZM36 10h8v28h-8Z"/><path class="em-fill" d="M16 10h16v12H16Z"/><path class="em-cut" d="M24 22 14 44h4l6-12 6 12h4Z"/>'),
  evenhand: svg('<path class="em-fill" d="M22 6h4v32h-4ZM12 40h24v4H12ZM6 12h36v4H6Z"/><path class="em-fill" d="M3 30h14l-3 6H6ZM31 30h14l-3 6h-8Z"/>'),
};
