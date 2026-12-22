// Reads the JSON object in a model's answer. Strict parsing first, then one repair pass.
// The repair only fixes punctuation: stray characters, single or curly quotes, unquoted keys,
// trailing or missing commas. It never fills in missing content, so a cut-off answer still fails.
const QUOTES = { '"': '"', "'": "'", "\u201c": "\u201d", "\u2018": "\u2019" };
const ESC = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" };

function repair(s) {
  let i = 0;
  const ws = () => { while (/\s/.test(s[i] || "")) i++; };
  const cut = () => { if (i >= s.length) throw new Error("the answer was cut off before the JSON ended"); };
  const string = () => {
    const open = s[i++], closers = [QUOTES[open], open === "\u201c" ? '"' : open === "\u2018" ? "'" : ""];
    let out = "";
    for (;;) {
      cut();
      const c = s[i++];
      if (c === "\\") {
        const e = s[i++];
        if (e === "u" && /^[0-9a-f]{4}$/i.test(s.slice(i, i + 4))) { out += String.fromCharCode(parseInt(s.slice(i, i + 4), 16)); i += 4; } else out += ESC[e] ?? e ?? "";
      } else if (closers.includes(c)) {
        // An apostrophe or inner quote is text. A real closing quote is followed by punctuation or the next key.
        if (/^\s*([,:}\]]|$|["'\u201c][\w$-]+["'\u201d]\s*:)/.test(s.slice(i, i + 80))) return out;
        out += c;
      } else out += c;
    }
  };
  const value = () => {
    ws(); cut();
    if (s[i] === "{") {
      i++; const o = {};
      for (;;) {
        ws(); cut();
        if (s[i] === "}") { i++; return o; }
        if (s[i] === ",") { i++; continue; }
        let k;
        if (QUOTES[s[i]]) k = string();
        else { const m = /^[A-Za-z_$][\w$-]*(?=\s*:)/.exec(s.slice(i, i + 80)); if (!m) { i++; continue; } k = m[0]; i += k.length; }
        ws(); cut();
        if (s[i] !== ":") throw new Error(`expected ":" after "${k.slice(0, 40)}"`);
        i++;
        const v = value();
        if (k !== "__proto__") o[k] = v;
      }
    }
    if (s[i] === "[") {
      i++; const a = [];
      for (;;) { ws(); cut(); if (s[i] === "]") { i++; return a; } if (s[i] === ",") { i++; continue; } a.push(value()); }
    }
    if (QUOTES[s[i]]) return string();
    const m = /^(true|false|null|-?\d+(\.\d+)?([eE][+-]?\d+)?)(?=[\s,}\]]|$)/.exec(s.slice(i, i + 40));
    if (!m) throw new Error(`unexpected "${s.slice(i, i + 12)}"`);
    i += m[0].length;
    return JSON.parse(m[0]);
  };
  return value();
}

export function readJson(text) {
  const raw = String(text || "").trim();
  const start = raw.indexOf("{");
  if (start === -1) throw new Error("no JSON object in the model output");
  try { return { value: JSON.parse(raw.slice(start, raw.lastIndexOf("}") + 1)), repaired: false }; } catch { /* try the repair */ }
  const value = repair(raw.slice(start));
  if (!Object.keys(value).length) throw new Error("the JSON object was empty");
  return { value, repaired: true };
}
