import test from "node:test";
import assert from "node:assert/strict";
import { probe, safeUrl, candidates } from "../functions/lib/probe.js";
import { validateCheck } from "../functions/lib/schema.js";
const J = o => new Response(JSON.stringify(o));
const web = map => async (u, o) => { assert.equal(o.redirect, "manual"); assert.ok(!o.method); return map[u]?.() ?? new Response("", { status: 404 }); };
// Values copied from the live documents opened on 22 December 2026.
const spotify = { authorization_endpoint: "https://accounts.spotify.com/oauth2/v2/auth", token_endpoint: "https://accounts.spotify.com/api/token", code_challenge_methods_supported: ["S256"], grant_types_supported: ["authorization_code", "refresh_token"] };
const slack = { authorization_endpoint: "https://slack.com/openid/connect/authorize", token_endpoint: "https://slack.com/api/openid.connect.token", grant_types_supported: ["authorization_code"] };
test("finds metadata and records what it saw", async () => {
  const r = await probe({ website: "https://www.spotify.com" }, web({ "https://accounts.spotify.com/.well-known/openid-configuration": () => J(spotify) }));
  assert.equal(r.checks.length, 3); assert.ok(r.checks.every(validateCheck)); assert.match(r.checks[1].result, /S256/);
});
test("makes no PKCE claim when none is listed", async () => {
  const r = await probe({ website: "https://slack.com" }, web({ "https://slack.com/.well-known/openid-configuration": () => J(slack) }));
  assert.equal(r.checks.length, 2); assert.ok(!r.checks.some(c => /PKCE/.test(c.result)));
});
test("looks beside a nested authorize URL", () => assert.ok(candidates({ authorizeUrl: "https://github.com/login/oauth/authorize" }).includes("https://github.com/login/oauth/.well-known/openid-configuration")));
test("404, redirect, bad JSON, huge body and network failure give no claims", async () => {
  const u = "https://x.com/.well-known/openid-configuration";
  for (const f of [() => new Response("", { status: 404 }), () => new Response("", { status: 302, headers: { location: "https://10.0.0.1" } }), () => new Response("<html>"), () => new Response("x".repeat(300000)), () => { throw new Error("down"); }, () => J({ authorization_endpoint: "http://localhost/a", token_endpoint: "x" })]) {
    const r = await probe({ website: "https://x.com" }, web({ [u]: f })); assert.equal(r.found, false); assert.equal(r.checks.length, 0);
  }
});
test("refuses private or odd addresses", () => { for (const u of ["http://a.com", "https://127.0.0.1", "https://2130706433", "https://[::1]", "https://localhost", "https://a.internal", "https://a.com:8080", "https://u:p@a.com", "junk"]) assert.equal(safeUrl(u), null, u); });
test("never sends more than 14 requests", () => assert.ok(candidates({ website: "https://a.com", authorizeUrl: "https://a.com/1/2/3/4/5/6/7/8/9/x", tokenUrl: "https://api.a.com/token" }).length <= 14));

test("metadata beside the token endpoint is found (Linear, 22 December 2026)", async () => {
  const r = await probe({ website: "https://linear.app", authorizeUrl: "https://linear.app/oauth/authorize", tokenUrl: "https://api.linear.app/oauth/token" }, web({ "https://api.linear.app/.well-known/oauth-authorization-server": () => J({ authorization_endpoint: "https://linear.app/oauth/authorize", token_endpoint: "https://api.linear.app/oauth/token", code_challenge_methods_supported: ["S256"], grant_types_supported: ["authorization_code", "refresh_token"] }) }));
  assert.equal(r.found, true); assert.equal(r.checks.length, 3);
});
