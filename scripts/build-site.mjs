// Builds the static leaderboard (/sites/), news (/news/), news feed, guides (/<slug>/) and sitemap into dist-site/.
// Header, footer and styles come from public/landing.html so every page matches the landing page.
import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

const ORIGIN = "https://webmcpinspector.com";
const OUT = "dist-site";
const landing = fs.readFileSync("public/landing.html", "utf8");
// Only sites still in the seed list are published, so removing a line there drops the site.
const listed = new Set(
  fs.readFileSync("data/sites.txt", "utf8").split("\n").map((l) => l.trim()).filter((l) => /^https?:/.test(l)),
);
const sitesData = Object.fromEntries(
  Object.entries(fs.existsSync("data/sites.json") ? JSON.parse(fs.readFileSync("data/sites.json", "utf8")).sites : {}).filter(
    ([, s]) => listed.has(s.url),
  ),
);
const NEWS_DIR = "content/news";
fs.rmSync(OUT, { recursive: true, force: true });

const pick = (re) => landing.match(re)?.[0] ?? "";
const baseCss = pick(/<style>[\s\S]*?<\/style>/).replace(/^<style>|<\/style>$/g, "");
const headHtml = pick(/<link rel="preconnect"[\s\S]*?<script defer data-domain[^>]*><\/script>/);
const header = pick(/<header class="site-header">[\s\S]*?<\/header>/).replace(/href="#/g, 'href="/#');
const footer = pick(/<footer>[\s\S]*?<\/footer>/);
if (!baseCss || !header || !footer) throw new Error("Could not find the header, footer or styles in public/landing.html.");

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const day = (iso) => new Date(iso).toISOString().slice(0, 10);
const human = (iso) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const host = (url) => new URL(url).hostname.replace(/^www\./, "");

const CSS = `
  .page { padding: 72px 0 112px; }
  .page h1 { font-size: clamp(36px, 5.5vw, 60px); margin: 0 0 20px; text-align: left; max-width: none; }
  .page .lead { margin: 0 0 40px; text-align: left; max-width: 680px; }
  .crumbs { font-family: 'Geist Mono', ui-monospace, monospace; font-size: 12px; color: var(--faint); margin-bottom: 28px; }
  .crumbs a { color: var(--muted); text-decoration: none; }
  .crumbs a:hover { color: var(--heading); }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--line-strong); border-radius: 12px; overflow: hidden; margin: 0 0 56px; background: var(--panel); }
  .stats div { padding: 20px 22px; }
  .stats div + div { border-left: 1px solid var(--line); }
  .stats b { display: block; font-size: 32px; font-weight: 400; letter-spacing: -.03em; color: var(--heading); line-height: 1.1; }
  .stats span { font-size: 13px; color: var(--muted); }
  @media (max-width: 720px) { .stats { grid-template-columns: 1fr 1fr; } .stats div:nth-child(3) { border-left: 0; } .stats div:nth-child(n+3) { border-top: 1px solid var(--line); } }
  .table-wrap { overflow-x: auto; border: 1px solid var(--line-strong); border-radius: 12px; background: var(--panel); }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; font-family: 'Geist Mono', ui-monospace, monospace; font-weight: 400; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--faint); padding: 12px 16px; border-bottom: 1px solid var(--line-strong); white-space: nowrap; }
  td { padding: 13px 16px; border-bottom: 1px solid var(--line); vertical-align: top; color: var(--fg); font-weight: 300; }
  tr:last-child td { border-bottom: 0; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  @media (max-width: 600px) { .wide { display: none; } td, th { padding-left: 12px; padding-right: 12px; } }
  td a { color: var(--heading); font-weight: 400; }
  .grade { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 22px; padding: 0 6px; border-radius: 999px; border: 1px solid var(--line-strong); font-family: 'Geist Mono', ui-monospace, monospace; font-size: 12px; color: var(--heading); }
  .grade.A, .grade.B { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 40%, transparent); }
  .grade.C, .grade.D { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 40%, transparent); }
  .grade.F { color: var(--err); border-color: color-mix(in srgb, var(--err) 40%, transparent); }
  .muted { color: var(--muted); }
  .section-title { font-size: 24px; font-weight: 400; letter-spacing: -.03em; color: var(--heading); margin: 64px 0 18px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chips span { font-size: 13px; color: var(--muted); border: 1px solid var(--line-strong); border-radius: 999px; padding: 4px 12px; }
  .note { font-size: 14px; color: var(--muted); font-weight: 300; max-width: 720px; }
  .note p + p { margin-top: 10px; }
  .hint { font-family: 'Geist Mono', ui-monospace, monospace; font-size: 10.5px; padding: 1px 7px; border-radius: 999px; color: var(--muted); border: 1px solid var(--line-strong); margin-right: 4px; white-space: nowrap; }
  .findings { list-style: none; border: 1px solid var(--line-strong); border-radius: 12px; background: var(--panel); }
  .findings li { display: flex; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line); font-size: 14px; font-weight: 300; }
  .findings li:last-child { border-bottom: 0; }
  .findings i { flex-shrink: 0; width: 7px; height: 7px; border-radius: 50%; margin-top: 8px; background: var(--warn); }
  .findings i.error { background: var(--err); }
  .findings i.info { background: var(--faint); }
  .findings code { color: var(--heading); font-weight: 500; }
  .findings small { display: block; color: var(--muted); margin-top: 3px; }
  .findings .rule { display: block; margin-top: 4px; font-family: 'Geist Mono', ui-monospace, monospace; font-size: 11px; color: var(--faint); }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 56px; }
  .issues { list-style: none; border-top: 1px solid var(--line-strong); }
  .issues li { padding: 26px 0; border-bottom: 1px solid var(--line); }
  .issues time { font-family: 'Geist Mono', ui-monospace, monospace; font-size: 12px; color: var(--faint); }
  .issues h2 { font-size: 24px; margin: 6px 0 8px; }
  .issues h2 a { color: var(--heading); text-decoration: none; }
  .issues h2 a:hover { text-decoration: underline; text-decoration-color: var(--line-strong); }
  .issues p { color: var(--muted); font-weight: 300; max-width: 720px; }
  .prose { max-width: 720px; font-size: 16.5px; font-weight: 300; line-height: 1.7; }
  .prose > p { margin: 0 0 18px; }
  .prose h2 { font-size: 26px; margin: 56px 0 18px; padding-top: 24px; border-top: 1px solid var(--line-strong); }
  .prose h3 { font-size: 18px; font-weight: 500; letter-spacing: -.015em; margin: 34px 0 6px; line-height: 1.4; }
  .prose h3 a { color: var(--heading); text-decoration-color: var(--line-strong); }
  .prose h3 + p { font-family: 'Geist Mono', ui-monospace, monospace; font-size: 12px; color: var(--faint); margin-bottom: 10px; }
  .prose h3 + p a { color: var(--muted); }
  .prose ul { padding-left: 20px; margin: 0 0 18px; }
  .prose li { margin: 6px 0; }
  .prose li::marker { color: var(--faint); }
  .guide h3 + p { font-family: inherit; font-size: inherit; color: inherit; margin-bottom: 18px; }
  .guide ol { padding-left: 22px; margin: 0 0 18px; }
  .guide ol li { margin: 8px 0; }
  .guide .code { margin: 8px 0 24px; font-size: 13px; line-height: 1.7; }
  .guide .table-wrap { margin: 8px 0 24px; }
  .guide th, .guide td { text-align: left; vertical-align: top; padding: 10px 14px; border-bottom: 1px solid var(--line); font-weight: 300; }
  .guide th { font-weight: 500; color: var(--heading); }
  .guide tr:last-child td { border-bottom: 0; }
  .guide strong { color: var(--heading); font-weight: 500; }
  .subscribe { margin-top: 64px; padding-top: 28px; border-top: 1px solid var(--line); font-size: 14px; color: var(--muted); }
`;

function layout({ title, description, canonical, body, jsonLd, type = "website" }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${ORIGIN}${canonical}" />
    <link rel="icon" type="image/svg+xml" href="/inspect/favicon.svg" />
    <link rel="alternate" type="application/rss+xml" title="WebMCP news" href="/news/feed.xml" />
    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#09090b" media="(prefers-color-scheme: dark)" />
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="WebMCP Inspector" />
    <meta property="og:url" content="${ORIGIN}${canonical}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:image" content="${ORIGIN}/inspect/og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    ${headHtml}
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
    <style>${baseCss}${CSS}</style>
  </head>
  <body>
    ${header}
    <main class="page"><div class="wrap">${body}</div></main>
    ${footer}
  </body>
</html>
`;
}

function write(rel, html) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const tryForm = (label = "Inspect your site") => `
  <form class="try" action="/inspect/" method="get" style="margin:0 0 56px;max-width:560px">
    <label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
    <span class="sr-only">Your website's address</span><input type="text" name="url" placeholder="https://your-website.com" autocomplete="url" inputmode="url" /></label>
    <button class="btn btn-primary" type="submit">${label}</button>
  </form>`;

// Leaderboard
const sites = Object.entries(sitesData).map(([slug, s]) => ({ slug, ...s }));
const withTools = sites.filter((s) => s.status === "tools").sort((a, b) => b.score - a.score || b.tools.length - a.tools.length || host(a.url).localeCompare(host(b.url)));
const without = sites.filter((s) => s.status === "none").sort((a, b) => host(a.url).localeCompare(host(b.url)));
const scanned = withTools.length + without.length;
const lastScan = sites.reduce((max, s) => (s.scannedAt > max ? s.scannedAt : max), "");
const pages = [];

const methodology = `
  <h2 class="section-title" id="method">How sites are scored</h2>
  <div class="note">
    <p>Each site is opened in WebMCP Inspector in Chrome with WebMCP turned on, through a Webfuse session, and read once its tool list has stopped changing for ten seconds. The inspector then runs the same checks as its Score panel, listed in the <a href="/webmcp-checklist/">WebMCP checklist</a>: tool names, descriptions, input schemas, safety hints, hidden text and what MCP clients lose.</p>
    <p>A site starts at 100 and loses 12 points for each error and 4 for each warning. A is 90 or more, B 75, C 60, D 40, anything lower an F. Sites without any tools have no score. Sites that block automated browsers, such as behind a bot check, are left out rather than counted as having no tools. Results reflect the page on the scan date; open a site in the inspector to see it live.</p>
  </div>`;

if (scanned) {
  const rows = withTools
    .map((s, i) => {
      const errors = s.findings.filter((f) => f.severity === "error").length;
      const warnings = s.findings.filter((f) => f.severity === "warning").length;
      return `<tr><td class="num muted">${i + 1}</td><td><a href="/sites/${s.slug}/">${esc(host(s.url))}</a></td><td><span class="grade ${s.grade}">${s.grade}</span></td><td class="num">${s.score}</td><td class="num">${s.tools.length}</td><td class="num wide">${errors}</td><td class="num wide">${warnings}</td></tr>`;
    })
    .join("");
  const toolSets = new Map();
  for (const s of withTools) {
    const key = s.tools.map((t) => t.name).sort().join(",");
    toolSets.set(key, [...(toolSets.get(key) ?? []), s]);
  }
  const [shared] = [...toolSets.values()].filter((group) => group.length >= 3).sort((x, y) => y.length - x.length);
  const sharedNote = shared
    ? ` ${shared.length} of them register the same ${shared[0].tools.length} tools${shared[0].tools.some((t) => t.name === "get_ucp_profile") ? ", the set Shopify adds to every storefront" : ""}, so they score alike.`
    : "";
  const top = withTools[0];
  const description = `The WebMCP tools ${withTools.length} websites give AI agents, graded: each site's tools, score and the problems agents hit, scanned with WebMCP Inspector.`;
  const body = `
    <p class="kicker">Leaderboard</p>
    <h1>Which websites are agent&#8209;ready?</h1>
    <p class="lead">We opened ${scanned} websites in WebMCP Inspector and graded the tools they give AI agents. The sites were picked, not sampled at random, so the share with tools says nothing about the web as a whole. ${withTools.length} of them register tools${top ? `; the best score is ${esc(host(top.url))} with ${top.grade} (${top.score})` : ""}.${sharedNote}</p>
    <div class="stats">
      <div><b>${scanned}</b><span>sites scanned</span></div>
      <div><b>${withTools.length}</b><span>register WebMCP tools</span></div>
      <div><b>${withTools.reduce((n, s) => n + s.tools.length, 0)}</b><span>tools in total</span></div>
      <div><b>${new Date(lastScan).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</b><span>last scanned</span></div>
    </div>
    ${tryForm()}
    <h2 class="section-title">Sites with WebMCP tools</h2>
    <div class="table-wrap"><table>
      <thead><tr><th class="num">#</th><th>Site</th><th>Grade</th><th class="num">Score</th><th class="num">Tools</th><th class="num wide">Errors</th><th class="num wide">Warnings</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <h2 class="section-title">No WebMCP tools yet</h2>
    <div class="chips">${without.map((s) => `<span>${esc(host(s.url))}</span>`).join("")}</div>
    ${methodology}`;
  write(
    "sites/index.html",
    layout({
      title: "WebMCP readiness leaderboard: which websites are agent-ready?",
      description,
      canonical: "/sites/",
      body,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Dataset",
            name: "WebMCP readiness of popular websites",
            description,
            url: `${ORIGIN}/sites/`,
            dateModified: day(lastScan),
            creator: { "@type": "Organization", name: "WebMCP Inspector", url: ORIGIN },
            license: "https://opensource.org/licenses/MIT",
            isAccessibleForFree: true,
            distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${ORIGIN}/sites/data.json` },
            variableMeasured: ["WebMCP tool count", "WebMCP Inspector score", "Errors", "Warnings"],
          },
          {
            "@type": "ItemList",
            name: "Websites with WebMCP tools, by score",
            itemListElement: withTools.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${ORIGIN}/sites/${s.slug}/`, name: host(s.url) })),
          },
        ],
      },
    }),
  );
  write("sites/data.json", JSON.stringify(sitesData, null, 2));
  // The short version, for the getSiteScore tool.
  const RANK = { error: 0, warning: 1 };
  write(
    "sites/scores.json",
    JSON.stringify({
      sites: withTools.map((s) => ({
        host: host(s.url),
        grade: s.grade,
        score: s.score,
        tools: s.tools.length,
        problems: [...new Set([...s.findings].sort((a, b) => (RANK[a.severity] ?? 2) - (RANK[b.severity] ?? 2)).map((f) => f.message))].slice(0, 5),
        scannedAt: s.scannedAt,
        details: `${ORIGIN}/sites/${s.slug}/`,
      })),
    }),
  );
  pages.push({ loc: "/sites/", lastmod: day(lastScan) });

  for (const s of withTools) {
    const name = host(s.url);
    const errors = s.findings.filter((f) => f.severity === "error").length;
    const warnings = s.findings.filter((f) => f.severity === "warning").length;
    const rank = withTools.indexOf(s) + 1;
    const description = `${name} registers ${s.tools.length} WebMCP tool${s.tools.length === 1 ? "" : "s"} for AI agents and scores ${s.grade} (${s.score}/100) in WebMCP Inspector, with ${errors} error${errors === 1 ? "" : "s"} and ${warnings} warning${warnings === 1 ? "" : "s"}.`;
    const tools = s.tools
      .map((t) => {
        const hints = Object.keys(t.annotations).map((h) => `<span class="hint">${esc(h.replace(/Hint$/, ""))}</span>`).join("");
        const text = t.description.length > 220 ? `${t.description.slice(0, 220).trim()}…` : t.description;
        return `<tr><td><code>${esc(t.name)}</code></td><td class="muted">${esc(text) || "<em>No description</em>"}</td><td>${t.params.map((p) => `<code>${esc(p)}</code>`).join(", ") || '<span class="muted">none</span>'}</td><td>${hints}</td></tr>`;
      })
      .join("");
    const findings = s.findings
      .map((f) => `<li><i class="${f.severity}"></i><div>${f.tool ? `<code>${esc(f.tool)}</code> ` : ""}${esc(f.message)}${f.fix ? `<small>${esc(f.fix)}</small>` : ""}<span class="rule">${esc(f.rule)}</span></div></li>`)
      .join("");
    const body = `
      <p class="crumbs"><a href="/sites/">Leaderboard</a> / ${esc(name)}</p>
      <h1>${esc(name)} <span class="grade ${s.grade}" style="font-size:.4em;height:1.6em;min-width:1.7em;vertical-align:middle">${s.grade}</span></h1>
      <p class="lead">${esc(description)} It ranks ${rank} of ${withTools.length} sites with tools on the <a href="/sites/">leaderboard</a>. Scanned ${human(s.scannedAt)}.</p>
      <div class="actions">
        <a class="btn btn-primary" href="/inspect/?url=${encodeURIComponent(s.url)}">Inspect ${esc(name)} live</a>
        <a class="btn btn-ghost" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer nofollow">Visit the site</a>
      </div>
      <div class="stats">
        <div><b>${s.score}</b><span>score out of 100</span></div>
        <div><b>${s.tools.length}</b><span>WebMCP tools</span></div>
        <div><b>${errors}</b><span>errors</span></div>
        <div><b>${warnings}</b><span>warnings</span></div>
      </div>
      <h2 class="section-title">Tools</h2>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Description</th><th>Parameters</th><th>Hints</th></tr></thead><tbody>${tools}</tbody></table></div>
      <h2 class="section-title">What agents trip over</h2>
      ${findings ? `<ul class="findings">${findings}</ul>` : '<p class="note">No problems found.</p>'}
      ${methodology}`;
    write(
      `sites/${s.slug}/index.html`,
      layout({
        title: `${name} WebMCP report: ${s.grade} (${s.score}/100), ${s.tools.length} tools`,
        description,
        canonical: `/sites/${s.slug}/`,
        body,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: `${name} WebMCP report`,
          description,
          dateModified: day(s.scannedAt),
          about: { "@type": "WebSite", name, url: s.url },
          breadcrumb: {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Leaderboard", item: `${ORIGIN}/sites/` },
              { "@type": "ListItem", position: 2, name, item: `${ORIGIN}/sites/${s.slug}/` },
            ],
          },
        },
      }),
    );
    pages.push({ loc: `/sites/${s.slug}/`, lastmod: day(s.scannedAt) });
  }
}

// News
function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  for (const line of (m?.[1] ?? "").split("\n")) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1");
  }
  return { meta, body: m ? text.slice(m[0].length) : text };
}
const renderer = new marked.Renderer();
renderer.link = ({ href, text }) => {
  const external = /^https?:/.test(href) && !href.startsWith(ORIGIN);
  return `<a href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${marked.parseInline(text)}</a>`;
};
renderer.html = () => "";
const issues = (fs.existsSync(NEWS_DIR) ? fs.readdirSync(NEWS_DIR) : [])
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
  .map((f) => ({ slug: f.slice(0, 10), ...frontmatter(fs.readFileSync(path.join(NEWS_DIR, f), "utf8")) }))
  .filter((i) => i.meta.draft !== "true")
  .sort((a, b) => b.slug.localeCompare(a.slug));

const newsIntro = "What happened with WebMCP, the web standard that lets websites give AI agents tools: browser support, spec changes and what teams learn shipping it. Curated by hand, with a note on why each item matters.";
const listItems = issues.map((i) => `<li><time datetime="${i.slug}">${human(i.slug)}</time><h2><a href="/news/${i.slug}/">${esc(i.meta.title)}</a></h2><p>${esc(i.meta.summary)}</p></li>`).join("");
write(
  "news/index.html",
  layout({
    title: "WebMCP news: browser support, spec changes and real-world launches",
    description: newsIntro,
    canonical: "/news/",
    body: `
      <p class="kicker">News</p>
      <h1>WebMCP news</h1>
      <p class="lead">${newsIntro}</p>
      ${issues.length ? `<ul class="issues">${listItems}</ul>` : '<p class="note">The first issue is on its way.</p>'}
      <p class="subscribe">Follow along with the <a href="/news/feed.xml">RSS feed</a>. New to WebMCP? Start with <a href="/what-is-webmcp/">What is WebMCP</a>.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "WebMCP news",
      description: newsIntro,
      url: `${ORIGIN}/news/`,
      blogPost: issues.map((i) => ({ "@type": "BlogPosting", headline: i.meta.title, datePublished: i.slug, url: `${ORIGIN}/news/${i.slug}/` })),
    },
  }),
);
pages.push({ loc: "/news/", lastmod: issues[0]?.slug });

for (const i of issues) {
  const html = marked.parse(i.body, { renderer });
  write(
    `news/${i.slug}/index.html`,
    layout({
      title: /webmcp news/i.test(i.meta.title) ? i.meta.title : `${i.meta.title} | WebMCP news`,
      description: i.meta.summary,
      canonical: `/news/${i.slug}/`,
      type: "article",
      body: `
        <p class="crumbs"><a href="/news/">News</a> / <time datetime="${i.slug}">${human(i.slug)}</time></p>
        <h1>${esc(i.meta.title)}</h1>
        <p class="lead">${esc(i.meta.summary)}</p>
        <article class="prose">${html}</article>
        <p class="subscribe">More in <a href="/news/">WebMCP news</a> · <a href="/news/feed.xml">RSS feed</a> · See which sites are agent-ready on the <a href="/sites/">leaderboard</a>.</p>`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: i.meta.title,
        description: i.meta.summary,
        datePublished: i.slug,
        dateModified: i.slug,
        url: `${ORIGIN}/news/${i.slug}/`,
        image: `${ORIGIN}/inspect/og.png`,
        author: { "@type": "Organization", name: "WebMCP Inspector", url: ORIGIN },
        publisher: { "@type": "Organization", name: "WebMCP Inspector", url: ORIGIN },
      },
    }),
  );
  pages.push({ loc: `/news/${i.slug}/`, lastmod: i.slug });
}

write(
  "news/feed.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>WebMCP news</title>
    <link>${ORIGIN}/news/</link>
    <atom:link href="${ORIGIN}/news/feed.xml" rel="self" type="application/rss+xml" />
    <description>${esc(newsIntro)}</description>
    <language>en</language>
${issues
  .map(
    (i) => `    <item>
      <title>${esc(i.meta.title)}</title>
      <link>${ORIGIN}/news/${i.slug}/</link>
      <guid>${ORIGIN}/news/${i.slug}/</guid>
      <pubDate>${new Date(`${i.slug}T09:00:00Z`).toUTCString()}</pubDate>
      <description>${esc(i.meta.summary)}</description>
    </item>`,
  )
  .join("\n")}
  </channel>
</rss>
`,
);

// Guides: evergreen explainers from content/guides/<slug>.md, served at /<slug>/.
const GUIDES_DIR = "content/guides";
const guideRenderer = new marked.Renderer();
guideRenderer.link = renderer.link;
guideRenderer.html = renderer.html;
guideRenderer.code = ({ text }) => `<pre class="code"><code>${esc(text)}</code></pre>`;
guideRenderer.table = (token) => `<div class="table-wrap">${marked.Renderer.prototype.table.call(guideRenderer, token)}</div>`;
const guides = (fs.existsSync(GUIDES_DIR) ? fs.readdirSync(GUIDES_DIR) : [])
  .filter((f) => f.endsWith(".md"))
  .map((f) => ({ slug: f.slice(0, -3), ...frontmatter(fs.readFileSync(path.join(GUIDES_DIR, f), "utf8")) }));
for (const g of guides) {
  const html = marked.parse(g.body, { renderer: guideRenderer });
  write(
    `${g.slug}/index.html`,
    layout({
      title: g.meta.title,
      description: g.meta.summary,
      canonical: `/${g.slug}/`,
      type: "article",
      body: `
        <p class="crumbs">Guide · Updated <time datetime="${g.meta.updated}">${human(g.meta.updated)}</time></p>
        <h1>${esc(g.meta.title)}</h1>
        <p class="lead">${esc(g.meta.summary)}</p>
        <article class="prose guide">${html}</article>
        <div style="margin-top:48px">${tryForm("Inspect your site")}</div>`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "TechArticle",
        headline: g.meta.title,
        description: g.meta.summary,
        dateModified: g.meta.updated,
        url: `${ORIGIN}/${g.slug}/`,
        image: `${ORIGIN}/inspect/og.png`,
        author: { "@type": "Organization", name: "WebMCP Inspector", url: ORIGIN },
        publisher: { "@type": "Organization", name: "WebMCP Inspector", url: ORIGIN },
      },
    }),
  );
  pages.push({ loc: `/${g.slug}/`, lastmod: g.meta.updated });
}

const all = [{ loc: "/", lastmod: day(fs.statSync("public/landing.html").mtime) }, { loc: "/inspect/" }, ...pages];
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${all.map((p) => `  <url><loc>${ORIGIN}${p.loc}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`,
);
console.log(`${OUT}: ${withTools.length} site pages, ${issues.length} news issues, ${all.length} sitemap URLs`);

// Tools for AI agents, on every page here and the landing page. Off until SPECTACLES_KEY is set.
const { SPECTACLES_KEY, SPECTACLES_URL } = process.env;
if (SPECTACLES_KEY && withTools.length) {
  const config = { key: SPECTACLES_KEY, endpoint: (SPECTACLES_URL || "https://spectacles.sh").replace(/\/$/, ""), example: host(withTools[0].url) };
  write("agent-tools.js", fs.readFileSync("scripts/agent-tools.js", "utf8").replace('"__CONFIG__"', () => JSON.stringify(config)));
} else {
  write("agent-tools.js", "// No tools: SPECTACLES_KEY was not set when this was built.\n");
}
