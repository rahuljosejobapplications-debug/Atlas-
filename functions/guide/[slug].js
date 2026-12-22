// /guide/<slug>: each guide's own address. Serves the guide page with that guide's title and description already in it,
// so a reload, a bookmark or a link preview is about the guide. A name that is not in the library answers 404, not the index.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function onRequestGet({ request, env, params }) {
  const url = new URL(request.url), raw = String(params.slug || ""), slug = raw.toLowerCase();
  if (raw !== slug) return Response.redirect(`${url.origin}/guide/${encodeURIComponent(slug)}${url.search}`, 301);
  const shell = await env.ASSETS.fetch(new URL("/guide", url));
  if (!shell.ok) return shell;
  let guide = null;
  if (/^[a-z0-9-]+$/.test(slug)) {
    // A missing file can come back as the index page with a 200, so check what arrived.
    try { const res = await env.ASSETS.fetch(new URL(`/data/guide/${slug}.json`, url)), g = res.ok ? await res.json() : null; if (g?.slug === slug) guide = g; } catch { /* not in the library */ }
  }
  let html = await shell.text();
  if (guide) {
    const title = esc(`${guide.name} — Atlas`), about = esc(String(guide.tagline || guide.summary || "").slice(0, 300)), here = esc(`${url.origin}/guide/${slug}`);
    const head = `<title>${title}</title>\n<meta name="description" content="${about}" />\n<link rel="canonical" href="${here}" />\n<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${about}" />\n<meta property="og:url" content="${here}" />`;
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => head);
  }
  return new Response(html, { status: guide ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } });
}
