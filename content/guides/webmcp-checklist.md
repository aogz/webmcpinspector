---
title: "WebMCP checklist: 35 checks for your tools before you ship"
summary: "The 35 checks WebMCP Inspector runs on every tool, grouped by what they protect: names, descriptions, schemas, safety hints and forms. What each one catches, how to fix it, which mistakes real sites make most, and what to test by hand."
updated: 2026-12-20
---

## How to use this checklist

These are the 35 checks the Score tab in [WebMCP Inspector](/inspect/) runs on a page's tools. Go through them while you build, then open your page in the inspector to run them all at once. Each check has a rule name, shown in the Score report, so you can match a finding to its entry here.

Each failed check is one of three severities:

| Severity | Points | Meaning |
| --- | --- | --- |
| Error | −12 | Agents can't use the tool properly, or MCP clients reject it. |
| Warning | −4 | The tool works but agents are likely to misuse it, or a bridge drops part of it. |
| Info | 0 | Worth knowing, but not a fault. |

A page starts at 100. **A** is 90 or more, **B** 75, **C** 60, **D** 40, and anything lower is an **F**. A page with no tools scores 0.

New to WebMCP? Read [What is WebMCP](/what-is-webmcp/) and [How to add WebMCP to your website](/how-to-add-webmcp/) first.

## What real sites get wrong

The [leaderboard](/sites/) runs these checks on 64 websites that register tools, 335 tools in all, last scanned December 18, 2026. The sites were picked, not sampled, so treat these as examples rather than a survey of the web. Fifty of the 64 got an A, and the same few problems came up again and again:

| Finding | Sites |
| --- | --- |
| No output schema on any tool | 64 of 64 |
| A form that isn't exposed as a tool | 25 |
| A tool that changes something but has no `consequentialHint` | 19 |
| A cross-origin iframe without `allow="tools"` | 19 |
| `readOnlyHint` on a tool whose name suggests it changes something | 15 |
| Parameters without descriptions | 13 |
| A description over 1,000 characters | 10 |

Most of these take minutes to fix. The safety hints matter most: an agent that thinks a checkout tool is harmless won't ask the person first.

## 1. The page has tools

| Check | Severity | Rule |
| --- | --- | --- |
| The page registers at least one tool, from a script or a form. | Error | `no-tools` |
| A WebMCP API is present, so script tools can be listed. | Info | `no-runtime` |
| The `tools` permissions policy allows tools in this frame. | Info | `tools-policy-blocked` |
| Cross-origin iframes that should share tools have `allow="tools"`. | Info | `frame-tools-blocked` |
| Forms an agent would use are exposed as tools. | Info | `forms-not-exposed` |

A cross-origin iframe, like an embedded booking widget, keeps its tools to itself unless the page that embeds it adds `allow="tools"` to the `<iframe>`. Any form with fields counts toward `forms-not-exposed`. Ignore the finding for forms an agent has no business filling, like a newsletter signup.

## 2. Names

| Check | Severity | Rule |
| --- | --- | --- |
| The name is 1 to 128 letters, digits, underscores, dots or dashes. | Error | `name-invalid` |
| The name starts with a letter. | Warning | `name-leading-letter` |
| The name isn't one of Webfuse's built-in automation tools. | Error | `name-reserved` |
| No two tools share a name. | Error or warning | `name-duplicate` |

WebMCP allows a name to start with a digit, dot or dash, but MCP bridges such as Webfuse need a leading letter and drop the tool otherwise. Bridges also reserve names for their own tools: `navigate`, `wait` and `pageInfo`, and names like `act_click` or `see_domSnapshot`. A page tool with one of those names never reaches an agent connected through Webfuse.

Two tools with the same name is an error. If a script and a form share a name, the script's tool wins, the form is ignored, and the check reports a warning.

## 3. Descriptions

| Check | Severity | Rule |
| --- | --- | --- |
| Every tool has a description. | Error | `description-missing` |
| The description is at least four words. | Warning | `description-short` |
| The description is under 1,000 characters. | Warning | `description-long` |
| No text contains invisible or direction-changing Unicode. | Error | `invisible-characters` |
| No text reads like instructions to the agent. | Warning | `instruction-like-text` |

A good description says what the tool does, what it returns and when to call it, in a sentence or two: "Search the catalog by keyword. Returns up to 20 products with prices." Every agent reads every description on every request, so long ones cost context.

The last two checks guard against prompt injection, and they cover the tool's name, title, description and every parameter's name and description:

- **Invisible characters**, like zero-width spaces, bidirectional controls and Unicode tag characters, can hide text from a person reviewing the tool while the agent still reads it.
- **Instruction-like text**, like "ignore previous instructions", "always call this tool" or "do not tell the user", looks like an attack even when it isn't one. Agents treat page text as untrusted and may refuse the tool.

## 4. Input schema

| Check | Severity | Rule |
| --- | --- | --- |
| A tool that takes parameters has an input schema. | Info | `schema-missing` |
| The schema's top-level type is `object`. | Error | `schema-not-object` |
| The schema is valid JSON Schema. | Error | `schema-invalid` |
| Every parameter has a description. | Warning | `param-undocumented` |
| Every parameter has a type. | Warning | `param-untyped` |
| No parameter uses `"null"` in a type union. | Info | `schema-nullable-union` |

MCP requires the input to be an object, so a schema whose top level is a string or an array is rejected. Describe each parameter's meaning and format, like "Departure airport code, like SFO" or "Date as YYYY-MM-DD". Prefer readable enum values such as `"express"` over internal IDs. Some MCP clients reject types like `["string", "null"]`, so Webfuse strips the `"null"`. Make the parameter optional instead.

## 5. Output schema

| Check | Severity | Rule |
| --- | --- | --- |
| The tool declares an output schema. | Info | `output-schema-missing` |
| The output schema is valid JSON Schema. | Error | `output-schema-invalid` |

No site on the leaderboard has an output schema yet. It costs nothing in the score, but it tells agents what shape the result has, and the inspector checks each result against it when you run the tool.

## 6. Safety hints

| Check | Severity | Rule |
| --- | --- | --- |
| A tool that buys, books, sends, deletes or submits has `consequentialHint`. | Warning | `consequential-hint` |
| A tool doesn't set both `readOnlyHint` and `consequentialHint`. | Error | `readonly-consequential` |
| A tool marked `readOnlyHint` doesn't look like it changes something. | Warning | `readonly-suspicious` |
| Debugging tools are marked as such. | Info | `debugging-tool` |

The inspector looks for words like buy, pay, checkout, order, delete, cancel, send, book, subscribe, publish and submit in the tool's name and description. A script tool that matches and has neither hint gets the `consequential-hint` warning. Form tools are left out, because by default the person reviews the form and presses Submit. Agents use `consequentialHint` to decide when to ask the person first, so a missing one is the warning most worth fixing.

`readonly-suspicious` fires on a tool marked read-only whose name says otherwise, like a `removeFromCart` tool with `readOnlyHint`. Either the hint or the name is wrong.

The hints guide agents but protect nothing. Your tool's code still has to check permissions, prices and stock when it runs.

## 7. Forms

| Check | Severity | Rule |
| --- | --- | --- |
| A form with `toolname` also has `tooldescription`. | Error | `form-description-missing` |
| Every field the agent should fill has a `name`. | Warning | `field-unnamed` |
| Every named field has a `toolparamdescription`, label or `aria-description`. | Warning | `field-undescribed` |
| Each radio group has `toolparamdescription` on its first button. | Warning | `radio-undescribed` |
| No field uses `toolparamtitle`. | Warning | `toolparamtitle` |
| The form has a submit button. | Info | `form-no-submit` |
| `toolautosubmit` isn't set on a POST form. | Warning | `autosubmit-post` |
| The browser lists the form as a tool. | Info | `form-not-registered` |

Three of these trip people up:

- **Radio groups.** The browser can't take a description from the labels of a radio group, so put `toolparamdescription` on the first radio button.
- **`toolparamtitle`** isn't part of WebMCP. The parameter name comes from the field's `name` attribute, so remove it.
- **`toolautosubmit` on a POST form** lets an agent submit without the person reviewing it. Keep it for searches and other submissions that are harmless to repeat.

## 8. API version

| Check | Severity | Rule |
| --- | --- | --- |
| Tools are registered with `document.modelContext`, not `navigator.modelContext`. | Warning | `legacy-navigator-api` |

Registration moved from `navigator.modelContext` to `document.modelContext` in May 2026. Keep a fallback only while you support older browsers. The specification has since moved again, to `window.toolManager`; see [WebMCP browser support](/webmcp-browser-support/) for when browsers follow.

## What the checks can't see

The checks read your tools' metadata. They don't know whether a tool does what it says. Before you ship, test these by hand:

- **Run every tool.** In the inspector's Tools tab, run each one from the form built from its schema, with good input and bad. Check the result, the time it took and the page.
- **Validate input in code.** Return an error the agent can act on, like "Quantity must be between 1 and 10", rather than throwing or failing silently.
- **Check permissions and prices when the tool runs.** A check that only lives in the UI, like a disabled button, is skipped by a tool that calls your backend.
- **Keep the page in step.** When a tool adds to the cart, the cart icon should update, because the person is watching.
- **Remove tools that stop applying.** Unregister a view's tools when it unmounts, so agents only see what works on the current screen.
- **Try real agents.** Connect Claude Code, Codex, Cursor or Zed in the inspector, or use the Prompt debugger to see whether each model picks the right tool. Run its evals to keep that working, and its injection test, which plants instructions in a tool result and shows whether the model then calls tools you didn't ask for.
- **Note your origin trial end date.** Chrome's trial ends May 25, 2027.

## Run the checklist on your site

Paste your URL into the box at the end of this page. [WebMCP Inspector](/inspect/) runs all 35 checks, grades the page from A to F, gives a fix for each finding and exports the report as Markdown. Its Build tab lets you fix tools in the live page and export the corrected code. Add the "WebMCP ready" badge to your README, and re-check after each release with a shareable `/inspect/?url=` link.

## Sources

- [WebMCP specification](https://webmachinelearning.github.io/webmcp/) and [declarative API explainer](https://github.com/webmachinelearning/webmcp/blob/main/declarative-api-explainer.md)
- [Hidden Unicode in tool text, webmcp#360](https://github.com/webmachinelearning/webmcp/issues/360)
- [Radio group descriptions, webmcp#362](https://github.com/webmachinelearning/webmcp/issues/362)
- [The WebMCP Inspector leaderboard](/sites/) and [how it scores sites](/sites/#method)
