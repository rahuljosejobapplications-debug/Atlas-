// Shared rendering for guide objects. Used by the guide page and the generate page
// so a generated guide and a seeded guide render through exactly the same code.

const LABELS = {
  verified: { text: "verified", title: "Code ran the check and recorded the url, result and time" },
  sourced: { text: "sourced", title: "Read from a provider's own documentation; link given" },
  uncertain: { text: "uncertain", title: "No authoritative source found, or the source is stale; the reason is stated" },
};

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Shared guides arrive inside a link, so only web addresses may become links.
const href = (u) => (/^https?:\/\//i.test(String(u || "")) ? esc(u) : "#");

// Inline code and bare URLs stay readable without a markdown dependency.
export function inline(s) {
  let out = esc(s);
  out = out.replace(/```[a-z]*\n?([\s\S]*?)```/g, (_, c) => `<pre class="mono" style="overflow:auto;white-space:pre">${c.trim()}</pre>`);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  return out;
}

export function evidenceBadge(ev) {
  const label = ev && Object.hasOwn(LABELS, ev.label) ? ev.label : "uncertain";
  const meta = LABELS[label];
  return `<span class="badge badge-${label}" title="${esc(meta.title)}">${meta.text}</span>`;
}

function evidenceSource(ev) {
  if (!ev) return "";
  const bits = [];
  if (ev.url) {
    const host = safeHost(ev.url);
    bits.push(`<a href="${href(ev.url)}" target="_blank" rel="noopener">${esc(host || ev.url)}</a>`);
  }
  if (ev.note) bits.push(esc(ev.note));
  if (ev.check) {
    const when = esc(String(ev.check.at || "").replace("T", " ").replace(/\.\d+Z$/, " UTC").replace(/Z$/, " UTC"));
    bits.unshift(`checked ${when} &middot; ${esc(ev.check.result)}`);
  }
  return bits.length ? `<div class="claim-src">${bits.join(" &middot; ")}</div>` : "";
}

function safeHost(url) {
  try {
    const u = new URL(url);
    return u.host.replace(/^www\./, "") + (u.pathname.length > 1 ? u.pathname : "");
  } catch (_) {
    return null;
  }
}

export function difficultyBars(score) {
  const n = Math.max(1, Math.min(5, Number(score) || 1));
  let bars = "";
  for (let i = 1; i <= 5; i++) bars += `<i class="${i <= n ? "on" : ""}"></i>`;
  return `<span class="difficulty" data-level="${n}"><span class="bars">${bars}</span></span>`;
}

function claimList(items) {
  if (!items || !items.length) return `<p class="muted small">None recorded.</p>`;
  return `<ul class="claim-list">${items
    .map(
      (c) => `<li class="claim"><div class="claim-row">${evidenceBadge(c.evidence)}<div class="claim-text">${inline(c.text)}</div></div>${evidenceSource(
        c.evidence
      )}</li>`
    )
    .join("")}</ul>`;
}

function actorPill(actor) {
  const a = (actor || "human").toLowerCase();
  const cls = a === "agent" ? "pill-actor-agent" : a === "both" ? "pill-actor-both" : "pill-actor-human";
  const text = a === "agent" ? "agent can do this" : a === "both" ? "agent + human" : "human must do this";
  return `<span class="pill ${cls}">${text}</span>`;
}

function splitList(items) {
  if (!items || !items.length) return `<p class="muted small">None recorded.</p>`;
  return `<ul class="split-list">${items.map((i) => `<li>${inline(i.text || i)} ${i.evidence ? evidenceBadge(i.evidence) : ""}</li>`).join("")}</ul>`;
}

function checksBlock(g) {
  const checks = [];
  const push = (ev) => { if (ev && ev.check) checks.push(ev.check); };
  (g.requirements || []).forEach((c) => push(c.evidence));
  (g.gotchas || []).forEach((c) => push(c.evidence));
  (g.steps || []).forEach((c) => push(c.evidence));
  if (g.difficulty) push(g.difficulty.evidence);
  if (g.time) { push(g.time.evidence); if (g.time.otherCompanies) push(g.time.otherCompanies.evidence); }
  (g.checks || []).forEach((c) => { if (!checks.some((k) => k.url === c.url && k.at === c.at && k.result === c.result)) checks.push(c); });
  if (!checks.length && g.meta && g.meta.claimCheck && g.meta.claimCheck.pending) return '<p class="muted small">Live checks are added when the claim check finishes.</p>';
  if (!checks.length) {
    return '<div class="note warn"><strong>No machine checks recorded.</strong> ' + (g.meta && g.meta.liveCheck ? 'Code looked for public OAuth details at ' + (Number(g.meta.liveCheck.tried) || 0) + ' of this provider\'s addresses and got none it could use. ' : '') + 'Every claim in this guide is documentation-read (<em>sourced</em>) or an explicit gap (<em>uncertain</em>). That is the honest state of a guide written from docs alone.</div>';
  }
  const rows = checks
    .map((c) => '<li><span>' + esc(c.result) + '</span><span class="src-url">' + esc(c.at || '') + ' ' + esc(c.url || '') + '</span></li>')
    .join('');
  return '<ul class="sources">' + rows + '</ul>';
}

// Generated guides only: what the second model found when it compared the claims with the pages.
function claimCheckNote(g) {
  if (!g.meta || g.meta.generatedBy !== "agent") return "";
  const c = g.meta.claimCheck, n = (v) => Number(v) || 0;
  if (c && c.pending) return "";
  // A guide rewritten after the generated one was found wrong. It has had no second-model check, and says so.
  const r = g.meta.reviewed, fixed = Array.isArray(g.meta.corrections) ? g.meta.corrections : [];
  if (r) return `<div class="note warn"><strong>Rewritten on ${esc(r.at)}, not run through the claim check.</strong> ${esc(r.note)}</div>`;
  const later = fixed.length ? `<div class="note"><strong>Corrected after the check.</strong> ${fixed.map((x) => `${esc(x.at)}: ${esc(x.what)}`).join(" ")}</div>` : "";
  if (!c || c.failed) return '<div class="note warn"><strong>Claims not double-checked.</strong> "Sourced" here means the agent read the linked page. Nothing compared the wording of each claim with it.</div>' + later;
  return later + `<div class="note"><strong>Each claim was compared with its page.</strong> A second reading by ${esc(c.model || "a model")} looked for the words behind ${n(c.total)} sourced claims: ${n(c.kept)} backed by a quote that code found on the page, ${n(c.lowered)} marked uncertain${n(c.unchecked) ? `, ${n(c.unchecked)} not answered` : ""}. ${c.notesRemoved ? "The advice paragraph was left out because the pages did not back it. " : ""}A real quote can still be read wrongly, so follow the link before relying on a claim. The hands-on time is an estimate and is not covered.</div>`;
}

// Facts a developer needs that this guide does not give. Found by code, not by a model.
function gapsBlock(g) {
  const list = g.meta && Array.isArray(g.meta.gaps) ? g.meta.gaps.slice(0, 12) : [];
  if (!list.length) return "";
  return `<section class="block"><h2>What this guide leaves out</h2>
      <p class="block-sub">Code looked for the facts most apps need. These are not in the guide above.</p>
      <ul class="claim-list">${list.map((m) => `<li class="claim"><div class="claim-text"><strong>${esc(m.fact)}</strong></div><div class="claim-src">${m.quote ? `A page the agent read mentions it: “${esc(m.quote)}” &middot; <a href="${href(m.url)}" target="_blank" rel="noopener">${esc(safeHost(m.url) || m.url)}</a>` : "Not found in the pages read. The provider may cover it elsewhere."}</div></li>`).join("")}</ul></section>`;
}

// Do you need your own app at all? Filled in by fillOwnApp once the page is showing.
const COMPOSIO_DIRECTORY = "https://docs.composio.dev/toolkits/managed-auth";
const COMPOSIO_COMPARE = "https://docs.composio.dev/docs/custom-app-vs-managed-app";
const link = (u, t) => `<a href="${href(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;

export function ownAppAnswer(name, r) {
  const app = esc(name), some = (l) => esc(l.slice(0, 6).join(", ")) + (l.length > 6 ? ` and ${l.length - 6} more` : "");
  const checked = r && r.ok ? `<div class="claim-src"><span class="badge badge-verified">checked live</span> ${esc(String(r.at).replace("T", " ").replace(/\.\d+Z$/, " UTC"))} &middot; ${link(r.url, "Composio's managed OAuth directory")}</div>` : "";
  const why = `<p class="small" style="margin:10px 0 4px"><strong>Register your own when you need:</strong></p><ul class="split-list"><li>your app's name on the consent screen</li><li>permissions the ready-made app doesn't ask for</li><li>your own rate limits, not shared ones</li><li>a self-hosted, regional or private instance</li></ul><div class="claim-src">${link(COMPOSIO_COMPARE, "Composio: managed or custom")} &middot; Users reconnect once when you switch, so switch before you have many.</div>`;
  if (!r) return `<p>Checking whether a ready-made app exists&hellip;</p>`;
  if (!r.ok) return `<p><strong>We couldn't check just now.</strong> Look for ${app} in ${link(COMPOSIO_DIRECTORY, "Composio's directory")} first. If it is listed as managed, you can start without registering an app.</p>${why}`;
  if (r.status === "managed") return `<p><strong>Not to get started.</strong> Composio already runs an OAuth app for ${r.managed.length === 1 ? app : `these ${app} products: ${some(r.managed)}`}. Your users can connect through it today, with nothing to register and no review to wait for.</p>${checked}${why}`;
  if (r.status === "mixed") return `<p><strong>It depends on the product.</strong> Composio already runs an OAuth app for ${some(r.managed)}. You need your own for ${some(r.own)}.</p>${checked}${why}`;
  if (r.status === "own") return `<p><strong>Yes.</strong> Composio supports ${app} but has no ready-made OAuth app for ${r.own.length === 1 ? "it" : "its products"}. Follow the steps below, then give Composio your client ID and secret.</p>${checked}`;
  return `<p><strong>Most likely.</strong> ${app} isn't in Composio's directory of OAuth apps, so there is no ready-made app there to start with. Follow the steps below.</p>${checked}`;
}

const ownApps = new Map();
export async function fillOwnApp(root = document) {
  for (const el of root.querySelectorAll("[data-own-app]")) {
    const name = el.dataset.ownApp;
    if (!ownApps.has(name)) ownApps.set(name, fetch(`/api/own-app?name=${encodeURIComponent(name.slice(0, 60))}`).then((r) => r.json()).catch(() => ({ ok: false })));
    const answer = await ownApps.get(name);
    if (!answer.ok) ownApps.delete(name); // try again next time
    el.innerHTML = ownAppAnswer(name, answer);
  }
}

function ownAppBlock(g) {
  return `<section class="block">
      <h2>Do you need your own ${esc(g.name)} app?</h2>
      <div class="note info" data-own-app="${esc(g.name)}" aria-live="polite">${ownAppAnswer(g.name)}</div>
      <details class="raw" style="margin-top:12px"><summary>How the pieces fit together</summary>
        <ul class="split-list" style="margin-top:10px"><li><strong>The OAuth app</strong> is registered once with ${esc(g.name)}, by you or by a service like Composio. It has a client ID, a secret and a name users see.</li><li><strong>A connection</strong> is one user pressing Allow on that app. It gives you tokens for that user's account only.</li><li><strong>Your agent</strong> uses those tokens to act for that user, within the permissions they allowed.</li><li><strong>Approval</strong> is the provider's rule for how many people may connect before it reviews your app.</li></ul>
      </details>
    </section>`;
}

// What to do when something stops you: the provider's own answers first, then errors that every OAuth provider shares.
const RFC = "https://datatracker.ietf.org/doc/html/rfc6749";
const COMMON_ERRORS = [
  ["The redirect address doesn't match", "Compare the address you registered with the one you send, character by character: http or https, port, path and the final slash.", "#section-3.1.2.3"],
  ["invalid_client", "The client ID or secret is wrong, or was sent in a way the provider doesn't accept. Copy both again, then check whether it wants them in the header or the body.", "#section-5.2"],
  ["invalid_grant", "The code or refresh token has expired, was already used, or belongs to another redirect address. Send the user through sign-in again.", "#section-5.2"],
  ["invalid_scope", "You asked for a permission that doesn't exist or isn't enabled for your app. Remove permissions until it works, then add them back one at a time.", "#section-5.2"],
  ["access_denied", "The user, or their company's rules, said no. If it's a work account, ask whether an admin has to approve the app first.", "#section-4.1.2.1"],
];

// A message to the provider, built from what this guide could not settle.
export function questionsFor(g) {
  const open = [...((g.meta && Array.isArray(g.meta.gaps) && g.meta.gaps) || []).filter((m) => !m.quote).map((m) => m.fact)];
  const unsure = [...(g.requirements || []), ...(g.gotchas || [])].filter((c) => c.evidence && c.evidence.label === "uncertain").map((c) => `Is this right? ${c.text}`);
  if (g.time && g.time.evidence && g.time.evidence.label === "uncertain" && !open.some((f) => /review/i.test(f))) open.push("How long a review takes, or that there isn't one");
  const ask = [...open, ...unsure].slice(0, 6).map((q, i) => `${i + 1}. ${String(q).replace(/[`*]/g, "")}`);
  return ask.length ? `Hello,\n\nWe are setting up an OAuth app so our users can connect their ${g.name} accounts. We read your documentation and could not find a clear answer on:\n\n${ask.join("\n")}\n\nCould you point us to the right page, or tell us who handles app reviews?\n\nThank you` : "";
}

function stuckBlock(g) {
  const own = (Array.isArray(g.blockers) ? g.blockers : []).slice(0, 5), ask = questionsFor(g);
  return `<section class="block"><h2>If you get stuck</h2>
      ${own.length ? `<ul class="claim-list">${own.map((b) => `<li class="claim"><div class="claim-row">${evidenceBadge(b.evidence)}<div class="claim-text"><strong>${inline(b.problem)}</strong><br>${inline(b.action)}</div></div>${evidenceSource(b.evidence)}</li>`).join("")}</ul>` : `<p class="block-sub">The gotchas above are the ones known for ${esc(g.name)}. These errors are common to every OAuth provider.</p>`}
      <details class="raw" style="margin-top:12px"${own.length ? "" : " open"}><summary>Common OAuth errors and what to do</summary><ul class="claim-list" style="margin-top:10px">${COMMON_ERRORS.map(([p, a, s]) => `<li class="claim"><div class="claim-text"><strong>${esc(p)}</strong><br>${esc(a)}</div><div class="claim-src">Based on ${link(RFC + s, "the OAuth 2.0 standard")}. The wording of errors varies by provider.</div></li>`).join("")}</ul></details>
      ${ask ? `<details class="raw" style="margin-top:12px"><summary>Still unsure? A message you can send to ${esc(g.name)}</summary><pre style="white-space:pre-wrap;margin-top:10px">${esc(ask)}</pre></details>` : ""}
    </section>`;
}

export function renderGuide(g) {
  const evidenceCounts = { verified: 0, sourced: 0, uncertain: 0 };
  const bump = (ev) => {
    const l = (ev && ev.label) || "uncertain";
    if (evidenceCounts[l] != null) evidenceCounts[l]++;
  };
  [g.requirements || [], g.gotchas || [], Array.isArray(g.blockers) ? g.blockers : []].forEach((list) => list.forEach((c) => bump(c.evidence)));
  (g.steps || []).forEach((s) => bump(s.evidence));
  if (g.difficulty) bump(g.difficulty.evidence);
  if (g.time) { bump(g.time.evidence); if (g.time.otherCompanies) bump(g.time.otherCompanies.evidence); }

  const total = evidenceCounts.verified + evidenceCounts.sourced + evidenceCounts.uncertain || 1;

  // Worked out here as well as in the generator, so a shared link cannot hide it.
  const draft = !!(g.meta && g.meta.generatedBy === "agent" && (g.meta.draft || evidenceCounts.sourced < 2));

  return `
  <header class="guide-head">
    <div class="wrap">
      <div class="small muted" style="margin-bottom:10px"><a href="/">Guides</a> / ${esc(g.name)}</div>
      <div class="guide-title">
        <span class="logo-mark">${esc((g.name || "?").slice(0, 2).toUpperCase())}</span>
        <h1>${esc(g.name)}</h1>
        ${g.meta && g.meta.generatedBy === "agent" ? `<span class="badge badge-generated">agent-generated</span>` : ""}
        ${draft ? `<span class="badge badge-uncertain">draft</span>` : ""}
      </div>
      ${g.meta && g.meta.claimCheck && g.meta.claimCheck.pending ? `<div class="note warn" role="status"><strong>Not checked yet.</strong> A second model is comparing each claim with its page now. Labels below can still change.</div>` : ""}
      ${draft ? `<div class="note warn"><strong>Draft, not a finished guide.</strong> ${g.meta.noSetupPage ? "The agent found no page explaining how to create an OAuth app here. That does not mean there isn't one. " : ""}${evidenceCounts.sourced >= 2 ? "" : (evidenceCounts.sourced === 1 ? "Only one claim here is" : "No claim here is") + " backed by a page the agent read. "}Check everything against the provider's own docs, or try again with a link to its OAuth page.</div>` : ""}
      <p class="lede" style="margin-top:12px">${esc(g.summary || "")}</p>
      ${g.meta && g.meta.reviewed ? claimCheckNote(g) : ""}
      ${g.meta && g.meta.scope ? `<div class="note warn"><strong>Not a full OAuth app guide.</strong> ${esc(g.meta.scope)}</div>` : ""}
      ${g.meta && g.meta.claimCheck && g.meta.claimCheck.summaryProblem ? `<div class="note warn"><strong>Part of this summary is uncertain.</strong> ${esc(g.meta.claimCheck.summaryProblem)}</div>` : ""}
      <div class="meta-row">
        <span class="small muted">${esc(g.category || "")}</span>
        ${g.docsUrl ? `<span class="small muted">&middot;</span><a class="small" href="${href(g.docsUrl)}" target="_blank" rel="noopener">provider docs</a>` : ""}
        ${
          g.meta && g.meta.generatedAt
            ? `<span class="small muted">&middot;</span><span class="small muted">${esc(g.meta.generatedBy === "agent" ? "researched" : "compiled")} ${esc(g.meta.generatedAt)}</span>`
            : ""
        }
      </div>
    </div>
  </header>

  <div class="wrap">
    <div class="summary-band">
      <div class="summary-cell">
        <div class="label">Setup difficulty</div>
        <div class="value" style="display:flex;align-items:center;gap:9px">${difficultyBars(g.difficulty && g.difficulty.score)} ${esc((g.difficulty && g.difficulty.label) || "")}</div>
        <div class="sub">${inline((g.difficulty && g.difficulty.why) || "")}</div>
        <div style="margin-top:8px">${g.difficulty ? evidenceBadge(g.difficulty.evidence) : ""}</div>
      </div>
      <div class="summary-cell">
        <div class="label">Hands-on time</div>
        <div class="value">${esc((g.time && g.time.handsOn) || "not established")}</div>
        <div class="sub">${inline((g.time && g.time.handsOnWhy) || "")}</div>
        <div style="margin-top:8px"><span class="badge badge-uncertain" title="Worked out from the documented steps. Nobody has timed it.">estimate, not timed</span></div>
      </div>
      <div class="summary-cell">
        <div class="label">${g.time && g.time.otherCompanies ? "Review time" : "Approval wait"}</div>
        <div class="value">${esc((g.time && g.time.approvalWait) || "not established")}</div>
        <div class="sub">${inline((g.time && g.time.approvalWaitWhy) || "")}</div>
        <div style="margin-top:8px">${g.time ? evidenceBadge(g.time.evidence) : ""}</div>
      </div>
    </div>

    <div class="legend" style="margin-top:-6px">
      <span>${evidenceCounts.verified} verified</span>
      <span>${evidenceCounts.sourced} sourced</span>
      <span>${evidenceCounts.uncertain} uncertain</span>
      <span class="muted">${total} claims labelled</span>
    </div>

    ${g.time && g.time.otherCompanies && g.time.otherCompanies.text ? `<section class="block"><h2>Can other companies use it without a review?</h2>
      <ul class="claim-list"><li class="claim"><div class="claim-text">${evidenceBadge(g.time.otherCompanies.evidence)} <span>${inline(g.time.otherCompanies.text)}</span></div>${evidenceSource(g.time.otherCompanies.evidence)}</li></ul></section>` : ""}

    ${ownAppBlock(g)}

    <section class="block">
      <h2>Requirements</h2>
      <p class="block-sub">What has to be true before you start, and what the provider will ask for.</p>
      ${claimList(g.requirements)}
    </section>

    <section class="block">
      <h2>Approval gotchas</h2>
      <p class="block-sub">The things that decide whether approval takes an hour or six weeks.</p>
      ${claimList(g.gotchas)}
    </section>

    <section class="block">
      <h2>Step by step</h2>
      <p class="block-sub">Each step is tagged with who can do it: an agent driving a browser and a terminal, or a person.</p>
      <ol class="steps">
        ${(g.steps || [])
          .map(
            (s) => `<li>
              <div class="step-head"><h3>${esc(s.title)}</h3>${actorPill(s.actor)}${s.evidence ? evidenceBadge(s.evidence) : ""}</div>
              <div class="step-detail">${inline(s.detail || "")}</div>
              ${evidenceSource(s.evidence)}
            </li>`
          )
          .join("")}
      </ol>
    </section>

    ${stuckBlock(g)}

    <section class="block">
      <h2>Who does what</h2>
      <p class="block-sub">The split an agent can take on its own versus where a person has to take over.</p>
      <div class="split">
        <div class="split-col">
          <h3><span class="pill pill-actor-agent">agent</span> Can do unaided</h3>
          ${splitList(g.split && g.split.agent)}
        </div>
        <div class="split-col">
          <h3><span class="pill pill-actor-human">human</span> Needs the owner</h3>
          ${splitList(g.split && g.split.human)}
        </div>
      </div>
    </section>

    ${
      g.notes
        ? `<section class="block"><h2>Notes</h2><div class="note">${inline(g.notes)}</div></section>`
        : ""
    }

    ${gapsBlock(g)}

    <section class="block">
      <h2>How this guide was checked</h2>
      <p class="block-sub">A claim is only <span class="badge badge-verified">verified</span> when code made the check and saved the url, the result and the time. Nothing a model asserted counts.</p>
      ${(g.meta && g.meta.reviewed ? "" : claimCheckNote(g))}
      ${checksBlock(g)}
    </section>

    <section class="block">
      <h2>Sources</h2>
      <p class="block-sub">Every claim above points at one of these. A claim with no source is labelled uncertain, not guessed.</p>
      <ul class="sources">
        ${(g.sources || [])
          .map(
            (s) => `<li><span>${esc(s.title)}</span><a class="src-url" href="${href(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a></li>`
          )
          .join("")}
      </ul>
    </section>
  </div>`;
}

export function guideCard(g) {
  const req = g.counts ? g.counts.requirements : (g.requirements || []).length, made = g.generated || (g.meta && g.meta.generatedBy === "agent");
  const got = g.counts ? g.counts.gotchas : (g.gotchas || []).length;
  return `<a class="card" href="/guide/${encodeURIComponent(g.slug)}">
    <div class="card-head">
      <div style="display:flex;gap:12px;align-items:center">
        <span class="logo-mark">${esc((g.name || "?").slice(0, 2).toUpperCase())}</span>
        <div>
          <div class="card-title">${esc(g.name)}</div>
          <div class="small muted">${esc(g.category || "")}</div>
        </div>
      </div>
      ${difficultyBars(g.difficulty && g.difficulty.score)}
    </div>
    <p class="card-desc">${esc(g.tagline || g.summary || "")}</p>
    <div class="card-facts">
      <span>Hands-on (est.) <b>${esc((g.time && g.time.handsOn) || "?")}</b></span>
      <span>Approval <b>${esc((g.time && g.time.approvalWait) || "?")}</b></span>
      <span>${req} req &middot; ${got} gotchas</span>
      <span>${g.scope || (g.meta && g.meta.scope) ? "not a full OAuth app guide" : g.reviewed || (g.meta && g.meta.reviewed) ? "agent-written, then corrected" : made ? "agent-written, claims checked" : "hand-seeded"}</span>
    </div>
  </a>`;
}

// No OAuth app to register. Shown in place of a guide, with where the answer came from and what it does not prove.
export function renderNoOauth(n) {
  const when = esc(String(n.at || "").replace("T", " ").replace(/\.\d+Z$/, " UTC")), name = esc(n.name), key = !/no sign-in/.test(n.how || "");
  return `<div class="alert alert-info"><h4>${name}: connect with ${esc(n.how)}, not an OAuth app</h4>
    <p>Composio connects to ${name} with ${esc(n.how)}. That way needs no OAuth app, no redirect address and no review.</p>
    <p class="small"><span class="badge badge-verified">checked live</span> ${when} &middot; ${link(n.url, `${n.name} in Composio's list`)}</p>
    ${key ? `<p><strong>What to do</strong></p><ol><li><strong>A person:</strong> sign in to ${name} and create ${esc(n.how)} in its settings. Store it as a secret, never in a chat or a public repo.</li><li><strong>An agent:</strong> can use ${name} once you have saved it in the connection.</li></ol><p class="small muted">These are the usual steps. They were not read from ${name}'s own docs.</p>` : ""}
    <p class="small"><strong>What this does not prove:</strong> ${n.refusal ? `${esc(n.refusal.host)} does not let Atlas read it (HTTP ${Number(n.refusal.status) || 0}), so its own docs were not checked.` : n.read ? `Atlas read ${esc(n.read)} and found no page on setting up an OAuth app.` : "Atlas could not open its website."} If ${name} documents OAuth somewhere, paste that link.</p></div>`;
}
