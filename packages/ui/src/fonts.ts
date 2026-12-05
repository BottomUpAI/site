// Built URLs of the three font files a text-and-code page shows first. Pass
// them to Base's `preloadFonts` on pages whose first screen would otherwise
// shift when the web fonts replace the fallbacks.
import mono from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url";
import ui from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import serif from "@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url";

export const FONT_FILES = { serif, ui, mono };
