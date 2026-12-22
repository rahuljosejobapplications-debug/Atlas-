// Finding and trimming a provider's documentation: which links to follow, and which parts of a page to send.
const SETUP = /client[ _-]?(id|secret)|redirect[ _-]?ur[il]|callback[ _-]?url/i;
const WEIGHTS = [
  [/oauth/i, 6], [/oauth[ -]?2?(\.0)?[ -]*(app|application|integration|client)|(create|register|registering|creating)[^.]{0,30}\b(app|application|integration|client)\b|app registration/i, 6],
  [/authoriz|authenticat/i, 4], [/public (app|integration)/i, 3], [/integrat/i, 1], [/developer|docs?\b|api/i, 1],
  // Useful for the approval half of a guide.
  [/app review|marketplace|verification|publish(ing)? (your|an) app|submit|distribut(e|ion|ing)\b|app(lication)? approval|developer guide|production (status|approval|access|mode)|apply for production|(share|sharing) your app|manage distribution/i, 5],
  // Same words, different subject.
  [/\bmcp\b|workers?\b|webhook|changelog|upgrade|migrat|\bcli\b|\bsdk\b|\badmin\b|\bagents?\b|careers|pricing|blog|legal|privacy|analytics/i, -7],
];
export const isApproval = (s) => /app review|marketplace|verification|publish(ing)? (your|an) app|distribut(e|ion|ing)\b|app(lication)? approval|developer guide|production (status|approval|access|mode)|apply for production/i.test(s);
export const isSharing = (s) => /\b(share|sharing) (your|an) app\b|manage distribution|app distribution/i.test(s);
export const hasSetup = (text) => SETUP.test(text) && /oauth/i.test(text);

// A page that reads like developer documentation: code, endpoints, tokens, client IDs, a quickstart.
// A blog post about productivity has none of these, however many words it holds.
const DEV_SIGNALS = [
  /client[ _-]?(id|secret)/i, /redirect[ _-]?ur[il]|callback[ _-]?url/i, /access token|refresh token|bearer token/i,
  /authorization code|grant_type|response_type/i, /https:\/\/[^ "'<>]*\/(oauth|authorize|token|v\d)/i,
  /curl |fetch\(|axios|http request/i, /quickstart|get started|api reference|endpoints?/i,
  /app (registration|console|dashboard|settings)|register (an? )?(app|application)/i,
];
const DEV_CODE = /curl |https:\/\/[^ "'<>]*\/(oauth|authorize|token|v\d)|\bclient_id\b|\bgrant_type\b|\bredirect_uri\b/i;
export function looksLikeDevDocs(text) {
  const t = String(text).slice(0, 200000);
  return DEV_SIGNALS.filter((re) => re.test(t)).length >= 3 && DEV_CODE.test(t);
}

// Marketing sections, including the locale-prefixed copies (/en/resources/...) that a plain path check misses.
// A page here is a blog post or a sales page, never documentation.
export const isMarketingPath = (url) => /^https?:\/\/[^/]+\/(?:[a-z]{2}(?:[-_][a-z]{2,4})?\/)?(resources|customers|templates|solutions|features|events|blog)\//i.test(url);

export function scoreLink(url, label = "") {
  if (/\.(png|jpe?g|gif|svg|ico|css|js|mjs|pdf|zip|xml|txt|woff2?)(\?|$)/i.test(url)) return 0;
  if (isMarketingPath(url)) return 0;
  const hay = `${decodeURI2(url).replace(/^https?:\/\/[^/]+/, "").replace(/[-_/]/g, " ")} ${label}`;
  return WEIGHTS.reduce((n, [re, w]) => n + (re.test(hay) ? w : 0), 0);
}
function decodeURI2(u) { try { return decodeURI(u); } catch { return u; } }

// Links in a page. The label may hold icons and nested markup, so its size is not limited tightly.
export function htmlLinks(html, toText) {
  const out = [];
  const re = /<a\b[^>]*?\bhref=(["'])(.*?)\1[^>]*>/gi, s = String(html).slice(0, 400000);
  let m;
  while ((m = re.exec(s)) && out.length < 1500) {
    const end = s.indexOf("</a", re.lastIndex);
    const inner = end === -1 ? "" : s.slice(re.lastIndex, Math.min(end, re.lastIndex + 6000));
    out.push({ url: m[2].replace(/&amp;/g, "&"), label: toText(inner.replace(/<svg[\s\S]*?(<\/svg>|$)/gi, " ")).replace(/\s+/g, " ").slice(0, 200) });
  }
  return out;
}

// llms.txt: a plain list of a site's docs, as Markdown links with a short description.
export function llmsLinks(text) {
  return [...String(text).slice(0, 400000).matchAll(/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)(?::[ \t]*([^\n]{0,300}))?/g)].map((m) => ({ url: m[2], label: `${m[1]} ${m[3] || ""}`, title: m[1] }));
}

// Links inside a Markdown page, which may be relative.
export const mdLinks = (text) => [...String(text).slice(0, 200000).matchAll(/\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g)].map((m) => ({ url: m[2], label: m[1] }));

// Some sites keep one list per product or section. The one named after the provider matters most.
const SECTION = /auth|get[ -]?started|developer|guides?|review|publish|platform|apps?\b/i;
export function nestedLists(text, base, brand, max) {
  const seen = new Map();
  for (const { url, label } of mdLinks(text)) {
    let u; try { u = new URL(url, base); } catch { continue; }
    if (!/\/llms\.txt$/.test(u.pathname) || u.href === base) continue;
    const score = (onBrand(u, brand) ? 4 : 0) + (SECTION.test(`${u.pathname.split("/").slice(-2)[0]} ${label.split(":")[0]}`) ? 2 : 0) - (/api-reference|sdk/i.test(u.pathname) ? 3 : 0);
    seen.set(u.href, score);
  }
  return [...seen].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, max).map(([u]) => u);
}

// Is this page in the section named after the provider? (docs.dropboxapi.com/dropbox-api/..., not /riviera/...)
export const onBrand = (url, brand) => brand.length >= 3 && String(new URL(url).pathname.split("/")[1] || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(brand);

// The page a person would open. Docs sites often serve the same page as Markdown with .md added.
export const pageUrl = (u) => String(u).replace(/#.*$/, "").replace(/\/index\.md$/, "/").replace(/\.md$/, "");

const cap = (text, re, max) => Math.min(max, (text.match(re) || []).length);
export function scorePage(text) {
  return cap(text, /oauth/gi, 12) * 2 + cap(text, /client[ _-]?(id|secret)/gi, 8) * 3 + cap(text, /redirect[ _-]?ur[il]|callback[ _-]?url/gi, 8) * 3 +
    cap(text, /(create|register|new) (an? |your |a new )?(oauth |public )?(app|application|integration|connection)\b/gi, 6) * 4 + cap(text, /authoriz/gi, 10);
}

// Send the parts that matter, in order, not just the top of the page.
const KEY = [[/grant_type|response_type|refresh_token|code_verifier|code_challenge|\/token\b|\/authorize\b|\bowner=|basic auth/i, 25], [/^\(?(required|optional)\b/i, 15], [/oauth/i, 3], [/client[ _-]?(id|secret)/i, 4], [/redirect[ _-]?ur[il]|callback[ _-]?url/i, 4], [/\b(create|register|select|click|open|settings|configur)/i, 2], [/review|approv|verif|submit|marketplace|business days|weeks/i, 4], [/require|must|only|limit|cannot|can't|expire|default|\d+ (hours?|days?)/i, 2], [/distribution|\bpublic\b|\bprivate\b|any workspace|other workspaces|installable/i, 3], [/scope|authoriz|token/i, 1]];
export function excerpt(text, max) {
  if (text.length <= max) return text;
  const parts = text.split("\n").flatMap((l) => (l.length > 700 ? l.match(/[\s\S]{1,700}(?=\s|$)|[\s\S]{1,700}/g) : [l])).map((t) => t.trim()).filter(Boolean);
  const own = parts.map((p) => KEY.reduce((n, [re, w]) => n + (re.test(p) ? w : 0), 0));
  // A line gains from its neighbours, so headings and list items stay with their section.
  const rank = parts.map((p, i) => ({ i, s: own[i] * 2 + (own[i - 1] || 0) + (own[i + 1] || 0) })).sort((a, b) => b.s - a.s || a.i - b.i);
  const keep = new Set();
  let size = 0;
  for (const { i } of [{ i: 0 }, { i: 1 }, ...rank]) {
    if (i >= parts.length || keep.has(i)) continue;
    if (size + parts[i].length + 7 > max) continue;
    keep.add(i); size += parts[i].length + 7;
  }
  let out = "", last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) { out += (last === -1 ? "" : i === last + 1 ? "\n" : "\n[...]\n") + parts[i]; last = i; }
  return out.slice(0, max);
}
