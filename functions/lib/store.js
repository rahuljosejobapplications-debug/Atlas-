// Finished guides are kept for a day, and each visitor gets a daily number of new ones, so the free AI allowance lasts.
// With a KV binding named GUIDES both are shared worldwide. Without one, Cloudflare's built-in cache is used:
// no setup, but each Cloudflare location keeps its own copy and its own count.
// If storage fails, guides are still written; nothing here may stop one.
export const DAY = 86400;

export async function digest(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function openStore(env, origin) {
  const kv = env.GUIDES, cache = kv ? null : globalThis.caches?.default;
  const at = (key) => `${origin}/__atlas/${key}`;
  return {
    async get(key) {
      try {
        if (kv) return await kv.get(key, "json");
        const res = cache && (await cache.match(at(key)));
        return res ? await res.json() : null;
      } catch { return null; }
    },
    async put(key, value) {
      try {
        const body = JSON.stringify(value);
        if (kv) await kv.put(key, body, { expirationTtl: DAY });
        else if (cache) await cache.put(at(key), new Response(body, { headers: { "content-type": "application/json", "cache-control": `max-age=${DAY}` } }));
      } catch { /* not saved */ }
    },
  };
}

// Counts one new guide for this visitor. The address is hashed with the date, never stored as it is.
export async function takeTurn(store, ip, limit) {
  if (!ip || !(limit > 0)) return true;
  const day = new Date().toISOString().slice(0, 10), key = `turns-${await digest(`${day}|${ip}`)}`;
  const used = Number((await store.get(key))?.n) || 0;
  if (used >= limit) return false;
  await store.put(key, { n: used + 1 });
  return true;
}
