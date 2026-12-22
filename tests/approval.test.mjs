import test from "node:test";
import assert from "node:assert/strict";
import { settleApproval, settleDeadlines, lengths } from "../functions/lib/approval.js";
import { conflict, claimsOf } from "../functions/lib/claims.js";
import { renderGuide } from "../public/assets/render.js";
// Wording read on the providers' own pages, 22 December 2026.
const PUBLISH = { url: "https://developers.asana.com/docs/publish-your-app", text: "Submitting your app for review is not required to obtain a token. You only need to submit your app if you intend to:\nMake your app available to users in any Asana workspace, beyond your own organization or development environment\nList your app publicly on the Asana app directory\nReview timelines\nWe aim to provide an initial response on app submissions within one week." };
const SHARE = { url: "https://developers.asana.com/docs/share-your-app", text: "Any workspace. This will allow users from any Asana workspace to authorize the app if they are given the authorization URL." };
const DROPBOX = { url: "https://docs.dropboxapi.com/dropbox-api/docs/developer-resources/developer-guide", text: "Once your app links 50 Dropbox users, you will have two weeks to apply for and receive production status approval before your app's ability to link additional Dropbox users will be frozen." };
const FALSE = "Initial response time is approximately one week. — estimate, not a sourced figure: no page states a number for this";
const asana = () => ({ time: { handsOn: "30-60 min", approvalWait: "none to use it; 1 week initial response for a marketplace listing", approvalWaitWhy: "Review is not required to use the app.", evidence: { label: "uncertain", url: PUBLISH.url, note: FALSE } } });

test("lengths match across words, digits and ranges", () => { assert.deepEqual(lengths("within one week, 5–10 business days, 2 weeks").map((l) => l.key), ["1week", "5-10day", "2week"]); assert.deepEqual(lengths("none mentioned"), []); });
test("Asana: the stated week is sourced again and the false note is gone", () => { const g = asana(); settleApproval(g, [PUBLISH]); assert.deepEqual(g.time.evidence, { label: "sourced", url: PUBLISH.url }); assert.equal(g.time.approvalWait, "1 week initial response for a marketplace listing"); });
test("Asana: only the review page read gives a No with its words", () => { const g = asana(); settleApproval(g, [PUBLISH]); assert.match(g.time.otherCompanies.text, /^No\./); assert.equal(g.time.otherCompanies.evidence.label, "sourced"); assert.match(g.time.otherCompanies.evidence.note, /beyond your own organization/); });
test("Asana: with both pages read, the disagreement is shown and nothing is claimed", () => { const g = asana(); settleApproval(g, [PUBLISH, SHARE]); const o = g.time.otherCompanies; assert.match(o.text, /disagree/); assert.equal(o.evidence.label, "uncertain"); assert.match(o.evidence.note, /share-your-app/); assert.doesNotMatch(g.time.approvalWait, /none to use/); });
test("a time no page states is not sourced", () => { const g = asana(); g.time.approvalWait = "3 weeks"; settleApproval(g, [PUBLISH]); assert.equal(g.time.evidence.label, "uncertain"); });
test("listing-only review, or a customer's admin, does not become a No", () => { for (const text of ["You must submit your app to be listed in the marketplace for other companies.", "Your app must be approved by an admin at other organizations.", "Review is optional."]) { const g = { time: { approvalWait: "not published", evidence: { label: "uncertain", note: "n" }, otherCompanies: { text: "Yes.", evidence: { label: "sourced", url: "https://a.test/x" } } } }; settleApproval(g, [{ url: "https://a.test/x", text }]); assert.equal(g.time.otherCompanies.text, "Yes.", text); } });
test("no answer from the model reads as not stated", () => { const g = { time: { approvalWait: "not published", evidence: { label: "uncertain", note: "n" } } }; settleApproval(g, [{ url: "https://a.test", text: "x" }]); assert.match(g.time.otherCompanies.text, /^Not stated/); });
test("Dropbox: the deadline is for approval, not for applying", () => {
  const g = { gotchas: [{ text: "Once this limit is hit, you have two weeks to apply for production status before the app is frozen." }, { text: "Apply for production status." }], time: {} };
  assert.equal(settleDeadlines(g, [DROPBOX]), 1); assert.match(g.gotchas[0].text, /two weeks to apply for and receive production status/); assert.equal(g.gotchas[1].text, "Apply for production status.");
  assert.equal(settleDeadlines(g, [DROPBOX]), 0); assert.equal(settleDeadlines({ gotchas: [{ text: "2 weeks to apply for a job" }] }, [PUBLISH]), 0);
});
test("a deadline that could not be reworded loses its source", () => { assert.match(conflict("You have two weeks to apply.", [DROPBOX.text]), /received by then/); assert.equal(conflict("You have two weeks to apply for and receive approval.", [DROPBOX.text]), null); });
test("the answer is claim-checked and shown", () => {
  const g = { name: "A", summary: "s", difficulty: { score: 1, label: "Easy", why: "w", evidence: { label: "uncertain", note: "n" } }, requirements: [], gotchas: [], steps: [], split: { agent: [], human: [] }, sources: [], ...asana() }; settleApproval(g, [PUBLISH]);
  assert.ok(claimsOf(g).some((c) => /other companies use the app before any review\? No/.test(c.text))); const page = renderGuide(g); assert.match(page, /Can other companies use it without a review\?/); assert.match(page, /Review time/);
  delete g.time.otherCompanies; assert.doesNotMatch(renderGuide(g), /Can other companies/); assert.match(renderGuide(g), /Approval wait/);
});
