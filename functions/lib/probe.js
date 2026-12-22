// Live endpoint checks for a provider. Read-only: GET requests to public metadata.
// It never signs in, sends credentials or registers a client.
// Code writes every check here, from the response. No model is involved.
// Each check has the shape Atlas already uses for evidence: { url, at, result }.
const PATHS = ["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server"];
const MAX_REQUESTS = 14, TIMEOUT_MS = 6000, MAX_BYTES = 200_000;

// Public https hosts only: no IPs, ports, logins or internal names.
export function safeUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
  if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(h)) return null;
  if (/(^|\.)(localhost|local|internal|home|lan|arpa|test|example|invalid)$/.test(h)) return null;
  return u;
}

// Look beside the authorize and token URLs the docs give, then at the usual sign-in hosts.
// The two are often on different hosts: Linear publishes at api.linear.app, where its token endpoint is.
export function candidates({ website, authorizeUrl, tokenUrl }) {
  const out = new Set();
  const a = safeUrl(authorizeUrl);
  if (a) {
    const parts = a.pathname.split("/").filter(Boolean).slice(0, -1);
    for (let n = parts.length; n >= 0; n--)
      for (const p of PATHS) out.add(a.origin + (n ? "/" + parts.slice(0, n).join("/") : "") + p);
  }
  const t = safeUrl(tokenUrl);
  if (t) for (const p of [...PATHS].reverse()) out.add(t.origin + p);
  const w = safeUrl(website);
  if (w) {
    const host = w.hostname.replace(/^www\./, "");
    for (const h of [host, "accounts." + host, "auth." + host, "login." + host])
      for (const p of PATHS) out.add("https://" + h + p);
  }
  return [...out].slice(0, MAX_REQUESTS);
}

async function readCapped(res) {
  if (!res.body) return "";
  const reader = res.body.getReader(), dec = new TextDecoder();
  let text = "", size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + dec.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error("too large"); }
    text += dec.decode(value, { stream: true });
  }
}

async function get(url, fetchFn) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    // Redirects are not followed, so a provider cannot send us to another host.
    const res = await fetchFn(url, { redirect: "manual", signal: ctl.signal, headers: { accept: "application/json" } });
    if (res.status !== 200) return { url, status: res.status };
    return { url, status: 200, doc: JSON.parse(await readCapped(res)) };
  } catch (e) {
    return { url, status: null, error: e.name === "AbortError" ? "timed out" : "no usable answer" };
  } finally { clearTimeout(timer); }
}

const list = v => Array.isArray(v) ? v.filter(x => typeof x === "string").slice(0, 12).map(x => x.slice(0, 120)) : null;

export async function probe(input, fetchFn = fetch) {
  const urls = candidates(input).slice(0, input.max || MAX_REQUESTS), results = await Promise.all(urls.map(u => get(u, fetchFn)));
  const at = new Date().toISOString(), log = results.map(({ url, status, error }) => ({ url, status, error, at }));
  const hit = results.find(r => r.doc && safeUrl(r.doc.authorization_endpoint) && safeUrl(r.doc.token_endpoint));
  if (!hit) return { found: false, tried: urls.length, checks: [], log };
  const d = hit.doc, checks = [];
  const add = (claim, observed) => checks.push({ url: hit.url, at, result: `${claim} Saw: ${observed}`.slice(0, 600) });
  // "Lists" is deliberate: a document can differ from the flow the setup docs describe.
  add("The provider's public metadata lists an authorization endpoint and a token endpoint.", `authorization_endpoint=${d.authorization_endpoint}; token_endpoint=${d.token_endpoint}`);
  const pkce = list(d.code_challenge_methods_supported), grants = list(d.grant_types_supported);
  if (pkce?.length) add(`The public metadata lists PKCE: ${pkce.join(", ")}.`, `code_challenge_methods_supported=[${pkce}]`);
  if (grants?.length) add(`The public metadata lists these grant types: ${grants.join(", ")}.`, `grant_types_supported=[${grants}]`);
  if (safeUrl(d.registration_endpoint)) add("The public metadata lists a client registration endpoint. We did not try to register.", `registration_endpoint=${d.registration_endpoint}`);
  return { found: true, tried: urls.length, checks, log };
}
