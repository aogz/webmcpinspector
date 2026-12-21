---
title: "WebMCP browser support: Chrome, Edge, Opera, Firefox, Safari and AI agents"
summary: "Which browsers and agents can call WebMCP tools today, how long the Chrome origin trial runs, where Firefox and Safari stand, and how to build tools that work everywhere in the meantime."
updated: 2026-12-20
---

## WebMCP support at a glance

As of December 20, 2026:

| Browser or agent | Status | Details |
| --- | --- | --- |
| Chrome | Origin trial | Chrome 149 to 166, ends May 25, 2027. Behind a flag for local testing since Chrome 146. |
| Edge | Origin trial | From Edge 150, with its own token. |
| Opera | Supported | Opera AI in Opera One, GX and Air, and Neon Chat in Opera Neon. |
| ChatGPT Desktop | Supported | In the ChatGPT desktop app. |
| Brave | Coming January 2027 | Leo AI, from Brave 1.102.2, expected January 5, 2027. |
| Meta Ray-Ban Display | Coming soon | For web apps, off by default. |
| Firefox | Not implemented | Mozilla's position is **positive** since December 2026. |
| Safari | Not implemented | WebKit **opposes** the proposal. |

The [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill) package lets you register and test tools in any browser, but an agent can only call them in a browser or app from the "Supported" and "Origin trial" rows.

New to WebMCP? Start with [What is WebMCP](/what-is-webmcp/).

## Chrome

Chrome has had WebMCP the longest:

- **Chrome 146 (March 2026):** available for local testing behind `chrome://flags/#enable-webmcp-testing`.
- **Chrome 149 (June 2026):** the [origin trial](https://developer.chrome.com/blog/ai-webmcp-origin-trial) opened. Register your origin, add the token to your pages, and Chrome's agents can call your tools for real visitors.
- **Extended twice.** The trial was due to end with Chrome 156. Google extended it to Chrome 162, then to Chrome 166, with an end date of May 25, 2027.

The second extension comes with a plan. Google and Mozilla redesigned the API together, and Google intends to **ship WebMCP on the new API before Chrome 166**. The old API, `document.modelContext.registerTool()`, stays available in the trial until then so sites have time to move. In the specification the new API registers tools through `window.toolManager.registerTool()`, with descriptions grouped under `naturalLanguageProperties`.

What this means for you:

- Use `document.modelContext` today. It's what Chrome runs.
- Expect to switch to `toolManager` in the first half of 2027, and keep the change small by registering tools in one place.
- The trial allows third-party tokens, so a script you embed on other sites, like a chat widget, can carry its own.

[Chrome Status](https://chromestatus.com/feature/5117755740913664) tracks the feature, and the trial covers Chrome on desktop and Android.

## Edge

Microsoft Edge runs its own [origin trial](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a) from Edge 150. Its tokens are separate from Chrome's, so register for both trials and add both tokens to your pages. Edge is built on Chromium and follows Chrome's implementation, and Microsoft co-edits the specification with Google.

## Opera

Opera was the first browser company to [turn WebMCP on for its built-in AI](https://blogs.opera.com/news/2026/12/opera-is-the-first-browser-company-to-let-its-built-in-ai-work-with-websites-ai-tools-through-webmcp/), in December 2026. Opera AI in Opera One, Opera GX and Opera Air, and Neon Chat in Opera Neon, can call the tools a page registers.

## ChatGPT Desktop

[ChatGPT Desktop](https://chatgpt.com/download/) supports WebMCP, so ChatGPT can use your tools when it works on your site.

## Brave

WebMCP comes to [Leo AI](https://brave.com/leo/), Brave's assistant, in Brave 1.102.2, expected on January 5, 2027. It started as an experiment and will be on by default.

## Meta Ray-Ban Display

[WebMCP for web apps](https://wearables.developer.meta.com/docs/develop/webapps/agent-tools) on Meta Ray-Ban Display glasses is coming soon. It will let Meta AI on the glasses call the tools a web app registers. It's off by default and turned on per device, in Developer Mode or for wearers in the rollout.

## Firefox

Firefox doesn't support WebMCP yet, but Mozilla is now on board:

- **August 2026:** Mozilla rated the proposal **neutral**.
- **Autumn 2026:** Mozilla engineers worked with Google on a large [redesign of the API](https://github.com/webmachinelearning/webmcp/pull/375), including generic tool calling.
- **December 16, 2026:** Mozilla changed its [position](https://github.com/mozilla/standards-positions/issues/1412) to **positive**.

Mozilla likes tool calling as a primitive. It's still wary of the natural-language descriptions agents read, because text can carry prompt injection. Mozilla is tracking the work in [Bugzilla](https://bugzilla.mozilla.org/show_bug.cgi?id=2018306), but no release date has been announced.

## Safari

WebKit, the engine behind Safari, published an [**oppose** position](https://github.com/WebKit/standards-positions/issues/670) in June 2026. Its main arguments:

- **An agent is assistive technology.** It should use a site the way the user would, and the site shouldn't be able to tell an agent is driving.
- **Fix the page, not a second layer.** If agents struggle with a site, the fix belongs in HTML and ARIA, where people, screen readers and agents all benefit, rather than in tool descriptions written only for agents.
- **The problem isn't established.** WebKit wants the community to show first why HTML, or today's models, aren't enough.

WebKit also listed concerns about security, privacy, internationalization and the venue. Don't expect WebMCP in Safari soon. Agents working in Safari will keep reading your page the old way, through the DOM and the accessibility tree.

## Build for every browser now

You don't have to wait for Firefox and Safari. Build so that every visitor gets a working site and agents get more where they can:

- **Start with forms.** A form with `toolname` and `tooldescription` is a tool in Chrome and a normal form everywhere else. Browsers ignore attributes they don't know.
- **Keep your HTML and ARIA good.** Labels, real buttons and clear headings help agents in every browser, Safari included, and they're what WebKit asks for.
- **Detect support before you register:**

```js
// Use the native API, or the polyfill where there is none.
if (isSecureContext && !("modelContext" in document)) {
  await import("@w3c/webmcp-polyfill/auto");
}

document.modelContext.registerTool({ /* name, description, inputSchema, execute */ });
```

- **Add origin trial tokens for Chrome and Edge**, and note the end date, May 25, 2027, in your calendar.
- **Register tools in one module**, so moving from `document.modelContext` to `window.toolManager` is one change.

The [How to add WebMCP guide](/how-to-add-webmcp/) walks through each step with code.

## Test in any browser with WebMCP Inspector

Your own browser doesn't need WebMCP for you to check your tools. [WebMCP Inspector](/inspect/) opens your page in a live session with WebMCP available, whether you use Chrome, Firefox or Safari, and with no install, flag or trial token. It:

- **Lists every tool** the page registers, from scripts and forms, and runs any of them from a form built from its schema.
- **Flags the old API.** A tool registered on `navigator.modelContext`, which moved to `document.modelContext` in May 2026, gets a "legacy API" badge and a finding in the Score tab.
- **Grades your tools** from A to F on [35 checks](/webmcp-checklist/), with a fix for each finding.
- **Connects real agents.** Claude Code, Codex, Cursor and Zed can call your tools through the inspector, so you can see how an agent uses them before browsers ship WebMCP to everyone.

The [leaderboard](/sites/) shows the grades of tools that real websites register today.

## Frequently asked questions

### Does Safari support WebMCP?

No. WebKit, the engine behind Safari, opposes the proposal and hasn't announced an implementation. Use forms with tool attributes and good HTML, which work in Safari as they always have.

### Does Firefox support WebMCP?

Not yet. Mozilla's standards position has been positive since December 2026, after it helped redesign the API, but Firefox hasn't shipped it or given a date.

### Is WebMCP on by default in Chrome?

Not yet. Sites need an origin trial token, and developers can turn on a flag to test locally. Google plans to ship WebMCP on the new API before Chrome 166, when the trial ends.

### Do I need a browser extension to use WebMCP?

No. Browsers that support WebMCP have it built in. To check your tools from any browser, open your page in [WebMCP Inspector](/inspect/), which runs on the web with no install.

### Will my tools break when the API changes?

The old `document.modelContext` API keeps working in Chrome's trial until Chrome 166. Plan to move to `window.toolManager` before then. [WebMCP news](/news/) covers each change as it lands.

## How this page stays current

This page follows the specification's implementation status, Chrome Status and the browsers' standards positions. Each change shows up first in [WebMCP news](/news/), every week, and the date at the top shows when this page was last updated.

## Sources

- [Browser and agent implementation status](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md)
- [WebMCP on Chrome Status](https://chromestatus.com/feature/5117755740913664) and the [Chrome origin trial announcement](https://developer.chrome.com/blog/ai-webmcp-origin-trial)
- [Edge origin trial](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a)
- [Mozilla standards position](https://github.com/mozilla/standards-positions/issues/1412) and [WebKit standards position](https://github.com/WebKit/standards-positions/issues/670)
- [API redesign with Mozilla](https://github.com/webmachinelearning/webmcp/pull/375)
- [Opera announcement](https://blogs.opera.com/news/2026/12/opera-is-the-first-browser-company-to-let-its-built-in-ai-work-with-websites-ai-tools-through-webmcp/)
- [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill)
