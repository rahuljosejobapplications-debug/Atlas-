import { renderGuide, renderNoOauth, fillOwnApp, esc } from "./render.js?v=20261223d";

const form = document.getElementById("form");
const query = document.getElementById("query");
const go = document.getElementById("go");
const statusEl = document.getElementById("status");
const progress = document.getElementById("progress");
const out = document.getElementById("out");

const STAGES = [
  ["resolve", "Resolving the provider"],
  ["fetch", "Fetching the provider's documentation"],
  ["research", "Reading the pages"],
  ["write", "Writing the guide against the schema"],
  ["compare", "Comparing each claim with its page"],
  ["validate", "Validating the output"],
];

let timer = null;
let started = 0;

function renderProgress(states) {
  progress.hidden = false;
  progress.style.display = "";
  progress.innerHTML = STAGES.map(([key, label]) => {
    const st = states[key] || "idle";
    return `<div class="progress-item" data-state="${st}"><span class="dotp"></span><span>${label}</span></div>`;
  }).join("");
}

const elapsed = () => `${Math.round((Date.now() - started) / 1000)}s`;

function base64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function showAlert(html, cls) {
  out.innerHTML = `<div class="alert ${cls || "alert-info"}">${html}</div>`;
}

// The guide as soon as it is written. No copy or download until its claims are checked.
function renderPreview(guide) {
  out.innerHTML = `<div class="tabs" style="margin-top:34px"><button class="tab" aria-selected="true">Generated guide</button></div><div id="guide-out"></div>`;
  document.getElementById("guide-out").innerHTML = renderGuide(guide);
  fillOwnApp(document.getElementById("guide-out"));
}

// One JSON object a line while the guide is made. An older server answers with plain JSON, which still works.
async function readAnswer(res, onEvent) {
  if (!res.body || !/x-ndjson/i.test(res.headers.get("content-type") || "")) return res.json().catch(() => ({}));
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buffer = "", done = null;
  for (;;) {
    const part = await reader.read();
    buffer += part.done ? dec.decode() + "\n" : dec.decode(part.value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.done) done = event.done; else onEvent(event);
    }
    if (part.done) return done || { ok: false, message: "The connection closed before the guide was finished. Try again." };
  }
}

function renderResult(payload) {
  const guide = payload.guide;
  const base = location.pathname.replace(/\/[^/]*$/, "/");
  // A library guide has its own address. A generated one is carried inside its link.
  const share = payload.library && /^[a-z0-9-]+$/.test(guide.slug || "") ? `${location.origin}/guide/${guide.slug}` : `${location.origin}${base}guide#g=${base64url(JSON.stringify(guide))}`;
  out.innerHTML = `
    <div class="tabs" style="margin-top:34px"><button class="tab" aria-selected="true">${payload.library ? "Library guide" : "Generated guide"}</button></div>
    ${payload.corrected ? `<div class="note">Showing <strong>${esc(payload.corrected.to)}</strong>. You typed “${esc(payload.corrected.from)}”. <button class="btn" type="button" id="exact">Search for exactly that</button></div>` : ""}
    ${payload.library ? `<div class="note"><strong>Already in the library.</strong> This guide was researched earlier, so there was nothing to wait for. <button class="btn" type="button" id="fresh">Write a new one live</button></div>` : ""}
    ${payload.savedAt ? `<div class="note">Saved copy, written ${esc(new Date(payload.savedAt).toLocaleString())}. <button class="btn" type="button" id="fresh">Write a fresh one</button></div>` : ""}
    <div class="form-actions" style="margin:14px 0 8px">
      <button class="btn" id="copy">Copy shareable link</button>
      <button class="btn" id="dl">Download JSON</button>
      <a class="btn" id="open" href="${share}">Open full page</a>
      <span class="small muted" id="copied"></span>
    </div>
    <div id="guide-out"></div>`;
  document.getElementById("guide-out").innerHTML = renderGuide(guide);
  fillOwnApp(document.getElementById("guide-out"));
  document.getElementById("fresh")?.addEventListener("click", () => run({ fresh: true, ...(!payload.corrected && { exact: true }) }));
  document.getElementById("exact")?.addEventListener("click", () => run({ exact: true }));
  document.getElementById("copy").addEventListener("click", async () => {
    const said = document.getElementById("copied");
    try {
      await navigator.clipboard.writeText(share);
      said.textContent = "Link copied";
    } catch (_) {
      said.textContent = "Copy failed. Use Open full page and copy the address.";
    }
  });
  document.getElementById("dl").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(guide, null, 2)], { type: "application/json" }));
    a.download = `${guide.slug || "guide"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

function showTrace(payload) {
  const trace = payload.trace || [];
  if (!trace.length) return;
  const box = document.createElement("details");
  box.className = "raw";
  box.innerHTML = `<summary>Agent trace (${trace.length} steps)</summary><pre>${esc(
    trace.map((t) => `${String(t.step).padEnd(9)} ${String(t.status).padEnd(6)} ${t.at === undefined ? "" : `${t.at}s`.padEnd(7)}${t.detail || ""}`).join("\n")
  )}</pre>`;
  out.appendChild(box);
}

function showResearch(payload) {
  const sources = payload.research?.sources || [];
  if (!sources.length) return;
  const list = document.createElement("div");
  list.className = "form-card";
  list.style.marginTop = "14px";
  list.innerHTML = `<h3 style="margin-bottom:10px">Documentation it found</h3><ul class="sources">${sources
    .map((s) => `<li><span>${esc(s.title || "page")}</span><a class="src-url" href="${/^https?:/i.test(s.url) ? esc(s.url) : "#"}" target="_blank" rel="noopener">${esc(s.url)}</a></li>`)
    .join("")}</ul><p class="small muted" style="margin-top:10px">${Number(payload.research.chars) || 0} characters of provider documentation were read.</p>`;
  out.appendChild(list);
}

// Only claim a stage finished if the server said so. A failed claim comparison does not stop a guide.
function statesFrom(trace) {
  const byStep = {};
  (trace || []).forEach((t) => (byStep[t.step] = t.status));
  const states = {};
  let stopped = false;
  STAGES.forEach(([k]) => {
    if (byStep[k] === "ok") states[k] = "done";
    else if (byStep[k] === "fail") { states[k] = "fail"; if (k !== "compare") stopped = true; }
    else states[k] = "idle";
    if (stopped && states[k] === "done") states[k] = "idle";
  });
  return states;
}

async function run(options) {
  const q = query.value.trim();
  if (!q || go.disabled) return;
  go.disabled = true;
  out.innerHTML = "";
  statusEl.textContent = "";
  started = Date.now();
  renderProgress({ resolve: "run" });
  timer = setInterval(() => { statusEl.textContent = `working… ${elapsed()}`; }, 1000);
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/x-ndjson, application/json" },
      body: JSON.stringify({ query: q, ...options }),
    });
    const soFar = [];
    const payload = await readAnswer(res, (event) => {
      if (event.preview) return renderPreview(event.preview);
      if (!event.step) return;
      soFar.push(event.step);
      const states = statesFrom(soFar), next = STAGES.find(([k]) => (states[k] || "idle") === "idle");
      if (next && !soFar.some((s) => s.step === "library")) states[next[0]] = "run";
      renderProgress(states);
    });
    renderProgress(statesFrom(payload.trace));
    if (payload.library) progress.style.display = "none";
    if (payload.guide) {
      statusEl.textContent = payload.library ? "from the library" : payload.savedAt ? "saved copy" : `done in ${elapsed()}`;
      renderResult(payload);
      showTrace(payload);
      return;
    }
    if (payload.code === "no_oauth" && payload.noOauth) {
      progress.style.display = "none";
      statusEl.textContent = `answered in ${elapsed()}`;
      out.innerHTML = renderNoOauth(payload.noOauth);
      showTrace(payload);
      return;
    }
    statusEl.textContent = `stopped after ${elapsed()}`;
    const message = esc(payload.message || `The server returned ${res.status}.`);
    if (payload.code === "no_key") {
      showAlert(`<h4>Generation needs an AI connected before it can write the guide</h4>
        <p>The research half ran: it found ${(payload.research?.sources || []).length} page(s) on the provider's own site. This deployment has no AI connected to write from them.</p>
        <p class="small">${message}</p>`);
      showResearch(payload);
    } else if (payload.code === "visitor_limit") {
      showAlert(`<h4>That's today's limit for new guides</h4><p>${message}</p>`);
      showResearch(payload);
    } else if (payload.code === "refused") {
      showAlert(`<h4>This site blocks automated reading</h4><p>${message}</p>`);
    } else {
      showAlert(`<h4>${payload.reason === "nosite" ? "No website found" : "Generation failed"}</h4><p>${message}</p>`, "alert-error");
    }
    showTrace(payload);
  } catch (err) {
    out.innerHTML = "";
    showAlert(`<h4>Could not reach the generator</h4><p>${esc(err.message || err)}</p>`, "alert-error");
    renderProgress({ resolve: "fail" });
  } finally {
    clearInterval(timer);
    go.disabled = false;
  }
}

form.addEventListener("submit", (ev) => { ev.preventDefault(); run(); });
const pre = new URLSearchParams(location.search).get("q");
if (pre) query.value = pre;
