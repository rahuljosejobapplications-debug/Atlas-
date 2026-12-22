// Runs the live checks on the five seeded providers and prints what came back.
// Changes nothing. Usage: node scripts/check-live.mjs
import { probe } from "../functions/lib/probe.js";
const seeds = {
  GitHub: { website: "https://github.com", authorizeUrl: "https://github.com/login/oauth/authorize" },
  Microsoft: { authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize" },
  Slack: { website: "https://slack.com" },
  Google: { website: "https://google.com", authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth" },
  Spotify: { website: "https://spotify.com", authorizeUrl: "https://accounts.spotify.com/authorize" },
};
for (const [name, input] of Object.entries(seeds)) {
  const r = await probe(input);
  console.log(`\n${name}: ${r.found ? "metadata found" : "nothing found"}`);
  for (const c of r.checks) console.log(`  verified  ${c.result}\n            ${c.url}  ${c.at}`);
  if (!r.found) for (const l of r.log) console.log(`  ${l.status ?? l.error}  ${l.url}`);
}
