import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { canonicalRedirect } from "../server.js";

const root = fileURLToPath(new URL("..", import.meta.url));

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

test("the page names every gathering from the public record", () => {
  const required = [
    "DDNYC",
    "September 2–4, 2026",
    "Paint Me Pretty",
    "December 20, 2025",
    "DD Miami",
    "December 5–6, 2025",
    "Inscribe Miami",
    "November 5–6, 2025",
    "DD Vegas",
    "October 15–17, 2025",
    "June 25–27, 2025",
    "hello@woofhospitality.com",
  ];
  for (const phrase of required) {
    assert.ok(html.includes(phrase), `missing ${phrase}`);
  }
});

test("the studio is not presented as Doginal Dogs", () => {
  assert.equal(html.includes("gatherings of Doginal Dogs"), false);
  assert.equal(html.includes("doginaldogs.com"), false);
  assert.equal(html.includes("holders"), false);
  assert.ok(html.includes("weekends for Doginal Dogs"));
});

test("every photograph used on the page is in the repo", () => {
  const sources = [...html.matchAll(/src="(\/photos\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(sources.length >= 6);
  for (const src of sources) {
    const file = new URL(`../public${src}`, import.meta.url);
    assert.equal(fs.existsSync(file), true, src);
  }
});

test("www redirects to the apex and other hosts stay put", () => {
  assert.equal(
    canonicalRedirect("www.woofhospitality.com", "/#inquire"),
    "https://woofhospitality.com/#inquire"
  );
  assert.equal(canonicalRedirect("woofhospitality.com", "/"), null);
  assert.equal(canonicalRedirect("woof-hospitality.up.railway.app", "/"), null);
});

test("the server answers the home page", async () => {
  const { once } = await import("node:events");
  const { spawn } = await import("node:child_process");
  const port = 4191;
  const child = spawn(process.execPath, ["server.js"], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("server did not start")), 4000);
      const probe = () => {
        const req = http.get(`http://127.0.0.1:${port}/`, (res) => {
          res.resume();
          clearTimeout(timer);
          resolve(res.statusCode);
        });
        req.on("error", () => setTimeout(probe, 40));
      };
      probe();
    }).then((status) => {
      assert.equal(status, 200);
    });

    const body = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/styles.css`, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
      }).on("error", reject);
    });
    assert.equal(body.status, 200);
    assert.match(body.body, /--paper/);

    const missing = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/no-such-page`, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).on("error", reject);
    });
    assert.equal(missing, 404);
  } finally {
    if (child.exitCode === null && !child.killed) child.kill();
    if (child.exitCode === null) await once(child, "exit");
  }
});
