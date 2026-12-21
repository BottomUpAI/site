import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The build's stamp, published as /build.json for the live-snapshot site
 *  check: the commit (GITHUB_SHA, else git, else "unknown") and the build time.
 *  Nothing else: the file is public. */
export function buildStamp(env = process.env, now = new Date(), git = gitHead) {
  const fromEnv = env["GITHUB_SHA"];
  return { commit: fromEnv && /^[0-9a-f]{40}$/.test(fromEnv) ? fromEnv : git(), built: now.toISOString() };
}

function gitHead() {
  try {
    const out = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /^[0-9a-f]{40}$/.test(out) ? out : "unknown";
  } catch {
    return "unknown";
  }
}

/** An Astro integration: writes build.json into the built site.
 *  @returns {import("astro").AstroIntegration} */
export function buildStampIntegration() {
  return {
    name: "build-stamp",
    hooks: {
      "astro:build:done": ({ dir }) => {
        writeFileSync(join(fileURLToPath(dir), "build.json"), `${JSON.stringify(buildStamp())}\n`);
      },
    },
  };
}
