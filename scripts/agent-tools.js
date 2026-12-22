// The tools webmcpinspector.com gives AI agents, registered and monitored through Spectacles (https://spectacles.sh).
// scripts/build-site.mjs fills in CONFIG and writes this to /agent-tools.js. Without a key it writes an empty file.
(() => {
  const CONFIG = "__CONFIG__";

  const hostOf = (text) => {
    const url = String(text).trim();
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
  };

  const register = () => {
    const spectacles = window.Spectacles.createSpectacles({ key: CONFIG.key, endpoint: CONFIG.endpoint });

    spectacles.tool({
      name: "getSiteScore",
      title: "Get a site's WebMCP score",
      description:
        "Look up how well a website works with AI agents on the WebMCP Inspector leaderboard. Returns its grade (A to F), score out of 100, number of tools and the main problems. Only covers sites that were already scanned; use inspectSite for others.",
      readOnly: true,
      untrustedContent: true,
      input: {
        type: "object",
        properties: { site: { type: "string", minLength: 3, description: "The site's domain, like 'allbirds.com'" } },
        required: ["site"],
      },
      execute: async ({ site }, { signal }) => {
        let host;
        try {
          host = hostOf(site);
        } catch {
          return { error: `"${site}" is not a website address. Use a domain like allbirds.com.` };
        }
        const res = await fetch("/sites/scores.json", { signal });
        if (!res.ok) throw new Error(`The leaderboard answered with HTTP ${res.status}`);
        const found = (await res.json()).sites.find((s) => s.host === host);
        return found ?? { error: `${host} is not on the leaderboard. Use inspectSite to check it live.` };
      },
      check: { input: { site: CONFIG.example }, expect: (r) => /^[A-F]$/.test(r.grade) && r.tools > 0 },
    });

    spectacles.tool({
      name: "inspectSite",
      title: "Inspect a site",
      description:
        "Open a website in WebMCP Inspector to list, test and score the tools it gives AI agents. This leaves the current page and opens the inspector.",
      input: {
        type: "object",
        properties: { url: { type: "string", minLength: 3, description: "The page to inspect, like 'https://www.allbirds.com/'" } },
        required: ["url"],
      },
      execute: ({ url }) => {
        let target;
        try {
          hostOf(url);
          target = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
        } catch {
          return { error: `"${url}" is not a website address. Use a full URL like https://www.allbirds.com/.` };
        }
        const opening = `/inspect/?url=${encodeURIComponent(target.href)}`;
        // After the answer is on its way, because leaving the page would cancel it.
        setTimeout(() => location.assign(opening), 100);
        return { opening: new URL(opening, location.href).href };
      },
    });
  };

  const script = document.createElement("script");
  script.src = `${CONFIG.endpoint}/sdk.js`;
  script.onload = register;
  document.head.append(script);
})();
