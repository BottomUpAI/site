export const CACHE: string;
export function cardKey(spec: unknown): string;
export function renderCard(spec: unknown): Promise<Buffer>;
export function drawCard(spec: unknown, dir?: string): Promise<Buffer>;
