# Atlas

A browsable library of OAuth app setup guides, plus an agent that researches a provider and writes a new guide in the same schema.

**Live:** https://oauth-atlas.pages.dev

The question this answers is not "how do I call this API". It is: *how long until this integration is actually usable by someone other than me, and what will the provider reject me for?* Every guide answers the same questions in the same shape, and every factual claim carries an evidence label: **verified**, **sourced** or **uncertain**.

## The problem, in one paragraph

An **OAuth app** is registered once with a provider. A **connection** is one user allowing that app to act for them. A developer building an agent needs the first before users can do the second, and a provider may limit or review the app before other people can use it. So the first question is not "how do I register an app" but **"do I need my own yet?"** Composio already runs OAuth apps for many providers. Every guide starts by checking [its public directory](https://docs.composio.dev/toolkits/managed-auth), then explains what registering your own involves.

## Scope

A library plus a generator. The library holds <!-- library-count -->**108 guides**: 5 hand-seeded, 101 written by the agent and saved after passing the claim check, 2 rewritten from the provider's docs after the agent's version was found wrong<!-- /library-count -->. The generator writes a guide in the same shape for any app that is not on the shelf.

The count is written by the script that adds guides, and `npm test` fails if it is wrong. The aim is a hundred. If it says fewer, that is how many passed: [LIBRARY-REPORT.md](LIBRARY-REPORT.md), written by the first run, lists every app left out and why.

Five guides were seeded by hand, chosen because those providers gate **differently**:

| Provider | What gates you |
| --- | --- |
| GitHub | Nothing. Self-serve, no review, a working client the moment you register. |
| Google | Scope tiers, each with its own review queue and its own wait. |
| Slack | Unlisted is instant; a Marketplace listing is weeks. |
| Spotify | A free tier of five users, then a business registration and a Know Your Business check. |
| Microsoft | Publisher verification, gated on a partner account you may not be able to get. |

### What to trust in each kind

| | Hand-seeded | Agent-written and saved |
| --- | --- | --- |
| How the pages were chosen | One provider at a time | Code, up to four pages |
| How the claims were checked | Against the providers' own sources while building this, with mistakes recorded in [CORRECTIONS.md](CORRECTIONS.md) | A second model found the words and code confirmed they are on the page. Nobody has read it through |
| What to rely on | The gates and review times, as of its date | Each quoted claim, once you have followed its link |
| What to doubt | Anything marked uncertain, and its age | Also what is missing: it may not have read the page that matters. "What this guide leaves out" lists the gaps code can see |
| Difficulty and hands-on time | Our estimate, not timed | The agent's estimate, not timed |

Every card and guide page says which kind it is. For a decision that costs money or weeks, open the linked page either way.

[CORRECTIONS.md](CORRECTIONS.md) is the written record behind that claim: what was checked against the providers' own sources while building this, what was wrong, and what could not be verified.

## What is here

- **A library** (`/`): five hand-seeded guides, and agent-written ones that passed the claim check.
- **A page per guide** (`/guide/google`; the older `/guide?id=google` still opens): whether you need your own app, difficulty, time and approval wait, requirements, gotchas, steps with who does each, what to do if you get stuck, and every source.
- **Live generation** (`/generate`): give an app name or website. An agent finds the provider's docs, writes a guide, checks its own claims, and gives you a link to share.
- **What we checked and got wrong** (`/checks`): the mistakes we found in generated guides and what changed.

## Run it

```bash
npm install
npm test                                # the library, then the whole test suite
npm run library                         # fill the library (see below)
npx wrangler pages dev public           # the whole site, functions included
npx wrangler pages deploy public --project-name oauth-atlas --branch test-ai   # then --branch main
```

Deploy with Wrangler. The dashboard's drag-and-drop does not include `functions/`. Bindings apply from the next deployment.

| Setting | Purpose |
| --- | --- |
| `AI` (binding) | Cloudflare Workers AI. Writes and checks guides with no key. |
| `GEMINI_API_KEY` (secret) | Google Gemini's free tier, used only when Workers AI has run out or fails. Set it for Preview and Production separately. Its terms require a paid plan for users in the EEA, Switzerland or the UK. |
| `GUIDES` (KV binding) | Keeps finished guides and visitor counts for a day, shared worldwide. Without it, each Cloudflare location keeps its own. |
| `GUIDES_PER_VISITOR` | New guides per visitor per day. Default 8; 0 for no limit. |
| `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL` | Optional. Writes with Anthropic or OpenAI instead. The claim check still needs `AI` or `GEMINI_API_KEY`. |

All optional, none in the repo, and none reach the browser.

## Fill the library

`npm run library` runs the same pipeline as the Generate page over [scripts/library-apps.txt](scripts/library-apps.txt), from the top, until the library holds a hundred guides. Needs Node 20.12 or later.

1. Put a key in a file named `.env` in this folder. It is ignored by Git.

   ```
   GEMINI_API_KEY=...
   # Optional: Workers AI from your own computer. The token needs the "Workers AI" permission.
   CLOUDFLARE_ACCOUNT_ID=...
   WORKERS_AI_TOKEN=...
   ```

2. Try three first: `npm run library -- --only "Asana,Box,Linear"`. Read them.
3. Run `npm run library`. Each guide is saved as it passes, so you can stop at any time and run it again to carry on.
4. Read `LIBRARY-REPORT.md`, run `npm test`, then deploy and commit.

| Option | Effect |
| --- | --- |
| `--target 20` | Stop at 20 guides |
| `--only "Asana,Box"` | Only these. Replaces an agent-written guide, never a hand-seeded one |
| `--retry` | Also try again the apps that failed for a lasting reason |
| `--pause 10` | Seconds between apps (5 by default) |

**What gets saved.** The claim check ran and answered every claim, at least two claims in three are backed by words on the page, the summary holds, the guide is not a draft, and it is about the app that was asked for. Anything else is retried if another try could help, or left out and reported. `npm test` applies the claim-check rule again to every saved guide.

**If the free AI allowance runs out,** the run waits about a minute, twice, in case it was a per-minute limit. Then it stops and keeps what it has. A hundred guides take at least 200 AI calls, so a free plan may need more than one day.

`public/data/guides.json` is the library. `index.json` and `guide/<app>.json` are made from it so pages stay fast. After editing it by hand, run `npm run library:parts`.

## How generation works

1. **Look up.** A known name goes to its docs, and a misspelt one is corrected in plain sight. Library and saved guides open at once.
2. **Read.** Up to four pages from the provider's own sites, found through its `llms.txt` lists and links, including a docs site on a second domain and one page on review or limits.
3. **Write.** A model writes from that text only. The guide appears now, marked "Not checked yet".
4. **Compare.** A *different* model must copy out the words behind each sourced claim, and code confirms they are on the page. No words, no "sourced".
5. **Check live.** Code reads the provider's public OAuth metadata. It never signs in or registers anything.
6. **List what is missing.** Code looks for the facts most apps need and says which are absent.

An app that connects with an API key gets that answer instead of a guide, from Composio's toolkit list. If a step fails, the page says so. A guide with too little behind it is shown as a draft.

## Key decisions

- **Start with whether you need an app at all.** For many developers the fastest path is to use a managed app now and register their own when they need their name, permissions or limits.
- **The evidence label is the feature.** `verified` means code made the check and saved the address, result and time. `sourced` means the words are on the linked page. `uncertain` gives the reason.
- **The model cannot award itself trust.** It cannot write `verified`, cite a page it was not given, or check its own guide. The check only lowers labels.
- **One schema and one renderer** for library and generated guides, so there is no second-class page.
- **Free to run, and honest when it can't.** Saved guides, a visitor limit and a backup model protect a small free allowance.

## What the seeds show

| | Difficulty | Hands-on (our estimate, not timed) | Approval wait |
| --- | --- | --- | --- |
| GitHub | 1/5 | 10-20 min | none |
| Spotify | 3/5 | 15-30 min | none for the Personal tier; no published time for the Business tier |
| Slack | 3/5 | 2-4 h | none unlisted; up to 10 business days + up to 10 weeks for a Marketplace listing |
| Google | 4/5 | 30-60 min | 2-3 business days brand, 10 business days sensitive, 6 weeks restricted, plus an annual security assessment |
| Microsoft | 5/5 | 20-40 min | minutes once prerequisites exist; the prerequisites are the wait |

Microsoft is the clearest "an hour versus a week": the portal work is smaller than Google's, but publisher verification depends on a verified Microsoft AI Cloud Partner Program account, a work identity and a publisher domain.

## Limitations

1. **Nobody has run these setups from start to finish.** `verified` covers public addresses only, and hands-on times are estimates.
2. **A real quote can still be misread.** Code catches two patterns we have seen, not every one. See `/checks`.
3. **It reads docs, it does not search the web.** Pages that need JavaScript or sit behind a login come out thin. If a site refuses automated reading, Atlas says so and does not work around it. A docs link works better than a name.
4. **Spelling correction can be wrong** for a company named almost like a listed one. "Search for exactly that" gets around it.
5. **Guides age.** Each has a date. Nothing re-checks them.
6. **The visitor limit is light.** It slows casual overuse, not a determined person.
7. **Cost is not covered,** including Google's security assessment.

## Layout

```
public/          index, guide, generate, checks; assets/; data/guides.json, index.json, guide/; schema/
functions/api/   generate.js (the pipeline), own-app.js (Composio's directory)
functions/lib/   docs (find and trim pages), models, claims, approval, coverage, probe, reach, providers, managed, directory, store, json, schema
scripts/         build-library.mjs, library-apps.txt, validate.mjs, check-live.mjs, dev-server.mjs
tests/           no network and no keys needed
```
