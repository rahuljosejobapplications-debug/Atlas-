// Two questions that are easy to mix up: "can other companies use the app before a review?" and "how long does a review
// take?" The model answers both. Code then settles them against the words on the pages, before the claim check runs.
const WORDS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const UNIT = "(?:business |working |calendar )?(day|week|month|hour)s?\\b";
const digits = (s) => String(s).replace(new RegExp(`\\b(${Object.keys(WORDS).join("|")})(?=[\\s-]+(?:to [a-z]+ )?${UNIT})`, "gi"), (w) => WORDS[w.toLowerCase()]);
export const lengths = (s) => [...digits(s).matchAll(new RegExp(`(\\d+)(?:\\s*(?:-|–|—|to)\\s*(\\d+))?[\\s-]*${UNIT}`, "gi"))].map((m) => ({ key: `${m[2] ? `${m[1]}-` : ""}${m[2] || m[1]}${m[3].toLowerCase()}`, at: m.index }));

const flat = (s) => String(s).replace(/[*_]{2,}/g, "").replace(/\s+/g, " ").trim();
const clip = (s, n = 230) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const NOT_LISTING = /marketplace|directory|\blist(ed|ing)?\b|\badmins?\b|administrator/i;
const OTHERS = "(?:other|external|outside|multiple|any other) (?:compan(?:y|ies)|organi[sz]ations?|workspaces?|customers|accounts|tenants?)";
const BEYOND = "(?:beyond|outside(?: of)?|other than) your (?:own )?(?:organi[sz]ation|workspace|company|account|tenant|team)";
const NEED = "(?:needs? to|must|required to|have to|has to) (?:first )?(?:be )?(?:submit(?:ted)?|reviewed|approved|pass|undergo|complete)\\b";
// "You only need to submit your app if you intend to: make your app available ... beyond your own organization"
const REVIEW_FIRST = [new RegExp(`[^.]{0,60}\\b${NEED}[^.]{0,220}?\\b(?:${BEYOND}|${OTHERS})`, "gi"), new RegExp(`\\b(?:${OTHERS}|${BEYOND})\\b[^.]{0,120}\\b${NEED}[^.]{0,60}`, "gi")];
// "This will allow users from any Asana workspace to authorize the app"
const OPEN = [/[^.]{0,40}\ballows? (?:users|anyone|people|members)[^.]{0,40}\b(?:any|other|all) (?:[A-Z][\w-]+ )?(?:workspaces?|organi[sz]ations?|compan(?:y|ies)|accounts?|teams?)\b[^.]{0,30}\b(?:authori[sz]e|install|connect|use)\b[^.]{0,90}/g];

function find(pages, patterns, bad) {
  for (const p of pages) {
    const text = flat(p.text ?? p.sent);
    for (const re of patterns) for (const m of text.matchAll(re)) {
      const quote = m[0].replace(/^[^A-Za-z]+/, "").trim();
      if (!bad?.test(quote)) return { quote: clip(quote), url: p.url };
    }
  }
  return null;
}

const FALSE_NOTE = /\s*(?:—|-)?\s*estimate, not a sourced figure: no page states a number for this\.?/gi;

// Changes guide.time only. Returns what it did, for the trace.
export function settleApproval(guide, pages) {
  const t = guide.time, did = [];
  if (!t) return did;
  const ev = (t.evidence ||= { label: "uncertain", note: "No page is cited for this." });

  // 1. The review time is a fact a page states or does not. Only the hands-on time is an estimate.
  const flagged = FALSE_NOTE.test(ev.note || ""); FALSE_NOTE.lastIndex = 0;
  if (flagged) ev.note = ev.note.replace(FALSE_NOTE, "").trim();
  const said = lengths(t.approvalWait);
  if (said.length) {
    const near = (p) => { const text = digits(flat(p.text ?? p.sent)), have = lengths(text); return said.every((s) => have.some((h) => h.key === s.key && /review|submi|approv|respon|listing/i.test(text.slice(Math.max(0, h.at - 220), h.at + 220)))); };
    const page = pages.find((p) => p.url === ev.url && near(p)) || pages.find(near);
    if (page) { if (ev.label !== "sourced") did.push("review time found on a page"); t.evidence = { label: "sourced", url: page.url }; }
    else { t.evidence = { label: "uncertain", ...(ev.url && { url: ev.url }), note: "The pages read do not state this time." }; did.push("review time not found on any page"); }
  } else if (ev.label === "uncertain" && !ev.note) ev.note = "The pages read give no review time.";

  // 2. Can other companies use it before a review? Answered on its own, never folded into the time.
  const o = t.otherCompanies, ok = o && typeof o.text === "string" && o.text.trim();
  t.otherCompanies = ok ? { text: o.text.trim().slice(0, 400), evidence: o.evidence?.label === "sourced" && pages.some((p) => p.url === String(o.evidence.url).replace(/#.*$/, "").replace(/\.md$/, "")) ? { label: "sourced", url: o.evidence.url } : { label: "uncertain", note: "No page that was read is cited for this." } }
    : { text: "Not stated in the pages read.", evidence: { label: "uncertain", note: "Neither a yes nor a no was found." } };
  const first = find(pages, REVIEW_FIRST, NOT_LISTING), open = find(pages, OPEN);
  const noneToUse = /^\s*(?:none|no (?:review|wait)|not (?:needed|required))\b[^;,.]*\b(?:use|using)\b[^;,.]*[;,.]?\s*/i;
  if (first && open && first.url !== open.url) {
    t.otherCompanies = { text: "Unclear. The provider's own pages disagree, so ask the provider before you rely on it.", evidence: { label: "uncertain", url: first.url, note: `One page says: “${first.quote}” Another (${open.url}) says: “${open.quote}”` } };
    did.push("pages disagree on use by other companies");
  } else if (first) {
    t.otherCompanies = { text: "No. The pages say to submit the app for review first.", evidence: { label: "sourced", url: first.url, note: `The page says: “${first.quote}”` } };
    did.push("review needed before other companies");
  }
  if (first && noneToUse.test(t.approvalWait || "")) {
    t.approvalWait = t.approvalWait.replace(noneToUse, "").trim() || "review time not published";
    t.approvalWaitWhy = "This is the review time only. Whether other companies can use the app before a review is answered separately.";
  }
  return did;
}

// "Two weeks to apply for and receive approval" is not "two weeks to apply".
export function settleDeadlines(guide, pages) {
  const due = new Set();
  for (const p of pages) for (const m of digits(flat(p.text ?? p.sent)).matchAll(/([^.]{0,60})\bapply for and (?:receive|obtain|get)\b/gi)) for (const l of lengths(m[1])) due.add(l.key);
  if (!due.size) return 0;
  let fixed = 0;
  const fix = (holder, key) => {
    const s = holder?.[key];
    if (typeof s !== "string" || /\b(receiv|obtain|granted|approved|get approv)/i.test(s) || !lengths(s).some((l) => due.has(l.key))) return;
    const out = s.replace(/\bapply for (?!and )/i, "apply for and receive ").replace(/\bapplying for (?!and )/i, "applying for and receiving ");
    if (out !== s) { holder[key] = out; fixed++; }
  };
  fix(guide, "summary"); fix(guide, "notes"); fix(guide.time, "approvalWaitWhy"); fix(guide.time, "approvalWait"); fix(guide.time?.otherCompanies, "text"); fix(guide.difficulty, "why");
  for (const c of [...(guide.requirements || []), ...(guide.gotchas || [])]) fix(c, "text");
  for (const s of guide.steps || []) fix(s, "detail");
  for (const b of guide.blockers || []) { fix(b, "problem"); fix(b, "action"); }
  return fixed;
}
