// Collects WebMCP news into this week's draft issue for a human to curate. Run daily.
// Usage: node scripts/collect-news.mjs [--days N] | --issue-date
// Adds new items to content/news/<next Thursday>.md (draft: true), keeping whatever was already edited there. Add a
// sentence or two on each item worth keeping, delete the rest, then remove the draft line to publish it.
// Every link the draft has ever offered is kept in a comment at its end, so a deleted item does not come back.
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

const SEEN = /\n?<!-- seen:([\s\S]*?)-->\n?/;
const isDraft = (text) => /^draft: true$/m.test(text);
const ymd = (d) => new Date(d).toISOString().slice(0, 10);

// Issues come out on Thursdays; a Thursday whose issue is already published hands over to the next one.
function issueFile() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((4 - d.getUTCDay() + 7) % 7));
  for (;;) {
    const file = `${DIR}/${ymd(d)}.md`;
    if (!fs.existsSync(file) || isDraft(fs.readFileSync(file, "utf8"))) return { file, date: ymd(d) };
    d.setUTCDate(d.getUTCDate() + 7);
  }
}

if (process.argv.includes("--issue-date")) {
  console.log(issueFile().date);
  process.exit(0);
}

const everything = (fs.existsSync(DIR) ? fs.readdirSync(DIR) : [])
  .filter((f) => f.endsWith(".md"))
  .map((f) => fs.readFileSync(`${DIR}/${f}`, "utf8"))
  .join("\n");
const seenUrls = new Set([
  ...[...everything.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((m) => canonical(m[1])),
  ...[...everything.matchAll(/<!-- seen:([\s\S]*?)-->/g)].flatMap((m) => m[1].split("\n").filter(Boolean)),
]);
// The same story arrives under several addresses (Google News, Bing, the publisher), so titles count as seen too.
const seenTitles = new Set([
  ...[...everything.matchAll(/^### \[(.+?)\]\(/gm)].map((m) => titleKey(m[1])),
  ...[...seenUrls].filter((k) => k.startsWith("title: ")).map((k) => k.slice(7)),
]);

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
  if (seenUrls.has(key) || seenTitles.has(tk) || byUrl.has(key) || byTitle.has(tk)) continue;
  byUrl.set(key, it);
  byTitle.add(tk);
}

let commits = [];
try {
  commits = parseFeed(await get(SPEC_COMMITS)).filter(
    (c) => c.date >= since && !/^merge /i.test(c.title) && !seenUrls.has(canonical(c.url)),
  );
} catch (err) {
  console.warn(`skipped spec commits: ${err.message}`);
}

const news = [...byUrl.values()];
if (!news.length && !commits.length) {
  console.log(`Nothing new about WebMCP in the last ${days} days.`);
  process.exit(0);
}

const itemBlock = (it) =>
  [
    `### [${it.title.replace(/[[\]]/g, "")}](${it.url})`,
    "",
    `${it.source} · ${ymd(it.date)}${it.hn && it.hn !== it.url ? ` · [discussion](${it.hn})` : ""}`,
    "",
    `Your take.${it.text ? ` (Feed summary: ${it.text.slice(0, 280)})` : ""}`,
    "",
  ].join("\n");
const commitLine = (c) => `- [${c.title}](${c.url}) (${ymd(c.date)})`;
const NO_SPEC = "- No changes to the spec this week.";

const { file, date } = issueFile();
let md = fs.existsSync(file)
  ? fs.readFileSync(file, "utf8")
  : [
      "---",
      `title: "WebMCP this week: ${date}"`,
      `date: ${date}`,
      'summary: "One line on what mattered this week. Search engines and AI answers show it."',
      "draft: true",
      "---",
      "",
      "<!-- Keep the items worth reading, give each a sentence or two of your own, delete the rest, then remove `draft: true`. -->",
      "",
      "## News and posts",
      "",
      "## Spec changes",
      "",
      NO_SPEC,
      "",
    ].join("\n");

const seen = new Set((md.match(SEEN)?.[1] ?? "").split("\n").filter(Boolean));
md = md.replace(SEEN, "\n").trimEnd() + "\n";
if (news.length) {
  const at = md.indexOf("## Spec changes");
  const block = news.map(itemBlock).join("\n") + "\n";
  md = at < 0 ? `${md}\n## News and posts\n\n${block}` : `${md.slice(0, at)}${block}${md.slice(at)}`;
}
if (commits.length) {
  if (!md.includes("## Spec changes")) md += "\n## Spec changes\n\n";
  md = md.replace(`${NO_SPEC}\n`, "").trimEnd() + "\n" + commits.map(commitLine).join("\n") + "\n";
}
for (const it of [...news, ...commits]) seen.add(canonical(it.url));
for (const it of news) seen.add(`title: ${titleKey(it.title)}`);
md += `\n<!-- seen:\n${[...seen].sort().join("\n")}\n-->\n`;

fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(file, md);
console.log(`${file}: added ${news.length} items and ${commits.length} spec commits`);
