export interface Card { key: string; alt: string; bg: string; layers: unknown[]; name?: { text: string }; kicker?: string }
export function cardFor(p: { host: string; path: string; name?: string; nameAt?: (path: string) => string }): Card;
