// Why a page could not be read, in words. Two readers: the trace gets the exact fact, the visitor gets what to do next.
export const badStatus = (status) => ({ kind: status === 530 ? "nosite" : [401, 403, 406, 429, 451].includes(status) ? "refused" : [404, 410].includes(status) ? "missing" : "status", detail: `HTTP ${status}` });
export const wrongType = (type) => ({ kind: "type", detail: `not a web page (content type ${String(type || "not given").slice(0, 60)})` });
export const tooManyHops = (max) => ({ kind: "redirects", detail: `redirected more than ${max} times` });
export const badHop = (to) => ({ kind: "redirects", detail: `redirected to an address that is not a web page (${String(to).slice(0, 80)})` });
export const noBudget = () => ({ kind: "budget", detail: "not tried: this run's request allowance was used up" });

export function thrown(err, ms) {
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return { kind: "timeout", detail: `no answer within ${ms / 1000} seconds` };
  const said = [err?.message, err?.cause?.code || err?.cause?.message].filter(Boolean).join(": ").replace(/[<>&]/g, " ").slice(0, 200);
  // Node says ENOTFOUND. Cloudflare usually answers HTTP 530 instead, handled above.
  return { kind: /ENOTFOUND|EAI_AGAIN|name not resolved|dns/i.test(said) ? "nosite" : "network", detail: `fetch failed: ${said || "no message"}` };
}

export const describe = (url, why) => `${url} ${why?.detail || "could not be read"}`;

// The most telling failure first: a site that answered says more than a guess that found nothing.
const ORDER = ["refused", "status", "type", "redirects", "timeout", "missing", "network", "budget", "nosite"];
const hostOf = (u) => { try { return new URL(u).host; } catch { return u; } };

export function explain(query, failures) {
  const known = failures.filter((f) => f.why);
  const top = [...known].sort((a, b) => ORDER.indexOf(a.why.kind) - ORDER.indexOf(b.why.kind))[0];
  if (!top) return { kind: "unknown", message: `Could not read a website for “${query}”. Paste the provider's documentation URL instead.` };
  const host = hostOf(top.url), { kind, detail } = top.why;
  const say = {
    refused: `${host} is there, but it refused Atlas's automated reader (${detail}). Another page on the same site will probably be refused too. If the docs are on a different site, paste that link.`,
    status: `${host} answered, but with an error (${detail}). It may be a temporary fault, so try again later, or paste a link to its docs.`,
    type: `${host} answered, but what it sent is ${detail}. Paste a link to its documentation page.`,
    redirects: `${host} is there, but it ${detail}. Paste the address of the documentation page you end up on.`,
    timeout: `${host} gave ${detail}. It may be slow or may be ignoring automated readers. Try again, or paste a link to its docs.`,
    missing: `${host} is there, but this address was not found (${detail}). Paste a link to its documentation page.`,
    network: `Atlas could not connect to ${host} (${detail}). Try again, or paste a link to its docs.`,
    budget: `Atlas ran out of page requests before it could open ${host}. Paste a direct link to its OAuth page.`,
    nosite: known.length > 1 ? `Atlas found no website for “${query}” at the addresses it tried. Check the spelling, or paste the provider's documentation URL.` : `There is no website at ${host}. Check the address, or paste the provider's documentation URL.`,
  };
  return { kind, message: say[kind] };
}
