import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";

const script = fileURLToPath(new URL("../is-live.sh", import.meta.url));
// (Not spawnSync: the server answering is in this process.)
const run = (...args: string[]) =>
  new Promise<{ status: number | null; out: string }>((resolve) => {
    const child = spawn(script, args, { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.on("error", () => resolve({ status: null, out: "" }));
    child.on("close", (status) => resolve({ status, out: out.trim() }));
  });

let server: Server;
let origin: string;
beforeAll(async () => {
  server = createServer((request, response) => {
    const status = Number(request.url?.slice(1)) || 200;
    if (status === 301) response.setHeader("location", "/200");
    response.statusCode = status;
    response.end("x");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

test("a site that answers 200 is live", async () => {
  expect(await run(`${origin}/`)).toEqual({ status: 0, out: "true" });
});

test("a site that refuses, is missing, redirects or fails is not, and that is not an error", async () => {
  // 403 is what a bucket with nothing in it answers: the host exists, the site does not.
  for (const status of [403, 404, 301, 500]) expect(await run(`${origin}/${status}`), String(status)).toEqual({ status: 0, out: "false" });
});

test("a host that cannot be reached is not live", async () => {
  expect(await run("http://127.0.0.1:1/")).toEqual({ status: 0, out: "false" });
  expect(await run("https://no-such-host.invalid/")).toEqual({ status: 0, out: "false" });
});

test("misuse is an error", async () => {
  expect((await run()).status).toBe(2);
  expect((await run("wiki.bottomuplabs.ai")).status).toBe(2);
});
