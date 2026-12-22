// The guide contract, in code. The same rules run in the generate function before
// anything is shown, and in scripts/validate.mjs against the seeded library.

export const EVIDENCE_LABELS = ["verified", "sourced", "uncertain"];
export const ACTORS = ["agent", "human", "both"];

const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isHttp = (v) => /^https?:\/\/[^\s]+$/i.test(String(v || ""));

// A recorded check: what was opened, when, and what came back.
export const validateCheck = (c) => !!c && isHttp(c.url) && isStr(c.result) && isStr(c.at) && !Number.isNaN(Date.parse(c.at));

export function validateEvidence(ev, path, errors, opts = {}) {
  if (!ev || typeof ev !== "object") {
    errors.push(`${path}: missing evidence object`);
    return;
  }
  if (!EVIDENCE_LABELS.includes(ev.label)) {
    errors.push(`${path}.label: must be one of ${EVIDENCE_LABELS.join(", ")} (got ${JSON.stringify(ev.label)})`);
    return;
  }
  if (ev.label === "sourced" && !isHttp(ev.url)) {
    errors.push(`${path}: a sourced claim needs an http(s) url`);
  }
  if (ev.label === "uncertain" && !isStr(ev.note)) {
    errors.push(`${path}: an uncertain claim needs a note saying why`);
  }
  // The rule: verified means code made the check and saved the url, the result and the time.
  if (ev.label === "verified") {
    const c = ev.check || {};
    if (!isHttp(c.url)) errors.push(`${path}.check.url: a verified claim needs the url that was checked`);
    if (!isStr(c.at) || Number.isNaN(Date.parse(c.at))) errors.push(`${path}.check.at: a verified claim needs an ISO timestamp of when the check ran`);
    if (!isStr(c.result)) errors.push(`${path}.check.result: a verified claim needs what the check returned`);
  }
  if (ev.label === "verified" && opts.allowVerified === false) {
    errors.push(`${path}: an agent cannot mark a claim verified; use sourced or uncertain`);
  }
  if (ev.url && !isHttp(ev.url)) {
    errors.push(`${path}.url: not an http(s) url`);
  }
}

function validateClaims(list, path, errors, opts, min = 1) {
  if (!Array.isArray(list)) {
    errors.push(`${path}: must be an array`);
    return;
  }
  if (list.length < min) errors.push(`${path}: needs at least ${min} item(s)`);
  list.forEach((c, i) => {
    if (!isStr(c && c.text)) errors.push(`${path}[${i}].text: missing`);
    validateEvidence(c && c.evidence, `${path}[${i}].evidence`, errors, opts);
  });
}

export function validateGuide(g, opts = {}) {
  const errors = [];
  const allowVerified = opts.allowVerified !== false;

  if (!g || typeof g !== "object") return { ok: false, errors: ["guide is not an object"] };

  ["slug", "name", "summary"].forEach((k) => {
    if (!isStr(g[k])) errors.push(`${k}: missing`);
  });
  if (isStr(g.name) && g.name.length > 60) errors.push("name: longer than 60 characters");
  if (isStr(g.summary) && g.summary.length > 900) errors.push("summary: longer than 900 characters");

  if (!g.difficulty || typeof g.difficulty !== "object") {
    errors.push("difficulty: missing");
  } else {
    const s = Number(g.difficulty.score);
    if (!Number.isFinite(s) || s < 1 || s > 5) errors.push("difficulty.score: must be 1-5");
    if (!isStr(g.difficulty.label)) errors.push("difficulty.label: missing");
    if (!isStr(g.difficulty.why)) errors.push("difficulty.why: missing");
    validateEvidence(g.difficulty.evidence, "difficulty.evidence", errors, { allowVerified });
  }

  if (!g.time || typeof g.time !== "object") {
    errors.push("time: missing");
  } else {
    if (!isStr(g.time.handsOn)) errors.push("time.handsOn: missing");
    if (!isStr(g.time.approvalWait)) errors.push("time.approvalWait: missing");
    validateEvidence(g.time.evidence, "time.evidence", errors, { allowVerified });
  }

  validateClaims(g.requirements, "requirements", errors, { allowVerified }, 1);
  validateClaims(g.gotchas, "gotchas", errors, { allowVerified }, 1);

  if (!Array.isArray(g.steps) || g.steps.length < 3) {
    errors.push("steps: needs at least 3 steps");
  } else {
    g.steps.forEach((s, i) => {
      if (!isStr(s && s.title)) errors.push(`steps[${i}].title: missing`);
      if (!isStr(s && s.detail)) errors.push(`steps[${i}].detail: missing`);
      if (!ACTORS.includes(s && s.actor)) errors.push(`steps[${i}].actor: must be one of ${ACTORS.join(", ")}`);
      validateEvidence(s && s.evidence, `steps[${i}].evidence`, errors, { allowVerified });
    });
  }

  const split = g.split || {};
  ["agent", "human"].forEach((k) => {
    if (!Array.isArray(split[k]) || split[k].length < 1) errors.push(`split.${k}: needs at least one item`);
    else split[k].forEach((it, i) => { if (!isStr(it && it.text)) errors.push(`split.${k}[${i}].text: missing`); });
  });

  if (!Array.isArray(g.sources) || g.sources.length < 1) {
    errors.push("sources: needs at least one source");
  } else {
    g.sources.forEach((s, i) => {
      if (!isStr(s && s.title)) errors.push(`sources[${i}].title: missing`);
      if (!isHttp(s && s.url)) errors.push(`sources[${i}].url: not an http(s) url`);
    });
  }

  if (g.checks !== undefined) {
    if (!Array.isArray(g.checks)) errors.push("checks: must be an array");
    else g.checks.forEach((c, i) => { if (!validateCheck(c)) errors.push(`checks[${i}]: needs a url, a result and an ISO time`); });
  }

  return { ok: errors.length === 0, errors };
}

// Repair what can be repaired without inventing facts: fill ids, coerce the
// difficulty score, and downgrade any claim an agent marked verified.
export function normalizeGuide(raw, opts = {}) {
  const g = { ...(raw || {}) };
  g.slug = String(g.slug || g.name || "guide").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  g.difficulty = { ...(g.difficulty || {}) };
  g.difficulty.score = Math.min(5, Math.max(1, Math.round(Number(g.difficulty.score) || 3)));
  g.time = { ...(g.time || {}) };

  const fixEv = (ev, o = {}) => {
    const out = { ...(ev || {}) };
    if (!EVIDENCE_LABELS.includes(out.label)) out.label = out.url ? "sourced" : "uncertain";
    if (out.label === "verified" && opts.allowVerified === false) {
      out.label = out.url ? "sourced" : "uncertain";
      out.note = [out.note, "downgraded from verified: an agent cannot observe a provider's console"].filter(Boolean).join(" — ");
    }
    // verified without a recorded check (url, result, time) is not verified.
    if (out.label === "verified" && !(out.check && isHttp(out.check.url) && isStr(out.check.result) && !Number.isNaN(Date.parse(out.check.at || "")))) {
      out.label = out.url ? "sourced" : "uncertain";
      out.note = [out.note, "downgraded from verified: no recorded check (url, result, time)"].filter(Boolean).join(" — ");
      delete out.check;
    }
    // A generated time or difficulty figure is never a documented number: the page may
    // mention setup without stating how long it takes. It is an estimate, not a source.
    if (o.allowSourced === false && out.label === "sourced") {
      out.label = "uncertain";
      out.note = [out.note, "estimate, not a sourced figure: no page states a number for this"].filter(Boolean).join(" — ");
    }
    if (out.label === "uncertain" && !out.note) out.note = "no authoritative source found";
    if (out.url && !isHttp(out.url)) delete out.url;
    return out;
  };

  const generated = opts.allowVerified === false;
  g.difficulty.evidence = fixEv(g.difficulty.evidence, { allowSourced: !generated });
  g.time.evidence = fixEv(g.time.evidence, { allowSourced: !generated });
  ["requirements", "gotchas", "steps"].forEach((k) => {
    if (Array.isArray(g[k])) g[k] = g[k].map((c) => ({ ...c, evidence: fixEv(c.evidence) }));
  });
  if (Array.isArray(g.steps)) {
    g.steps = g.steps.map((s) => ({ ...s, actor: ACTORS.includes(s.actor) ? s.actor : "human" }));
  }
  g.split = { agent: Array.isArray(g.split?.agent) ? g.split.agent : [], human: Array.isArray(g.split?.human) ? g.split.human : [] };
  g.sources = Array.isArray(g.sources) ? g.sources.filter((s) => isHttp(s && s.url)) : [];
  return g;
}
