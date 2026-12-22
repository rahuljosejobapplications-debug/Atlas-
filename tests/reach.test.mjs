import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/generate.js";
import { explain } from "../functions/lib/reach.js";
async function ask(query, answer) {
  const real = globalThis.fetch, seen = []; globalThis.fetch = async (u, o) => { seen.push(String(u)); return answer(String(u), o, seen.length); };
  try { const res = await onRequestPost({ request: new Request("https://x.test", { method: "POST", body: JSON.stringify({ query, fresh: true }) }), env: { LLM_API_KEY: "sk-ant-x" } }); return { body: await res.json(), seen }; } finally { globalThis.fetch = real; }
}
const status = (n) => () => new Response("", { status: n });
const boom = (message, extra) => () => { throw Object.assign(new TypeError(message), extra); };
const CASES = [
  ["a refusal", status(403), "refused", /HTTP 403/, /refused Atlas's automated reader/],
  ["a server fault", status(503), "status", /HTTP 503/, /temporary fault/],
  ["a page that is not there", status(404), "missing", /HTTP 404/, /this address was not found/],
  ["no such site, as Cloudflare reports it", status(530), "nosite", /HTTP 530/, /There is no website at/],
  ["no such site, as Node reports it", boom("fetch failed", { cause: { code: "ENOTFOUND" } }), "nosite", /fetch failed: ENOTFOUND/, /There is no website at/],
  ["a dropped connection keeps its message", boom("Network connection lost."), "network", /Network connection lost\./, /could not connect/],
  ["a timeout", boom("The operation was aborted due to timeout", { name: "TimeoutError" }), "timeout", /no answer within 6 seconds/, /may be slow/],
  ["the wrong content type", () => new Response("{}", { headers: { "content-type": "application/json" } }), "type", /content type application\/json/, /not a web page/],
  ["endless redirects", (u) => new Response("", { status: 302, headers: { location: `${u}x` } }), "redirects", /redirected more than 4 times/, /redirected more than 4 times/],
];
for (const [name, answer, kind, trace, message] of CASES) test(`${name} is named in the trace and to the visitor`, async () => {
  const { body } = await ask("https://activemerge.com/", answer); assert.equal(body.reason, kind); assert.equal(body.code, kind === "refused" ? "refused" : "no_provider");
  assert.match(body.trace[0].detail, trace); assert.match(body.message, message); assert.doesNotMatch(JSON.stringify(body), /unreachable/);
});
test("a name reports each address it tried", async () => {
  const { body } = await ask("ActiveMerge", status(530)); assert.equal(body.reason, "nosite"); assert.match(body.message, /found no website/); assert.match(body.trace[0].detail, /activemerge\.com HTTP 530; https:\/\/activemerge\.io HTTP 530/);
});
test("a refusal ends the guessing, so another company's site is never read instead", async () => {
  const { body, seen } = await ask("ActiveMerge", (u) => new Response("", { status: u.startsWith("https://activemerge.com") ? 403 : 530 }));
  assert.equal(body.code, "refused"); assert.match(body.message, /^activemerge\.com is there/); assert.ok(!seen.some((u) => /activemerge\.(io|app|dev|ai)/.test(u)));
});
test("a used-up allowance is not blamed on the site", () => assert.match(explain("x", [{ url: "https://x.com", why: { kind: "budget", detail: "d" } }]).message, /ran out of page requests/));
