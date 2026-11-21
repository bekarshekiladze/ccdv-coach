import "server-only";
import { join } from "node:path";
import { type AgentDeps, type AgentRequest, runAgent } from "@/core/agent/loop";
import { runRouted } from "@/core/agent/router";
import { MODEL, client } from "@/core/llm/client";
import { createFileNotesStore } from "@/core/study/notes";
import { noteTools } from "@/core/tools/note-tools";

// reexports
export { APIError, client, MODEL } from "@/core/llm/client";
export { loadPrompt } from "@/core/prompts";
export { generateDeck } from "@/core/study/generate-deck";
export type { DeckResult } from "@/core/study/generate-deck";

// Until Day 5's user picker, everyone is the same local user.
export const DEFAULT_USER = "local";

// One store for the whole server: data/notes/<userId>.json (gitignored).
export const notesStore = createFileNotesStore(
  join(process.cwd(), "data", "notes"),
);

// The coach's tools and stores, wired in once and shared by both entry points below.
const coachDeps: AgentDeps = {
  client,
  model: MODEL,
  tools: noteTools,
  ctx: { userId: DEFAULT_USER, notes: notesStore },
};

// The agent alone, skipping the router. Routes call these, not runAgent.
export const runCoachAgent = (request: AgentRequest) =>
  runAgent(coachDeps, request);

// The coach's front door: classify first, then a fixed handler or the agent.
export const runCoach = (request: AgentRequest) => runRouted(coachDeps, request);
