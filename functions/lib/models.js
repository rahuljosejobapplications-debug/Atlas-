// The free AI services Atlas can use, in order: Cloudflare Workers AI, then Google Gemini when Cloudflare's
// allowance runs out. One list for both jobs, so the claim check can always pick a model other than the writer.
const CLOUDFLARE = [
  ["@cf/openai/gpt-oss-120b", { reasoning_effort: "low" }],
  ["@cf/google/gemma-4-26b-a4b-it", { chat_template_kwargs: { enable_thinking: false } }],
];
// All are free of charge on Gemini's free tier (checked 22 December 2026). Set GEMINI_MODELS to change them.
const GEMINI = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash-lite";
const GEMINI_TIMEOUT_MS = 60000;

// Workers AI models answer in slightly different shapes.
function cloudflareText(r) {
  if (typeof r === "string") return r;
  const chat = r?.choices?.[0]?.message?.content;
  if (chat) return chat;
  if (r?.response) return typeof r.response === "string" ? r.response : JSON.stringify(r.response);
  return (r?.output || []).filter((o) => o.type === "message").flatMap((o) => o.content || []).map((c) => c.text || "").join("\n");
}

async function gemini(key, model, messages, system) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192 },
    }),
    signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${String(data?.error?.status || "")} ${String(data?.error?.message || "").slice(0, 160)}`);
  return (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
}

export function engines(env) {
  const list = [];
  if (env.AI) {
    const chosen = String(env.LLM_MODEL || "").startsWith("@cf/") ? [[env.LLM_MODEL, {}]] : CLOUDFLARE;
    for (const [model, options] of chosen) list.push({ model, service: "cloudflare", run: async (messages, system) => cloudflareText(await env.AI.run(model, { messages: [{ role: "system", content: system }, ...messages], max_tokens: 8192, ...options })) });
  }
  if (env.GEMINI_API_KEY) {
    for (const model of String(env.GEMINI_MODELS || GEMINI).split(",").map((m) => m.trim()).filter(Boolean)) list.push({ model, service: "gemini", run: (messages, system) => gemini(env.GEMINI_API_KEY, model, messages, system) });
  }
  return list;
}

const usedUp = (service, why) => (service === "cloudflare" ? /neuron|daily free|4006/i.test(why) : /^429|RESOURCE_EXHAUSTED/i.test(why));

const busy = (why) => /^(500|503|504)\b|UNAVAILABLE|overloaded|high demand/i.test(why);
const WAITS_MS = [0, 1500, 4000], MAX_TRIES = 5;

// "spent" remembers, for one run, which services and models have no allowance left, so nothing is asked twice.
export async function callFree(env, messages, skip, system, spent = new Set()) {
  const failures = new Map();
  let queue = engines(env).filter((e) => !skip.has(e.model)), tries = 0;
  for (let round = 0; round < WAITS_MS.length && queue.length; round++) {
    if (round) await new Promise((done) => setTimeout(done, WAITS_MS[round]));
    const again = [];
    for (const e of queue) {
      if (spent.has(e.service) || spent.has(e.model)) { if (!failures.has(e.model)) failures.set(e.model, "free allowance used up"); continue; }
      if (tries++ >= MAX_TRIES) break;
      try {
        const text = await e.run(messages, system);
        if (text.trim()) return { text, model: e.model };
        failures.set(e.model, "empty answer");
      } catch (err) {
        const why = String(err?.message || err);
        if (usedUp(e.service, why)) {
          failures.set(e.model, "free allowance used up");
          spent.add(e.service === "cloudflare" ? e.service : e.model); // Cloudflare has one allowance; Gemini counts each model
        } else {
          failures.set(e.model, why.slice(0, 200));
          if (busy(why)) again.push(e);
        }
      }
    }
    queue = again; // only the ones that were busy are tried again
  }
  const all = [...failures];
  if (all.length && all.every(([, why]) => why === "free allowance used up")) throw new Error(`Today's free AI allowance is used up. ${env.AI ? "Cloudflare's resets at 00:00 UTC. " : ""}The saved guides still work.`);
  if (all.length && all.every(([, why]) => /too many subrequests/i.test(why))) throw new Error("This provider's site needed more page requests than one run allows. Paste a link to its OAuth page instead.");
  throw new Error(`No AI answered. ${all.map(([m, why]) => `${m}: ${why}`).join(" | ")}`);
}
