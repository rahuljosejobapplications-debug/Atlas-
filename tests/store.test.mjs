import test from "node:test";
import assert from "node:assert/strict";
import { openStore, takeTurn } from "../functions/lib/store.js";
import { gaps } from "../functions/lib/coverage.js";
const kv = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v, o) => { assert.equal(o.expirationTtl, 86400); m.set(k, v); } }; };
test("a visitor gets the set number of turns, and the address is not stored", async () => {
  const b = kv(), s = openStore({ GUIDES: b }, "https://x.test"); assert.deepEqual([await takeTurn(s, "203.0.113.9", 2), await takeTurn(s, "203.0.113.9", 2), await takeTurn(s, "203.0.113.9", 2), await takeTurn(s, "203.0.113.10", 2)], [true, true, false, true]); assert.doesNotMatch(JSON.stringify([...b.m]), /203\.0/);
  assert.equal(await takeTurn(s, "203.0.113.9", 0), true); assert.equal(await takeTurn(s, null, 1), true);
});
test("the built-in cache works without a binding, and broken storage blocks nothing", async () => {
  const m = new Map(); globalThis.caches = { default: { match: async (u) => m.get(u)?.clone(), put: async (u, r) => { assert.match(r.headers.get("cache-control"), /86400/); m.set(u, r); } } };
  try { let s = openStore({}, "https://x.test"); await s.put("a", { n: 1 }); assert.deepEqual(await s.get("a"), { n: 1 });
    const bad = async () => { throw new Error("down"); }; s = openStore({ GUIDES: { get: bad, put: bad } }, ""); await s.put("a", 1); assert.equal(await s.get("a"), null); assert.equal(await takeTurn(s, "1.1.1.1", 1), true);
  } finally { delete globalThis.caches; }
});
const step = (detail) => ({ title: "t", detail });
test("a missing token lifetime is flagged with the page's own words", () => {
  const g = { summary: "Tokens last up to 30 days.", time: { approvalWait: "none mentioned in the pages read" }, requirements: [{ text: "Set distribution=public" }], gotchas: [{ text: "Refresh tokens expire after 30 days." }], steps: [step("Send scope and optional PKCE parameters.")] };
  const out = gaps(g, [{ url: "https://a.test", text: "Intro here.\nAfter a request, tokens are returned. The access token is valid for 24 hours and will need to be refreshed. Example follows." }]);
  assert.equal(out.length, 2, JSON.stringify(out)); assert.match(out[0].fact, /access token lasts/); assert.equal(out[0].quote, "The access token is valid for 24 hours and will need to be refreshed"); assert.match(out[1].fact, /review/); assert.equal(out[1].quote, undefined);
});
test("a guide that covers everything has no gaps", () => assert.deepEqual(gaps({ summary: "For any workspace.", time: { approvalWait: "5-10 business days for a listing" }, requirements: [], gotchas: [{ text: "Access tokens last 24 hours by default." }], steps: [step("Use the refresh_token. Ask for scopes. PKCE is supported.")] }, []), []));
