// The stage's own pictures (curtain, valance, footlights, rope, the lamp-hand and its pulley): the engine imports them, so a piece need not carry them.
import manifest from './art/manifest.json';
const urls = import.meta.glob('./art/*.webp', { query: '?url', import: 'default', eager: true });
/** { name: { w, h, src, ... } } for the shared boards. */
export const sharedArt = () => Object.fromEntries(Object.entries(manifest).map(([n, m]) => [n, { ...m, src: urls[`./art/${n}.webp`] }]));
