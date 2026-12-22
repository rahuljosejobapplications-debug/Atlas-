import { validateGuide, normalizeGuide, validateCheck } from "../lib/schema.js";
import { probe } from "../lib/probe.js";
import { readJson } from "../lib/json.js";
import { engines, callFree } from "../lib/models.js";
import { openStore, takeTurn, digest } from "../lib/store.js";
import { lookUp, inLibrary } from "../lib/providers.js";
import { badStatus, wrongType, tooManyHops, badHop, noBudget, thrown, describe, explain } from "../lib/reach.js";
import { gaps } from "../lib/coverage.js";
import { CHECK_SYSTEM, claimsOf, checkMessage, applyResults, sameTimes } from "../lib/claims.js";
import { settleApproval, settleDeadlines } from "../lib/approval.js";
import { lookInDirectory } from "../lib/directory.js";
import { scoreLink, htmlLinks, llmsLinks, mdLinks, nestedLists, onBrand, pageUrl, scorePage, excerpt, hasSetup, isApproval, isSharing, looksLikeDevDocs, isMarketingPath } from "../lib/docs.js";

// Raise this when a change should stop older saved guides being shown.
const GUIDE_VERSION = 14;
const NEW_GUIDES_PER_VISITOR = 8; // a day; set GUIDES_PER_VISITOR in Cloudflare to change it, 0 for no limit
const MAX_DOC_PAGES = 4;
const MAX_ENTRY_POINTS = 4;
// The best page gets the most room; the total sent is about what it was with 9,000 each.
const PAGE_CHAR_CAPS = [14000, 7500, 7500, 7500];
const FETCH_TIMEOUT_MS = 6000; // a page we want
const GUESS_TIMEOUT_MS = 3500; // an address that may not exist
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const CLAIM_CHECK_TIMEOUT_MS = 45000;
const OAUTH_RE = /oauth|authoriz|app registration|authentication|access token|client secret|api key/i;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

function keyFor(env) {
  if (env.LLM_API_KEY) {
    const provider = env.LLM_PROVIDER || (String(env.LLM_API_KEY).startsWith("sk-ant") ? "anthropic" : "openai");
    return { key: env.LLM_API_KEY, provider };
  }
  if (env.ANTHROPIC_API_KEY) return { key: env.ANTHROPIC_API_KEY, provider: "anthropic" };
  if (env.OPENAI_API_KEY) return { key: env.OPENAI_API_KEY, provider: "openai" };
  if (engines(env).length) return { key: null, provider: "free" }; // Workers AI, with Gemini as backup
  return null;
}

async function get(url, signal) {
  return fetch(url, {
    redirect: "manual", // followed below, so each hop is counted
    headers: {
      "user-agent": "OAuthAtlasBot/1.0 (documentation research)",
      accept: "text/html,application/xhtml+xml,text/markdown;q=0.9,text/plain;q=0.8",
    },
    signal,
  });
}

// Cloudflare's free plan allows 50 requests for each run, and every redirect is one of them.
// 10 are kept for the AI calls, 5 for saved guides and visitor counts, and up to 7 for the live checks.
// 2 are kept for Composio's toolkit list, read only when a provider has no OAuth page or refuses to be read.
const REQUESTS = { total: 50, ai: 10, storage: 5, live: 7, directory: 2 };
const KEEP_FOR_READING = 12; // guesses may not use these up
const PAGE_BUDGET = REQUESTS.total - REQUESTS.ai - REQUESTS.storage - REQUESTS.live - REQUESTS.directory;
const MAX_HOPS = 4;

// "note" is told why, whenever a page could not be read. It changes nothing else.
async function tryPage(url, budget, ms = FETCH_TIMEOUT_MS, note = () => {}) {
  try {
    const signal = AbortSignal.timeout(ms);
    let res;
    for (let hop = 0; ; hop++) {
      if (hop > MAX_HOPS) { note(tooManyHops(MAX_HOPS)); return null; }
      if (!budget.take()) { note(noBudget()); return null; }
      res = await get(url, signal);
      const to = res.status >= 300 && res.status < 400 && res.headers.get("location");
      if (!to) break;
      const next = new URL(to, url);
      if (!/^https?:$/.test(next.protocol)) { note(badHop(next.href)); return null; }
      url = next.href;
    }
    if (!res.ok) { note(badStatus(res.status)); return null; }
    const type = res.headers.get("content-type") || "";
    if (!/html|text/i.test(type)) { note(wrongType(type)); return null; }
    const html = await res.text();
    return { url, html };
  } catch (err) {
    note(thrown(err, ms));
    return null;
  }
}

function htmlToText(html) {
  return String(html)
    .slice(0, 400000)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

const titleOf = (html) => {
  const s = String(html), i = s.search(/<title[\s>]/i); // some sites put a lot of code before the title
  const m = i === -1 ? null : /<title[^>]*>([\s\S]{0,200}?)<\/title>/i.exec(s.slice(i, i + 600));
  if (m) return m[1].replace(/\s+/g, " ").trim();
  const h = /^#\s+(.{1,150})$/m.exec(String(html).slice(0, 5000)); // a Markdown page
  return h ? h[1].trim() : "";
};

function registrable(host) {
  const parts = String(host).replace(/^www\./, "").split(".");
  // example.co.uk needs three parts, example.com needs two
  const twoPartSuffix = parts.length > 2 && /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2;
  return parts.slice(twoPartSuffix ? -3 : -2).join(".");
}

const brandOf = (reg) => reg.split(".")[0].replace(/[^a-z0-9]/gi, "").toLowerCase();
const isDocsHost = (host) => /^(docs?|developers?|dev|api|learn)\./i.test(host);
// Another domain counts as the provider's own only if the provider's page points to it and it carries the same name:
// dropbox.com -> docs.dropboxapi.com.
const sameName = (reg, brand) => brand.length >= 3 && brandOf(reg).startsWith(brand);

// Links worth following, on the provider's own domains, best first.
function rankLinks(links, baseUrl, own, brand) {
  const best = new Map();
  for (const { url, label, title } of links) {
    let u;
    try { u = new URL(url, baseUrl); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || !own.has(registrable(u.host))) continue;
    u.hash = "";
    const base = scoreLink(u.href, label), score = base > 0 && onBrand(u, brand) ? base + 3 : base;
    const key = pageUrl(u.href);
    if (score >= 5 && score > (best.get(key)?.score ?? 0)) best.set(key, { fetch: u.href, score, sharing: isSharing(`${u.pathname.replace(/[-_]/g, " ")} ${title || label}`), approval: isApproval(`${u.pathname.replace(/[-_]/g, " ")} ${title || label}`) /* the title, not a passing mention in its description */ });
  }
  return best;
}

function entryPoints(query, known) {
  if (known) return [...new Set([...known.starts, ...known.starts.map((u) => `https://${registrable(new URL(u).host)}`)])];
  if (/^https?:\/\//i.test(query)) return [query];
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(query) && !/\s/.test(query)) {
    return [`https://${query.replace(/^\/+/, "")}`];
  }
  const slug = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  return [
    `https://${slug}.com`,
    `https://${slug}.io`,
    `https://${slug}.app`,
    `https://${slug}.dev`,
    `https://${slug}.ai`,
  ].slice(0, MAX_ENTRY_POINTS + 2);
}

// From one provider page: read the site's own lists of docs (llms.txt) where there are any, follow the
// links that look like OAuth setup or app review, and keep the pages that best cover them.
async function gatherDocs(home, known, openPage) {
  const homeUrl = new URL(home.url), reg = registrable(homeUrl.host), brand = brandOf(reg);
  const own = new Set([reg, ...(known?.starts || []).map((u) => registrable(new URL(u).host))]);
  const isHtml = (page) => /<html|<!doctype|<body|<a\b/i.test(page.html.slice(0, 3000)) || /<a\b[^>]*href=/i.test(page.html.slice(0, 100000));
  const linksIn = (page) => (isHtml(page) ? htmlLinks(page.html, htmlToText) : mdLinks(page.html));

  // A docs site on a second domain, if this page links to one with the provider's name.
  const second = new Set();
  const notice = (url, label = "") => {
    let u; try { u = new URL(url, home.url); } catch { return; }
    const r = registrable(u.host);
    // Only a documentation host counts: docs., developers., api., dev. A different product's subdomain
    // (aistudio.google.com) is not this provider's documentation, however its link is labelled.
    if (u.protocol !== "https:" || own.has(r) || !sameName(r, brand) || !isDocsHost(u.host) || second.size >= 2) return;
    own.add(r); second.add(u.origin);
  };
  linksIn(home).forEach((l) => notice(l.url, l.label));

  // Once the provider has pointed to its docs site, there is nothing left to guess.
  const onDocs = isDocsHost(homeUrl.host);
  const lists = second.size ? [...second].map((o) => `${o}/llms.txt`) : [...new Set([`${homeUrl.origin}/llms.txt`, `https://${reg}/llms.txt`, ...(onDocs ? [] : [`https://docs.${reg}/llms.txt`])])];
  const docHosts = second.size ? [...second] : [`https://developers.${reg}`, `https://developer.${reg}`, `https://docs.${reg}`, `https://api.${reg}`, `https://${reg}/developers`, `https://${reg}/docs`].filter((u) => pageUrl(u) !== pageUrl(home.url).replace(/\/$/, ""));
  const hostPages = [];
  const listing = Promise.all(lists.map((u) => openPage(u, GUESS_TIMEOUT_MS)));
  const hosts = Promise.all(docHosts.map(async (u, i) => { hostPages[i] = await openPage(u, GUESS_TIMEOUT_MS); }));

  const fetched = new Map(); // page url -> page, so nothing is downloaded twice
  const found = new Map(); // page url -> { fetch, score, approval }
  const addLinks = (links, base) => rankLinks(links, base, own, brand).forEach((v, k) => { if (v.score > (found.get(k)?.score ?? 0)) found.set(k, v); });
  // Lists can point to more lists: one per product, then one per section.
  let level = (await listing).filter((page) => page && !/<html/i.test(page.html.slice(0, 2000)));
  for (const max of [2, 3, 0]) {
    for (const page of level) addLinks(llmsLinks(page.html), page.url);
    const deeper = max ? level.flatMap((page) => nestedLists(page.html, page.url, brand, max)).filter((u) => own.has(registrable(new URL(u).host))).slice(0, max) : [];
    if (!deeper.length) break;
    level = (await Promise.all(deeper.map((u) => openPage(u, GUESS_TIMEOUT_MS)))).filter((page) => page && !/<html/i.test(page.html.slice(0, 2000)));
  }
  // A site that lists its own docs has told us where to look, so slow guesses are not worth waiting for.
  await ([...found.values()].filter((v) => v.score >= 9).length >= 4 ? Promise.race([hosts, sleep(500)]) : hosts);
  // developers.dropbox.com redirects to its second domain, and the developer page names that domain in its links
  // even when the homepage never does: dropbox.com/developers -> docs.dropboxapi.com.
  for (const page of hostPages) if (page) { notice(page.url); linksIn(page).forEach((l) => notice(l.url, l.label)); }
  // Developer entry points that read like developer documentation, kept in case the site's own pages are marketing.
  const devCandidates = [];
  // A different product's subdomain is not this provider's developer documentation: aistudio.google.com is not
  // Google Cloud's OAuth console. The fallback stays on the provider's own developer hosts and its docs domain.
  const devHosts = new Set([`https://developers.${reg}`, `https://developer.${reg}`, `https://docs.${reg}`, `https://api.${reg}`, `https://${reg}`, `https://www.${reg}`, ...[...second].filter((o) => isDocsHost(new URL(o).host))]);
  for (const page of [home, ...hostPages]) {
    if (!page || !own.has(registrable(new URL(page.url).host))) continue;
    fetched.set(pageUrl(page.url), page);
    addLinks(linksIn(page), page.url);
    const u = new URL(page.url), text = htmlToText(page.html);
    if ((isDocsHost(u.host) || /^\/(developers?|docs?|api)(\/|$)/i.test(u.pathname)) && looksLikeDevDocs(text)) devCandidates.push({ url: pageUrl(page.url), score: scorePage(text) });
  }

  const docs = new Map();
  const tried = new Set();
  // When few requests are left, read fewer pages at a time, so the ones started can finish even if they redirect.
  const read = async (urls) => {
    for (let i = 0; i < urls.length; ) { const n = Math.max(1, Math.floor(openPage.left() / 3)); await readTogether(urls.slice(i, i + n)); i += n; if (openPage.left() <= 0) break; }
  };
  const readTogether = async (urls) => {
    urls.forEach((u) => tried.add(u));
    const pages = await Promise.all(urls.map((u) => fetched.get(u) || openPage(found.get(u)?.fetch || u)));
    pages.forEach((page, i) => {
      if (!page || !own.has(registrable(new URL(page.url).host))) return;
      const url = pageUrl(page.url), text = htmlToText(page.html);
      const approval = !!found.get(urls[i])?.approval, sharing = !!found.get(urls[i])?.sharing;
      addLinks(linksIn(page), page.url);
      // A review or listing page counts even if it never says "OAuth".
      // A marketing page is never documentation, whichever route led to it.
      if (isMarketingPath(url)) return;
      if (docs.has(url) || text.length < 300 || !(OAUTH_RE.test(text) || (approval && /review|approv|submi/i.test(text)))) return;
      docs.set(url, { url, title: titleOf(page.html), text, score: scorePage(text), setup: hasSetup(text), approval, sharing });
      fetched.set(url, page);
    });
  };
  const untried = () => [...found].filter(([u]) => !tried.has(u) && !docs.has(u)).sort((a, b) => b[1].score - a[1].score);

  // A docs URL the user pasted is read too. A bare homepage is not.
  const pasted = homeUrl.pathname.length > 1 || isDocsHost(homeUrl.host) ? pageUrl(home.url) : null;
  const first = [...new Set([...(pasted ? [pasted] : []), ...untried().slice(0, 6).map(([u]) => u)])];
  const approvalLink = untried().find(([u, v]) => v.approval && !first.includes(u));
  if (approvalLink && !first.some((u) => found.get(u)?.approval)) first.push(approvalLink[0]);
  await read(first);
  // One more hop: everything likely if there is no setup page yet, otherwise only strong leads and a missing review page.
  const rest = untried(), settled = [...docs.values()].some((d) => d.setup);
  const more = rest.filter(([, v]) => !settled || v.score >= 10).slice(0, settled ? 2 : 4);
  if (![...docs.values()].some((d) => d.approval)) { const a = rest.find(([, v]) => v.approval); if (a && !more.includes(a)) more.push(a); }
  if (![...docs.values()].some((d) => d.sharing)) { const s = rest.find(([, v]) => v.sharing); if (s && !more.includes(s)) more.push(s); }
  if (more.length) await read(more.map(([u]) => u));

  // Nothing read yet explains how to create an app, so the pages found were marketing or a menu.
  // Try the developer entry points themselves (developers.<domain>, docs.<domain>, /developers, /docs) and
  // one hop from them, before giving up. A provider whose own pages already worked never reaches this.
  if (![...docs.values()].some((d) => d.setup)) {
    const dev = devCandidates.filter((d) => !tried.has(d.url)).sort((a, b) => b.score - a.score).slice(0, 3).map((d) => d.url);
    if (dev.length) {
      await read(dev);
      const leads = untried().filter(([u, v]) => v.score >= 5 && devHosts.has(new URL(u).origin)).slice(0, 4).map(([u]) => u);
      if (leads.length) await read(leads);
    }
  }

  const p = pasted && docs.get(pageUrl(pasted));
  if (p?.setup) p.score = Infinity;
  let ranked = [...docs.values()].sort((a, b) => (a.score === b.score ? 0 : b.score - a.score));
  // On a site with several products, another product's OAuth page is about something else.
  const main = ranked.find((d) => d.setup && onBrand(d.url, brand));
  if (main) ranked = ranked.filter((d) => new URL(d.url).host !== new URL(main.url).host || onBrand(d.url, brand));
  // A remote tool server (MCP) signs people in its own way, so its page is not evidence about an ordinary OAuth app.
  const isMcp = (d) => /\bmcp\b/i.test(new URL(d.url).pathname.replace(/[-_/]/g, " "));
  if (ranked.some((d) => d.setup && !isMcp(d))) ranked = ranked.filter((d) => !isMcp(d) || d.score === Infinity);
  const picked = ranked.slice(0, MAX_DOC_PAGES);
  // Keep one page on review or listing, if there is one.
  const approval = ranked.find((d) => d.approval);
  if (approval && !picked.includes(approval)) picked[picked.length - 1] = approval;
  // And one on who can use the app: it can say something the review page does not.
  const sharing = ranked.find((d) => d.sharing);
  if (sharing && !picked.includes(sharing)) { let i = picked.length - 1; while (i > 0 && picked[i].approval) i--; if (picked.length < MAX_DOC_PAGES) picked.push(sharing); else if (i > 0) picked[i] = sharing; }
  return { docs: picked, own };
}

// The authorize or token URL the docs give, if it is on one of the provider's own domains.
function endpointIn(docs, own, word) {
  const re = new RegExp(`https:\\/\\/[^\\s"'<>()\`]+?\\/${word}\\b`, "gi");
  for (const d of docs) {
    for (const m of d.text.matchAll(re)) {
      try { if (own.has(registrable(new URL(m[0]).host))) return m[0]; } catch { /* not a url */ }
    }
  }
  return null;
}

// "sourced" has to mean a page we fetched. Code checks that, not the model.
function enforceSources(guide, docs) {
  const norm = (u) => pageUrl(u || "").replace(/\/+$/, "");
  const read = new Set(docs.map((d) => norm(d.url)));
  let marked = 0;
  const fix = (holder) => {
    const ev = holder && holder.evidence;
    if (!ev || ev.label !== "sourced" || read.has(norm(ev.url))) return;
    holder.evidence = { label: "uncertain", note: "The page cited for this was not one of the pages read, so the source was removed." };
    marked++;
  };
  [guide.difficulty, guide.time, guide.time?.otherCompanies, ...(guide.requirements || []), ...(guide.gotchas || []), ...(guide.steps || []), ...(guide.blockers || [])].forEach(fix);
  guide.sources = docs.map((d) => ({ title: d.title || d.url, url: d.url }));
  return marked;
}

const SYSTEM = `You write setup guides for developers who need to register an OAuth app with a provider and get it approved.

You are given text fetched from the provider's own documentation, with the URL each block came from. Write ONLY from that text. Any claim you state must be supported by the provided text, or be labelled "uncertain" with a note explaining what is missing.

The guide is about registering an OAuth app that OTHER people or companies can authorize. Personal access tokens, API keys and single-workspace internal tokens are a different thing: mention one as a gotcha at most, and never make it the subject. If the pages do not explain how to create such an app, say so in the summary.

Absolute rules:
- You were given only some of the provider's pages, and only parts of them ("[...]" marks a gap). Never say the provider does not document, support or require something. Say it is "not in the pages read".
- The text must state the claim itself, not something close to it. Do not turn a recommendation into a requirement, add who is allowed to do something, narrow a rule (such as HTTPS only), or state what happens if a step is skipped, unless the text says so.
- Look for these and include each one the text covers: the setting that lets other companies install the app, and its default; how long tokens last and how to refresh them; every required parameter in the authorize and token requests; review or listing rules with their stated times; approval by a customer's own admin.
- Reviews: answer two questions separately. (1) time.otherCompanies: can people at other companies use the app before any review? Start with "Yes", "No", "Up to a limit" or "Not stated in the pages read", then say why. Being able to get a token, or to use the app inside your own organization, does not make it "Yes". (2) time.approvalWait: only how long a review takes and what it is for, like "<stated time> for a marketplace listing". Never write "none to use it" there.
- Deadlines: say what has to be finished by then. "Two weeks to apply for and receive approval" must not become "two weeks to apply".
- The steps are for the developer who registers the app. A setting that a customer's admin controls in their own workspace is a gotcha, never a step, and must say whose workspace it is.
- Rules for one field are not rules for another: a webhook URL rule does not apply to redirect URIs.
- A setting that makes installs wait for an admin's approval is a restriction. Say "if a customer turns this on, their admin has to approve the app"; never say it must be on for installs to work.
- Give each kind of token its own lifetime (access token, refresh token), with the default.
- A menu entry or link title is not a source for a step. Label a step "sourced" only if the text explains that step.
- Write plain text. No Markdown, except \`backticks\` around code, endpoints and values. No multi-line code.
- Never use the evidence label "verified". You did not test anything in a console. Use "sourced" with the URL you took the claim from, or "uncertain" with a reason.
- A "sourced" claim must carry an exact URL from the provided blocks.
- If the documentation describes a review but states no timeline, write approvalWait as "not published" and mark time.evidence uncertain with a note saying so. Never invent a number of days or weeks.
- Never add a review, approval, verification or waiting step unless the fetched text says this provider has one. Most providers let you register an app with no review, so do not assume there is one. If the text mentions no review, write approvalWait as "none mentioned in the pages read", mark time.evidence uncertain, and leave review out of the steps, requirements and gotchas.
- "blockers" are 0 to 5 things that stop a developer part-way and what the text says to do: a limit on users before review, a rejected or stalled review, an error message, an admin who has to approve, an expired token. Use [] if the text covers none. Do not repeat a gotcha word for word.
- Do not pad. Leave a point out if the text does not support it.
- Step details must be concrete (menu paths, field names, endpoints) and only as specific as the fetched text supports.
- actor on each step: "agent" if a browser-driving agent could do it unaided, "human" if it needs the account owner, a legal identity, payment or a person's judgement, "both" if either could. Writing code or sending HTTP requests is "agent".

Return a single JSON object, no prose, matching this shape exactly:
{
 "slug": "kebab-case", "name": "Provider", "category": "short category",
 "docsUrl": "url", "tagline": "one sentence for a card", "summary": "2-3 sentences",
 "difficulty": {"score": 1-5, "label": "Easy|Medium|Heavy", "why": "one sentence", "evidence": {"label":"sourced|uncertain","url":"...","note":"..."}},
 "time": {"handsOn": "e.g. 20-40 min", "handsOnWhy": "...", "approvalWait": "...", "approvalWaitWhy": "...", "evidence": {"label":"sourced|uncertain","url":"...","note":"..."}, "otherCompanies": {"text":"Yes|No|Up to a limit|Not stated in the pages read. Why.","evidence":{"label":"sourced|uncertain","url":"...","note":"..."}}},
 "requirements": [{"text":"...","evidence":{"label":"sourced","url":"..."}}],
 "gotchas": [{"text":"...","evidence":{"label":"sourced","url":"..."}}],
 "steps": [{"title":"...","detail":"...","actor":"agent|human|both","evidence":{"label":"sourced","url":"..."}}],
 "blockers": [{"problem":"what stops you, or the error you see","action":"what to do about it","evidence":{"label":"sourced","url":"..."}}],
 "split": {"agent":[{"text":"..."}],"human":[{"text":"..."}]},
 "notes": "one short paragraph on the decision that matters",
 "sources": [{"title":"...","url":"..."}]
}
Give at least 1 requirement, 1 gotcha and 3 steps. Add more only where the fetched text supports them. Use double quotes for every key and string.`;

function buildUserMessage(query, docs) {
  const blocks = docs
    .map((d, i) => `--- BLOCK ${i + 1} ---\nURL: ${d.url}\nTITLE: ${d.title || ""}\n\n${d.sent}`)
    .join("\n\n");
  return `Provider as entered by the user: ${query}\n\nFetched documentation:\n\n${blocks}\n\nWrite the guide JSON now.`;
}

// Is there another model to try once these have failed?
const hasOtherModel = (env, provider, skip) => provider === "free" && engines(env).some((e) => !skip.has(e.model));

// Below this many sourced claims, a generated guide is shown as a draft.
const MIN_SOURCED = 2;
const sourcedCount = (g) => [g.difficulty, g.time, ...g.requirements, ...g.gotchas, ...g.steps].filter((c) => c?.evidence?.label === "sourced").length;

async function callModel(env, provider, key, messages, skip = new Set(), system = SYSTEM, spent) {
  if (provider === "free") return callFree(env, messages, skip, system, spent);
  const model = env.LLM_MODEL || (provider === "anthropic" ? "claude-sonnet-4-5" : "gpt-4o-mini");

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 8192, system, messages }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`model error ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
    return { text: (data.content || []).map((c) => c.text || "").join("\n"), model };
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      max_tokens: 8192,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`model error ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return { text: data.choices?.[0]?.message?.content || "", model };
}

// Compare every sourced claim with the pages. Runs once, only on the guide about to be returned. The checker is
// always a model that did not write it; with no other model connected, nothing is checked. If this step fails the guide is still shown, and says it was not double-checked.
async function checkClaims(env, guide, docs, writer, spent) {
  const claims = claimsOf(guide);
  if (!claims.length) return null;
  let timer;
  try {
    const free = { ...env, LLM_MODEL: undefined }; // a pinned model is for writing
    if (!engines(free).some((e) => e.model !== writer)) throw new Error("only the model that wrote the guide is connected");
    const out = await Promise.race([
      callFree(free, [{ role: "user", content: checkMessage(claims, docs) }], new Set([writer]), CHECK_SYSTEM, spent),
      new Promise((_, no) => { timer = setTimeout(() => no(new Error("took too long")), CLAIM_CHECK_TIMEOUT_MS); }),
    ]);
    const total = claims.filter((c) => !c.field).length;
    const result = { model: out.model, total, ...applyResults(claims, readJson(out.text).value, docs) };
    // The summary stays, with a warning. Advice the pages do not back is left out.
    for (const c of claims) {
      if (!c.field || c.holder.evidence.label !== "uncertain") continue;
      if (c.field === "notes") { delete guide.notes; result.notesRemoved = true; } else if (!sameTimes(guide.summary, c.holder.evidence.note, claims.filter((k) => !k.field && k.holder.evidence.label === "sourced").map((k) => k.text))) result.summaryProblem = c.holder.evidence.note;
    }
    return result;
  } catch (err) {
    return { failed: true, total: claims.filter((c) => !c.field).length, why: String(err?.message || err).replace(/[<>&]/g, " ").slice(0, 1500) };
  } finally {
    clearTimeout(timer);
  }
}

// With "accept: application/x-ndjson" the page gets one JSON object a line: each step as it finishes, the guide as soon
// as it is written ("preview"), then the finished answer ("done"). Without it, one plain JSON answer as before.
export async function onRequestPost({ request, env, waitUntil }) {
  if (!/x-ndjson/i.test(request.headers.get("accept") || "")) return answer(request, env, () => {});
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  const send = (o) => writer.write(enc.encode(o ? JSON.stringify(o) + "\n" : "\n")).catch(() => {}); // the visitor may have left
  const beat = setInterval(() => send(null), 10000); // keeps a quiet connection open
  const work = answer(request, env, send)
    .then(async (res) => send({ done: await res.json() }))
    .catch((err) => send({ done: { ok: false, code: "crash", message: String(err?.message || err), trace: [] } }))
    .finally(() => { clearInterval(beat); return writer.close().catch(() => {}); });
  waitUntil?.(work);
  return new Response(readable, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform" } });
}

async function answer(request, env, emit) {
  const trace = [];
  const began = Date.now();
  const step = (name, status, detail) => { const s = { step: name, status, detail: detail || "", at: Math.round((Date.now() - began) / 100) / 10 }; trace.push(s); emit({ step: s }); };

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, code: "bad_request", message: 'Send JSON: {"query":"Notion"}' }, 400);
    }
    const query = String(body.query || "").trim();
    if (!query || query.length > 200) {
      return json({ ok: false, code: "bad_request", message: "Give a provider name or website (1-200 characters)." }, 400);
    }

    // A known name goes straight to its site. A near miss is corrected, and the page says so.
    const known = lookUp(query, body.exact === true);
    const corrected = known?.corrected ? { from: query, to: known.name } : undefined;
    const subject = known ? known.name : query;

    // The library's own guides open at once: they were researched by hand and hold recorded checks.
    if (body.fresh !== true && env.ASSETS) {
      try {
        // The index is small. A hundred whole guides would take most of the free plan's 10 ms to parse.
        const read = async (path) => { try { const res = await env.ASSETS.fetch(new URL(path, request.url)); return res.ok ? await res.json() : null; } catch { return null; } };
        const index = await read("/data/index.json");
        const hit = index?.guides && inLibrary(index.guides, query, known);
        const own = hit && (await read(`/data/guide/${hit.slug}.json`));
        const guide = own?.slug === hit?.slug && own ? own : (!index || hit) && inLibrary((await read("/data/guides.json"))?.guides || [], query, known);
        if (guide) { step("library", "ok", `${guide.name} is already in the library`); return json({ ok: true, guide, library: true, corrected, trace }); }
      } catch { /* no library: write one */ }
    }

    // A guide written today for the same request is shown again. "fresh" asks for a new one.
    const store = openStore(env, new URL(request.url).origin);
    const savedKey = `guide-${await digest([GUIDE_VERSION, SYSTEM, CHECK_SYSTEM, env.LLM_MODEL || "", subject.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "")].join("|"))}`;
    if (body.fresh !== true) {
      const saved = await store.get(savedKey);
      if (saved?.guide && saved.savedAt) {
        return json({ ...saved, ok: true, corrected, trace: [...(saved.trace || []), { step: "saved", status: "ok", detail: `written ${saved.savedAt}, shown from the saved copy` }] });
      }
    }

    // 1-2. Resolve the provider and find its own OAuth documentation.
    let home = null;
    let docs = [];
    let own = new Set();
    let refusal = null;
    const tried = [];
    const budget = { left: PAGE_BUDGET, take: () => budget.left > 0 && budget.left-- > 0 };
    const guess = { take: () => budget.left > KEEP_FOR_READING && budget.take() };
    const unread = new Map(); // address -> why it could not be read
    const openPage = (url, ms) => tryPage(url, ms === GUESS_TIMEOUT_MS ? guess : budget, ms, (why) => unread.set(url, why));
    openPage.left = () => budget.left;
    // The likeliest address first. The other guesses are made together, and only if it fails.
    const entries = entryPoints(query, known);
    const opening = [];
    const open = (i) => (opening[i] ??= openPage(entries[i], entries.length > 1 ? GUESS_TIMEOUT_MS : FETCH_TIMEOUT_MS));
    for (const [i, entry] of entries.entries()) {
      if (i === 1) entries.forEach((_, j) => j && open(j));
      const page = await open(i);
      if (!page) {
        const why = unread.get(entry);
        tried.push(describe(entry, why));
        // The site is there and said no. The same name on another ending is probably a different company.
        if (why?.kind === "refused") { refusal ??= { host: new URL(entry).host, status: Number(why.detail.match(/\d+/)?.[0]) || 0 }; if (!known) break; }
        continue;
      }
      tried.push(page.url);
      home = home || page;
      ({ docs, own } = await gatherDocs(page, known, openPage));
      if (docs.length) { home = page; break; }
    }
    step("resolve", home ? "ok" : "fail", home ? home.url : tried.join("; "));
    // No OAuth page to read: does this app use OAuth at all? One read of a public list, then an answer instead of an error.
    if (!docs.some((d) => d.setup)) {
      const names = [known?.name || query];
      if (/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(query)) try { names.push(brandOf(registrable(new URL(entries[0]).host))); } catch { /* not an address */ }
      const listed = await lookInDirectory(names);
      if (listed?.noOauth) {
        step("directory", "ok", `${listed.name}: ${listed.auth.join(", ")} (${listed.url})`);
        return json({ ok: false, code: "no_oauth", message: `Composio connects to ${listed.name} with ${listed.how}, which needs no OAuth app.`, noOauth: { name: listed.name, how: listed.how, auth: listed.auth, url: listed.url, at: listed.at, ...(refusal && { refusal }), ...(home && { read: home.url }) }, trace });
      }
      step("directory", "ok", listed ? `${listed.name}: ${listed.auth.join(", ")}` : "not in Composio's list, or the list did not answer");
    }
    if (!home) {
      const { kind, message } = explain(subject, entries.map((url) => ({ url, why: unread.get(url) })));
      return json({
        ok: false,
        code: kind === "refused" ? "refused" : "no_provider",
        reason: kind,
        message,
        trace,
      });
    }
    step("fetch", docs.length ? "ok" : "fail", `${docs.length} documentation page(s)`);
    step("research", docs.length ? "ok" : "fail", `${docs.reduce((n, d) => n + d.text.length, 0)} characters read from ${docs.map((d) => d.url).join(", ") || "nothing"}`);

    if (!docs.length) {
      return json({
        ok: false,
        code: "no_docs",
        message: `Reached ${home.url} but found no page that documents OAuth or app registration. Paste the provider's developer-docs URL and it will start from there.`,
        trace,
      });
    }

    const research = {
      sources: docs.map((d) => ({ url: d.url, title: d.title || "page" })),
      chars: docs.reduce((n, d) => n + d.text.length, 0),
    };

    // 3. Without a key, stop honestly and hand back what research found.
    const auth = keyFor(env);
    if (!auth) {
      step("write", "fail", "no AI binding or LLM key configured");
      return json({
        ok: false,
        code: "no_key",
        message:
          "No AI is connected. Add a Workers AI binding named AI to the Cloudflare project, or set GEMINI_API_KEY or LLM_API_KEY. Research already works; only the writing step needs one of these.",
        research,
        trace,
      });
    }

    const limit = env.GUIDES_PER_VISITOR === undefined ? NEW_GUIDES_PER_VISITOR : Number(env.GUIDES_PER_VISITOR);
    if (!(await takeTurn(store, request.headers.get("cf-connecting-ip"), limit))) {
      step("write", "fail", "daily limit for this visitor reached");
      return json({ ok: false, code: "visitor_limit", message: `You have generated ${limit} new guides today, which is the limit for each visitor. It resets at 00:00 UTC. Saved guides still open.`, research, trace });
    }

    // Live checks run while the model writes, so they add no wait. A failed check never blocks a guide.
    const setupFound = docs.some((d) => d.setup);
    const reg = registrable(new URL(home.url).host);
    const live = probe({ website: `https://${reg}`, authorizeUrl: endpointIn(docs, own, "authorize"), tokenUrl: endpointIn(docs, own, "(?:token|access_token)"), max: REQUESTS.live }).catch(() => ({ checks: [] }));

    docs.forEach((d, i) => { d.sent = excerpt(d.text, PAGE_CHAR_CAPS[i] || 7500); }); // both models see exactly this text

    // 4. Write and validate. Unreadable JSON goes to the next model, starting fresh.
    //    A readable guide with schema errors goes back once with the validator's complaints.
    const ask = [{ role: "user", content: buildUserMessage(subject, docs) }];
    let messages = [...ask];
    let lastErrors = [];
    let code = "schema_invalid";
    let reasked = false;
    let schemaRetried = false;
    const skip = new Set();
    const spent = new Set();
    for (let attempt = 1; attempt <= 4; attempt++) {
      let out;
      try {
        out = await callModel(env, auth.provider, auth.key, messages, skip, SYSTEM, spent);
      } catch (err) {
        step("write", "fail", String(err.message || err));
        return json({ ok: false, code: "model_error", message: String(err.message || err), research, trace });
      }

      let parsed;
      let repaired;
      try {
        ({ value: parsed, repaired } = readJson(out.text));
      } catch (err) {
        code = "bad_json";
        lastErrors = [`${out.model}: ${String(err.message || err)}`];
        // The start and end of the answer, so the cause can be seen in the trace.
        const t = String(out.text).replace(/\s+/g, " ").replace(/[<>&]/g, " ");
        step("write", "fail", `attempt ${attempt}: ${lastErrors[0].replace(/[<>&]/g, " ")}. Starts: ${t.slice(0, 60)} ... Ends: ${t.slice(-60)}`);
        skip.add(out.model);
        messages = [...ask];
        if (hasOtherModel(env, auth.provider, skip)) continue;
        if (auth.provider !== "free" && !reasked) {
          reasked = true;
          skip.clear();
          messages.push({ role: "assistant", content: String(out.text).slice(0, 2000) || "(empty)" });
          messages.push({ role: "user", content: `That was not parseable JSON (${lastErrors[0]}). Return only the JSON object.` });
          continue;
        }
        break;
      }

      delete parsed.slug; // named after the provider, not after the method the model picked
      const guide = normalizeGuide(parsed, { allowVerified: false });
      delete guide.checks; // only code may record a check
      // Optional, so a bad entry is dropped instead of failing the guide.
      guide.blockers = (Array.isArray(guide.blockers) ? guide.blockers : []).filter((b) => typeof b?.problem === "string" && typeof b?.action === "string" && b.problem.trim() && b.action.trim()).slice(0, 5)
        .map((b) => ({ problem: b.problem, action: b.action, evidence: b.evidence?.label === "sourced" && b.evidence.url ? { label: "sourced", url: String(b.evidence.url) } : { label: "uncertain", note: "No page is cited for this." } }));
      if (!guide.blockers.length) delete guide.blockers;
      const marked = enforceSources(guide, docs);
      const settled = settleApproval(guide, docs), deadlines = settleDeadlines(guide, docs);
      if (deadlines) settled.push(`${deadlines} deadline(s) corrected to "apply for and receive"`);
      const sourced = Array.isArray(guide.requirements) && Array.isArray(guide.gotchas) && Array.isArray(guide.steps) ? sourcedCount(guide) : 0;
      guide.meta = { ...((sourced < MIN_SOURCED || !setupFound) && { draft: true }), ...(!setupFound && { noSetupPage: true }), generatedBy: "agent", generatedAt: new Date().toISOString().slice(0, 10), model: out.model };
      const check = validateGuide(guide, { allowVerified: false });
      if (check.ok) {
        step("write", "ok", `attempt ${attempt}, model ${out.model}${repaired ? ", JSON punctuation repaired" : ""}`);
        if (settled.length) step("approval", "ok", settled.join("; "));
        if (claimsOf(guide).length && engines({ ...env, LLM_MODEL: undefined }).some((e) => e.model !== out.model)) emit({ preview: { ...structuredClone(guide), meta: { ...guide.meta, claimCheck: { pending: true } } } });
        const second = await checkClaims(env, guide, docs, out.model, spent);
        if (second) {
          const { why, ...record } = second;
          guide.meta.claimCheck = record;
          step("compare", second.failed ? "fail" : "ok", second.failed ? `not done: ${why}` : `${second.model} compared ${second.total} claim(s) with the pages: ${second.kept} backed, ${second.lowered} marked uncertain, ${second.unchecked} not answered`);
        }
        const backed = sourcedCount(guide);
        if (backed < MIN_SOURCED) guide.meta.draft = true;
        const probed = await live;
        const checks = probed.checks.filter((c) => validateCheck(c));
        if (checks.length) {
          guide.checks = checks;
          guide.steps.push({
            title: "Confirm the endpoints from the provider's public metadata",
            detail: "Our code read this document while the guide was being written. It shows what the provider lists, not that the endpoints will accept your app.",
            actor: "agent",
            evidence: { label: "verified", url: checks[0].url, check: { ...checks[0], method: "http" } },
          });
        }
        // "Who does what" is read off the labelled steps, so it cannot say anything the steps do not.
        for (const [who, fits] of [["agent", (a) => a !== "human"], ["human", (a) => a === "human"]]) {
          const own = guide.steps.filter((s) => fits(s.actor)).map((s) => ({ text: s.title, evidence: { label: s.evidence.label, ...(s.evidence.url && { url: s.evidence.url }), ...(s.evidence.note && { note: s.evidence.note }), ...(s.evidence.check && { check: s.evidence.check }) } }));
          guide.split[who] = own.length ? own : [{ text: who === "human" ? "None of the steps is marked as needing a person." : "None of the steps is marked as something an agent can do alone." }];
        }
        if (!checks.length && probed.tried) guide.meta.liveCheck = { tried: probed.tried };
        step("live", "ok", checks.length ? `${checks.length} recorded from ${checks[0].url}` : `no OAuth metadata at the ${probed.tried || 0} public addresses tried`);
        const missing = gaps(guide, docs);
        if (missing.length) guide.meta.gaps = missing;
        step("gaps", "ok", missing.length ? `not covered: ${missing.map((m) => m.fact).join("; ")}` : "every fact on the list is covered");
        step("validate", "ok", `schema valid, ${checks.length} live check(s) recorded, ${marked} claim(s) marked down for citing a page that was not read, ${backed} sourced${guide.meta.draft ? ": shown as a draft" : ""}`);
        const result = { guide, research, trace, model: out.model };
        // Only a finished, double-checked guide is worth keeping.
        if (!guide.meta.draft && !second?.failed) await store.put(savedKey, { ...result, savedAt: new Date().toISOString() });
        return json({ ok: true, corrected, ...result });
      }

      code = "schema_invalid";
      lastErrors = check.errors.slice(0, 12);
      step("write", "fail", `attempt ${attempt}: ${lastErrors.length} schema error(s)`);
      if (schemaRetried) break;
      schemaRetried = true;
      messages.push({ role: "assistant", content: JSON.stringify(parsed) });
      messages.push({
        role: "user",
        content: `The JSON failed validation:\n- ${lastErrors.join("\n- ")}\nFix exactly these problems and return the whole JSON object again.`,
      });
    }

    step("validate", "fail", lastErrors.join(" | "));
    return json({
      ok: false,
      code,
      message: (code === "bad_json" ? "No model returned a readable guide, so nothing was shown. " : "The model's output did not pass the guide schema twice, so it was not shown. Errors: ") + lastErrors.join("; "),
      errors: lastErrors,
      research,
      trace,
    });
  } catch (err) {
    return json({
      ok: false,
      code: "crash",
      message: String(err && err.message ? err.message : err),
      trace,
    }, 200);
  }
}

export async function onRequestGet() {
  return json({ ok: false, code: "method", message: 'POST a JSON body of {"query":"Provider or docs URL"} to this endpoint.' }, 405);
}
