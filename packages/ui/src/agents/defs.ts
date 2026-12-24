// The one hidden block of gradients, patterns and filters each agent's scope draws with (split out of draw.ts so the council page, which draws
// no dial, loads this and not the dials: see KIT in sites/apex/astro.config.mjs).
export const safeId = (s: any): string => { try { return String(s ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'house'; } catch { return 'house'; } };
// ---- the shared parts ------------------------------------------------------------------------
// One hidden block of gradients, patterns and filters for each agent's scope. Stops take their
// colour from CSS classes, so the same drawing is iron in Rook's scope, oak in Postern's and brass in Akmon's.
export function defs(a: any) {
  a = safeId(a);
  const g = (id: string, stops: any[], attrs = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}-${a}" ${attrs}>${stops.map(([o, c, op]: any) => `<stop offset="${o}" class="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`;
  const r = (id: string, stops: any[], attrs = 'cx="0.5" cy="0.5" r="0.5"') => `<radialGradient id="${id}-${a}" ${attrs}>${stops.map(([o, c, op]: any) => `<stop offset="${o}" class="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</radialGradient>`;
  return `<svg class="defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
${g('metal', [[0, 's-mhi'], [0.42, 's-mmid'], [0.62, 's-mmid'], [1, 's-mlo']])}
${g('metal2', [[0, 's-mlo'], [0.5, 's-mmid'], [1, 's-mhi']])}
${g('door', [[0, 's-dlo'], [0.5, 's-dmid'], [1, 's-dhi']], 'x1="0" y1="0" x2="1" y2="0"')}
${r('rivet', [[0, 's-mhi'], [1, 's-mlo']], 'cx="0.35" cy="0.3" r="0.75"')}
${g('wall', [[0, 's-whi'], [1, 's-wlo']], 'x1="0" y1="0" x2="0.4" y2="1"')}
${g('sky', [[0, 's-skyt'], [1, 's-skyb']])}
${g('water', [[0, 's-h2ohi'], [0.35, 's-h2omid'], [1, 's-h2olo']])}
${g('waterT', [[0, 's-h2ohi'], [0.4, 's-h2omid'], [1, 's-h2olo']], 'gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"')}
${r('lit', [[0, 's-lit'], [0.7, 's-lit'], [1, 's-litedge']], 'cx="0.5" cy="0.6" r="0.7"')}
${r('halo', [[0, 's-halo', 1], [1, 's-halo', 0]])}
${r('shade', [[0.55, 's-black', 0], [1, 's-black', 0.55]])}
${g('gloss', [[0, 's-white', 1], [1, 's-white', 0]], 'x1="0.2" y1="0" x2="0.8" y2="1"')}
${g('track', [[0, 's-black', 0.45], [0.3, 's-black', 0.12], [1, 's-white', 0.18]])}
${g('enamel', [[0, 's-white', 0.55], [0.5, 's-white', 0], [1, 's-black', 0.3]])}
${g('ink', [[0, 's-inkhi'], [1, 's-inklo']])}
<pattern id="stone-${a}" width="200" height="100" patternUnits="userSpaceOnUse"><rect width="200" height="100" class="st-mortar"/><rect x="3" y="3" width="88" height="44" rx="7" class="st-a"/><rect x="97" y="3" width="100" height="44" rx="7" class="st-b"/><rect x="53" y="53" width="88" height="44" rx="7" class="st-b"/><rect x="-47" y="53" width="94" height="44" rx="7" class="st-a"/><rect x="147" y="53" width="94" height="44" rx="7" class="st-a"/></pattern>
<pattern id="grid-${a}" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" class="gridline"/></pattern>
<pattern id="hatchT-${a}" width="1.2" height="100" patternUnits="userSpaceOnUse"><line class="hatch-line ne" x1="0" y1="0" x2="0" y2="100" stroke-width="1.4"/></pattern>
<pattern id="hatch-${a}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch-line" x1="0" y1="0" x2="0" y2="6" stroke-width="1.6"/></pattern>
<filter id="grain-${a}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0.9 0.9 0.9 0 -0.9"/></filter>
<filter id="blur-${a}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="blur2-${a}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
</defs></svg>`;
}
