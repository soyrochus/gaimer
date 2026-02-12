# Spec: Gaimer (MCP Apps) – Agentic Tic-Tac-Toe via Sampling

## 1) Goal and user experience

1. User opens the app UI and sees a 3×3 board, status line, and “New game” button.
2. User always plays first as `X`.
3. User clicks an empty cell.
4. The UI immediately calls the MCP server tool `gaimer.userMove` with the move.
5. Server validates the move, updates the board, checks terminal conditions.
6. If game not over, server requests an AI move using MCP Sampling, validates it, applies it as `O`, checks terminal conditions again.
7. Server returns the full updated state to the UI.
8. UI renders the board and status. Repeat until win/draw.

Critical constraints:

* The UI must never “wait for the host to continue a chat turn”.
* AI move selection must be done by the model (via sampling), not by minimax.
* All state transitions happen inside tool calls (a deterministic roundtrip).

## 2) Components and responsibilities

A) MCP Host (client)

* Renders the MCP App UI (iframe) and provides the Apps JS bridge.
* Executes server tools on behalf of UI calls.
* Provides Sampling capability: server can call `sampling/createMessage` to get an LLM completion. Client may gate this with user consent depending on host policy.

B) MCP Server (“Gaimer server”)

* Implements tools and maintains game state.
* Validates moves, enforces rules, manages game lifecycle.
* Orchestrates AI move by calling Sampling and applying the returned move.

C) MCP App UI (TypeScript)

* Renders board.
* Sends events to server via `callServerTool`.
* Does not do game logic beyond UI affordances (disable clicks, show status).

## 3) Protocol expectations / hard requirements

3.1 MCP Apps bidirectional channel
UI uses the official Apps SDK `App` to connect and call server tools.

3.2 Sampling support (required)
The MCP server must use MCP Sampling to request a completion for the AI move. If the host does not support sampling or blocks it, the server must return a clear error status (see error model), and the UI must display it.

Important: You are not building “chat”. You are building a tool-driven interaction loop. The model is invoked inside the tool via sampling.

## 4) Data model

### 4.1 Core types

Board representation: 9-element array, row-major.

* Indices:

  * 0 1 2
  * 3 4 5
  * 6 7 8

Cell values:

* `"X"` for human
* `"O"` for AI
* `null` for empty

GameState:

* `gameId: string` (UUID or equivalent)
* `board: Array<"X" | "O" | null>` length 9
* `next: "X" | "O"` (whose turn)
* `status: "IN_PROGRESS" | "X_WON" | "O_WON" | "DRAW"`
* `winningLine: number[] | null` (e.g., [0,1,2])
* `moveCount: number` (0–9)
* `lastMove: { player: "X"|"O", index: number } | null`
* `message: string` human-readable short status (“Your turn”, “AI played 4”, “X won”)
* `errors: Array<{ code: string, message: string, details?: any }>` (usually empty)

### 4.2 Win lines

Winning lines are the 8 classic:

* rows: [0,1,2], [3,4,5], [6,7,8]
* cols: [0,3,6], [1,4,7], [2,5,8]
* diags: [0,4,8], [2,4,6]

## 5) Tools (MCP server)

You will implement exactly two tools. Keep it minimal and deterministic.

### 5.1 `gaimer.newGame`

Purpose: Create a new game; reset state.

Input schema:

* `seed?: number` optional (ignored by default; reserved)
* `aiModelHint?: string` optional (for logging; server may ignore)

Output:

* `state: GameState`

Rules:

* Always sets board to all null, `next="X"`, `status="IN_PROGRESS"`, `message="Your turn (X)."`

### 5.2 `gaimer.userMove`

Purpose: Apply user move as X, then (if needed) apply AI move as O via sampling.

Input schema:

* `gameId: string`
* `index: number` (0–8)

Output:

* `state: GameState`
* `ai: { usedSampling: boolean, sampledMove?: number, rawModelOutput?: string }` (for debugging / transparency)

Rules:

1. Load game state by `gameId`; if not found: error `GAME_NOT_FOUND`.
2. If `status != IN_PROGRESS`: error `GAME_ALREADY_OVER`.
3. If `next != "X"`: error `NOT_YOUR_TURN`.
4. If index out of range or cell not empty: error `INVALID_MOVE`.
5. Apply X move; update `lastMove`, `moveCount`, `next="O"`.
6. Check terminal after X:

   * if X won: set status `X_WON`, set `winningLine`, `message="You win (X)."`, return.
   * if draw: set status `DRAW`, `message="Draw."`, return.
7. If still in progress, request AI move:

   * Call sampling with the strict prompt contract below.
   * Parse model output to obtain a single integer 0–8.
   * Validate: must be an empty cell; else retry up to N times (recommended N=2) with an “invalid move” correction prompt.
   * If still invalid or sampling unsupported: error `AI_MOVE_FAILED` / `SAMPLING_UNAVAILABLE`.
8. Apply O move; update fields; set `next="X"`.
9. Check terminal after O:

   * if O won: set `O_WON`, etc.
   * if draw: set `DRAW`, etc.
10. Return state with message like `"AI played 4. Your turn (X)."`

## 6) Sampling contract (server → client model)

This is the part codegen agents typically under-specify. Don’t.

### 6.1 Sampling request shape

The server will call `sampling/createMessage` (MCP client capability). The exact RPC wrapper depends on your MCP SDK, but semantically you must send:

* System instruction: short, strict.
* User content: structured JSON describing board and player.

### 6.2 Prompt contract

System message (must be used verbatim or nearly verbatim):

You are playing Tic-Tac-Toe as player "O". Return ONLY a JSON object with one key "move" whose value is an integer 0-8. Do not include any other keys or any explanation. The move must be legal: choose an index where the cell is null.

User message content example (as text, but JSON serialized):

{
"board": [ "X", null, null, null, "O", null, null, null, "X" ],
"youAre": "O",
"opponentIs": "X",
"legalMoves": [1,2,3,5,6,7],
"winLines": [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],
"policy": "Try to win this turn. Otherwise block X from winning next turn. Otherwise take center if available, else take a corner, else take any side."
}

### 6.3 Model output parsing rules

Accepted output:

* A JSON object with integer `move` key, e.g. `{"move":4}`

If the model returns anything else:

* Attempt to extract the first JSON object substring and parse.
* If still fails: retry once with a correction system message:
  “Your previous response was invalid. Return ONLY JSON: {"move": <int>}”

Validation:

* move integer 0–8
* board[move] == null

Retry strategy:

* Maximum 2 attempts total (initial + 1 correction) is enough for demo stability.

If validation fails after retries:

* Return tool error `AI_MOVE_FAILED` with `rawModelOutput` set.

## 7) Error model (server → UI)

Errors always return a normal tool response with `state` included (best effort) plus `errors[]` populated. Avoid throwing transport-level errors for expected invalid actions.

Error codes:

* `GAME_NOT_FOUND`
* `GAME_ALREADY_OVER`
* `NOT_YOUR_TURN`
* `INVALID_MOVE`
* `SAMPLING_UNAVAILABLE`
* `AI_MOVE_FAILED`
* `INTERNAL_ERROR`

UI requirement: show `state.errors[0].message` prominently.

## 8) UI behavior (TypeScript MCP App)

### 8.1 UI state machine

Local UI states:

* `idle` (no game yet)
* `ready` (game loaded, user can click)
* `busy` (tool call in flight)
* `over` (status not IN_PROGRESS)
* `error` (last response has errors)

Rules:

* Disable board interaction when `busy` or `over`.
* Always render from server-returned `GameState`. Do not attempt to predict AI move.

### 8.2 Event handlers

On “New game”:

* `busy=true`
* call `gaimer.newGame`
* set local `state = returned.state`
* `busy=false`

On cell click(index):

* If cell non-empty or not user turn or busy, ignore.
* `busy=true`
* call `gaimer.userMove({ gameId, index })`
* set local `state = returned.state`
* `busy=false`

### 8.3 Bidirectional callbacks (host → UI)

You do not need `ontoolresult` if you are awaiting the tool call promise directly, but you may still wire:

* `app.onhostcontextchanged` for theme switching.
* Optionally log tool events.

The important part: the UI should not depend on host pushing a “model turn” message. The tool return is your synchronization point.

## 9) Minimal file/layout expectations

Server:

* Language:  Node.js.
* Must persist game state in memory (Map by gameId) for demo.
* Single process, no DB required.
* Clear separation:

  * rules/validation
  * sampling adapter
  * tools

UI:

* TypeScript
* A single page with:

  * 3×3 grid
  * status line
  * new game button
  * optional debug panel (show last AI sampled move, raw output behind a toggle)

## 10) Non-goals (avoid scope creep)

* Multiplayer
* Difficulty settings (except optional policy string)
* Chat-driven UX
* Authentication
* Persistence across restarts

## 11) Acceptance tests (behavioral)

1. New game:

* status line: “Your turn (X).”
* board empty
* next == X

2. User clicks center:

* server accepts
* AI responds with a legal move
* next == X after response
* moveCount increments by 2 (unless terminal after X)

3. Invalid click on occupied cell:

* state unchanged
* error INVALID_MOVE displayed

4. Terminal:

* if win or draw, status set correctly, clicks disabled, message reflects outcome

5. Sampling blocked/unavailable:

* user move applied
* server returns error SAMPLING_UNAVAILABLE
* UI shows error and indicates game cannot continue (or leaves next=O with message “AI unavailable”)

---

## Implementation note for the codegen agent (do not ignore)

If you implement “model decides AI move” by having the UI call `sendMessage("your turn")`, you will recreate the failure mode you already saw. That relies on host-specific scheduling. The spec above deliberately avoids that by invoking sampling inside the tool.

