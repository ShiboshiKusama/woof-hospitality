/**
 * Static server for Railway. Serves public/ and sends www to the apex.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const PORT = Number(process.env.PORT) || 8080;
const HOST = "0.0.0.0";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".ico": "image/x-icon",
};

export function canonicalRedirect(host, url) {
  const name = String(host || "").split(":")[0].toLowerCase();
  if (name !== "www.woofhospitality.com") return null;
  const pathAndQuery = url && String(url).startsWith("/") ? url : `/${url || ""}`;
  return `https://woofhospitality.com${pathAndQuery}`;
}

function safeJoin(root, reqPath) {
  let decoded;
  try {
    decoded = decodeURIComponent((reqPath || "/").split("?")[0]);
  } catch {
    return null;
  }
  const cleaned = path.posix.normalize(decoded).replace(/^(\.\.(\/|$))+/, "");
  const full = path.join(root, cleaned);
  const rootResolved = path.resolve(root);
  const fullResolved = path.resolve(full);
  if (fullResolved !== rootResolved && !fullResolved.startsWith(rootResolved + path.sep)) {
    return null;
  }
  return fullResolved;
}

function send(res, status, body, type, cache) {
  res.writeHead(status, {
    "Content-Type": type || "text/plain; charset=utf-8",
    "Cache-Control": cache || "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  res.end(body);
}

const NOT_FOUND = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · Woof Hospitality</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f1eb;color:#1a1814;font:18px/1.5 Georgia,serif">
  <p>That page is not on the menu. <a href="/" style="color:inherit">Return home</a>.</p>
</body>
</html>`;

function cacheFor(filePath) {
  if (filePath.endsWith(".html") || filePath.endsWith(".xml") || filePath.endsWith(".txt")) {
    return "public, max-age=300";
  }
  return "public, max-age=86400";
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" || req.method === "HEAD") {
    const target = canonicalRedirect(req.headers.host, req.url || "/");
    if (target) {
      res.writeHead(301, {
        Location: target,
        "Cache-Control": "public, max-age=3600",
      });
      res.end();
      return;
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed");
  }

  const rawUrl = req.url || "/";
  const q = rawUrl.indexOf("?");
  let pathname = q === -1 ? rawUrl : rawUrl.slice(0, q);
  if (pathname.endsWith("/") && pathname !== "/") pathname = pathname.slice(0, -1);
  if (pathname === "") pathname = "/";

  let filePath = safeJoin(ROOT, pathname);
  if (!filePath) return send(res, 403, "Forbidden");

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return send(res, 404, NOT_FOUND, "text/html; charset=utf-8");
  }

  if (stat.isDirectory()) {
    filePath = path.join(filePath, "index.html");
    try {
      stat = fs.statSync(filePath);
    } catch {
      return send(res, 404, NOT_FOUND, "text/html; charset=utf-8");
    }
  }

  const type = TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": stat.size,
    "Cache-Control": cacheFor(filePath),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  server.listen(PORT, HOST, () => {
    console.log(`Woof Hospitality listening on ${HOST}:${PORT}`);
  });
}
