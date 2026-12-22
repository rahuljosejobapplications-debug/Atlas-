// Validates the seeded library against the published JSON Schema, then applies the
// rules the schema cannot express: source hygiene, unique slugs, and the promise
// that a guide does not claim more evidence than it has.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validateGuide } from "../functions/lib/schema.js";
import { partsProblems, isSeed } from "./lib/library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const schema = JSON.parse(readFileSync(join(root, "public/schema/guide.schema.json"), "utf8"));
const library = JSON.parse(readFileSync(join(root, "public/data/guides.json"), "utf8"));

// Format checking lives in functions/lib/schema.js (http(s) only); ajv here covers structure.
// ajv gives the published JSON Schema teeth; if it is not installed yet, the
// structural rules in functions/lib/schema.js still run, so `npm test` is never
// silently a no-op.
let checkSchema = () => true;
try {
  const { default: Ajv } = await import("ajv");
  checkSchema = new Ajv({ allErrors: true, strict: false, validateFormats: false }).compile(schema);
} catch {
  console.log("note: ajv not installed (run npm install) — structural rules from functions/lib/schema.js only\n");
}

let failures = 0;
const fail = (slug, msg) => {
  failures++;
  console.log(`  FAIL ${slug}: ${msg}`);
};

const slugs = new Set();

for (const guide of library.guides) {
  console.log(`\n${guide.slug}`);
  if (slugs.has(guide.slug)) fail(guide.slug, "duplicate slug");
  slugs.add(guide.slug);

  if (!checkSchema(guide)) {
    for (const e of checkSchema.errors.slice(0, 8)) fail(guide.slug, `schema ${e.instancePath || "/"} ${e.message}`);
  }

  // An agent's guide is in the library only if its claims were compared with the pages, and every one got an answer.
  // Two guides were rewritten from the docs after the agent's version was found wrong. They are named here, so the
  // library builder cannot use this route, and each page says it has had no claim check.
  const c = guide.meta?.claimCheck, r = guide.meta?.reviewed, rewritten = ["quickbooks", "docusign"].includes(guide.slug) && r?.by && r?.at && r?.note && !c;
  if (r && !rewritten) fail(guide.slug, "marked as rewritten, but it is not one of the guides listed in validate.mjs");
  if (!isSeed(guide) && !rewritten && (!c || c.failed || c.pending || c.unchecked || guide.meta.draft || !(c.kept >= 2 && c.kept >= 2 * c.lowered))) fail(guide.slug, "an agent-written guide without a passed claim check");

  const semantic = validateGuide(guide, { allowVerified: true });
  for (const e of semantic.errors.slice(0, 8)) fail(guide.slug, e);

  // Every sourced URL should appear in the guide's source list, so a reader can
  // audit the whole thing from one place.
  const listed = new Set(guide.sources.map((s) => s.url));
  const claims = [
    ...guide.requirements.map((c) => ["requirements", c]),
    ...guide.gotchas.map((c) => ["gotchas", c]),
    ...guide.steps.map((c) => ["steps", c]),
    ["difficulty", guide.difficulty],
    ["time", guide.time],
  ];
  let sourced = 0;
  let uncertain = 0;
  let verified = 0;
  for (const [where, claim] of claims) {
    const ev = claim.evidence || {};
    if (ev.label === "sourced") {
      sourced++;
      if (!listed.has(ev.url)) fail(guide.slug, `${where}: sourced url not in sources: ${ev.url}`);
    }
    if (ev.label === "uncertain") uncertain++;
    if (ev.label === "verified") verified++;
  }

  console.log(`  ${claims.length} claims — ${verified} verified, ${sourced} sourced, ${uncertain} uncertain`);
  console.log(`  ${guide.steps.length} steps, ${guide.sources.length} sources`);
  if (verified === 0 && guide.meta?.generatedBy !== "agent") {
    console.log("  note: no verified claims (expected for a docs-compiled seed guide)");
  }
}

for (const p of partsProblems(root, library)) fail("library files", `${p}. Run: npm run library:parts`);

console.log(`\n${failures === 0 ? "PASS" : "FAIL"} — ${library.guides.length} guides checked, ${failures} problem(s)`);
process.exit(failures === 0 ? 0 : 1);
