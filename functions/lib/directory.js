// Some apps have no OAuth app to register: they connect with an API key. Composio's public toolkit list says how each one
// connects, so Atlas can answer that even when the provider's own site will not let it read.
export const TOOLKITS = "https://docs.composio.dev/toolkits";
const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const NAMES = { API_KEY: "an API key", BEARER_TOKEN: "an access token", BASIC: "a username and password", BASIC_WITH_JWT: "a username and password", NO_AUTH: "no sign-in" };

// | [ActiveMerge](/toolkits/active_merge.md) | `ACTIVE_MERGE` | 13 | 0 | API_KEY | — |
export function findToolkit(text, names) {
  const want = new Set(names.map(flat).filter((n) => n.length >= 2));
  for (const m of String(text).matchAll(/^\|\s*\[([^\]]+)\]\(\/toolkits\/([\w-]+)(?:\.md)?\)\s*\|[^|]*\|[^|]*\|[^|]*\|([^|]*)\|/gm)) {
    if (!want.has(flat(m[1])) && !want.has(flat(m[2]))) continue;
    const auth = m[3].toUpperCase().match(/[A-Z][A-Z0-9_]+/g) || [];
    // Only say "no OAuth" when every way listed is one we know is not OAuth.
    return { name: m[1].trim(), slug: m[2], auth, url: `${TOOLKITS}/${m[2]}`, noOauth: auth.length > 0 && auth.every((a) => Object.hasOwn(NAMES, a)), how: [...new Set(auth.map((a) => NAMES[a] || a))].join(" or ") };
  }
  return null;
}

export async function lookInDirectory(names) {
  try {
    const res = await fetch(`${TOOLKITS}.md`, { headers: { accept: "text/markdown,text/plain" }, signal: AbortSignal.timeout(6000) });
    const hit = res.ok ? findToolkit(await res.text(), names) : null;
    return hit && { ...hit, at: new Date().toISOString() };
  } catch { return null; }
}
