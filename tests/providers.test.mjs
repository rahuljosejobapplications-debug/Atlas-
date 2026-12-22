import test from "node:test";
import assert from "node:assert/strict";
import { lookUp, inLibrary } from "../functions/lib/providers.js";
const is = (q, name, corrected) => { const r = lookUp(q); assert.equal(r?.name, name, q); if (name) assert.equal(r.corrected, corrected, q); };
test("slips are corrected", () => { for (const [q, n] of [["notoin", "Notion"], ["Noton", "Notion"], ["lienar", "Linear"], ["dropbx", "Dropbox"], ["git hbu", "GitHub"], ["gogle", "Google"], ["Mircosoft", "Microsoft"], ["spotifi", "Spotify"], ["slak", "Slack"], ["salesfroce", "Salesforce"], ["hubspto", "HubSpot"], ["Atlasian", "Atlassian"]]) is(q, n, true); });
test("other names and spacing are not corrections", () => { for (const [q, n] of [["git hub", "GitHub"], ["NOTION", "Notion"], ["jira", "Atlassian"], ["twitter", "X"], ["Entra ID", "Microsoft"], ["Slack OAuth app", "Slack"], ["canvas", "Canvas"], ["box", "Box"]]) is(q, n, false); });
test("different companies, short words and addresses are left alone", () => { for (const q of ["Acme", "Slab", "Fox", "Superbase", "Resend", "Paid", "notoin.com", "https://spotfiy.com", "Rest", "Maker", "Clever", "Clerk"]) is(q, undefined); });
test("exact turns correction off but keeps known names", () => { assert.equal(lookUp("notoin", true), null); assert.equal(lookUp("notion", true).name, "Notion"); });
test("a shared site does not borrow another provider's guide", () => {
  const g = [{ slug: "google", name: "Google", docsUrl: "https://developers.google.com/x" }, { slug: "microsoft", name: "Microsoft (Entra ID)", docsUrl: "https://learn.microsoft.com/x" }];
  assert.equal(inLibrary(g, "developers.google.com", null)?.slug, "google"); assert.equal(inLibrary(g, "https://developers.google.com/youtube/v3", null), null); assert.equal(inLibrary(g, "https://learn.microsoft.com/en-us/linkedin/shared", null), null); assert.equal(inLibrary(g, "ms teams", lookUp("ms teams"))?.slug, "microsoft"); assert.equal(inLibrary(g, "YouTube", lookUp("YouTube")), null);
});
test("a well-known name starts at the page on registering an app", () => {
  for (const [q, part] of [["HubSpot", "working-with-oauth"], ["Canva", "creating-integrations"], ["Zoom", "integrations/create"], ["Dialpad", "docs/oauth"], ["Jira", "oauth-2-3lo-apps"], ["Confluence", "oauth-2-3lo-apps"], ["Stripe", "api-authentication/oauth"], ["PayPal", "api/rest"], ["Twilio", "org-oauth-apps"], ["Airtable", "oauth-integrations"], ["OneDrive", "auth-register-app-v2"], ["SharePoint", "auth-register-app-v2"], ["Twitter", "developer-apps"]]) assert.ok(lookUp(q, true)?.starts[0].includes(part), `${q}: ${lookUp(q, true)?.starts[0]}`);
});
test("a provider whose app-registration page cannot be read starts at its developer site", () => {
  // developer.salesforce.com answers 403 to a plain fetch, so no deep address there could be trusted.
  assert.equal(lookUp("Salesforce", true)?.starts[0], "https://developer.salesforce.com");
});
test("no provider starts on a host shared by unrelated companies", () => { for (const q of ["Basecamp", "Pipedrive", "Reddit"]) assert.ok(!(lookUp(q, true)?.starts || []).some((u) => /github\.com|readme\.io/.test(u)), q); });
