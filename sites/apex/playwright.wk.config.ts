import base from "./playwright.config.ts";
import { homedir } from "node:os";
const exe = homedir() + "/.cache/ms-playwright/webkit-2413/minibrowser-wpe/MiniBrowser";
export default { ...base, projects: (base.projects ?? []).filter((p) => (p.name ?? "").startsWith("webkit")).map((p) => ({ ...p, use: { ...p.use, launchOptions: { executablePath: exe } } })) };
