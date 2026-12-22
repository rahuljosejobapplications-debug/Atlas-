import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/generate.js";
// Counts requests the way Cloudflare does: every fetch, redirect hop, AI call and storage call is one of 50.
async function count(query, site, { redirects = false } = {}) {
  const real = globalThis.fetch, d = "https://docs.acmeapi.com/acme-api"; let n = 0;
  globalThis.fetch = async (u, o = {}) => {
    n++; u = String(u); if (n > 50) throw new Error("Too many subrequests by single Worker invocation.");
    if (u.includes("generativelanguage")) return Response.json({ error: { status: "RESOURCE_EXHAUSTED" } }, { status: 429 });
    assert.equal(o.redirect, "manual", u);
    if (redirects && !u.includes("hop=2")) return new Response("", { status: 302, headers: { location: u.includes("hop=1") ? u.replace("hop=1", "hop=2") : `${u}${u.includes("?") ? "&" : "?"}hop=1` } });
    const page = site(u.replace(/[?&]hop=2/, "")); return page ? new Response(page, { headers: { "content-type": /<html/.test(page) ? "text/html" : "text/markdown" } }) : new Response("", { status: 404 });
  };
  const GUIDES = { get: async () => { n++; return null; }, put: async () => { n++; } }, AI = { run: async () => { n++; if (n > 50) throw new Error("Too many subrequests"); return { response: "not json" }; } };
  try { const body = await (await onRequestPost({ request: new Request("https://x.test", { method: "POST", headers: { "cf-connecting-ip": "203.0.113.4" }, body: JSON.stringify({ query }) }), env: { AI, GUIDES, GEMINI_API_KEY: "K" } })).json(); return { n, body }; } finally { globalThis.fetch = real; }
}
const words = "Create an OAuth app, set the redirect URI, copy the client secret. https://www.acme.com/oauth2/authorize https://api.acmeapi.com/oauth2/token ".repeat(5);
// A site where every link and list leads to more: the worst case.
const greedy = (host) => (u) => {
  if (/llms\.txt$/.test(u)) return Array.from({ length: 12 }, (_, i) => `- [Acme get started ${i}](${host}/acme-api/guides-${i}/llms.txt)\n- [OAuth app ${i}](${host}/acme-api/oauth-app-${u.length}-${i}.md): Create an OAuth app`).join("\n");
  if (/well-known/.test(u)) return null;
  return `<html><title>T</title><a href="${host}/">documentation</a>${Array.from({ length: 12 }, (_, i) => `<a href="${host}/acme-api/more-oauth-${u.length}-${i}">Create an OAuth app ${i}</a>`).join("")}<p>${words}</p></html>`;
};
for (const redirects of [false, true]) for (const q of ["https://www.acme.com/developers", "acme"]) for (const host of ["https://docs.acmeapi.com", "https://docs.acme.com"]) test(`stays within 50 requests: ${q}, docs on ${host}, ${redirects ? "two redirects on every page" : "no redirects"}`, async () => {
  const { n, body } = await count(q, greedy(host), { redirects }); assert.ok(n <= 50, `${n} requests`); assert.equal(body.trace.some((t) => /subrequest/i.test(t.detail)), false); assert.ok(body.trace.some((t) => t.step === "write"), JSON.stringify(body).slice(0, 300));
});
