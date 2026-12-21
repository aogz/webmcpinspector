---
title: "What is WebMCP? The web standard that gives AI agents tools"
summary: "WebMCP lets a website hand AI agents real tools, JavaScript functions with a description and an input schema, instead of making them guess at buttons. How it works, the two APIs, which browsers support it and how to check your own site."
updated: 2026-12-20
---

## WebMCP in short

WebMCP is a proposed web standard that lets a web page register **tools** for AI agents. A tool is a JavaScript function with a name, a plain-language description and a JSON Schema for its input. An agent working in the browser can list a page's tools and call them, instead of reading screenshots and clicking through the page the way a person would.

The name comes from the [Model Context Protocol](https://modelcontextprotocol.io/) (MCP), the protocol AI apps use to connect to tools. WebMCP brings the same idea into the page itself: the website becomes the tool provider, and the browser connects it to the agent.

## Why websites need it

Today an agent that uses a website has to work it out from the outside. It takes screenshots or reads the DOM and the accessibility tree, guesses which button does what, then simulates clicks and typing. That is slow, it uses a lot of tokens, and it breaks when the layout changes.

With WebMCP the site says what it can do. A shop can offer `searchProducts` and `addToCart`, a travel site `searchFlights`, a design tool `applyTemplate`. The agent calls them with structured arguments and gets structured results back.

The page stays in charge. Tools run the site's own client-side code, in the user's session, with the user watching. Nothing needs a separate backend server, and the person can see and correct what the agent does. That human-in-the-loop design is a deliberate goal of the standard.

## How a tool call works

1. **Registration.** The page registers its tools when it loads, or when a feature becomes available.
2. **Discovery.** An agent connected to the page asks the browser for the current list of tools and their schemas.
3. **Invocation.** The agent picks a tool and sends arguments that match its input schema.
4. **Execution.** The browser runs the tool's `execute` function in the page, which runs the site's own code and updates the UI.
5. **Response.** The function's return value goes back to the agent, which carries on with the task.

Tools can come and go as the page changes. A checkout tool can appear only on the checkout step, and a page that registers or removes tools fires a `toolchange` event so agents can refresh their list.

## The two ways to add tools

### JavaScript tools (imperative API)

Any action your page can do in JavaScript can be a tool. This is how you register one in Chrome today:

```js
const controller = new AbortController();

await document.modelContext.registerTool({
  name: "addToCart",
  description: "Add a product to the cart. Returns the cart total.",
  inputSchema: {
    type: "object",
    properties: {
      productId: { type: "string", description: "Product SKU" },
      quantity: { type: "integer", minimum: 1 },
    },
    required: ["productId"],
  },
  annotations: { consequentialHint: true },
  async execute({ productId, quantity = 1 }) {
    const cart = await addToCart(productId, quantity); // your existing code
    return { total: cart.total };
  },
}, { signal: controller.signal });

// Remove the tool later:
// controller.abort();
```

The API is still moving. Registration moved from `navigator.modelContext` to `document.modelContext` in May 2026. In December 2026 the specification moved it again, to `window.toolManager.registerTool()`, with the description and schemas grouped under `naturalLanguageProperties`. Browsers haven't caught up with that change yet, so `document.modelContext` is what works today. Pin the version you target and check the [explainer](https://github.com/webmachinelearning/webmcp) when you upgrade.

### HTML forms (declarative API)

A form you already have can become a tool with a few attributes:

```html
<form toolname="searchFlights" tooldescription="Search flights between two airports on a date">
  <input name="from" toolparamdescription="Departure airport code, like SFO" required>
  <input name="to" toolparamdescription="Arrival airport code, like JFK" required>
  <input name="date" type="date" required>
  <button type="submit">Search</button>
</form>
```

The browser builds the input schema from the form's fields: each field's `name` becomes a parameter, with its type and whether it's `required`. By default the agent only fills the form and the person reviews it and presses Submit. Add `toolautosubmit` to let the agent submit it too. In the `submit` event, `event.agentInvoked` tells you an agent sent it, and `event.respondWith()` returns a result to the agent instead of navigating.

Chrome supports declarative tools. The specification treats them as a separate proposal that may change, so the JavaScript API is the safer choice for anything complex.

## Annotations: telling agents what a tool does

Three optional hints help an agent decide how carefully to treat a tool:

| Annotation | Meaning |
| --- | --- |
| `readOnlyHint` | The tool only reads data and changes nothing, like a search. |
| `consequentialHint` | The tool has real effects, like paying, booking or deleting. Agents should confirm with the user first. |
| `untrustedContentHint` | The tool returns content from other people, like reviews or messages. Agents should treat it as data, not instructions. |

The hints help agents but don't protect anything. A tool must still check permissions, prices and preconditions itself when it runs. A check that only lives in the UI, like a warning dialog or a disabled button, is skipped by a tool that calls your backend directly.

## WebMCP and MCP

| | MCP | WebMCP |
| --- | --- | --- |
| Where tools live | A server you run | The web page, in JavaScript |
| Who connects | An AI app, to your server | The browser, on behalf of an agent |
| Login and state | You rebuild them on the server | The user's existing session in the page |
| Who sees the actions | Nobody, by default | The user, in the page |
| Best for | Backend actions, no UI needed | Interactive sites with a person in the loop |

The two complement each other. WebMCP isn't meant for fully autonomous agents without a browser, and it doesn't replace an MCP server for backend work.

## Browser and agent support

As of December 20, 2026, according to the specification's [implementation status](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md) and the browsers' standards positions:

| Browser or agent | Status |
| --- | --- |
| Opera | Supported in Opera AI (Opera One, GX and Air) and Neon Chat |
| ChatGPT Desktop | Supported |
| Chrome | Origin trial from Chrome 149 to 166, ending May 25, 2027; for local testing, enable `chrome://flags/#enable-webmcp-testing` |
| Edge | Origin trial from Edge 150 |
| Brave | Coming to Leo AI in Brave 1.102.2, expected January 5, 2027 |
| Meta Ray-Ban Display | Coming soon for web apps, off by default |
| Firefox | No implementation; Mozilla's standards position is positive |
| Safari | No implementation; WebKit opposes the proposal |

The [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill) package adds `document.modelContext` where a browser lacks it, so you can register and test tools anywhere. An agent still needs browser support to call them. Type definitions are in [`webmcp-types`](https://www.npmjs.com/package/webmcp-types).

The [WebMCP browser support](/webmcp-browser-support/) page tracks each browser in detail and is kept up to date.

Inside iframes, tools are controlled by the `tools` permissions policy. Same-origin frames can register tools by default; a cross-origin iframe needs `allow="tools"`.

## Who is behind WebMCP

WebMCP is developed in the open in the W3C [Web Machine Learning Community Group](https://www.w3.org/community/webmachinelearning/). Its editors work at Google and Microsoft. It is a community group draft, not yet a W3C standard, and its API still changes from month to month. [WebMCP news](/news/) follows those changes every week.

## How to write good tools

- **Keep the list short.** Every tool's name, description and schema uses the agent's context. Register what the current page needs, and remove tools when they stop applying.
- **One job per tool.** Overlapping tools make agents pick the wrong one.
- **Name the outcome.** Distinguish `createEvent`, which books it now, from `startEventCreation`, which opens the form.
- **Describe every parameter**, and use readable enum values like `"express"` rather than internal IDs.
- **Accept raw input.** Let the agent pass "tomorrow at 3pm" or a city name, and normalize it in your code.
- **Validate in code and return clear errors**, so the agent can correct itself and retry.
- **Keep the UI in step.** When a tool changes something, the page should show it, because the person is watching the same page.

The [WebMCP checklist](/webmcp-checklist/) turns these practices into 35 checks you can run on your page.

Even good tools only help when agents use them. Coding agents that drive a browser often don't look for WebMCP tools unless they're told to, so tell your agent the page has tools.

## Add WebMCP to your site

The step-by-step guide, [How to add WebMCP to your website](/how-to-add-webmcp/), covers origin trial tokens, the polyfill, form and script tools, and testing them with real agents.

## Check your own site

[WebMCP Inspector](/) opens any page in a live session with WebMCP available in every browser. It lists the tools the page registers, runs them, scores them against these practices, and lets you test them with Claude, Codex or Cursor. To see how other sites do it, the [leaderboard](/sites/) grades the tools that real websites register.

## Sources

- [WebMCP explainer](https://github.com/webmachinelearning/webmcp) and [specification](https://webmachinelearning.github.io/webmcp/)
- [Declarative API explainer](https://github.com/webmachinelearning/webmcp/blob/main/declarative-api-explainer.md)
- [Browser and agent implementation status](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md)
- [WebMCP in Chrome for Developers](https://developer.chrome.com/docs/ai/webmcp)
