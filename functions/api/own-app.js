// GET /api/own-app?name=Linear: is there a ready-made OAuth app to start with? One request to a fixed public page.
import { DIRECTORY, parseDirectory, match } from "../lib/managed.js";
import { openStore } from "../lib/store.js";
import { lookUp } from "../lib/providers.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": status === 200 && body.ok ? "public, max-age=3600" : "no-store" } });

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url), name = String(url.searchParams.get("name") || "").trim();
  if (!name || name.length > 60) return json({ ok: false, message: "Give a provider name." }, 400);
  const store = openStore(env, url.origin), key = "composio-directory-1";
  let saved = await store.get(key);
  if (!saved?.list) {
    try {
      const res = await fetch(`${DIRECTORY}.md`, { headers: { accept: "text/markdown,text/plain" }, signal: AbortSignal.timeout(8000) });
      const list = res.ok ? parseDirectory(await res.text()) : null;
      if (!list) return json({ ok: false, url: DIRECTORY, message: `The directory could not be read (HTTP ${res.status}).` });
      saved = { list, at: new Date().toISOString() };
      await store.put(key, saved);
    } catch { return json({ ok: false, url: DIRECTORY, message: "The directory did not answer." }); }
  }
  return json({ ok: true, ...match(saved.list, name, lookUp(name.replace(/\([^)]*\)/g, " ").trim(), true)?.others), url: DIRECTORY, at: saved.at });
}
