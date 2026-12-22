import { guideCard } from "./render.js?v=20261223d";

let guides = [];

const grid = document.getElementById("grid");
const demoGrid = document.getElementById("demo-grid");
const filter = document.getElementById("filter");
const sort = document.getElementById("sort");
const count = document.getElementById("count");

const waitWeight = (g) => {
  const t = ((g.time && g.time.approvalWait) || "").toLowerCase();
  if (t.includes("10 weeks") || t.includes("6 weeks")) return 4;
  if (t.includes("week")) return 3;
  if (t.includes("business day")) return 2;
  if (t.includes("none")) return 0;
  if (t.includes("no published")) return 5;
  return 1;
};

function apply() {
  const q = filter.value.trim().toLowerCase();
  let list = guides.slice();
  if (q) {
    list = list.filter((g) =>
      [g.name, g.category, g.tagline, g.summary, g.find, ...(g.gotchas || []).map((x) => x.text)]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }
  const s = sort.value;
  if (s === "difficulty") list.sort((a, b) => (a.difficulty?.score || 0) - (b.difficulty?.score || 0));
  if (s === "wait") list.sort((a, b) => waitWeight(b) - waitWeight(a));
  if (s === "name") list.sort((a, b) => a.name.localeCompare(b.name));

  // The five written and checked by hand sit in their own band above the library.
  const hand = list.filter((g) => !g.generated), made = list.filter((g) => g.generated);
  if (demoGrid) demoGrid.innerHTML = hand.length ? hand.map(guideCard).join("") : `<p class="muted">No hand-written guide matches that filter.</p>`;
  grid.innerHTML = made.length
    ? made.map(guideCard).join("")
    : `<p class="muted">No guide matches that filter.</p>`;
  count.textContent = `${made.length} of ${guides.length - hand.length} written by the agent, plus ${hand.length} hand-written above`;
}

async function load() {
  try {
    const read = async (file) => { const res = await fetch(file, { cache: "no-cache" }); if (!res.ok) throw new Error(`${file} returned ${res.status}`); return res.json(); };
    // The index holds what the cards need. The whole library is the fallback.
    const data = await read("/data/index.json").catch(() => read("/data/guides.json"));
    guides = data.guides || [];
    apply();
  } catch (err) {
    grid.innerHTML = `<div class="alert alert-error">Could not load the guide library: ${String(err.message || err)}</div>`;
  }
}

filter.addEventListener("input", apply);
sort.addEventListener("change", apply);
load();
