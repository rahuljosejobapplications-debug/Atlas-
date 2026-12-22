import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequestGet } from "../functions/guide/[slug].js";
import { guideCard } from "../public/assets/render.js";
const at = (p) => new URL(`../public/${p}`, import.meta.url);
// As Cloudflare does without a 404 page: a path with no file answers with the index and 200.
const ASSETS = { fetch: async (u) => { const p = new URL(u).pathname; try { return new Response(readFileSync(at(p === "/guide" ? "guide.html" : p.slice(1)))); } catch { return new Response(readFileSync(at("index.html"))); } } };
const get = (slug, q = "") => onRequestGet({ request: new Request(`https://a.test/guide/${slug}${q}`), env: { ASSETS }, params: { slug } });

test("a guide's own address serves the guide page with its title and link", async () => {
  const res = await get("github"), html = await res.text();
  assert.equal(res.status, 200); assert.match(html, /<title>GitHub — Atlas<\/title>/); assert.match(html, /rel="canonical" href="https:\/\/a\.test\/guide\/github"/); assert.match(html, /guide-page\.js/); assert.doesNotMatch(html, /id="grid"/);
});
test("a name that is not in the library is a 404, not the index", async () => { for (const s of ["nope", "..", "a/b", "<script>"]) { const r = await get(s); assert.equal(r.status, 404, s); assert.doesNotMatch(await r.text(), /id="grid"/); } });
test("capitals are redirected to the one address", async () => { const r = await get("GitHub"); assert.equal(r.status, 301); assert.equal(r.headers.get("location"), "https://a.test/guide/github"); });
test("every guide in the library has an address and its card links to it", async () => {
  const { guides } = JSON.parse(readFileSync(at("data/index.json"), "utf8"));
  for (const g of guides) { assert.equal((await get(g.slug)).status, 200, g.slug); assert.match(guideCard(g), new RegExp(`<a class="card" href="/guide/${g.slug}"`)); }
});
test("no page or script loads its files from a relative address", () => { for (const f of ["index.html", "guide.html", "generate.html", "checks.html", "assets/directory.js", "assets/guide-page.js"]) assert.doesNotMatch(readFileSync(at(f), "utf8"), /(?:src|href)="\.\/|["'`]\.\/data\//, f); });
test("a rewritten guide says so once, before its first claim", async () => {
  const { renderGuide } = await import("../public/assets/render.js");
  const g = JSON.parse(readFileSync(at("data/guide/github.json"), "utf8"));
  g.meta = { generatedBy: "agent", generatedAt: "2026-12-22", model: "m", reviewed: { at: "2026-12-22", note: "Rewritten from the provider docs." } };
  const html = renderGuide(g), n = html.split("not run through the claim check").length - 1;
  assert.equal(n, 1); assert.ok(html.indexOf("not run through the claim check") < html.indexOf("Setup difficulty"));
});
