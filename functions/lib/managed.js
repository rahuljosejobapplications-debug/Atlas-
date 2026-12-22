// Does Composio already run an OAuth app for this provider? Read from its public directory, by code.
export const DIRECTORY = "https://docs.composio.dev/toolkits/managed-auth";

const flat = (s) => String(s).toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]/g, "");

export function parseDirectory(text) {
  const own = text.search(/^## Bring your own OAuth app/m), managed = text.search(/^## Composio-managed OAuth/m);
  if (managed === -1 || own < managed) return null; // the page has changed: say so instead of guessing
  // "X MCP" entries are remote tool servers, not the provider's own OAuth app.
  const rows = (s) => [...s.matchAll(/^\|\s*\[([^\]]+)\]\(([^)\s]+)\)\s*\|/gm)].map((m) => m[1].trim()).filter((n) => !/\bMCP$/i.test(n));
  const out = { managed: rows(text.slice(managed, own)), own: rows(text.slice(own)) };
  return out.managed.length > 20 && out.own.length > 20 ? out : null;
}

// One exact match wins. Otherwise a provider with many products (Google, Microsoft, Atlassian) is matched by family.
export function match(list, name, others = []) {
  const plain = String(name).replace(/\([^)]*\)/g, " ").trim(), key = flat(name);
  for (const status of ["managed", "own"]) { const hit = list[status].find((n) => flat(n) === key); if (hit) return { status, managed: status === "managed" ? [hit] : [], own: status === "own" ? [hit] : [] }; }
  const keys = new Set(others.map(flat)), family = (n) => keys.has(flat(n)) || n.toLowerCase().startsWith(`${plain.toLowerCase()} `);
  const managed = list.managed.filter(family), own = list.own.filter(family);
  return { status: managed.length ? (own.length ? "mixed" : "managed") : own.length ? "own" : "absent", managed, own };
}
