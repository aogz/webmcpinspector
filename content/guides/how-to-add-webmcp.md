---
title: "How to add WebMCP to your website, step by step"
summary: "Turn a form into a tool with two attributes, register JavaScript tools for everything else, then check and test them with WebMCP Inspector before you ship. Code you can copy, and the mistakes that trip up agents."
updated: 2026-12-23
---

## Before you start

You need three things:

- **HTTPS.** WebMCP only works in secure contexts: a page served over HTTPS, or `localhost` while you develop.
- **A short list of tasks.** Two to five things an agent would do for a visitor, like searching the catalog, adding to cart or booking a table. Start small; you can add more later.
- **A look at what you already have.** Open your site in [WebMCP Inspector](/inspect/). Some platforms already register tools for every site they host, Shopify storefronts among them, so your site may have tools you didn't write.

New to WebMCP? Read [What is WebMCP](/what-is-webmcp/) first.

## Step 1: Pick the tasks to expose

For each task, write down three things:

- **What it does**, in one sentence an agent can act on.
- **What it needs**: the inputs, and which are required.
- **Whether it changes anything.** Reading the catalog is safe. Placing an order, paying or deleting is consequential, and the agent should confirm with the person first.

Keep each tool to one job. `searchProducts` and `addToCart` are better than one `shop` tool with a mode parameter.

## Step 2: Make WebMCP available on the page

Browser support is still rolling out ([which browsers support WebMCP](/webmcp-browser-support/)), so cover three cases:

- **Chrome and Edge** run WebMCP as origin trials. Register your origin for the [Chrome origin trial](https://developer.chrome.com/blog/ai-webmcp-origin-trial) (Edge runs its own) and add the token to your pages:

```html
<meta http-equiv="origin-trial" content="YOUR_TRIAL_TOKEN">
```

- **Local development in Chrome:** enable `chrome://flags/#enable-webmcp-testing` and relaunch.
- **Everywhere else**, load the W3C polyfill so `document.modelContext` exists and your tools register:

```js
if (isSecureContext && !("modelContext" in document)) {
  await import("@w3c/webmcp-polyfill/auto");
}
```

The polyfill lets you register and test tools in any browser. An agent still needs a browser with WebMCP support to call them, such as Opera, ChatGPT Desktop or Chrome with the trial.

## Step 3: Turn an existing form into a tool

If a task already has a form, add `toolname` and `tooldescription` to the form and `toolparamdescription` to its fields:

```html
<form action="/search" toolname="searchProducts"
      tooldescription="Search the catalog by keyword. Returns matching products with prices.">
  <input name="q" required toolparamdescription="What to search for, like 'running shoes'">
  <select name="sort" toolparamdescription="How to order the results">
    <option value="relevance">Most relevant</option>
    <option value="price-asc">Cheapest first</option>
  </select>
  <button type="submit">Search</button>
</form>
```

The browser builds the tool's input schema from the fields. By default the agent fills the form and the person reviews it and presses Submit. Add `toolautosubmit` only for safe, read-only forms like search.

To send a result back to the agent instead of loading a new page, handle the submit event:

```js
form.addEventListener("submit", (event) => {
  if (!event.agentInvoked) return;
  event.preventDefault();
  event.respondWith(search(new FormData(form)));
});
```

## Step 4: Register a JavaScript tool

For anything that isn't a form, register a tool in script. Reuse the code your UI already calls:

```js
const registration = new AbortController();

await document.modelContext?.registerTool({
  name: "addToCart",
  description: "Add a product to the cart. Returns the cart's item count and total.",
  inputSchema: {
    type: "object",
    properties: {
      productId: { type: "string", description: "Product SKU, from searchProducts" },
      quantity: { type: "integer", minimum: 1, description: "How many to add. Defaults to 1." },
    },
    required: ["productId"],
  },
  annotations: { consequentialHint: true },
  async execute({ productId, quantity = 1 }) {
    const product = await getProduct(productId);
    if (!product) return { error: `No product with SKU ${productId}. Use searchProducts first.` };
    if (!product.inStock) return { error: `${product.name} is out of stock.` };
    const cart = await addToCart(productId, quantity); // the same function the button calls
    return { items: cart.count, total: cart.total };
  },
}, { signal: registration.signal });
```

A few things this example does on purpose:

- **Checks in `execute`, not only in the UI.** The tool calls your code directly, so a disabled button or a warning dialog doesn't stop it. Repeat every check the UI makes.
- **Returns errors the agent can act on**, like "Use searchProducts first", instead of failing silently.
- **Updates the page.** The person is watching, so the cart badge should change when the agent adds an item.
- **Marks the tool consequential**, so agents ask before they add to someone's cart.

In a single-page app, register tools when the view that owns them mounts and call `registration.abort()` when it unmounts. Agents then only see tools that make sense on the current screen.

The specification moved registration to `window.toolManager.registerTool()` in December 2026. Browsers still use `document.modelContext`, so use that today and watch [WebMCP news](/news/) for when to switch.

## Step 5: Check your tools in WebMCP Inspector

Open your page in [WebMCP Inspector](/inspect/). It opens the page in a live session with WebMCP available in any browser, so you don't need the flag or the trial to check your work.

- **Tools** lists every tool the page registers, from scripts and from forms, and updates as the page adds and removes them. Run any tool from a form built from its schema and see the result, how long it took and whether it matches the output schema.
- **Score** grades your tools from A to F on 35 checks: names, descriptions, undocumented parameters, missing safety hints, hidden Unicode, and text that reads like instructions to the agent. Every finding comes with the change that fixes it, and the [WebMCP checklist](/webmcp-checklist/) explains each check.
- **Agent view** shows each tool as you registered it next to the copy an MCP client receives, so you can see what changed on the way.
- **Build** lets you fix things in the live page: rewrite a description, turn another form into a tool, or write a new script tool and register it to try it. Then export your changes as form markup, a `registerTool()` snippet or a Webfuse extension.

The inspector opens pages from Webfuse's servers, so it can't reach `localhost`. Use a staging URL, or a tunnel such as ngrok, while you develop.

## Step 6: Test with a real agent

Good tools still fail if an agent picks the wrong one or fills in the wrong arguments. Test with the agents your visitors use:

- **Connect your agent** opens Claude Code, Codex, Cursor or Zed with a prompt that connects it to your inspector session over MCP. Ask it to do a real task, like "find running shoes under $100 and add the cheapest to the cart", and watch every call in the Activity log.
- **Prompt debugger** runs the same task against Claude, OpenAI, Gemini or on-device Gemini Nano with your own API key. Evals check that the model picks the right tool with the right arguments, and an injection test feeds hostile text back through tool results to see whether the agent follows it.

Coding agents that drive a browser often don't look for WebMCP tools unless told to. The prompt from Connect your agent tells them; tell your own agents the same.

## Step 7: Ship it and keep it working

- **Ship the export.** Copy the markup or snippet from the Build panel into your site. If you can't change the site's code, the Webfuse extension adds the tools without touching it.
- **Show it.** Score gives you a Markdown report and a "WebMCP ready" badge for your README.
- **Re-check after releases.** A redesign can rename a form field and quietly break a tool. Share an `/inspect/?url=` link with your team so anyone can check a page in one click.
- **Watch it in production.** [Spectacles](https://spectacles.sh/), our other product, tests your tools on a schedule, records the calls agents make and alerts you when a tool breaks. It can also write tools from your site's search boxes and forms.
- **Compare.** The [leaderboard](/sites/) shows how other sites' tools score and what they get wrong.

## Common mistakes

| Mistake | Fix |
| --- | --- |
| Registering on `navigator.modelContext` | It moved to `document.modelContext` in May 2026. |
| Checks that only live in the UI | Repeat every price, permission and confirmation check inside `execute`. |
| One-line descriptions like "Place the order" | Say what the tool does, when to use it and what it returns. |
| Parameters without descriptions | Describe each one, with an example value. |
| Internal IDs as enum values | Use readable values like `"express"`, not `1`. |
| Dozens of tools on every page | Register only what the current view needs, and remove the rest. |
| No `consequentialHint` on payments, orders or deletes | Add it, so agents confirm with the person first. |

## Check your site now

Paste your URL into the box at the end of this page. In a minute you'll see the tools your site gives agents today, their score and what to fix first.

## Sources

- [WebMCP explainer](https://github.com/webmachinelearning/webmcp) and [declarative API explainer](https://github.com/webmachinelearning/webmcp/blob/main/declarative-api-explainer.md)
- [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill)
- [WebMCP in Chrome for Developers](https://developer.chrome.com/docs/ai/webmcp) and the [origin trial announcement](https://developer.chrome.com/blog/ai-webmcp-origin-trial)
- [Browser and agent implementation status](https://github.com/webmachinelearning/webmcp/blob/main/implementation-status.md)
