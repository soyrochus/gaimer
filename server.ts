import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import type { CallToolResult, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  newGame, getGame, applyHumanMove, applyAiMove,
  getLegalMoves, getBoard, WIN_LINES,
  type GameState,
} from "./src/engine.js";

// Works both from source (server.ts) and compiled (dist/server.js)
const DIST_DIR = import.meta.filename.endsWith(".ts")
  ? path.join(import.meta.dirname, "dist", "src")
  : path.join(import.meta.dirname, "dist", "src");

// Initialize server
const server = new McpServer({
  name: "gaimer",
  version: "0.1.0",
});

const resourceUri = "ui://gaimer/app";

// ── Register UI Resource ──────────────────────────────────────────────

registerAppResource(
  server,
  resourceUri,
  resourceUri,
  { mimeType: RESOURCE_MIME_TYPE },
  async (): Promise<ReadResourceResult> => {
    const html = await fs.readFile(path.join(DIST_DIR, "mcp-app.html"), "utf-8");
    return {
      contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
    };
  }
);

// ── Helpers ───────────────────────────────────────────────────────────

function formatBoard(board: (string | null)[]): string {
  const fmt = board.map(c => (c === null ? "·" : c));
  return `
 ${fmt[0]} | ${fmt[1]} | ${fmt[2]}
-----------
 ${fmt[3]} | ${fmt[4]} | ${fmt[5]}
-----------
 ${fmt[6]} | ${fmt[7]} | ${fmt[8]}
  `.trim();
}

function stateResult(state: GameState, ai?: { usedSampling: boolean; sampledMove?: number; rawModelOutput?: string }): CallToolResult {
  return {
    content: [{ type: "text", text: `${state.message}\n\n${formatBoard(state.board)}` }],
    structuredContent: { state, ai },
  };
}

// ── Sampling adapter ─────────────────────────────────────────────────

const SYSTEM_PROMPT =
  'You are an expert Tic-Tac-Toe player playing as "O". Think strategically about the position: look for winning moves, blocks, forks, and positional advantages. Explain your reasoning briefly, then provide your move as JSON: {"move": N, "reasoning": "your explanation"}';

async function requestAiMove(gameId: string): Promise<{ move: number; rawModelOutput: string } | { error: string; rawModelOutput: string }> {
  const board = getBoard(gameId);
  const legal = getLegalMoves(gameId);
  if (!board || legal.length === 0) return { error: "No legal moves available.", rawModelOutput: "" };

  const capabilities = server.server.getClientCapabilities();
  if (!capabilities?.sampling) {
    return { error: "Host does not support sampling.", rawModelOutput: "" };
  }

  // Create visual board representation
  const visualBoard = formatBoard(board);
  
  const userPayload = `You are playing Tic-Tac-Toe as "O" (opponent is "X").

CURRENT BOARD:
${visualBoard}

BOARD POSITIONS:
 0 | 1 | 2
-----------
 3 | 4 | 5
-----------
 6 | 7 | 8

BOARD STATE ARRAY: ${JSON.stringify(board)}
(null = empty, "X" = opponent, "O" = you)

LEGAL MOVES: ${legal.join(", ")}

WINNING LINES: Three in a row on any of these lines wins:
${WIN_LINES.map(line => `[${line.join(", ")}]`).join(", ")}

Analyze the position strategically. Think about:
- Can you win immediately?
- Does X threaten to win? Where?
- Can you create multiple threats (a fork)?
- What squares give you the most future opportunities?

Explain your strategic thinking, then respond with JSON:
{"move": N, "reasoning": "your brief explanation"}

Where N is your chosen position (0-8).`;

  const MAX_ATTEMPTS = 2;
  let rawModelOutput = "";

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const systemPrompt = attempt === 0
      ? SYSTEM_PROMPT
      : 'Your previous response was invalid. Think about the position and return JSON: {"move": <int>, "reasoning": "brief explanation"}';

    try {
      const result = await server.server.createMessage({
        messages: [{ role: "user", content: { type: "text", text: userPayload } }],
        systemPrompt,
        maxTokens: 400,
        modelPreferences: {
          hints: [{ name: "copilot-gpt-4o" }, { name: "gpt-4o" }, { name: "claude-3.5-sonnet" }, { name: "claude" }],
          speedPriority: 1,
          costPriority: 0.5,
        },
      });

      const text = result.content.type === "text" ? result.content.text : "";
      rawModelOutput = text;

      // Try to parse
      const parsed = parseMove(text, legal);
      if (parsed !== null) return { move: parsed, rawModelOutput };
    } catch (err: unknown) {
      rawModelOutput = String(err);
      return { error: `Sampling call failed: ${rawModelOutput}`, rawModelOutput };
    }
  }

  return { error: "AI returned an invalid move after retries.", rawModelOutput };
}

function parseMove(text: string, legal: number[]): number | null {
  // Try direct JSON parse first
  try {
    const obj = JSON.parse(text);
    if (typeof obj.move === "number" && legal.includes(obj.move)) return obj.move;
  } catch {
    // Try to extract JSON from surrounding text (model might explain before/after JSON)
    const match = text.match(/\{[^}]*"move"[^}]*\}/);
    if (match) {
      try {
        const obj = JSON.parse(match[0]);
        if (typeof obj.move === "number" && legal.includes(obj.move)) return obj.move;
      } catch { /* fall through */ }
    }
  }
  return null;
}

// ── Tool: newGame ─────────────────────────────────────────────

registerAppTool(
  server,
  "newGame",
  {
    title: "New Game",
    description: "Create a new Tic-Tac-Toe game; reset state.",
    inputSchema: {
      seed: z.number().optional().describe("Optional seed (reserved)"),
      aiModelHint: z.string().optional().describe("Optional model hint for logging"),
    },
    _meta: { ui: { resourceUri } },
  },
  async (): Promise<CallToolResult> => {
    const state = newGame();
    return stateResult(state);
  }
);

// ── Tool: userMove ────────────────────────────────────────────

registerAppTool(
  server,
  "userMove",
  {
    title: "User Move",
    description: "Apply user move as X, then (if game continues) apply AI move as O via sampling.",
    inputSchema: {
      gameId: z.string().describe("The game ID"),
      index: z.number().int().min(0).max(8).describe("Cell index (0-8)"),
    },
    _meta: { ui: { resourceUri } },
  },
  async ({ gameId, index }): Promise<CallToolResult> => {
    // 1. Apply human move
    let state = applyHumanMove(gameId, index);
    if (state.errors.length > 0) {
      return stateResult(state, { usedSampling: false });
    }

    // 2. If game ended after human move, return immediately
    if (state.status !== "IN_PROGRESS") {
      return stateResult(state, { usedSampling: false });
    }

    // 3. Request AI move via sampling
    const aiResult = await requestAiMove(gameId);

    if ("error" in aiResult) {
      // Determine error code
      const code = aiResult.error.includes("does not support sampling")
        ? "SAMPLING_UNAVAILABLE"
        : "AI_MOVE_FAILED";

      // Re-fetch state (human move already applied)
      const current = getGame(gameId)!;
      current.errors = [{ code, message: aiResult.error }];
      current.message = aiResult.error;
      return stateResult(current, { usedSampling: true, rawModelOutput: aiResult.rawModelOutput });
    }

    // 4. Apply AI move
    state = applyAiMove(gameId, aiResult.move);
    return stateResult(state, { usedSampling: true, sampledMove: aiResult.move, rawModelOutput: aiResult.rawModelOutput });
  }
);

// ── Start server ─────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Gaimer MCP server running on stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
