import test from "node:test";
import assert from "node:assert/strict";
import { parseDirectory, match } from "../functions/lib/managed.js";
import { onRequestGet } from "../functions/api/own-app.js";
import { ownAppAnswer, questionsFor, renderGuide } from "../public/assets/render.js";
// Rows copied from the directory on 22 December 2026, plus filler so the size check passes.
const row = (n) => `| [${n}](/toolkits/x.md) | \`X\` |`, fill = (p) => Array.from({ length: 25 }, (_, i) => row(`${p} filler ${i}`));
const PAGE = ["# Managed OAuth apps", "## Composio-managed OAuth available (159)", ...["Linear", "Dropbox", "Gmail", "Google Drive", "Jira", "Trello", "Outlook", "Microsoft Teams", "Slack", "Slackbot"].map(row), ...fill("M"), "## Bring your own OAuth app (930)", ...["Linear MCP", "Atlassian MCP", "Dropbox Sign", "Google Admin", "Klaviyo", "Canvas"].map(row), ...fill("O")].join("\n");
const list = parseDirectory(PAGE);
test("each kind of provider gets the right answer", () => {
  for (const [n, o, status] of [["Linear", [], "managed"], ["Dropbox", [], "managed"], ["Slack", [], "managed"], ["Klaviyo", [], "own"], ["Google", ["gmail"], "mixed"], ["Microsoft (Entra ID)", ["outlook", "microsoft teams"], "managed"], ["Atlassian", ["jira", "trello"], "managed"], ["Acme", [], "absent"], ["Lin", [], "absent"]]) assert.equal(match(list, n, o).status, status, n);
  assert.deepEqual(match(list, "Dropbox").managed, ["Dropbox"]); assert.deepEqual(match(list, "Google", ["gmail"]).managed, ["Gmail", "Google Drive"]);
});
test("a changed page gives no answer rather than a guess", () => { for (const t of ["", "# New layout", PAGE.replace("## Bring", "## Your"), PAGE.split("\n").slice(0, 5).join("\n")]) assert.equal(parseDirectory(t), null); });
async function ask(q, res) { const real = globalThis.fetch, seen = []; globalThis.fetch = async (u) => { seen.push(String(u)); return res(); }; try { return { r: await (await onRequestGet({ request: new Request(`https://x.test/api/own-app${q}`), env: {} })).json(), seen }; } finally { globalThis.fetch = real; } }
test("the endpoint answers with the page and time, and only ever opens the directory", async () => {
  const { r, seen } = await ask("?name=Linear", () => new Response(PAGE)); assert.equal(r.status, "managed"); assert.ok(!Number.isNaN(Date.parse(r.at))); assert.deepEqual(seen, ["https://docs.composio.dev/toolkits/managed-auth.md"]);
  for (const res of [() => new Response("", { status: 500 }), () => { throw new Error("down"); }]) assert.equal((await ask("?name=Linear", res)).r.ok, false); assert.equal((await ask("", () => new Response(PAGE))).seen.length, 0);
});
test("the answer is plain for every outcome and cannot inject markup", () => {
  const at = "2026-12-22T16:00:00.000Z", url = "https://docs.composio.dev/toolkits/managed-auth", r = (o) => ({ ok: true, at, url, managed: [], own: [], ...o });
  assert.match(ownAppAnswer("Linear", r({ status: "managed", managed: ["Linear"] })), /Not to get started/); assert.match(ownAppAnswer("Klaviyo", r({ status: "own", own: ["Klaviyo"] })), /<strong>Yes/); assert.match(ownAppAnswer("Acme", r({ status: "absent" })), /Most likely/); assert.match(ownAppAnswer("Google", r({ status: "mixed", managed: ["Gmail"], own: ["Google Admin"] })), /depends on the product/);
  assert.match(ownAppAnswer("X", { ok: false }), /couldn't check/); assert.doesNotMatch(ownAppAnswer("X", { ok: false }), /checked live/); assert.doesNotMatch(ownAppAnswer("<img src=x>", r({ status: "absent" })), /<img/);
});
const g = { name: "Acme", difficulty: { score: 1 }, time: { approvalWait: "none mentioned in the pages read", evidence: { label: "uncertain" } }, requirements: [{ text: "Use `HTTPS`", evidence: { label: "uncertain" } }], gotchas: [], steps: [], meta: { gaps: [{ fact: "How long an access token lasts" }, { fact: "PKCE", quote: "on a page" }] } };
test("the message to the provider asks only what is still open", () => { const m = questionsFor(g); assert.match(m, /1\. How long an access token lasts/); assert.match(m, /How long a review takes/); assert.match(m, /Is this right\? Use HTTPS/); assert.doesNotMatch(m, /PKCE/); assert.equal(questionsFor({ name: "A", requirements: [], gotchas: [] }), ""); });
test("every guide has the own-app and stuck sections, with or without blockers", () => {
  const p = renderGuide(g); assert.match(p, /Do you need your own Acme app\?/); assert.match(p, /If you get stuck/); assert.match(p, /invalid_grant/); assert.match(p, /A message you can send to Acme/);
  const q = renderGuide({ ...g, blockers: [{ problem: "Frozen at 50 users <b>", action: "Apply for production", evidence: { label: "sourced", url: "https://a.test" } }] }); assert.match(q, /Apply for production/); assert.doesNotMatch(q, /<b>/); renderGuide({ ...g, blockers: "junk" });
});
