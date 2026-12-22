import test from "node:test";
import assert from "node:assert/strict";
import { applyResults } from "../functions/lib/claims.js";
const pages = [
  { url: "https://a.test/one", sent: "Set your [redirect URIs](https://a.test/x) before you begin.\nIt&rsquo;s recommended you create a workspace, as each admin user will have access." },
  { url: "https://a.test/two", sent: "Access tokens last 24 hours by default." },
];
const one = (r, url = pages[0].url) => { const holder = { evidence: { label: "sourced", url } }; return [applyResults([{ id: 1, holder }], { results: [{ id: 1, ...r }] }, pages), holder.evidence]; };
test("quotes match despite link markup, entities, case and spacing", () => {
  for (const q of ["Set your redirect URIs before you begin", "its  recommended you CREATE a workspace"]) { const [n, e] = one({ supported: true, quotes: [q] }); assert.equal(n.kept, 1, q); assert.match(e.note, /The page says/); }
});
test("a quote found on another page that was read moves the link there", () => { const [, e] = one({ supported: true, quotes: ["Access tokens last 24 hours"] }); assert.equal(e.url, pages[1].url); });
test("tiny, missing or altered quotes are not support", () => { for (const quotes of [["admin"], [], null, "each admin user must have access", [5]]) assert.equal(one({ supported: true, quotes })[1].label, "uncertain", JSON.stringify(quotes)); });
test("only an explicit true counts as supported", () => { for (const supported of [false, "yes", undefined]) assert.equal(one({ supported, quotes: ["Set your redirect URIs before you begin"] })[1].label, "uncertain"); });

import { conflict } from "../functions/lib/claims.js";
// The two claims Linear's guide got wrong on 22 December 2026 with a real quote beside them, and near misses that are fine.
test("a real quote that contradicts the claim lowers it", () => {
  assert.match(conflict("Requirement: Provide at least one absolute HTTPS redirect URI.", ["Format: absolute HTTP or HTTPS URL"]), /also allows HTTP/);
  assert.match(conflict("Note: Workspace admins must enable third-party application approvals for new installations to be allowed.", ["a workspace admin in any other paid workspace can turn on third-party application approvals"]), /as a choice/);
  assert.match(conflict("You must be an admin", ["It is highly recommended you create a workspace, as each admin user will have access"]), /as a choice/);
});
test("sound claims pass the same rules", () => {
  for (const [c, q] of [["Refresh tokens expire in 30 days; you must refresh before that", "Each refresh token expires 30 days after issuance."], ["authorization_code must be included", "authorization_code is always required"], ["The scope can never change; you must create a new connection", "Installation scope is set once and can't be changed afterward."], ["Send users to https://a.test/authorize", "GET http://a.test"], ["Listing needs to be submitted by an owner", "To publish you need to be an owner and may add images"]]) assert.equal(conflict(c, [q]), null, c);
});
test("a quote with a word or two altered counts, and only the real words are shown", () => {
  const [n, e] = one({ supported: true, quotes: ["It is recommended you create a workspace, as each admin user will have access"] }); assert.equal(n.kept, 1); assert.match(e.note, /recommended you create a workspace/); assert.doesNotMatch(e.note, /It is/);
});
import { sameTimes } from "../functions/lib/claims.js";
test("a claim its own checker calls implied stands only with a real quote", () => {
  const problem = "The pages do not explicitly state it, though it is implied by the context."; const q = ["Set your redirect URIs before you begin"];
  assert.equal(one({ supported: false, problem, quotes: q })[1].label, "sourced"); assert.equal(one({ supported: false, problem, quotes: ["words that are nowhere on it"] })[1].label, "uncertain");
  assert.equal(one({ supported: false, problem: "This is not implied anywhere.", quotes: q })[1].label, "uncertain"); assert.equal(one({ supported: false, problem: "The page says otherwise.", quotes: q })[1].label, "uncertain");
});
test("a summary's times stand if backed claims give the same ones", () => {
  const s = "Tokens expire after 24\u202fhours with a 30\u2011day refresh token.", p = "The 24-hour value is for the pair.";
  assert.equal(sameTimes(s, p, ["access token (expires in 24 h)", "expires in 30 days"]), true); assert.equal(sameTimes(s, p, ["expires in 30 days"]), false); assert.equal(sameTimes(s, "It says the reverse.", ["24 h", "30 days"]), false);
});
