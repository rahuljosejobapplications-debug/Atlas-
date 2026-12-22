// What may join the library, and why the rest may not. No network here, so every rule can be tested.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, unlinkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { validateGuide } from "../../functions/lib/schema.js";
import { claimsOf } from "../../functions/lib/claims.js";
import { pageUrl } from "../../functions/lib/docs.js";
import { sharesSite, lookUp } from "../../functions/lib/providers.js";

const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
export const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const isSeed = (g) => g?.meta?.generatedBy !== "agent";
const key = (u) => pageUrl(u || "").replace(/\/+$/, "");

// again: worth another try later in the run. fault: where to look first.
export const GROUPS = {
  no_oauth: { title: "Connects another way (an API key or similar), so there is no OAuth app to register", fault: "the list" },
  refused: { title: "The site refuses automated reading", fault: "the provider's site" },
  address: { title: "No readable page at the address", fault: "the resolver", again: true },
  no_docs: { title: "Site read, but no page about OAuth or registering an app was found", fault: "the resolver, or the app has no OAuth" },
  draft: { title: "Written, but too little of it is backed, or no setup page was found", fault: "the resolver, or thin docs" },
  wrong_app: { title: "The guide is about a different product", fault: "the resolver" },
  not_checked: { title: "Written, but the claim check did not run on every claim", fault: "the AI services", again: true },
  check_failed: { title: "The claim check found too much that the pages do not back", fault: "the writing model", again: true },
  bad_output: { title: "No model returned a guide that fits the schema", fault: "the writing model", again: true },
  ai_error: { title: "An AI service failed", fault: "the AI services", again: true },
  allowance: { title: "The free AI allowance ran out first", fault: "the AI allowance", again: true },
  crash: { title: "The pipeline stopped with an error", fault: "Atlas", again: true },
};

const USED_UP = /free AI allowance is used up|free allowance used up/i;
const no = (group, reason) => ({ save: false, group, reason: String(reason || "no reason given").replace(/\s+/g, " ").slice(0, 400) });

// app: { name, names, known }. payload: what /api/generate answers.
export function judge(payload, app) {
  const last = (step) => (payload?.trace || []).filter((t) => t.step === step).at(-1)?.detail;
  if (!payload?.ok || !payload.guide) {
    const code = payload?.code, why = payload?.message;
    if (code === "no_oauth") return no("no_oauth", why);
    if (code === "refused") return no("refused", why);
    if (code === "no_provider") return no("address", last("resolve") || why);
    if (code === "no_docs") return no("no_docs", why);
    if (code === "bad_json" || code === "schema_invalid") return no("bad_output", why);
    if (code === "model_error") return no(USED_UP.test(why) ? "allowance" : "ai_error", why);
    return no("crash", why);
  }
  const g = structuredClone(payload.guide), m = g.meta || {}, c = m.claimCheck;
  if (payload.library || payload.savedAt || isSeed(g)) return no("crash", "the pipeline returned a stored guide, not a new one");
  if (!c || c.pending || c.failed) return no(USED_UP.test(last("compare")) ? "allowance" : "not_checked", last("compare") || "no claim check was recorded");
  if (m.draft) return no("draft", m.noSetupPage ? `no page explaining how to create an app among: ${g.sources.map((s) => s.url).join(", ")}` : "fewer than two claims are backed");
  if (c.unchecked > 0) return no("not_checked", `${c.unchecked} of ${c.total} claims got no answer`);
  // Passing means more than running: at least two claims in three backed by words on the page, and a summary that holds.
  if (!(c.kept >= 2 && c.kept >= 2 * c.lowered)) return no("check_failed", `${c.kept} of ${c.total} claims were backed`);
  if (c.summaryProblem) return no("check_failed", `the summary is not backed: ${c.summaryProblem}`);

  // Whole words, so Box is not found inside Dropbox. A name that belongs to another known app is that app.
  const words = (x) => ` ${String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `, names = [app.name, ...(app.names || [])].map(flat), said = lookUp(g.name, true);
  const other = said && app.known && said.key !== app.known.key;
  if (other || !(names.includes(flat(g.name)) || [app.name, ...(app.known?.others || [])].some((n) => words(g.name).includes(words(n))))) return no("wrong_app", `asked for ${app.name}, got ${g.name}`);
  // On a site shared by several products, one of the pages read has to be about this one.
  if (sharesSite(app.known) && !g.sources.some((s) => names.some((n) => flat(s.url).includes(n)))) return no("wrong_app", `no page read is about ${app.name}: ${g.sources.map((s) => s.url).join(", ")}`);

  g.name = app.name; g.slug = slugOf(app.name);
  g.meta.addedAt = new Date().toISOString();
  // A claim may cite a page as "/oauth/", "/oauth#scopes" or "/oauth.md". The source list has it once.
  const listed = new Map(g.sources.map((s) => [key(s.url), s.url]));
  for (const holder of [g.difficulty, g.time, g.time.otherCompanies, ...g.requirements, ...g.gotchas, ...g.steps, ...(g.blockers || []), ...g.split.agent, ...g.split.human]) if (holder?.evidence?.label === "sourced") holder.evidence.url = listed.get(key(holder.evidence.url)) || holder.evidence.url;
  const stray = claimsOf(g).find((x) => !x.field && !g.sources.some((s) => s.url === x.holder.evidence.url));
  if (stray) return no("check_failed", `a claim cites a page that is not in the sources: ${stray.holder.evidence.url}`);
  const valid = validateGuide(g, { allowVerified: true });
  if (!valid.ok) return no("bad_output", valid.errors.join("; "));
  return { save: true, guide: g };
}

const write = (file, text) => { writeFileSync(`${file}.tmp`, text); renameSync(`${file}.tmp`, file); }; // never half a file
const pretty = (o) => `${JSON.stringify(o, null, 2)}\n`;

export const card = (g) => ({
  slug: g.slug, name: g.name, category: g.category, docsUrl: g.docsUrl, tagline: g.tagline || String(g.summary || "").slice(0, 200),
  difficulty: { score: g.difficulty.score, label: g.difficulty.label }, time: { handsOn: g.time.handsOn, approvalWait: g.time.approvalWait },
  counts: { requirements: g.requirements.length, gotchas: g.gotchas.length }, ...(!isSeed(g) && { generated: true }),
  find: g.gotchas.map((x) => x.text).join(" ").slice(0, 600),
});

// Every guide gets an address of its own: public/guide/<slug>/index.html, a copy of the one guide page.
// Pages serves the directory form, so /guide/<slug> redirects once to /guide/<slug>/ and reloads work.
export function writeGuidePages(root, lib) {
  const shell = join(root, "public/guide.html");
  if (!existsSync(shell)) return;
  const page = readFileSync(shell, "utf8"), base = join(root, "public/guide");
  mkdirSync(base, { recursive: true });
  for (const g of lib.guides) { const dir = join(base, g.slug); mkdirSync(dir, { recursive: true }); write(join(dir, "index.html"), page); }
  for (const f of readdirSync(base)) if (readdirSync(join(base, f)).length && !lib.guides.some((g) => g.slug === f)) rmSync(join(base, f), { recursive: true, force: true });
}

export const openLibrary = (root) => JSON.parse(readFileSync(join(root, "public/data/guides.json"), "utf8"));

// guides.json is the library. The index and the one-guide files are made from it, so pages stay quick at a hundred guides.
export function writeLibrary(root, lib, { onlyParts = false } = {}) {
  const data = join(root, "public/data"), dir = join(data, "guide");
  mkdirSync(dir, { recursive: true });
  if (!onlyParts) write(join(data, "guides.json"), pretty(lib));
  for (const g of lib.guides) write(join(dir, `${g.slug}.json`), JSON.stringify(g));
  for (const f of readdirSync(dir)) if (f.endsWith(".json") && !lib.guides.some((g) => `${g.slug}.json` === f)) unlinkSync(join(dir, f));
  write(join(data, "index.json"), JSON.stringify({ schemaVersion: lib.schemaVersion, generatedAt: lib.generatedAt, guides: lib.guides.map(card) }));
  writeGuidePages(root, lib);
  const readme = join(root, "README.md");
  if (existsSync(readme)) { const was = readFileSync(readme, "utf8"), now = was.replace(COUNT, (_, a, b) => `${a}${counts(lib)}${b}`); if (now !== was) write(readme, now); }
}
const COUNT = /(<!-- library-count -->)[\s\S]*?(<!-- \/library-count -->)/g;
export const counts = (lib) => { const seeds = lib.guides.filter(isSeed).length, made = lib.guides.length - seeds; return `**${lib.guides.length} guides**: ${seeds} hand-seeded, ${made} written by the agent and saved after passing the claim check`; };

// Problems with the made files, for `npm test`.
export function partsProblems(root, lib) {
  const out = [], data = join(root, "public/data"), read = (f) => { try { return readFileSync(join(data, f), "utf8"); } catch { return null; } };
  if (read("index.json") !== JSON.stringify({ schemaVersion: lib.schemaVersion, generatedAt: lib.generatedAt, guides: lib.guides.map(card) })) out.push("public/data/index.json does not match guides.json");
  for (const g of lib.guides) if (read(`guide/${g.slug}.json`) !== JSON.stringify(g)) out.push(`public/data/guide/${g.slug}.json does not match guides.json`);
  if (existsSync(join(root, "public/guide.html"))) for (const g of lib.guides) if (!existsSync(join(root, "public/guide", g.slug, "index.html"))) out.push(`public/guide/${g.slug}/index.html is missing`);
  try { const m = [...readFileSync(join(root, "README.md"), "utf8").matchAll(COUNT)]; if (m.some((x) => !x[0].includes(counts(lib)))) out.push("the guide count in README.md is out of date"); } catch { /* no README */ }
  return out;
}

// Add one guide. A hand-seeded guide is never replaced, whatever the run asks for.
export function add(lib, guide, { replace = false } = {}) {
  const i = lib.guides.findIndex((g) => g.slug === guide.slug || flat(g.name) === flat(guide.name));
  if (i !== -1 && (isSeed(lib.guides[i]) || !replace)) return false;
  if (i === -1) lib.guides.push(guide); else lib.guides[i] = guide;
  return true;
}

export function reportText(results, lib, { target, stopped, notReached = [] }) {
  const failed = Object.entries(results).filter(([, r]) => r.group);
  const lines = ["# Library run report", "", `Updated ${new Date().toISOString()}. Written by \`npm run library\`.`, "", `The library holds ${counts(lib)}. The target is ${target}.`, ""];
  if (stopped) lines.push(`**Stopped early:** ${stopped}`, "");
  lines.push(`## Left out: ${failed.length}`, "");
  for (const [id, g] of Object.entries(GROUPS)) {
    const here = failed.filter(([, r]) => r.group === id); if (!here.length) continue;
    lines.push(`### ${g.title} (${here.length})`, "", `Look first at: ${g.fault}.`, "", ...here.map(([n, r]) => `- **${n}**: ${r.reason.replace(/[<>]/g, " ")}${r.tries > 1 ? ` (${r.tries} tries)` : ""}`), "");
  }
  if (notReached.length) lines.push(`## Not tried yet: ${notReached.length}`, "", notReached.join(", "), "");
  return lines.join("\n");
}
