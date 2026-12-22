import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/generate.js";
import { findToolkit } from "../functions/lib/directory.js";
import { renderNoOauth } from "../public/assets/render.js";
// Rows as Composio's list gave them, December 2026.
const LIST = "| Toolkit | Slug | Tools | Triggers | Auth | Managed App |\n|---|---|---|---|---|---|\n| [ActiveMerge](/toolkits/active_merge.md) | `ACTIVE_MERGE` | 13 | 0 | API_KEY | — |\n| [Asana](/toolkits/asana.md) | `ASANA` | 247 | 6 | OAUTH2 | Yes |\n| [Both](/toolkits/both.md) | `BOTH` | 1 | 0 | OAUTH2, API_KEY | — |\n| [Odd](/toolkits/odd.md) | `ODD` | 1 | 0 | NEW_KIND | — |";
async function ask(query, { status = 403, list = LIST } = {}) {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async (u, o = {}) => { u = String(u); seen.push([u, o.headers?.["user-agent"]]); if (u.endsWith("/toolkits.md")) return list ? new Response(list) : new Response("", { status: 500 }); if (new URL(u).host.endsWith("activemerge.com") || u.includes("asana.com")) return new Response("no", { status }); return new Response("", { status: 404 }); };
  try { const res = await onRequestPost({ request: new Request("https://x.test", { method: "POST", body: JSON.stringify({ query, fresh: true }) }), env: { LLM_API_KEY: "sk-ant-x" } }); return { body: await res.json(), seen }; } finally { globalThis.fetch = real; }
}
test("only a list with no OAuth way counts as no OAuth", () => { assert.equal(findToolkit(LIST, ["activemerge"]).noOauth, true); for (const n of ["Asana", "both", "odd"]) assert.equal(findToolkit(LIST, [n]).noOauth, false, n); assert.equal(findToolkit(LIST, ["merge"]), null); });
for (const q of ["https://activemerge.com/", "ActiveMerge", "activemerge.com", "https://activemerge.com/help/api-docs/api-documentation/"]) test(`ActiveMerge gets an answer: ${q}`, async () => {
  const { body, seen } = await ask(q); assert.equal(body.code, "no_oauth", JSON.stringify(body)); assert.equal(body.noOauth.how, "an API key"); assert.equal(body.noOauth.refusal.status, 403); assert.match(body.trace[0].detail, /activemerge\.com\S* HTTP 403/);
  assert.ok(!seen.some(([u]) => /activemerge\.(io|app|dev|ai)/.test(u)), "a different company's site was tried"); for (const [u, ua] of seen) if (u.includes("activemerge")) assert.match(ua, /OAuthAtlasBot/);
  const page = renderNoOauth(body.noOauth); assert.match(page, /an API key/); assert.match(page, /were not checked/);
});
test("refused, and the list cannot help: the reason is given", async () => { const { body } = await ask("https://activemerge.com/", { list: null }); assert.equal(body.code, "refused"); assert.match(body.message, /refused Atlas's automated reader \(HTTP 403\)/); });
test("an OAuth app that refuses is not called API-key only", async () => assert.equal((await ask("https://asana.com/x")).body.code, "refused"));
test("a hostile name cannot inject markup", () => assert.doesNotMatch(renderNoOauth({ name: "<img src=x>", how: "<b>", url: "javascript:1", at: "x" }), /<img|<b>|href="javascript/));
