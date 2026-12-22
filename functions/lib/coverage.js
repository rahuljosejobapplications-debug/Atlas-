// What a guide leaves out. The claim check only tests what a guide says; this looks for facts a developer needs that
// it does not say. No model is involved: code searches the guide, then the pages, and quotes what it finds.
const SPAN = "\\d+[\\s-]*(?:seconds?|minutes?|mins?|hours?|hrs?|days?)\\b";
const FACTS = [
  { fact: "Who can install the app, and the setting that opens it to others", re: /\bdistribution\b|\b(any|other|multiple|all|external) (workspaces?|organi[sz]ations?|accounts?|teams?|users|tenants?|customers)\b|\bpublic(ly)? (app|integration|connection|distribut)|\b(testing|development|production) (mode|status|access)\b|\bmulti-?tenant\b/i },
  { fact: "How long an access token lasts", re: new RegExp(`access[ _-]tokens?\\b[^.\\n]{0,80}?${SPAN}|access[ _-]tokens?\\b[^.\\n]{0,40}(?:do(?:es)? not|don['’]t|doesn['’]t|never) expire|expires_in\\W{1,4}\\d+`, "i") },
  { fact: "How to refresh a token", re: /refresh[ _-]tokens?\b|grant_type\W{1,4}refresh_token/i },
  { fact: "How long a review takes, or that there isn't one", re: /\b(review|approv|verif)\w*\b[^.\n]{0,120}?\b\d+[^.\n]{0,12}(business |working )?(days?|weeks?)\b|\b\d+[^.\n]{0,12}(business |working )?(days?|weeks?)\b[^.\n]{0,80}\b(review|approv|verif)|\b(no|without( a)?|not require\w*( a)?) (\w+ ){0,3}(review|approval|verification)\b|(review|approval|verification) is(n['’]t| not) (required|needed)/i },
  { fact: "Which permissions (scopes) to ask for", re: /\bscopes?\b|\bcapabilit(y|ies)\b|\bpermissions?\b/i },
  { fact: "PKCE, the extra protection for apps that cannot keep a secret", re: /\bPKCE\b|code_challenge/i },
];

const guideText = (g) => [g.summary, g.notes, /none mentioned|not published|not in the pages/i.test(g.time?.approvalWait) ? "" : `Approval review: ${g.time?.approvalWait}`, /^not stated/i.test(g.time?.otherCompanies?.text || "not stated") ? "" : `Use by other workspaces: ${g.time.otherCompanies.text}`, ...(g.requirements || []).map((c) => c.text), ...(g.gotchas || []).map((c) => c.text), ...(g.steps || []).map((s) => `${s.title}. ${s.detail}`), ...(g.blockers || []).map((b) => `${b.problem} ${b.action}`)].filter(Boolean).join("\n");

function sentence(text, at, len) {
  let a = Math.max(0, at - 90), b = Math.min(text.length, at + Math.max(len, 20) + 90);
  const before = text.slice(a, at), cut = Math.max(before.lastIndexOf("\n"), before.lastIndexOf(". ") + 1);
  if (cut > 0) a += cut; else if (a > 0) a = text.indexOf(" ", a);
  const end = text.slice(at + len, b).search(/\n|\.(\s|$)/);
  if (end !== -1) b = at + len + end;
  // A bare heading says nothing, so show the line under it too.
  if (text.slice(a, b).trim().length < 30) { const next = /\S[^\n]{20,}/.exec(text.slice(b, b + 400)); if (next) return `${text.slice(a, b).replace(/^[\s#]+/, "").trim()}: ${next[0].trim().slice(0, 180)}`; }
  return text.slice(a, b).replace(/\s+/g, " ").trim().slice(0, 220);
}

export function gaps(guide, pages) {
  const said = guideText(guide), out = [];
  for (const { fact, re } of FACTS) {
    if (re.test(said)) continue;
    let hit = null;
    for (const p of pages) {
      const text = p.text.slice(0, 60000), m = re.exec(text);
      if (m) { hit = { fact, url: p.url, quote: sentence(text, m.index, m[0].length) }; break; }
    }
    out.push(hit || { fact });
  }
  return out;
}
