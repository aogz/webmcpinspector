// Collects WebMCP news into a draft digest for a human to curate.
// Usage: node scripts/collect-news.mjs [--days N]
// Writes content/news/<today>.md with `draft: true`: add a sentence or two on each item worth keeping, delete the
// rest, then remove the draft line to publish it on the next deploy.
import fs from "node:fs";

const DIR = "content/news";
const UA = "webmcpinspector-news/1.0 (+https://webmcpinspector.com/news/)";
const KEYWORD = /web\s?mcp/i;
const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 7;
const since = Date.now() - days * 86_400_000;

const FEEDS = [
  { name: "Chrome for Developers", url: "https://developer.chrome.com/static/blog/feed.xml" },
  { name: "Google News", url: "https://news.google.com/rss/search?q=WebMCP&hl=en-US&gl=US&ceid=US:en" },
  { name: "Bing News", url: "https://www.bing.com/news/search?q=webmcp&format=rss" },
  { name: "DEV", url: "https://dev.to/feed/tag/webmcp" },
  { name: "Medium", url: "https://medium.com/feed/tag/webmcp" },
];
const SPEC_COMMITS = "https://github.com/webmachinelearning/webmcp/commits/main.atom";
const HN = "https://hn.algolia.com/api/v1/search_by_date?query=webmcp&tags=story&hitsPerPage=50";

const entities = (s) =>
  s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
const stripTags = (s) => s.replace(/<[^>]+>/g, " ");
// Feeds often escape the HTML inside a description, so unescape, strip tags, and unescape once more.
const decode = (s) =>
  entities(stripTags(entities(stripTags(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")))))
    .replace(/\s+/g, " ")
    .trim();
const tag = (xml, name) => xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
const attr = (xml, name, key) => xml.match(new RegExp(`<${name}[^>]*\\b${key}="([^"]*)"`, "i"))?.[1] ?? "";

function parseFeed(xml) {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  return blocks.map((b) => ({
    title: decode(tag(b, "title")),
    url: decode(tag(b, "link")) || attr(b, "link", "href"),
    date: Date.parse(decode(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"))),
    text: decode(tag(b, "description") || tag(b, "summary") || tag(b, "content")).slice(0, 600),
    source: decode(tag(b, "source")),
  }));
}

async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

function canonical(url) {
  try {
    let u = new URL(url);
    // Bing wraps the article in a click-tracking redirect that carries the real address.
    if (u.hostname.endsWith("bing.com") && u.searchParams.get("url")) u = new URL(u.searchParams.get("url"));
    for (const k of [...u.searchParams.keys()]) if (/^utm_|^ref$|^source$/.test(k)) u.searchParams.delete(k);
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return url;
  }
}
const titleKey = (t) => t.toLowerCase().replace(/\s+[-|–—]\s+[^-|–—]+$/, "").replace(/[^a-z0-9]+/g, " ").trim();

const published = (fs.existsSync(DIR) ? fs.readdirSync(DIR) : [])
  .filter((f) => f.endsWith(".md"))
  .map((f) => fs.readFileSync(`${DIR}/${f}`, "utf8"))
  .filter((text) => !/^draft: true$/m.test(text))
  .join("\n");
const seenUrls = new Set([...published.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((m) => canonical(m[1])));

const items = [];
for (const feed of FEEDS) {
  try {
    for (const it of parseFeed(await get(feed.url))) {
      if (!it.url || !(it.date >= since) || !KEYWORD.test(`${it.title} ${it.text}`)) continue;
      const source = it.source || feed.name;
      // Google News titles end in " - Publisher"; the publisher is shown separately.
      const title = source !== feed.name ? it.title.replace(new RegExp(`\\s+-\\s+${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "") : it.title;
      items.push({ ...it, title, url: canonical(it.url), source });
    }
  } catch (err) {
    console.warn(`skipped ${feed.name}: ${err.message}`);
  }
}
try {
  const { hits } = JSON.parse(await get(HN));
  for (const h of hits) {
    const date = Date.parse(h.created_at);
    if (date < since || !KEYWORD.test(h.title)) continue;
    items.push({ title: h.title, url: h.url ? canonical(h.url) : `https://news.ycombinator.com/item?id=${h.objectID}`, date, text: "", source: "Hacker News", hn: `https://news.ycombinator.com/item?id=${h.objectID}` });
  }
} catch (err) {
  console.warn(`skipped Hacker News: ${err.message}`);
}

const byUrl = new Map();
const byTitle = new Set();
for (const it of items.sort((a, b) => b.date - a.date)) {
  const key = canonical(it.url);
  const tk = titleKey(it.title);
  if (seenUrls.has(key) || byUrl.has(key) || byTitle.has(tk)) continue;
  byUrl.set(key, it);
  byTitle.add(tk);
}

let commits = [];
try {
  commits = parseFeed(await get(SPEC_COMMITS)).filter((c) => c.date >= since && !/^merge /i.test(c.title));
} catch (err) {
  console.warn(`skipped spec commits: ${err.message}`);
}

const today = new Date().toISOString().slice(0, 10);
const fmt = (d) => new Date(d).toISOString().slice(0, 10);
const md = [
  "---",
  `title: "WebMCP this week: ${today}"`,
  `date: ${today}`,
  'summary: "One line on what mattered this week. Search engines and AI answers show it."',
  "draft: true",
  "---",
  "",
  "<!-- Keep the items worth reading, give each a sentence or two of your own, delete the rest, then remove `draft: true`. -->",
  "",
  "## News and posts",
  "",
  ...[...byUrl.values()].flatMap((it) => [
    `### [${it.title.replace(/[[\]]/g, "")}](${it.url})`,
    "",
    `${it.source} · ${fmt(it.date)}${it.hn && it.hn !== it.url ? ` · [discussion](${it.hn})` : ""}`,
    "",
    `Your take.${it.text ? ` (Feed summary: ${it.text.slice(0, 280)})` : ""}`,
    "",
  ]),
  "## Spec changes",
  "",
  ...(commits.length
    ? commits.map((c) => `- [${c.title}](${c.url}) (${fmt(c.date)})`)
    : ["- No changes to the spec this week."]),
  "",
].join("\n");

if (!byUrl.size && !commits.length) {
  console.log(`Nothing new about WebMCP in the last ${days} days.`);
  process.exit(0);
}
const file = `${DIR}/${today}.md`;
if (fs.existsSync(file) && !/^draft: true$/m.test(fs.readFileSync(file, "utf8"))) {
  console.error(`${file} is already published; not overwriting it.`);
  process.exit(1);
}
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(file, md);
console.log(`${file}: ${byUrl.size} items, ${commits.length} spec commits from the last ${days} days`);
