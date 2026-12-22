// A dependency-free local server: static files from public/, plus /api/generate
// wired to the same Pages Function that runs on Cloudflare. Useful for testing
// the generate flow without deploying.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { onRequestPost, onRequestGet } from "../functions/api/generate.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const port = Number(process.env.PORT || 8788);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const env = {
  LLM_API_KEY: process.env.LLM_API_KEY || "",
  LLM_PROVIDER: process.env.LLM_PROVIDER || "",
  LLM_MODEL: process.env.LLM_MODEL || "",
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);

  if (url.pathname === "/api/generate") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8") || "{}";
    const request = new Request(url.toString(), {
      method: req.method,
      headers: { "content-type": "application/json" },
      body: req.method === "POST" ? body : undefined,
    });
    try {
      const response =
        req.method === "POST" ? await onRequestPost({ request, env }) : await onRequestGet({ request, env });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (err) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, code: "crash", message: String(err && err.stack ? err.stack : err) }));
    }
    return;
  }

  const path = normalize(url.pathname === "/" ? "/index.html" : url.pathname).replace(/^(\.\.[/\\])+/, "");
  const file = join(root, path);
  if (!file.startsWith(root)) {
    res.writeHead(403).end("no");
    return;
  }
  const read = async (f) => readFile(f).catch(() => readFile(f + ".html"));
  try {
    const data = await read(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/html" });
    res.end("<h1>404</h1>");
  }
}).listen(port, () => console.log(`dev server on http://localhost:${port}`));
