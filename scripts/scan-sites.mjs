// Scores sites for the leaderboard by opening each one in the live inspector and reading its snapshot and report.
// Usage: node scripts/scan-sites.mjs [--local] [--concurrency N] [url ...]
//   --local   serve ./dist at the inspector's origin, to scan with a build that is not deployed yet
// Needs Google Chrome; results are merged into data/sites.json.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const INSPECTOR = "https://webmcpinspector.com/inspect/";
const DATA = "data/sites.json";
const LIST = "data/sites.txt";
const SETTLE_MS = 10_000;
const TIMEOUT_MS = 90_000;

const args = process.argv.slice(2);
const local = args.includes("--local");
const concurrency = Number(args[args.indexOf("--concurrency") + 1]) || 3;
const urls = args.filter((a, i) => /^https?:\/\//.test(a) && args[i - 1] !== "--concurrency");
const targets = urls.length
  ? urls
  : fs.readFileSync(LIST, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const MIME = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png" };

const BOT_WALL =
  /^(just a moment|attention required|access denied|access to this page has been denied|request blocked|forbidden|are you a robot|bot or not|security check|pardon our interruption|one more step|error page)\b|security checkpoint|captcha/i;
// DataDome's block page is titled with the bare host name.
const looksBlocked = (snapshot) => {
  const title = snapshot.title?.trim() ?? "";
  const host = new URL(snapshot.url).hostname.replace(/^www\./, "");
  return !title || BOT_WALL.test(title) || title.toLowerCase() === host;
};

// One entry per site: the seed list names the page where a site registers its tools, but the page is keyed by host.
function slug(url) {
  return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
}

function summarizeTool(t) {
  const props = t.inputSchema && typeof t.inputSchema === "object" ? Object.keys(t.inputSchema.properties ?? {}) : [];
  return {
    name: t.name,
    description: t.description ?? "",
    source: t.source,
    params: props,
    annotations: Object.fromEntries(Object.entries(t.annotations ?? {}).filter(([, v]) => v === true)),
  };
}

async function scan(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  if (local) {
    await page.route(/^https:\/\/webmcpinspector\.com\/inspect\//, (route) => {
      const rel = new URL(route.request().url()).pathname.replace(/^\/inspect\//, "") || "index.html";
      const file = path.join("dist", rel);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.continue();
      return route.fulfill({ body: fs.readFileSync(file), contentType: MIME[path.extname(file)] ?? "application/octet-stream" });
    });
  }
  const started = Date.now();
  try {
    await page.goto(`${INSPECTOR}?url=${encodeURIComponent(url)}`);
    let lastKey = "";
    let stableSince = 0;
    for (;;) {
      await page.waitForTimeout(1000);
      const state = await page.evaluate(() => window.webmcpInspector?.state()).catch(() => null);
      if (!state) throw new Error("This inspector build has no window.webmcpInspector; scan with --local or deploy first.");
      if (state.status === "error") return { status: "error", error: state.error || "The session did not start." };
      const snap = state.snapshot;
      const key = snap ? `${snap.url}|${snap.tools.map((t) => t.name).join(",")}|${snap.forms.length}` : "";
      if (key !== lastKey) {
        lastKey = key;
        stableSince = Date.now();
      }
      if (snap && state.extension === "ok" && Date.now() - stableSince >= SETTLE_MS) break;
      if (Date.now() - started > TIMEOUT_MS) {
        if (snap) break;
        return { status: "error", error: state.extension === "missing" ? "The page did not answer." : "Timed out loading the page." };
      }
    }
    const { snapshot, report } = await page.evaluate(() => ({ snapshot: window.webmcpInspector.state().snapshot, report: window.webmcpInspector.report() }));
    // A bot wall has no tools either; without this it would count as a site that offers none.
    if (!report.toolCount && looksBlocked(snapshot)) {
      return { status: "error", error: `Blocked by bot protection (${snapshot.title || "empty page"}).` };
    }
    return {
      status: report.toolCount ? "tools" : "none",
      title: snapshot.title,
      finalUrl: snapshot.url,
      runtime: snapshot.runtime?.implementation,
      tools: snapshot.tools.map(summarizeTool),
      forms: snapshot.forms.length,
      candidateForms: report.candidateForms,
      score: report.score,
      grade: report.grade,
      findings: report.findings.map(({ rule, severity, message, fix, tool }) => ({ rule, severity, message, fix, tool })),
    };
  } catch (err) {
    return { status: "error", error: err instanceof Error ? err.message.split("\n")[0] : String(err) };
  } finally {
    await context.close();
  }
}

const data = fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, "utf8")) : { sites: {} };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-experimental-web-platform-features"] });
const queue = [...targets];
await Promise.all(
  Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    for (let url; (url = queue.shift()); ) {
      const result = await scan(browser, url);
      const id = slug(url);
      const previous = data.sites[id];
      // A failed rescan keeps the last good result instead of wiping it.
      if (result.status === "error" && previous && previous.status !== "error") {
        previous.lastError = { at: new Date().toISOString(), error: result.error };
      } else {
        data.sites[id] = { url, scannedAt: new Date().toISOString(), ...result };
      }
      console.log(`${result.status.padEnd(5)} ${result.grade ?? "-"} ${String(result.tools?.length ?? "").padStart(2)} ${url}${result.error ? `  (${result.error})` : ""}`);
      fs.writeFileSync(DATA, JSON.stringify(data, null, 2) + "\n");
    }
  }),
);
await browser.close();
