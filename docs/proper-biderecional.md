Proper Bidirectional Tic-Tac-Toe Flow
Step 1 — User move (UI → Host)

User clicks cell 3.

UI does two things:

Updates model context:

updateModelContext({ board })

Sends a message:

sendMessage("User played at index 3. Board state: [...]")

This is not decorative.
It injects structured state into the model’s working memory.

Now the host runs the model turn.

Step 2 — Model reasoning (Host → Model)

The model sees:

Board state

Game rules

System instruction:
“When it is your turn, call game_ai_move with the selected index.”

The model reasons:

Is game finished?

What are winning moves?

What are blocking moves?

Then it calls:

game_ai_move(index: 4)

This is model → tool.

Step 3 — Tool execution (Host → Server)

The MCP server:

Validates the move

Updates board

Returns new board state + status

Tool result goes back to host.

Step 4 — Host → UI

The host pushes ontoolresult to the UI.

UI updates the board visually.

Step 5 — Loop continues

User clicks again.
Repeat.

Why This Is a Good MCP Example

Because it demonstrates:

Structured state injection from UI.

Model-driven decision making.

Tool invocation chosen by model.

Tool results rendered by UI.

Shared turn authority.

It is a minimal state machine.