Yes—MCP Apps UI is explicitly bidirectional.

In MCP Apps, the “UI” is an HTML/JS app rendered by the host (typically inside a sandboxed iframe). The host and the iframe talk over a dedicated JSON-RPC “ui/*” dialect, transported via `postMessage`. That gives you (a) host → UI notifications (tool inputs, streaming partial inputs, tool results, host context changes) and (b) UI → host requests (call tools, send chat messages, update model context, request display mode, open links, etc.). ([Model Context Protocol][1])

What this means for your requirement (“from within JavaScript I can communicate back to the AI through events and callbacks”):

1. Host → your UI (callbacks you register)

* The `App` SDK exposes convenience notification setters like:

  * `app.ontoolinput` / `app.ontoolinputpartial` (host streams tool args)
  * `app.ontoolresult` (host pushes tool results)
  * `app.onhostcontextchanged` (theme/locale/display mode changes)
    These are the “callbacks” side. ([modelcontextprotocol.github.io][2])

2. Your UI → host → AI/server (event handlers in your JS)
   Inside the iframe, you wire DOM events (click/change/submit) to calls like:

* `app.callServerTool(...)` to invoke an MCP tool on the server (round-trip through the host) ([Model Context Protocol][1])
* `app.sendMessage(...)` to inject a “user” message into the conversation thread (i.e., push something back into the chat so the model can react in-band) ([modelcontextprotocol.github.io][2])
* `app.updateModelContext(...)` to push structured or textual state from the UI into the host’s model context (so the model can use UI state without the user re-describing it) ([modelcontextprotocol.github.io][2])

A minimal vanilla pattern looks like this (conceptually identical to what the docs show):

```js
import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "My App", version: "1.0.0" });

// Host → UI: receive initial / updated tool results
app.ontoolresult = (result) => {
  console.log("Tool result from host:", result);
};

// Establish the bidirectional channel (postMessage under the hood)
await app.connect();

// UI event → host → server tool call
document.querySelector("#run").addEventListener("click", async () => {
  const res = await app.callServerTool({ name: "my-tool", arguments: { x: 1 } });
  console.log("Tool call result:", res);

  // Option A: push an explicit chat message back into the thread
  await app.sendMessage({
    role: "user",
    content: [{ type: "text", text: "Use the UI output and propose next step." }],
  });

  // Option B: update model context with UI state (often better than chat spam)
  await app.updateModelContext({
    structuredContent: { lastRun: Date.now(), toolResult: res },
  });
});
```

Security/constraints that matter architecturally:

* The UI runs sandboxed; it can’t reach the parent DOM/cookies. All privileged actions go through the host via the MCP Apps channel. ([Model Context Protocol][1])
* Bidirectionality is not “direct UI ↔ LLM sockets”; it’s UI ↔ host ↔ (LLM orchestration + MCP server). That’s by design: the host mediates consent, tool access, and what enters the conversation/context. ([Model Context Protocol][1])

If your intent is “a JavaScript UI component that can trigger reasoning in the model and get responses back without the user typing”, the two primitives you’ll actually use are `sendMessage` (creates a normal conversational turn) and `updateModelContext` (adds state the model can reference on the next turn). ([modelcontextprotocol.github.io][2])

[1]: https://modelcontextprotocol.io/docs/extensions/apps "MCP Apps - Model Context Protocol"
[2]: https://modelcontextprotocol.github.io/ext-apps/api/classes/app.App.html "App | @modelcontextprotocol/ext-apps - v1.0.1"
