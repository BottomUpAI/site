// again.js: load a file of the wall's, and ask again when the request is lost (a phone changing networks drops one now and then).
// Four tries, each wait longer; then the last error goes to the caller and the build's still pictures stand.
const WAITS = [400, 1500, 5000];
export async function again(load, waits = WAITS) {
  for (const ms of waits) {
    try { return await load(); } catch { await new Promise((r) => setTimeout(r, ms)); }
  }
  return load();
}
