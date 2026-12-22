import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/generate.js";
import { renderGuide } from "../public/assets/render.js";
import { validateGuide } from "../functions/lib/schema.js";
const DOC = "https://developers.acme.com/docs/oauth";
const html = (t) => new Response(`<title>OAuth guide</title><p>${t} ${"OAuth client secret authorization. ".repeat(20)}</p>`, { headers: { "content-type": "text/html" } });
const meta = { authorization_endpoint: "https://accounts.acme.com/authorize", token_endpoint: "https://accounts.acme.com/token", code_challenge_methods_supported: ["S256"] };
const src = (url) => ({ label: "sourced", url });
const good = () => ({
  slug: "acme", name: "Acme", summary: "s", docsUrl: "javascript:alert(1)", difficulty: { score: 2, label: "Easy", why: "w", evidence: src(DOC) },
  time: { handsOn: "20 min", approvalWait: "not published", evidence: { label: "uncertain", note: "n" } },
  requirements: [{ text: "real", evidence: src(DOC) }, { text: "invented", evidence: src("https://developers.acme.com/made-up") }],
  gotchas: [{ text: "claims verified", evidence: { label: "verified", url: DOC, check: { url: DOC, at: "2026-12-22T00:00:00Z", result: "x" } } }],
  steps: [1, 2, 3].map((n) => ({ title: "t" + n, detail: "d", actor: "human", evidence: src(DOC) })),
  split: { agent: [{ text: "a" }], human: [{ text: "h" }] }, sources: [{ title: "made up", url: "https://evil.test" }],
  checks: [{ url: DOC, at: "2026-12-22T00:00:00Z", result: "FAKE CHECK" }],
});
// The second reading. By default it backs every claim with words that are on the page.
const claimIds = (m) => [...m.split("\nClaims:\n")[1].matchAll(/^(\d+)\. /gm)].map((x) => +x[1]);
const back = (m) => ({ results: claimIds(m).map((id) => ({ id, supported: true, quotes: ["OAuth client secret authorization."] })) });
async function run(query, { live = true, answer = good, key = "sk-ant-x", AI, model, env: extra, fresh, exact, ip, accept, verdict = back, noChecker, page } = {}) {
  if (key && !AI && !noChecker) AI = ai(null, verdict);
  const seen = [], real = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    u = String(u); seen.push(u);
    if (u.startsWith("https://api.anthropic.com")) { const b = JSON.parse(o.body); assert.doesNotMatch(b.system, /^You check/); seen.prompt = b.messages[0].content; return Response.json({ content: [{ text: JSON.stringify(answer()) }] }); }
    if (u.includes(".well-known")) { if (live === "crash") throw new Error("down"); return live && u.startsWith("https://accounts.acme.com/.well-known/openid") ? Response.json(meta) : new Response("", { status: 404 }); }
    if (u === DOC) return html(page || "PASTED PAGE https://accounts.acme.com/authorize");
    if (u === "https://acme.com") return new Response(`<a href="${DOC}">OAuth authentication</a>`, { headers: { "content-type": "text/html" } });
    return new Response("", { status: 404 });
  };
  try { const res = await onRequestPost({ request: new Request("https://x.test", { method: "POST", body: JSON.stringify({ query, fresh, exact }), headers: { ...(ip && { "cf-connecting-ip": ip }), ...(accept && { accept }) } }), env: { ...extra, ...(key && { LLM_API_KEY: key }), ...(AI && { AI }), ...(model && { LLM_MODEL: model }) } }); if (accept) { const events = (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l)); return { events, res, seen }; } return { body: await res.json(), seen }; }
  finally { globalThis.fetch = real; }
}
test("live checks reach the guide and the page", async () => {
  const { body } = await run("acme"); assert.equal(body.ok, true, body.message);
  assert.equal(body.guide.checks.length, 2); assert.ok(validateGuide(body.guide).ok); assert.equal(body.guide.steps.filter((s) => s.evidence.label === "verified").length, 1);
  const page = renderGuide(body.guide); assert.match(page, /<span>1 verified/); assert.match(page, /badge-verified/); assert.match(page, /accounts\.acme\.com\/token/); assert.doesNotMatch(page, /javascript:/);
});
test("the model cannot record a check or a verified claim", async () => {
  const { body } = await run("acme", { live: false }); assert.equal(body.guide.checks, undefined); assert.ok(!JSON.stringify(body.guide).includes('"verified"'));
});
test("a cited page that was not read is marked uncertain", async () => {
  const { body } = await run("acme"); assert.equal(body.guide.requirements[0].evidence.label, "sourced"); assert.equal(body.guide.requirements[1].evidence.label, "uncertain"); assert.deepEqual(body.guide.sources.map((s) => s.url), [DOC]);
});
test("a pasted docs URL is itself read", async () => { const { body, seen } = await run(DOC); assert.equal(body.ok, true, body.message); assert.match(seen.prompt, /PASTED PAGE/); });
test("a failing provider does not stop the guide", async () => { const { body } = await run("acme", { live: "crash" }); assert.equal(body.ok, true); assert.equal(body.guide.checks, undefined); });
test("no key still stops honestly, without probing", async () => { const { body, seen } = await run("acme", { key: null }); assert.equal(body.code, "no_key"); assert.ok(!seen.some((u) => u.includes(".well-known"))); });
test("a hostile shared guide cannot inject markup", () => {
  const g = good(); g.requirements[0].evidence = { label: '"><img src=x onerror=1>', url: "javascript:1" }; g.sources = [{ title: "x", url: "javascript:1" }];
  const page = renderGuide(g); assert.doesNotMatch(page, /<img/); assert.doesNotMatch(page, /href="javascript/);
});

const ai = (fn, verdict = back) => { const calls = [], checks = []; return { calls, checks, run: async (m, o) => { if (/^You check/.test(o.messages[0].content)) { checks.push(m); const v = verdict(o.messages[1].content); return { response: typeof v === "string" ? v : JSON.stringify(v) }; } calls.push([m, o]); return fn(m, calls.length); } }; };
const text = () => JSON.stringify(good());
test("Cloudflare AI writes a guide with no key, in every answer shape", async () => {
  for (const shape of [() => ({ choices: [{ message: { content: text() } }] }), () => ({ response: text() }), () => ({ response: good() }), () => ({ output: [{ type: "reasoning", content: [{ text: "{}" }] }, { type: "message", content: [{ text: text() }] }] })]) {
    const AI = ai(shape), { body, seen } = await run("acme", { key: null, AI });
    assert.equal(body.ok, true, body.message); assert.equal(body.model, "@cf/openai/gpt-oss-120b"); assert.equal(body.guide.checks.length, 2);
    assert.equal(AI.calls[0][1].messages[0].role, "system"); assert.equal(AI.calls[0][1].max_tokens, 8192); assert.ok(!seen.some((u) => /anthropic|openai/.test(u)));
  }
});
test("the backup model is used when the first fails", async () => {
  const AI = ai((m) => { if (m.includes("gpt-oss")) throw new Error("5035"); return { response: text() }; });
  const { body } = await run("acme", { key: null, AI, model: "claude-sonnet-5-6" }); assert.equal(body.model, "@cf/google/gemma-4-26b-a4b-it");
});
test("a used-up allowance is explained and not retried", async () => {
  const AI = ai(() => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); });
  const { body } = await run("acme", { key: null, AI }); assert.equal(body.code, "model_error"); assert.match(body.message, /resets at 00:00 UTC/); assert.equal(AI.calls.length, 1); assert.doesNotMatch(body.message, /neurons/);
});
test("a key takes priority over Cloudflare AI", async () => { const AI = ai(() => ({ response: text() })); const { body } = await run("acme", { AI }); assert.equal(body.ok, true); assert.equal(AI.calls.length, 0); });
const bad = "Sorry, I cannot";
test("unreadable JSON goes to the second model with a fresh prompt", async () => {
  const AI = ai((m) => ({ response: m.includes("gpt-oss") ? bad : text() })); const { body } = await run("acme", { key: null, AI });
  assert.equal(body.ok, true, body.message); assert.deepEqual(AI.calls.map((c) => c[0]), ["@cf/openai/gpt-oss-120b", "@cf/google/gemma-4-26b-a4b-it"]); assert.equal(AI.calls[1][1].messages.length, 2);
});
test("both models unreadable: an honest failure after one try each", async () => {
  const AI = ai(() => ({ response: bad })); const { body } = await run("acme", { key: null, AI }); assert.equal(body.code, "bad_json"); assert.equal(body.guide, undefined); assert.equal(AI.calls.length, 2); assert.match(body.trace.at(-2).detail, /Starts: Sorry/); assert.equal(AI.checks.length, 0);
});
test("schema errors still go back to the same model once", async () => {
  const AI = ai((m, n) => ({ response: n === 1 ? JSON.stringify({ ...good(), steps: [] }) : text() })); const { body } = await run("acme", { key: null, AI }); assert.equal(body.ok, true); assert.equal(AI.calls[0][0], AI.calls[1][0]);
});
test("a second model with schema errors gets its own fix", async () => {
  const AI = ai((m, n) => ({ response: n === 1 ? bad : n === 2 ? JSON.stringify({ ...good(), steps: [] }) : text() })); const { body } = await run("acme", { key: null, AI }); assert.equal(body.ok, true, body.message); assert.equal(AI.calls.length, 3); assert.equal(AI.calls[2][0], "@cf/google/gemma-4-26b-a4b-it");
});
test("a repaired answer is used without a second call", async () => {
  const AI = ai(() => ({ response: "`" + text().replace(/"(\w+)":/g, "$1:") })); const { body } = await run("acme", { key: null, AI }); assert.equal(body.ok, true, body.message); assert.equal(AI.calls.length, 1); assert.ok(body.trace.some((x) => /repaired/.test(x.detail)));
});
// Difficulty and hands-on time are estimates, never sourced figures (see normalizeGuide), so the sourced
// claims this counts are the substantive ones: requirements, gotchas and steps.
const thin = (n) => { const g = good(); let left = n; const u = { label: "uncertain", note: "n" }; g.difficulty.evidence = u; g.time.evidence = u; for (const c of [...g.requirements, ...g.gotchas, ...g.steps]) c.evidence = left-- > 0 ? src(DOC) : u; return g; };
test("fewer than two sourced claims is a draft, two is not", async () => {
  for (const [n, draft] of [[0, true], [1, true], [2, false]]) {
    const { body } = await run("acme", { answer: () => thin(n) }); assert.equal(!!body.guide.meta.draft, draft, `${n} sourced`); const page = renderGuide(body.guide); assert.equal(/Draft, not a finished guide/.test(page), draft);
    if (draft) { delete body.guide.meta.draft; assert.match(renderGuide(body.guide), /Draft, not a finished guide/); }
  }
});
test("invented sources cannot lift a guide out of draft", async () => { const { body } = await run("acme", { answer: () => JSON.parse(JSON.stringify(thin(8)).replaceAll(DOC, "https://developers.acme.com/made-up")) }); assert.equal(body.guide.meta.draft, true); });

const G = "@cf/google/gemma-4-26b-a4b-it", O = "@cf/openai/gpt-oss-120b";
test("the model that did not write the guide does the second reading", async () => {
  let AI = ai(() => ({ response: text() })); let r = await run("acme", { key: null, AI }); assert.deepEqual(AI.checks, [G]); assert.equal(r.body.guide.meta.claimCheck.model, G);
  AI = ai((m) => ({ response: m === O ? bad : text() })); r = await run("acme", { key: null, AI }); assert.equal(r.body.model, G); assert.deepEqual(AI.checks, [O]);
});
test("an unsupported claim is marked uncertain with the reason, and shown", async () => {
  const { body } = await run("acme", { verdict: (m) => { const v = back(m); const id = +/^(\d+)\. Requirement: real/m.exec(m)[1]; v.results[id - 1] = { id, supported: false, problem: "The page only mentions admins <b>." }; return v; } });
  const e = body.guide.requirements[0].evidence; assert.equal(e.label, "uncertain"); assert.match(e.note, /only mentions admins/); assert.equal(body.guide.meta.claimCheck.lowered, 1); assert.ok(validateGuide(body.guide).ok);
  const page = renderGuide(body.guide); assert.match(page, /1 marked uncertain/); assert.doesNotMatch(page, /<b>\./);
});
test("a made-up quote does not count as support", async () => {
  const { body } = await run("acme", { verdict: (m) => ({ results: claimIds(m).map((id) => ({ id, supported: true, quotes: ["You must be a workspace admin to do this"] })) }) });
  assert.equal(body.guide.meta.claimCheck.kept, 0); assert.equal(body.guide.meta.draft, true); assert.ok(body.guide.steps.slice(0, 3).every((s) => s.evidence.label === "uncertain"));
});
test("if the second reading fails, the guide is shown and says so", async () => {
  for (const verdict of [() => "I refuse", () => ({ results: [] }), () => { throw new Error("4006: neurons"); }]) {
    const AI = ai(() => ({ response: text() }), verdict); const { body } = await run("acme", { key: null, AI }); assert.equal(body.ok, true); assert.equal(body.guide.meta.claimCheck.failed, true); assert.equal(body.guide.steps[0].evidence.label, "sourced"); assert.match(renderGuide(body.guide), /Claims not double-checked/);
  }
});
test("claims the second model skipped are counted, not hidden", async () => {
  const { body } = await run("acme", { verdict: (m) => ({ results: back(m).results.slice(0, 2) }) }); const c = body.guide.meta.claimCheck; assert.equal(c.kept, 2); assert.equal(c.unchecked, c.total - 2); assert.match(renderGuide(body.guide), /not answered/);
});
test("the check runs once, only on the guide that is returned", async () => {
  // Unreadable, then a schema failure, then a good guide: three writes, one check.
  let AI = ai((m, n) => ({ response: n === 1 ? bad : n === 2 ? JSON.stringify({ ...good(), steps: [] }) : text() })); let r = await run("acme", { key: null, AI });
  assert.equal(r.body.ok, true); assert.equal(AI.calls.length, 3); assert.equal(AI.checks.length, 1); assert.deepEqual(r.body.trace.filter((x) => /compare|claims/.test(x.step)).map((x) => x.step), ["compare"]);
  // Never valid: no guide, no check.
  AI = ai(() => ({ response: JSON.stringify({ ...good(), steps: [] }) })); r = await run("acme", { key: null, AI }); assert.equal(r.body.ok, false); assert.equal(AI.checks.length, 0);
});
test("the writer never checks itself, even if the other model is down", async () => {
  const AI = ai(() => ({ response: text() }), () => { throw new Error("5035"); }); let r = await run("acme", { key: null, AI }); assert.deepEqual(AI.checks, [G]); assert.equal(r.body.guide.meta.claimCheck.failed, true);
  r = await run("acme", { noChecker: true }); assert.equal(r.body.ok, true); assert.equal(r.body.guide.meta.claimCheck.failed, true); assert.match(renderGuide(r.body.guide), /not double-checked/);
});
test("an unbacked summary is flagged and unbacked advice is left out", async () => {
  const answer = () => ({ ...good(), notes: "Approvals must be on." });
  const verdict = (m) => { const v = back(m); for (const k of ["Summary", "Advice"]) { const id = +new RegExp(`^(\\d+)\\. ${k}:`, "m").exec(m)[1]; v.results[id - 1] = { id, supported: false, problem: "It says the reverse." }; } return v; };
  const { body } = await run("acme", { answer, verdict }), c = body.guide.meta.claimCheck; assert.equal(body.guide.notes, undefined); assert.equal(c.lowered, 0); assert.equal(c.kept, c.total); assert.ok(validateGuide(body.guide).ok);
  const page = renderGuide(body.guide); assert.match(page, /Part of this summary is uncertain/); assert.match(page, /advice paragraph was left out/);
  assert.match((await run("acme", { answer })).body.guide.notes, /Approvals/);
});
const box = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => { m.set(k, v); } }; };
test("the same request is answered from the saved guide, unless a fresh one is asked for", async () => {
  const env = { GUIDES: box() }, AI = ai(() => ({ response: text() })), go = (q, o) => run(q, { key: null, AI, env, ip: "203.0.113.5", ...o });
  const a = await go("acme"), b = await go(" ACME "); assert.equal(AI.calls.length, 1); assert.deepEqual(b.body.guide, a.body.guide); assert.ok(b.body.savedAt); assert.equal(b.body.trace.at(-1).step, "saved"); assert.equal(b.seen.length, 0);
  await go("acme", { fresh: true }); assert.equal(AI.calls.length, 2);
});
test("drafts and unchecked guides are not saved", async () => {
  for (const o of [{ answer: () => thin(1) }, { noChecker: true }]) { const env = { GUIDES: box() }; await run("acme", { ...o, env }); assert.ok(![...env.GUIDES.m.keys()].some((k) => k.startsWith("guide-"))); }
});
test("over the visitor limit: no model call, a clear message, saved guides still open", async () => {
  const env = { GUIDES: box(), GUIDES_PER_VISITOR: "1" }, AI = ai(() => ({ response: text() })), go = (q, o) => run(q, { key: null, AI, env, ip: "203.0.113.5", ...o });
  await go("acme"); const r = await go("acme", { fresh: true }); assert.equal(r.body.code, "visitor_limit"); assert.match(r.body.message, /resets at 00:00 UTC/); assert.equal(AI.calls.length, 1); assert.equal((await go("acme")).body.ok, true);
});
test("gaps and an empty live check are shown on the page", async () => {
  const { body } = await run("acme", { live: false }); assert.ok(body.guide.meta.gaps.length); assert.ok(body.guide.meta.liveCheck.tried > 0); assert.ok(validateGuide(body.guide).ok);
  const page = renderGuide(body.guide); assert.match(page, /What this guide leaves out/); assert.match(page, /got none it could use/);
});
const lib = { ASSETS: { fetch: async (u) => { assert.equal(new URL(u).pathname, "/data/guides.json"); return Response.json({ guides: [{ slug: "spotify", name: "Spotify", docsUrl: "https://developer.spotify.com/x" }, { slug: "slack", name: "Slack", docsUrl: "https://docs.slack.dev/x" }] }); } } };
test("a library guide opens at once: no page read, no model call, no turn used", async () => {
  const GUIDES = box();
  for (const [q, slug, fixed] of [["Spotify", "spotify", false], ["spotfiy", "spotify", true], ["Slack API", "slack", false], ["https://api.slack.com/apps", "slack", false]]) {
    const AI = ai(() => ({ response: text() })), { body, seen } = await run(q, { key: null, AI, env: { ...lib, GUIDES }, ip: "203.0.113.5" }); assert.equal(body.library, true, q); assert.equal(body.guide.slug, slug); assert.equal(!!body.corrected, fixed, q); assert.equal(seen.length + AI.calls.length + GUIDES.m.size, 0);
  }
  const r = await run("acme", { env: lib }); assert.equal(r.body.library, undefined); assert.equal(r.body.ok, true);
});
test("fresh skips the library, and exact skips the spelling fix", async () => {
  const f = await run("spotify", { env: lib, fresh: true }); assert.equal(f.body.library, undefined); assert.ok(f.seen.includes("https://developer.spotify.com"));
  const e = await run("spotfiy", { env: lib, exact: true }); assert.ok(e.seen.includes("https://spotfiy.com")); assert.ok(!e.seen.some((u) => u.includes("spotify.com")));
});
test("a misspelt name never opens the misspelt address", async () => { const { seen } = await run("notoin"); assert.ok(seen.includes("https://developers.notion.com")); assert.ok(!seen.some((u) => u.includes("notoin"))); });
test("who does what comes from the labelled steps", async () => {
  const { body } = await run("acme"); assert.deepEqual(body.guide.split.human.map((x) => x.text), ["t1", "t2", "t3"]); assert.equal(body.guide.split.human[0].evidence.label, "sourced"); assert.equal(body.guide.split.agent[0].evidence.label, "verified"); assert.ok(validateGuide(body.guide).ok); assert.ok(body.trace.every((t) => typeof t.at === "number"));
});
test("streamed: steps, then the unchecked guide, then the finished one", async () => {
  const { events, res } = await run("acme", { accept: "application/x-ndjson, application/json", verdict: (m) => { const v = back(m); v.results[0] = { id: 1, supported: false, problem: "Not on the page." }; return v; } });
  assert.match(res.headers.get("content-type"), /x-ndjson/); const at = (k) => events.findIndex((e) => e[k]), p = events[at("preview")].preview, d = events.at(-1).done;
  assert.equal(at("step"), 0); assert.ok(at("preview") > 0 && at("preview") < events.length - 1); assert.equal(events.filter((e) => e.done).length, 1); assert.equal(events[at("preview") - 1].step.step, "write");
  assert.equal(p.meta.claimCheck.pending, true); assert.match(renderGuide(p), /Not checked yet/);
  // A difficulty score is the agent's estimate: it is never shown as a sourced figure.
  assert.equal(p.difficulty.evidence.label, "uncertain"); assert.match(p.difficulty.evidence.note, /estimate, not a sourced figure/);
  assert.equal(d.ok, true); assert.equal(d.guide.meta.claimCheck.pending, undefined); assert.equal(d.guide.meta.claimCheck.lowered, 1); assert.doesNotMatch(renderGuide(d.guide), /Not checked yet/);
});
test("streamed errors arrive as a finished answer", async () => { const { events } = await run("", { accept: "application/x-ndjson" }); assert.equal(events.at(-1).done.code, "bad_request"); });
test("a review time the page states keeps its source, whatever the estimate rule does", async () => {
  const answer = () => { const g = good(); g.time = { handsOn: "20 min", handsOnWhy: "w", approvalWait: "5-10 business days for a listing", approvalWaitWhy: "w", evidence: src(DOC) }; return g; };
  // The page has to say it, and the fixture page does: 5-10 business days for a listing.
  const { body } = await run("acme", { answer, page: "PASTED PAGE https://accounts.acme.com/authorize. The team reviews a listing in 5-10 business days." });
  assert.equal(body.guide.time.evidence.label, "sourced"); assert.doesNotMatch(body.guide.time.evidence.note || "", /no page states/);
  assert.equal(body.guide.time.evidence.url, DOC);
});
test("a review time no page states is uncertain, even if the hands-on time is on the page", async () => {
  const answer = () => { const g = good(); g.time = { handsOn: "20 min", handsOnWhy: "w", approvalWait: "3 business days for a listing", approvalWaitWhy: "w", evidence: src(DOC) }; return g; };
  const { body } = await run("acme", { answer, page: "PASTED PAGE https://accounts.acme.com/authorize. Setup takes 20 min." });
  assert.equal(body.guide.time.evidence.label, "uncertain"); assert.match(body.guide.time.evidence.note, /do not state this time/);
});
test("the same live check is listed once", async () => { const { body } = await run("acme"); const page = renderGuide(body.guide); assert.equal(page.split('<ul class="sources"><li><span>')[1].split("</ul>")[0].split("lists an authorization endpoint").length - 1, 1); });
// Gemini as backup. The fake answers both jobs, and records which model was asked.
const F = "gemini-3.5-flash-lite", B = "gemini-3.1-flash-lite", dead = () => { throw new Error("4006: daily free allocation of neurons"); };
async function withGemini(o, reply = () => null) {
  const real = globalThis.fetch, asked = [];
  const seenKey = [];
  const outer = run; // run() replaces fetch, so Gemini is answered through a wrapper placed on top of it
  const g0 = Object.getOwnPropertyDescriptor(globalThis, "fetch"); let inner = real;
  Object.defineProperty(globalThis, "fetch", { configurable: true, get: () => async (u, i = {}) => {
    if (!String(u).startsWith("https://generativelanguage.googleapis.com/")) return inner(u, i);
    const model = /models\/([^:]+):/.exec(u)[1], b = JSON.parse(i.body), check = /^You check/.test(b.systemInstruction.parts[0].text); asked.push([model, check ? "check" : "write"]); seenKey.push(String(u).includes("KEY") ? "url" : i.headers["x-goog-api-key"]);
    const special = reply(model, check); if (special) return special;
    return Response.json({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: check ? JSON.stringify(back(b.contents[0].parts[0].text)) : text() }] } }] });
  }, set: (f) => { inner = f; } });
  try { return { ...(await outer("acme", { key: null, ...o, env: { GEMINI_API_KEY: "KEY", ...o.env } })), asked, seenKey }; } finally { Object.defineProperty(globalThis, "fetch", g0); globalThis.fetch = real; }
}
test("Gemini is not used while Cloudflare has allowance", async () => { const AI = ai(() => ({ response: text() })), r = await withGemini({ AI }); assert.equal(r.body.model, O); assert.deepEqual(r.asked, []); });
test("when Cloudflare runs out, one Gemini model writes and the other checks", async () => {
  const AI = ai(dead, dead), r = await withGemini({ AI }); assert.equal(r.body.ok, true, r.body.message); assert.equal(r.body.model, F); assert.deepEqual(r.asked, [[F, "write"], [B, "check"]]); assert.equal(r.body.guide.meta.claimCheck.model, B); assert.equal(AI.calls.length + AI.checks.length, 1); assert.deepEqual([...new Set(r.seenKey)], ["KEY"]); assert.doesNotMatch(JSON.stringify(r.body), /"KEY"/);
});
test("if it runs out between writing and checking, Gemini does the check", async () => { const AI = ai(() => ({ response: text() }), dead), r = await withGemini({ AI }); assert.equal(r.body.model, O); assert.deepEqual(r.asked, [[F, "check"]]); assert.equal(r.body.guide.meta.claimCheck.failed, undefined); });
test("Gemini alone is enough, and one used-up model gives way to the other without checking itself", async () => {
  let r = await withGemini({}); assert.equal(r.body.model, F);
  r = await withGemini({}, (m) => m === F && Response.json({ error: { status: "RESOURCE_EXHAUSTED", message: "quota" } }, { status: 429 })); assert.equal(r.body.model, B); assert.equal(r.body.guide.meta.claimCheck.model, "gemini-2.5-flash-lite"); assert.equal(r.asked.filter(([m]) => m === F).length, 1);
});
test("everything used up: one clear message", async () => { const r = await withGemini({ AI: ai(dead) }, () => Response.json({ error: { status: "RESOURCE_EXHAUSTED" } }, { status: 429 })); assert.equal(r.body.code, "model_error"); assert.match(r.body.message, /^Today's free AI allowance is used up/); });
test("blockers are kept when sound, checked like other claims, and never fail a guide", async () => {
  const answer = () => ({ ...good(), blockers: [{ problem: "Frozen", action: "Apply", evidence: src(DOC) }, { problem: "Made up", action: "x", evidence: src("https://nope.test") }, { problem: 5 }, null] });
  const { body } = await run("acme", { answer }); assert.equal(body.ok, true); assert.deepEqual(body.guide.blockers.map((b) => b.evidence.label), ["sourced", "uncertain"]); assert.match(body.guide.blockers[0].evidence.note, /The page says/);
  for (const blockers of ["junk", [], undefined]) assert.equal((await run("acme", { answer: () => ({ ...good(), blockers }) })).body.guide.blockers, undefined);
});
const overloaded = () => Response.json({ error: { status: "UNAVAILABLE", message: "This model is currently experiencing high demand." } }, { status: 503 });
test("an overloaded model does not cost the claim check (live site, 22 December 2026)", async () => {
  let r = await withGemini({ AI: ai(dead, dead) }, (m) => m === F && overloaded()); assert.equal(r.body.model, B); assert.equal(r.body.guide.meta.claimCheck.model, "gemini-2.5-flash-lite"); assert.ok(r.body.guide.meta.claimCheck.kept > 0);
  let n = 0; r = await withGemini({ env: { GEMINI_MODELS: `${F},${B}` } }, (m, check) => check && n++ === 0 && overloaded()); assert.equal(r.body.guide.meta.claimCheck.model, B); assert.equal(n, 2);
});
