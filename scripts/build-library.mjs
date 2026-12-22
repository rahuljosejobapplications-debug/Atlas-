// Fills the library by running the same pipeline as the Generate page over scripts/library-apps.txt.
//   npm run library                      carry on towards 100 guides
//   npm run library -- --target 20       stop at 20
//   npm run library -- --only "Asana,Box"   just these (an agent-written guide is replaced, a hand-seeded one never is)
//   npm run library -- --retry           also try again the apps that failed for a lasting reason
//   npm run library -- --parts           only remake index.json and guide/*.json after editing guides.json by hand
// Keys come from the environment or a .env file, and are never written anywhere.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { onRequestPost } from "../functions/api/generate.js";
import { lookUp } from "../functions/lib/providers.js";
import { engines } from "../functions/lib/models.js";
import { GROUPS, judge, openLibrary, writeLibrary, add, isSeed, reportText, slugOf } from "./lib/library.mjs";

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

// Workers AI from outside Cloudflare, with the same shape as the binding. The token needs the "Workers AI" permission.
export function workersAi(account, token) {
  let closed = null;
  return { async run(model, input) {
    if (closed) throw new Error(closed);
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(120000) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success !== false) return data.result;
    const why = `${res.status} ${(data.errors || []).map((e) => `${e.code}: ${e.message}`).join("; ") || "no reason given"}`;
    if (res.status === 401 || res.status === 403) { closed = `Workers AI refused this token (${why}). It needs the Workers AI permission.`; console.log(`  note: ${closed}`); throw new Error(closed); }
    throw new Error(why);
  } };
}

async function generate(name, env) {
  const request = new Request("http://localhost/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: name, fresh: true, exact: true }) });
  return (await onRequestPost({ request, env })).json();
}

export async function runLibrary({ root, apps, env = {}, target = 100, only = null, retry = false, pause = 5000, wait = 65000, passes = 3, make = generate, log = console.log }) {
  const lib = openLibrary(root), seedsBefore = JSON.stringify(lib.guides.filter(isSeed));
  const stateFile = join(root, "library-report.json");
  const results = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")).results || {} : {};
  const has = (name) => { const known = lookUp(name, true), names = [name, ...(known ? [known.name, ...known.names] : [])].map(flat); return lib.guides.find((g) => g.slug === slugOf(name) || names.includes(flat(g.name))); };
  let stopped = null, strikes = 0;
  const wanted = only ? only : apps;
  let queue = wanted.filter((n) => { const g = has(n); return g ? only && !isSeed(g) : only || retry || !results[n]?.group || GROUPS[results[n].group]?.again; });
  const save = () => {
    if (JSON.stringify(lib.guides.filter(isSeed)) !== seedsBefore) throw new Error("A hand-seeded guide changed. Nothing was written.");
    writeLibrary(root, lib);
  };
  const report = () => {
    const notReached = apps.filter((n) => !has(n) && !results[n]?.group);
    writeFileSync(stateFile, `${JSON.stringify({ updatedAt: new Date().toISOString(), target, guides: lib.guides.length, results }, null, 2)}\n`);
    writeFileSync(join(root, "LIBRARY-REPORT.md"), `${reportText(results, lib, { target, stopped, notReached })}\n`);
  };
  const full = () => !only && lib.guides.length >= target;

  log(`${lib.guides.length} guides now, target ${target}. ${queue.length} app(s) to try.`);
  for (let pass = 1; pass <= passes && queue.length && !stopped && !full(); pass++) {
    if (pass > 1) log(`\nPass ${pass}: ${queue.length} worth another try`);
    const later = [];
    for (let i = 0; i < queue.length && !full(); i++) {
      const name = queue[i], known = lookUp(name, true), began = Date.now();
      let verdict;
      try { verdict = judge(await make(name, env), { name, names: known?.names, known }); }
      catch (err) { verdict = { save: false, group: "crash", reason: String(err?.message || err).slice(0, 400) }; }
      const took = `${Math.round((Date.now() - began) / 1000)}s`;
      if (verdict.save && !add(lib, verdict.guide, { replace: !!only })) verdict = { save: false, group: "wrong_app", reason: "the library already has a guide under this name" };
      if (verdict.save) {
        strikes = 0; save(); delete results[name];
        const c = verdict.guide.meta.claimCheck; log(`  saved   ${name} (${took}): ${c.kept} of ${c.total} claims backed. ${lib.guides.length} of ${target}`);
      } else {
        results[name] = { group: verdict.group, reason: verdict.reason, tries: (results[name]?.tries || 0) + 1, at: new Date().toISOString() };
        log(`  left out ${name} (${took}): ${GROUPS[verdict.group].title}. ${verdict.reason.slice(0, 160)}`);
        if (verdict.group === "allowance") {
          // It may only be the limit for one minute, so wait it out before giving up for the day.
          if (++strikes >= 3) { stopped = "the free AI allowance ran out. Run the same command after it resets, and it carries on from here."; report(); break; }
          report(); log(`  waiting ${Math.round(wait / 1000)}s for the AI limit`); await sleep(wait); i--; continue;
        }
        strikes = 0;
        if (GROUPS[verdict.group].again) later.push(name);
      }
      report();
      if (pause) await sleep(pause);
    }
    queue = later;
  }
  report();
  const tally = {}; for (const r of Object.values(results)) if (r.group) tally[r.group] = (tally[r.group] || 0) + 1;
  log(`\n${lib.guides.length} guides in the library (target ${target}).${stopped ? ` Stopped: ${stopped}` : ""}`);
  for (const [g, n] of Object.entries(tally)) log(`  ${String(n).padStart(3)}  ${GROUPS[g].title}`);
  log("Details: LIBRARY-REPORT.md");
  return { count: lib.guides.length, results, stopped };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(dirname(fileURLToPath(import.meta.url)), ".."), args = process.argv.slice(2), value = (flag) => { const i = args.indexOf(flag); return i === -1 ? undefined : args[i + 1]; };
  if (args.includes("--parts")) { writeLibrary(root, openLibrary(root), { onlyParts: true }); console.log("index.json, guide/*.json and the README count are up to date."); process.exit(0); }
  if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));
  const e = process.env, env = Object.fromEntries(["GEMINI_API_KEY", "GEMINI_MODELS", "LLM_API_KEY", "LLM_PROVIDER", "LLM_MODEL", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"].filter((k) => e[k]).map((k) => [k, e[k]]));
  if (e.CLOUDFLARE_ACCOUNT_ID && e.WORKERS_AI_TOKEN) env.AI = workersAi(e.CLOUDFLARE_ACCOUNT_ID, e.WORKERS_AI_TOKEN);
  const free = engines({ ...env, LLM_MODEL: undefined }), paid = env.LLM_API_KEY || env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY;
  if (free.length < (paid ? 1 : 2)) { console.error("The claim check needs a second model. Set GEMINI_API_KEY in .env (see the README)."); process.exit(1); }
  const target = Number(value("--target") || 100), pause = Number(value("--pause") ?? 5) * 1000;
  if (!(target > 0) || !(pause >= 0)) { console.error("--target and --pause take a number."); process.exit(1); }
  const apps = readFileSync(join(root, "scripts/library-apps.txt"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  console.log(`Models: ${[paid && "your own key for writing", ...free.map((m) => m.model)].filter(Boolean).join(", ")}`);
  await runLibrary({ root, apps, env, target, pause, retry: args.includes("--retry"), only: value("--only")?.split(",").map((s) => s.trim()).filter(Boolean) || null });
}
