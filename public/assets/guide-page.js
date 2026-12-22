import { renderGuide, fillOwnApp, esc } from "./render.js?v=20261223d";

const app = document.getElementById("app");

// #g=<base64url(json)>: a generated guide is shared inside its own link, with nothing stored.
function decodeShared(hash) {
  const raw = hash.replace(/^#/, "");
  if (!raw.startsWith("g=")) return null;
  try {
    const b64 = raw.slice(2).replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (err) {
    return { __error: String(err && err.message ? err.message : err) };
  }
}

function notFound(msg) {
  app.innerHTML = `<div class="wrap" style="padding:60px 20px">
    <h1 style="font-size:26px">That guide could not be opened</h1>
    <p class="lede" style="margin-top:10px">${esc(msg)}</p>
    <p><a class="btn" href="/">Back to the library</a></p>
  </div>`;
}

function show(guide) {
  document.title = `${guide.name || "Guide"} — Atlas`;
  app.innerHTML = renderGuide(guide);
  fillOwnApp(app);
}

async function main() {
  const shared = decodeShared(location.hash);
  if (shared && shared.__error) return notFound(`The shared guide link is malformed (${shared.__error}).`);
  if (shared) return show(shared);
  // /guide/<slug> is a guide's address. /guide?id=<slug> is the older form: it still opens, and shows the new address.
  const named = location.pathname.match(/^\/guide\/([^/]+)\/?$/), old = new URLSearchParams(location.search).get("id");
  let id = old;
  if (named) { try { id = decodeURIComponent(named[1]); } catch { id = named[1]; } }
  const open = (guide) => { if (!named || location.search) history.replaceState(null, "", `/guide/${guide.slug}`); show(guide); };
  if (!id) return notFound("No guide was named in the link.");
  try {
    // One small file for each guide. A missing file can come back as a web page, so check what arrived.
    if (/^[a-z0-9-]+$/.test(id)) {
      const one = await fetch(`/data/guide/${id}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (one && one.slug === id) return open(one);
    }
    const res = await fetch("/data/guides.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`the library returned ${res.status}`);
    const guide = ((await res.json()).guides || []).find((g) => g.slug === id);
    if (!guide) return notFound(`There is no guide with the id “${id}” in the library.`);
    open(guide);
  } catch (err) {
    notFound(`Loading the library failed: ${String(err.message || err)}`);
  }
}

main();
