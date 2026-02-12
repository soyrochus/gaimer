# Gaimer - MCP Interactive Game Server

Gaimer is a comprehensive demonstration of two powerful Model Context Protocol capabilities: **MCP Apps** and **Sampling**. It features a tic-tac-toe game where users interact through a rich UI while an AI opponent makes strategic moves by actually reasoning through the game state.

## 🎯 Two-Fold Purpose

Gaimer showcases two cutting-edge MCP features working together:

### 1. **MCP Apps** - Interactive UI Standard
Demonstrates how MCP servers can provide fully interactive, non-chat applications with visual interfaces that run directly inside MCP-enabled hosts like VS Code with Copilot. This is **not a chatbot**—it's a stateful, interactive game with a click-based UI.

**What it shows:**
- Rich, bidirectional UI-to-server communication
- Bundled HTML resources served by MCP servers
- Host theme integration and CSS variable inheritance
- Real-time state synchronization via structured tool results

### 2. **Sampling** - AI Model Integration
Demonstrates how MCP servers can invoke language models directly to generate intelligent, contextual responses. Instead of using a deterministic algorithm, the AI opponent uses MCP's sampling capability to reason about the game board and choose moves strategically.

**What it shows:**
- Direct model invocation via `createMessage()` API
- Structured prompts with game state and strategy instructions
- Model preference hints (GPT-4o, Claude, etc.)
- Response parsing and retry logic for robust AI interactions
- True AI reasoning vs. pre-programmed behavior

![Tic-tac-toe](./images/board.png)

## ✨ Features

- 🎮 **Interactive UI**: Click-based game interface with real-time updates
- 🧠 **AI via Sampling**: Real language model reasoning for strategic gameplay (not hardcoded)
- 🔧 **MCP Apps SDK**: Full integration with `@modelcontextprotocol/ext-apps`
- 🎨 **Theme Integration**: Respects host theme settings and CSS variables
- 🤖 **Smart AI Opponent**: AI that can win, block, and play tactically using actual reasoning
- ⚡ **Real-time State Sync**: Immediate game state updates via tool results
- 🎯 **Extensible Design**: Ready to add more games in the future

## 🖼️ About MCP Apps

**MCP Apps** is a new standard incorporated into the Model Context Protocol that enables servers to provide rich, interactive user interfaces directly within MCP-enabled hosts like VS Code with Copilot. Unlike traditional MCP servers that only expose text-based tools, MCP Apps allows for fully interactive, stateful applications with visual UIs.

### Key Capabilities

- **Bidirectional Communication**: Apps can call server tools and receive structured responses
- **UI Resources**: Servers serve HTML/CSS/JavaScript UIs that run in the host environment
- **Theme Integration**: Apps automatically inherit the host's color scheme and styling
- **Tool-Resource Pattern**: Tools declare their UI via metadata, linking to UI resources
- **Event-Driven**: Apps respond to tool results, host context changes, and user interactions

Gaimer uses MCP Apps to display its tic-tac-toe UI, demonstrating how MCP can power non-chat, fully interactive applications. The UI is served as a bundled HTML resource that communicates with the MCP server using the `@modelcontextprotocol/ext-apps` SDK.

## 🤖 About Sampling

**Sampling** is an MCP capability that allows servers to invoke language models directly to generate contextual, intelligent responses. This enables servers to incorporate real AI reasoning rather than relying solely on deterministic algorithms.

### How Sampling Works in Gaimer

When it's the AI's turn in tic-tac-toe, the MCP server doesn't use a hardcoded strategy. Instead, it:

1. **Constructs a prompt** with the current board state, legal moves, and strategic guidelines
2. **Invokes a language model** using `server.createMessage()` with model preferences (GPT-4o, Claude, etc.)
3. **Receives AI reasoning** in the form of a JSON response: `{"move": <0-8>}`
4. **Parses and validates** the model's chosen move
5. **Applies the move** to the game state

### Example Sampling Interaction

**Input to Model:**
```json
{
  "board": [null, "X", null, null, "X", null, null, null, "O"],
  "youAre": "O",
  "legalMoves": [0, 2, 3, 5, 6, 7],
  "policy": "Try to win this turn. Otherwise block X from winning next turn..."
}
```

**System Prompt:**
```
You are playing Tic-Tac-Toe as player "O". Return ONLY a JSON object 
with one key "move" whose value is an integer 0-8.
```

**Model Response:**
```json
{"move": 8}
```

The AI analyzes the board, recognizes X is threatening positions 1 and 4, and chooses strategically—demonstrating real reasoning, not pre-programmed logic.

### Why This Matters

Sampling enables MCP servers to:
- Leverage AI capabilities without requiring the host to orchestrate every interaction
- Create truly intelligent tools that adapt to context
- Keep complex AI logic server-side while maintaining simple client interfaces
- Build applications where AI is a collaborative component, not just a chat interface

## 🏗️ Architecture

Gaimer is built as a proper MCP App using TypeScript and the official MCP Apps SDK. The architecture demonstrates both **MCP Apps** (bidirectional UI) and **Sampling** (AI model invocation) working together seamlessly.

### Components

1. **MCP Server** (`server.ts`) 
   - Built with `@modelcontextprotocol/sdk`
   - Exposes two tools: `newGame`, `userMove`
   - Serves bundled HTML UI as a resource
   - Maintains authoritative game state
   - **Uses Sampling**: Invokes language models via `createMessage()` to generate AI moves

2. **Game Engine** (`src/engine.ts`)
  - Pure TypeScript implementation of the board state machine
  - Validates moves and detects win/draw conditions
  - Does **not** choose moves; AI decisions come from language models via sampling

3. **Interactive UI** (`src/mcp-app.html`)
   - Single-file bundle created with Vite
   - Uses MCP Apps SDK (`App` class)
   - Calls server tools and receives structured responses
   - Applies host theming automatically
   - No AI logic—purely presentational

4. **Sampling Integration** (in `server.ts`)
   - Constructs strategic prompts with board state
   - Calls `server.createMessage()` with model preferences
   - Parses JSON responses from language models
   - Includes retry logic for robustness
   - Demonstrates real AI reasoning vs. algorithms

5. **Build System**
   - Vite with `vite-plugin-singlefile` for bundling
   - All CSS and JavaScript inlined into single HTML
   - TypeScript compilation with `tsx`

## 🚀 Installation

### Prerequisites
- Node.js 18+ 
- npm or yarn

### Setup

1. **Install dependencies:**
```bash
npm install
```

2. **Build the UI bundle:**
```bash
npm run build
```

3. **Configure VS Code MCP:**

Add to `.vscode/mcp.json`:
```json
{
  "servers": {
    "tic-tac-toe": {
      "type": "stdio",
      "command": "npx",
      "args": ["tsx", "server.ts"],
      "cwd": "/path/to/gaimer",
    }
  }
}
```

4. **Restart/reload the MCP server** in VS Code

## 🎮 How to Play

1. Invoke the `newGame` tool or let the UI auto-start
2. Click any empty cell on the board to place your **X**
3. The server automatically invokes an AI model via sampling to choose **O**'s move
4. First to get 3 in a row (horizontal, vertical, or diagonal) wins!
5. Click **New Game** to play again

## 🔄 Game Flow: MCP Apps + Sampling

Here's how the two MCP capabilities work together during gameplay:

### User Move → AI Response (Single Tool Call)

1. **User clicks a cell** in the UI
2. **UI calls `userMove` tool** via `app.callServerTool()`
3. **Server applies user's X** to the board
4. **Server checks game status** (win/draw/continue)
5. **If game continues, server invokes sampling:**
   - Constructs prompt with current board state
   - Calls `server.createMessage()` with model preferences
   - AI model analyzes board and returns `{"move": N}`
   - Server validates and applies AI's O to the board
6. **Server returns complete state** with both moves applied
7. **UI receives result** via `ontoolresult` callback
8. **UI redraws board** showing both X and O moves

### Why This Design?

This architecture demonstrates both MCP capabilities elegantly:

- **MCP Apps**: The UI is completely decoupled from game logic—it just sends moves and displays results
- **Sampling**: The AI decision happens server-side via model invocation, not in the UI or through chat
- **Simplicity**: User takes one action, sees complete result—no multi-step orchestration needed
- **Performance**: Both moves happen in a single round-trip


## 🔌 MCP Apps Implementation

### Tool-Resource Pattern

Gaimer follows the MCP Apps two-part pattern:

**1. Tools with UI metadata:**
```typescript
registerAppTool(
  server,
  "newGame",
  {
    title: "New Game",
    description: "Create a new Tic-Tac-Toe game; reset state.",
    inputSchema: {
      seed: z.number().optional(),
      aiModelHint: z.string().optional()
    },
    _meta: { ui: { resourceUri: "ui://gaimer/app" } }  // Links to UI
  },
  async () => {
    const state = newGame();
    return {
      content: [{ type: "text", text: `Game started...\n\n${formatBoard(state.board)}` }],
      structuredContent: { state }  // State returned here
    };
  }
);
```

**2. Resource serving bundled HTML:**
```typescript
registerAppResource(
  server,
  "ui://gaimer/app",
  "ui://gaimer/app",
  { mimeType: RESOURCE_MIME_TYPE },
  async () => {
    const html = await fs.readFile("dist/src/mcp-app.html", "utf-8");
    return {
      contents: [{ uri: "ui://gaimer/app", mimeType: RESOURCE_MIME_TYPE, text: html }]
    };
  }
);
```

### Client-Side App Lifecycle

The UI uses the MCP Apps SDK to establish bidirectional communication:

```typescript
import { App } from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'gaimer', version: '0.1.0' });

// Register handlers BEFORE connecting
app.ontoolresult = (result) => {
  updateGameState(result.structuredContent);
};

app.onhostcontextchanged = (ctx) => {
  applyDocumentTheme(ctx.theme);
  applyHostStyleVariables(ctx.styles?.variables);
};

// Connect to host
await app.connect();

// Call server tools
const result = await app.callServerTool({ 
  name: 'userMove', 
  arguments: { gameId: '<game-id>', index: 4 } 
});
```

### State Flow

```
┌─────────────┐    callServerTool()    ┌──────────────┐
│   UI (App)  │ ───────────────────────>│  MCP Server  │
│             │                         │              │
│  Click cell │                         │ Validate move│
└─────────────┘                         │ Update state │
       ↑                                │ Check win    │
       │                                │ [Sampling]   │
       │                                │ Call AI model│
       │                                │ Apply AI move│
       │                                └──────────────┘
       │         ontoolresult()                 │
       └────────────────────────────────────────┘
         structuredContent: GameState (with both moves)
```

## 📦 Project Structure

```
gaimer/
├── server.ts                 # MCP server (TypeScript)
├── src/
│   ├── engine.ts            # Game logic and AI
│   └── mcp-app.html         # UI source (before bundling)
├── dist/
│   └── src/
│       └── mcp-app.html     # Bundled single-file UI
├── package.json             # Dependencies
├── tsconfig.json            # TypeScript config
├── vite.config.ts           # Vite bundler config
└── .vscode/
    └── mcp.json             # MCP server configuration
```

## 🧠 Game State Model

```typescript
interface GameState {
  gameId: "tictactoe";
  board: CellValue[];        // [" ", "X", "O", ...]
  turn: "human" | "ai";
  status: "playing" | "human_won" | "ai_won" | "draw";
  winningLine: number[] | null;  // [0, 1, 2] for winning cells
}
```

**Board indexing:**
```
 0 | 1 | 2
-----------
 3 | 4 | 5
-----------
 6 | 7 | 8
```

## 🛠️ Available Tools

### `newGame`
Initializes or resets a game session.

**Input:** 
- `seed` (optional): Reserved for future use
- `aiModelHint` (optional): Model hint for logging purposes

**Output:** Initial game state  
**UI Link:** `ui://gaimer/app`

### `userMove`
Applies user's move, then automatically invokes AI via sampling.

**Input:** 
- `gameId`: The game ID (string)
- `index`: Cell index 0-8 (integer)

**Output:** Updated game state with both moves applied

**Behavior:** 
1. Validates user's turn and cell availability
2. Places X on board
3. Checks for win/draw/continue
4. **If game continues:**
   - Constructs prompt with board state and strategy
   - Invokes language model via `server.createMessage()` (Sampling)
   - Parses AI's chosen move from JSON response
   - Validates and applies AI's O to board
   - Checks for win/draw again
5. Returns complete game state in `structuredContent`

**Demonstrates:** Both **MCP Apps** (bidirectional communication) and **Sampling** (AI model invocation)

## 🎨 Theme Integration

Gaimer respects the host's theme settings using MCP Apps SDK helpers:

```typescript
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  if (ctx.safeAreaInsets) {
    document.body.style.padding = `${ctx.safeAreaInsets.top}px ...`;
  }
};
```

The UI uses CSS variables provided by the host:
- `--color-background-primary`, `--color-background-secondary`
- `--color-text-primary`, `--color-text-secondary`
- `--font-sans`, `--font-mono`
- `--border-radius-md`, `--border-radius-lg`
- And many more...

## 🔧 Development

### Build Commands

```bash
# Build UI bundle
npm run build

# Run server (after building)
npm run serve

# Development mode (watch + auto-restart)
npm run dev
```

### Testing Locally

Use the MCP Apps basic-host for local testing:

```bash
# Terminal 1: Build and start your server
npm run build && npm run serve

# Terminal 2: Clone and run basic-host
cd /tmp
git clone https://github.com/modelcontextprotocol/ext-apps.git
cd ext-apps/examples/basic-host
npm install
SERVERS='["http://localhost:3001/mcp"]' npm run start
# Open http://localhost:8080
```

### Key Implementation Details

1. **No Python FastMCP** - MCP Apps require the TypeScript SDK for bidirectional communication
2. **Bundled UI** - Vite with `vite-plugin-singlefile` creates a single HTML file with all assets inlined
3. **Structured Content** - Game state is returned in `structuredContent` field of tool results
4. **Handler Registration** - All App handlers must be registered BEFORE calling `app.connect()`
5. **Tool Call Format** - Tools are called with `{ name: string, arguments: object }` structure

## 🚦 Troubleshooting

**UI shows "Loading..." forever:**
- Check MCP server logs for errors
- Ensure `npm run build` completed successfully
- Verify `dist/src/mcp-app.html` exists
- Reload the MCP server in VS Code

**"Failed to parse message" warnings:**
- Make sure you're using `npx tsx server.ts` not `npm run serve`
- npm script banners interfere with JSON-RPC on stdio

**Board not responding to clicks:**
- Open browser DevTools (if available in host)
- Check console for JavaScript errors
- Verify `ontoolresult` handler is updating state

## 🔮 Future Enhancements

- [ ] Additional games (Chess, Connect Four, etc.)
- [ ] Difficulty levels and configurable AI strategy
- [ ] Multiplayer support via shared state
- [ ] Move history and undo
- [ ] Persistent sessions across restarts
- [ ] Animations and sound effects
- [ ] Game statistics tracking
- [ ] Different AI models to compete against

## 📚 References

- [MCP Apps Specification](https://github.com/modelcontextprotocol/ext-apps)
- [MCP SDK Documentation](https://github.com/modelcontextprotocol/typescript-sdk)
- [MCP Apps Examples](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples)

---

**Gaimer demonstrates two powerful MCP capabilities:**
1. **MCP Apps** - Rich, stateful, interactive applications with visual UIs that run directly inside MCP-enabled hosts (not just chat interfaces)
2. **Sampling** - Direct language model invocation from MCP servers, enabling true AI reasoning and intelligent behavior without hardcoded algorithms


## Principles of Participation

Everyone is invited and welcome to contribute: open issues, propose pull requests, share ideas, or help improve documentation.  
Participation is open to all, regardless of background or viewpoint.  

This project follows the [FOSS Pluralism Manifesto](./FOSS_PLURALISM_MANIFESTO.md),  
which affirms respect for people, freedom to critique ideas, and space for diverse perspectives.  


## License and Copyright

Copyright (c) 2026, Iwan van der Kleijn

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.