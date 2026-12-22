import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/generate.js";
import { htmlLinks, llmsLinks, scoreLink, excerpt, pageUrl, looksLikeDevDocs } from "../functions/lib/docs.js";
import { renderGuide } from "../public/assets/render.js";
const T = (h) => h.replace(/<[^>]+>/g, " ");
// Real entries from Notion's and Linear's llms.txt, 22 December 2026.
const NOTION = `- [Quickstart](https://developers.notion.com/guides/notion-api/quick-start.md): Create a page in your Notion workspace with a personal access token and a single API request.
- [OAuth integrations](https://developers.notion.com/guides/connections-and-tokens/oauth-integrations/overview.md): Build an internal tool for your Notion workspaces where each user authorizes their own access.
- [Public integrations](https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview.md): Create an OAuth integration available to any Notion workspace, with the option to list it on the Marketplace.
- [List on the Marketplace](https://developers.notion.com/guides/connections-and-tokens/public-integrations/marketplace-listing.md): Submit your public connection to the Notion Marketplace and prepare its listing for review.
- [Authorization](https://developers.notion.com/guides/authorization/overview.md): Authenticate Notion API requests with personal access tokens, internal connection tokens, or OAuth integration OAuth flows.
- [Build an MCP client for Notion](https://developers.notion.com/guides/mcp/build-mcp-client.md): Connect your app or AI assistant to Notion MCP with OAuth 2.0, PKCE, and support for Notion's tools.
- [OAuth](https://developers.notion.com/workers/guides/oauth.md): Authenticate with third-party APIs like GitHub, Google, and Salesforce from a Notion Worker.
- [Introduction](https://developers.notion.com/reference/intro.md): Find the base URL, headers, and data formats for Notion API requests.
- [Introduction](https://developers.notion.com/reference/admin/intro.md): Learn the conventions, authentication, and pagination patterns used for Notion's Admin API.`;
const rank = (t) => llmsLinks(t).map((l) => [scoreLink(l.url, l.label), pageUrl(l.url)]).sort((a, b) => b[0] - a[0]);
test("Notion's list puts OAuth app pages first and other subjects last", () => {
  const r = rank(NOTION), top = r.slice(0, 4).map((x) => x[1]).join(" ");
  for (const w of ["oauth-integrations/overview", "public-integrations/overview", "authorization/overview"]) assert.match(top, new RegExp(w), JSON.stringify(r));
  for (const w of ["/mcp/", "/workers/", "quick-start", "/reference/"]) assert.doesNotMatch(top, new RegExp(w));
});
test("a menu link with a large icon inside is found", () => {
  const l = htmlLinks(`<a class="x" href="/developers/oauth-2-0-authentication"><svg>${"<path d='M0 0'/>".repeat(60)}</svg><span title="t">OAuth 2.0 authentication</span></a>`, T);
  assert.equal(l[0].url, "/developers/oauth-2-0-authentication"); assert.match(l[0].label, /OAuth 2.0/); assert.ok(scoreLink("https://linear.app" + l[0].url, l[0].label) >= 5);
});
test("an excerpt keeps the useful part from deep in a page, in order", () => {
  const e = excerpt("Title\nIntro\n" + "Menu item about colours\n".repeat(900) + "Create an OAuth app\nEnter the redirect URI and copy the client secret\nReview takes 5 business days\n" + "Footer words\n".repeat(900), 2000);
  assert.ok(e.length <= 2000); assert.ok(e.indexOf("Create an OAuth app") < e.indexOf("client secret")); assert.match(e, /5 business days/); assert.match(e, /^Title/); assert.match(e, /\[\.\.\.\]/);
});
const md = (t) => new Response(t, { headers: { "content-type": "text/markdown" } }), pad = "Words about the product. ".repeat(20);
async function run(query, site) {
  const real = globalThis.fetch, seen = []; let prompt = "";
  const g = { name: "Acme", slug: "acme-pat", summary: "s", difficulty: { score: 1, label: "Easy", why: "w", evidence: { label: "uncertain", note: "n" } }, time: { handsOn: "1", approvalWait: "x", evidence: { label: "uncertain", note: "n" } }, requirements: [{ text: "r", evidence: { label: "sourced", url: query } }], gotchas: [{ text: "g", evidence: { label: "sourced", url: query } }], steps: [1, 2, 3].map(() => ({ title: "t", detail: "Click **New** and `x`", actor: "human", evidence: { label: "sourced", url: query } })), split: { agent: [{ text: "a" }], human: [{ text: "h" }] } };
  globalThis.fetch = async (u) => { u = String(u); seen.push(u); return site[u] ? site[u]() : new Response("", { status: 404 }); };
  try { const env = { AI: { run: async (m, o) => { if (/^You check/.test(o.messages[0].content)) return { response: "no" }; prompt = o.messages[1].content; return { response: JSON.stringify(g) }; } } }; return { body: await (await onRequestPost({ request: new Request("https://x.test", { method: "POST", body: JSON.stringify({ query }) }), env })).json(), prompt, seen }; } finally { globalThis.fetch = real; }
}
const html = (t) => () => new Response(t, { headers: { "content-type": "text/html" } });
test("from a docs index, the list leads to the OAuth page, cited without .md", async () => {
  const { body, prompt, seen } = await run("https://developers.acme.com", { "https://developers.acme.com": html(`<title>Acme</title><p>API key authentication ${pad}</p>`), "https://developers.acme.com/llms.txt": () => md("- [OAuth apps](https://developers.acme.com/oauth-apps.md): Create an OAuth app\n- [Marketplace review](https://developers.acme.com/listing.md): Submit your app for review"), "https://developers.acme.com/oauth-apps.md": () => md(`# OAuth apps\nCreate an OAuth app, add a redirect URI, copy the client secret. ${pad}`), "https://developers.acme.com/listing.md": () => md(`# Listing\nSubmit your listing. The team reviews it in 5-10 business days. ${pad}`) });
  assert.equal(body.ok, true, body.message); const urls = body.guide.sources.map((s) => s.url);
  assert.equal(urls[0], "https://developers.acme.com/oauth-apps"); assert.ok(urls.includes("https://developers.acme.com/listing")); assert.match(prompt, /copy the client secret/); assert.match(prompt, /5-10 business days/); assert.equal(body.guide.slug, "acme"); assert.equal(body.guide.meta.draft, undefined); assert.ok(seen.length < 45, seen.length);
  const page = renderGuide(body.guide); assert.match(page, /<strong>New<\/strong>/);
});
test("only an index page found: a draft that says so, even with sourced claims", async () => {
  const { body } = await run("https://acme.com/developers", { "https://acme.com/developers": html(`<title>D</title><p>OAuth 2.0 authentication is in the menu. ${pad}</p>`) });
  assert.equal(body.guide.meta.draft, true); assert.match(renderGuide(body.guide), /found no page explaining how to create an OAuth app/);
});
test("an admin-approval page is recognised", () => assert.ok(scoreLink("https://linear.app/docs/third-party-application-approvals.md", "Third-Party App Approvals") >= 5));
test("the setting that opens an app to others survives trimming", () => assert.match(excerpt("T\n" + "filler words here\n".repeat(900) + "distribution: private means only the current workspace. Default is private.\n" + "more filler\n".repeat(900), 1500), /Default is private/));
test("trimming keeps the token parameters and endpoint", () => {
  const e = excerpt(readFileSync(new URL("./fixture-params.txt", import.meta.url), "utf8"), 7500);
  for (const w of ["oauth/token", "grant_type=authorization_code", "grant_type=refresh_token", "Authorization code from"]) assert.ok(e.includes(w), w);
});
test("a page that only mentions the Marketplace does not crowd out the listing page", async () => {
  const filler = (t) => () => md(`# ${t}\nCreate an OAuth app, set the redirect URI, copy the client secret. ${pad}`), b = "https://developers.acme.com/";
  const names = ["public", "oauth-integrations", "authorization", "oauth-apps", "oauth-setup"];
  const { body } = await run(b.slice(0, -1), { [b.slice(0, -1)]: html(`<p>${pad} API key authentication</p>`), [b + "llms.txt"]: () => md(names.map((n) => `- [OAuth ${n}](${b}${n}.md): Create an OAuth integration, with the option to list it on the Marketplace`).join("\n") + `\n- [List on the Marketplace](${b}listing.md): Submit for review`), [b + "listing.md"]: () => md(`# Listing\nThe team reviews it in 5-10 business days. ${pad}`), ...Object.fromEntries(names.map((n) => [b + n + ".md", filler(n)])) });
  assert.ok(body.guide.sources.some((s) => s.url === b + "listing"), JSON.stringify(body.guide.sources));
});
test("slow guesses are not waited for when the site lists its docs", async () => {
  const b = "https://developers.acme.com/", real = AbortSignal.timeout, slow = () => new Promise((r) => setTimeout(() => r(new Response("", { status: 404 })), 3000)), names = ["oauth-a", "oauth-b", "oauth-c", "oauth-d"];
  const t = Date.now(), { body } = await run(b.slice(0, -1), { [b.slice(0, -1)]: html(`<p>${pad} API key authentication</p>`), "https://docs.acme.com": slow, "https://api.acme.com": slow, [b + "llms.txt"]: () => md(names.map((n) => `- [OAuth app ${n}](${b}${n}.md): Create an OAuth app`).join("\n")), ...Object.fromEntries(names.map((n) => [b + n + ".md", () => md(`# ${n}\nCreate an OAuth app, set the redirect URI, copy the client secret. ${pad}`)])) });
  assert.equal(body.ok, true, body.message); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});
// Laid out like Dropbox on 22 December 2026: docs on a second domain, one list per product, and another product's OAuth page listed.
test("docs on a second domain are found, and another product's OAuth page is not used", async () => {
  const d = "https://docs.acmeapi.com", m = `${d}/acme-api`, oauth = `Register the app, add redirect URIs, copy the client secret for OAuth. Send users to https://www.acme.com/oauth2/authorize. ${pad}`;
  const site = {
    "https://www.acme.com/developers": html(`<html><p>API key authentication ${pad}</p><a href="${d}/">view documentation</a><a href="https://docs.other.com/oauth">OAuth documentation</a><a href="/resources/distributed-oauth-work">Distributed OAuth app work</a></html>`),
    [`${d}/llms.txt`]: () => md(`- [Acme API](${m}/llms.txt): Files\n  - [Authorization](${m}/docs/get-started/authorization.md)\n- [Riviera](${d}/riviera/llms.txt): Content\n  - [OAuth](${d}/riviera/docs/o-auth.md)`),
    [`${m}/docs/get-started/authorization.md`]: () => md(`# Authorization\nOAuth client secret and redirect URI basics. See the [OAuth guide](/acme-api/docs/oauth) and [Developer guide](/acme-api/docs/developer-guide). ${pad}`),
    [`${d}/riviera/docs/o-auth.md`]: () => md(`# Riviera OAuth\n${"OAuth client_id client_secret redirect_uri authorize. ".repeat(30)}`),
    [`${m}/docs/oauth`]: () => md(`# OAuth guide\n${oauth}`), [`${m}/docs/developer-guide`]: () => md(`# Developer guide\nApps start in development. Apply for production; review follows after 50 users. ${pad}`),
  };
  const { body, seen } = await run("https://www.acme.com/developers", site), urls = body.guide.sources.map((s) => s.url);
  assert.equal(body.ok, true, body.message); for (const u of [`${m}/docs/oauth`, `${m}/docs/developer-guide`, `${m}/docs/get-started/authorization`]) assert.ok(urls.includes(u), `${u} missing: ${urls}`);
  assert.ok(!urls.some((u) => /riviera|resources|other\.com/.test(u)), String(urls)); assert.ok(!seen.some((u) => u.includes("other.com"))); assert.equal(body.guide.meta.noSetupPage, undefined); assert.ok(seen.length <= 48, String(seen.length));
});
test("distributed work is not app distribution", () => { assert.equal(scoreLink("https://www.dropbox.com/resources/how-to-be-productive", "productive in a distributed workplace"), 0); assert.ok(scoreLink("https://a.com/distributed-teams", "Distributed teams") < 5); assert.ok(scoreLink("https://a.com/docs/app-distribution", "App distribution") >= 5); });

// 22 December 2026: asked for dropbox.com, the generator read two productivity blog posts and never reached
// dropbox.com/developers. These two tests are the two shapes that fix has to cover.
const pad2 = "Our product helps teams work better. ".repeat(40);
test("a marketing homepage falls through to the developer subdomain", async () => {
  const dev = "https://developers.acme.com";
  const site = {
    "https://www.acme.com": html(`<title>Acme</title><p>${pad2}</p><a href="/en/resources/how-to-be-productive">How to be productive in a distributed workplace</a><a href="/en/resources/intrapersonal-communication">Intrapersonal communication at work</a>`),
    "https://www.acme.com/en/resources/how-to-be-productive": html(`<title>Productive</title><p>Work better in a distributed workplace ${pad2}</p>`),
    "https://www.acme.com/en/resources/intrapersonal-communication": html(`<title>Communication</title><p>Talk better at work ${pad2}</p>`),
    [dev]: html(`<title>Acme for developers</title><p>Build with the Acme API. Quickstart with a client_id, a redirect_uri and an access token. curl https://api.acme.com/v1/me ${pad2}</p><a href="/docs/oauth">OAuth guide</a>`),
    [`${dev}/docs/oauth`]: () => md(`# OAuth guide\nCreate an OAuth app, set the redirect URI, copy the client secret. Send users to https://www.acme.com/oauth2/authorize ${pad2}`),
  };
  const { body } = await run("https://www.acme.com", site), urls = body.guide.sources.map((s) => s.url);
  assert.equal(body.ok, true, body.message);
  assert.ok(urls.includes(`${dev}/docs/oauth`), `subdomain docs missing: ${urls}`);
  assert.ok(!urls.some((u) => /resources/.test(u)), `a blog post was used: ${urls}`);
});
test("a docs site on a separate domain is found from the developer page the homepage never links to", async () => {
  const d = "https://docs.acmeapi.com", m = `${d}/acme-api`;
  const site = {
    "https://www.acme.com": html(`<title>Acme</title><p>${pad2}</p>`), // no links to anything
    "https://acme.com/developers": html(`<title>Acme platform</title><p>Build on the Acme platform. Reference documentation for the endpoints. curl https://api.acme.com/v1/me ${pad2}</p><a href="${m}/docs/oauth">OAuth</a><a href="${m}/docs/overview">Overview</a>`),
    [`${m}/docs/oauth`]: () => md(`# OAuth\nCreate an OAuth app, add a redirect URI, copy the client secret. Authorize at https://www.acme.com/oauth2/authorize ${pad2}`),
    [`${m}/docs/overview`]: () => md(`# Overview\nEndpoints, client_id and access token. ${pad2}`),
  };
  const { body } = await run("https://www.acme.com", site), urls = body.guide.sources.map((s) => s.url);
  assert.equal(body.ok, true, body.message);
  assert.ok(urls.includes(`${m}/docs/oauth`), `separate-domain docs missing: ${urls}`);
});
test("a locale-prefixed marketing page scores nothing, a developer page scores well", () => {
  assert.equal(scoreLink("https://www.acme.com/en/resources/how-to-be-productive", "How to be productive in a distributed workplace"), 0);
  assert.equal(scoreLink("https://www.acme.com/resources/intrapersonal-communication", "Intrapersonal communication"), 0);
  assert.ok(scoreLink("https://www.acme.com/developers/oauth-guide", "OAuth guide") >= 5);
});
test("a blog post does not read like developer documentation, a quickstart does", () => {
  assert.equal(looksLikeDevDocs(`How to be productive in a distributed workplace. ${pad2}`), false);
  assert.equal(looksLikeDevDocs(`Create an OAuth app. Add a redirect URI, copy the client_id and client secret, exchange the authorization code at https://api.acme.com/oauth/token with grant_type=authorization_code. curl https://api.acme.com/v1/me ${pad2}`), true);
});
