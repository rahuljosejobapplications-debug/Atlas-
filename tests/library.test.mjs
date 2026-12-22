import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judge, add, partsProblems, openLibrary, writeLibrary, isSeed, counts } from "../scripts/lib/library.mjs";
import { runLibrary, workersAi } from "../scripts/build-library.mjs";
import { lookUp, inLibrary } from "../functions/lib/providers.js";

const URL1 = "https://developers.asana.com/docs/oauth", src = (url = URL1) => ({ label: "sourced", url });
const made = (name = "Asana", meta = {}, url = URL1) => ({ ok: true, trace: [], guide: {
  slug: "x", name, category: "c", docsUrl: url, tagline: "t", summary: "s", difficulty: { score: 2, label: "Easy", why: "w", evidence: { label: "uncertain", note: "n" } },
  time: { handsOn: "20 min", approvalWait: "not published", evidence: { label: "uncertain", note: "n" }, otherCompanies: { text: "Not stated.", evidence: { label: "uncertain", note: "n" } } },
  requirements: [{ text: "r", evidence: src(`${url}/#scopes`) }], gotchas: [{ text: "g", evidence: src(url) }], steps: [1, 2, 3].map((n) => ({ title: `t${n}`, detail: "d", actor: "human", evidence: src(url) })),
  split: { agent: [{ text: "a" }], human: [{ text: "h" }] }, sources: [{ title: "OAuth", url }],
  meta: { generatedBy: "agent", generatedAt: "2026-12-22", model: "m", claimCheck: { model: "n", total: 5, kept: 5, lowered: 0, unchecked: 0 }, ...meta } } });
const app = (name) => { const known = lookUp(name, true); return { name, names: known?.names, known }; };
const check = (o) => ({ claimCheck: { model: "n", total: 5, kept: 5, lowered: 0, unchecked: 0, ...o } });
const quiet = { pause: 0, wait: 0, log: () => {} };
function root() {
  const dir = mkdtempSync(join(tmpdir(), "atlas-")); mkdirSync(join(dir, "public/data"), { recursive: true });
  // The fixture starts from the five hand-seeded guides only, whatever the real library has grown to.
  const all = JSON.parse(readFileSync("public/data/guides.json", "utf8"));
  writeFileSync(join(dir, "public/data/guides.json"), `${JSON.stringify({ ...all, guides: all.guides.filter(isSeed) }, null, 2)}\n`);
  writeFileSync(join(dir, "README.md"), "<!-- library-count -->x<!-- /library-count -->");
  return dir;
}

test("a checked guide is saved under the listed name, with its citations in the source list", () => { const v = judge(made(), app("Asana")); assert.equal(v.save, true, v.reason); assert.equal(v.guide.slug, "asana"); assert.equal(v.guide.requirements[0].evidence.url, URL1); assert.ok(v.guide.meta.addedAt); });
for (const [name, payload, group] of [
  ["no claim check", made("Asana", { claimCheck: undefined }), "not_checked"], ["a check that failed", made("Asana", check({ failed: true })), "not_checked"], ["a check still running", made("Asana", { claimCheck: { pending: true } }), "not_checked"],
  ["claims without an answer", made("Asana", check({ unchecked: 1, kept: 4 })), "not_checked"], ["too many claims lowered", made("Asana", check({ kept: 3, lowered: 2 })), "check_failed"], ["a summary the pages do not back", made("Asana", check({ summaryProblem: "x" })), "check_failed"],
  ["a draft", made("Asana", { draft: true }), "draft"], ["no setup page", made("Asana", { draft: true, noSetupPage: true }), "draft"], ["another product", made("Trello"), "wrong_app"], ["a stored copy", { ...made(), savedAt: "x" }, "crash"],
  ["an API-key app", { ok: false, code: "no_oauth", message: "m" }, "no_oauth"], ["a refusal", { ok: false, code: "refused", message: "m" }, "refused"], ["a bad address", { ok: false, code: "no_provider", trace: [{ step: "resolve", detail: "HTTP 404" }] }, "address"],
  ["no docs", { ok: false, code: "no_docs" }, "no_docs"], ["allowance gone", { ok: false, code: "model_error", message: "Today's free AI allowance is used up." }, "allowance"], ["a broken answer", { ok: false, code: "bad_json" }, "bad_output"], ["nothing at all", undefined, "crash"],
]) test(`not saved: ${name}`, () => { const v = judge(payload, app("Asana")); assert.equal(v.save, false); assert.equal(v.group, group); });
test("names are compared as whole words", () => { const n = (asked, got, url) => judge(made(got, {}, url), app(asked)).save; assert.equal(n("Box", "Dropbox"), false); assert.equal(n("Dropbox", "Dropbox Sign"), false); assert.equal(n("X", "Xero"), false); assert.equal(n("X", "X (formerly Twitter)"), true); assert.equal(n("Amazon", "Login with Amazon"), true); assert.equal(n("Monday.com", "monday.com"), true); });
test("on a shared site, a page about the app itself is needed", () => { assert.equal(judge(made("Trello", {}, "https://developer.atlassian.com/cloud/jira/oauth"), app("Trello")).group, "wrong_app"); assert.equal(judge(made("Trello", {}, "https://developer.atlassian.com/cloud/trello/oauth"), app("Trello")).save, true); });
test("a hand-seeded guide is never replaced", () => { const lib = openLibrary("."), g = judge(made("Slack", {}, "https://docs.slack.dev/x"), app("Slack")).guide; assert.equal(add(lib, g, { replace: true }), false); });
test("a run saves what passes, retries what may pass, reports the rest, and leaves the seeds alone", async () => {
  const dir = root(), before = JSON.stringify(openLibrary(dir).guides), tries = {};
  const make = async (n) => { tries[n] = (tries[n] || 0) + 1; if (n === "Box") return { ok: false, code: "no_oauth", message: "API key" }; if (n === "Linear" && tries[n] === 1) return made("Linear", check({ failed: true })); if (n === "Zoom") throw new Error("boom"); return made(n, {}, `https://${n.toLowerCase()}.com/docs`); };
  const r = await runLibrary({ root: dir, apps: ["Slack", "Asana", "Box", "Linear", "Zoom"], make, ...quiet });
  assert.equal(r.count, 7); assert.deepEqual(tries, { Asana: 1, Box: 1, Linear: 2, Zoom: 3 }); const lib = openLibrary(dir); assert.equal(JSON.stringify(lib.guides.slice(0, 5)), before); assert.deepEqual(partsProblems(dir, lib), []);
  const report = readFileSync(join(dir, "LIBRARY-REPORT.md"), "utf8"); assert.match(report, /no OAuth app to register \(1\)/); assert.match(report, /Zoom\*\*: boom \(3 tries\)/); assert.match(readFileSync(join(dir, "README.md"), "utf8"), /\*\*7 guides\*\*: 5 hand-seeded, 2 written/);
  const again = {}; await runLibrary({ root: dir, apps: ["Asana", "Box", "Zoom"], make: async (n) => { again[n] = 1; return made(n, {}, "https://zoom.us/docs"); }, ...quiet }); assert.deepEqual(again, { Zoom: 1 }); // carries on
});
test("it stops at the target", async () => { const dir = root(); const r = await runLibrary({ root: dir, apps: ["Asana", "Box", "Zoom"], target: 6, make: async (n) => made(n), ...quiet }); assert.equal(r.count, 6); });
test("it stops when the allowance is gone, and keeps what it has", async () => { const dir = root(); let n = 0; const r = await runLibrary({ root: dir, apps: ["Asana", "Box", "Zoom"], make: async (a) => (n++ ? { ok: false, code: "model_error", message: "Today's free AI allowance is used up." } : made(a)), ...quiet }); assert.match(r.stopped, /carries on/); assert.equal(r.count, 6); assert.equal(n, 4); assert.match(readFileSync(join(dir, "LIBRARY-REPORT.md"), "utf8"), /Not tried yet: 1/); });
test("a hand edit that skips the made files is caught", () => { const dir = root(), lib = openLibrary(dir); writeLibrary(dir, lib); lib.guides[0].summary = "changed"; assert.equal(partsProblems(dir, lib).length, 1); assert.ok(existsSync(join(dir, "public/data/guide/github.json"))); });
test("Workers AI from outside: the answer is unwrapped and the token stays in the header", async () => {
  const real = globalThis.fetch, seen = []; globalThis.fetch = async (u, o) => { seen.push([String(u), o]); return Response.json({ success: true, result: { response: "hi" } }); };
  try { assert.deepEqual(await workersAi("acc", "tok").run("@cf/openai/x", {}), { response: "hi" }); assert.equal(seen[0][0], "https://api.cloudflare.com/client/v4/accounts/acc/ai/run/@cf/openai/x"); assert.equal(seen[0][1].headers.authorization, "Bearer tok"); } finally { globalThis.fetch = real; }
});
test("an address on a shared site opens the right library guide", () => { const g = [{ slug: "trello", name: "Trello", docsUrl: "https://developer.atlassian.com/cloud/trello/x" }]; assert.equal(inLibrary(g, "developer.atlassian.com", null), null); assert.equal(inLibrary(g, "https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization", null)?.slug, "trello"); });
test("a guide that says it is not about registering an app is not saved, however well backed", () => {
  for (const s of ["The documentation does not contain instructions on how to create or register an OAuth app.", "The pages do not describe how to register a third-party OAuth app."]) { const p = made(); p.guide.summary = s; const v = judge(p, app("Asana")); assert.equal(v.save, false); assert.equal(v.group, "draft"); }
  const ok = made(); ok.guide.summary = "Register an app in the console. Asana does not include a sandbox."; assert.equal(judge(ok, app("Asana")).save, true);
});
test("a rewritten guide is counted apart from checked ones", () => {
  const lib = { schemaVersion: "1.0", generatedAt: "2026-12-22", guides: [
    { slug: "a", name: "A", meta: { generatedBy: "human" } },
    { slug: "b", name: "B", meta: { generatedBy: "agent", reviewed: { at: "2026-12-22", note: "n" } } },
    { slug: "c", name: "C", meta: { generatedBy: "agent", claimCheck: { model: "m", total: 3, kept: 3, lowered: 0, unchecked: 0 } } },
  ] };
  assert.equal(lib.guides.filter((g) => g.meta?.reviewed).length, 1);
  assert.match(counts(lib), /1 rewritten from the provider's docs/);
  assert.match(counts(lib), /1 written by the agent and saved after passing the claim check/);
  for (const g of openLibrary(".").guides) assert.ok(!(g.meta?.reviewed && g.meta.claimCheck), g.slug);
});
