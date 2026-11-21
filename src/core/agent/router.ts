import z from "zod";
import {
  runAgent,
  type AgentDeps,
  type AgentEvent,
  type AgentRequest,
} from "./loop";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

// Lab 7a's workflow inside the app: one cheap classify call, then a fixed handler for the
// predictable requests, and the agent loop only for the open-ended ones.
const Route = z.object({
  route: z.enum(["note", "question", "quiz", "other"]),
  note: z
    .string()
    .describe(
      'For note: the text to save, without words like "remember" or "save this". Otherwise ""',
    ),
});

export type RouteName = z.infer<typeof Route>["route"];

// Everything the loop sends, plus which route this message took (for the Inspector).
export type CoachEvent = AgentEvent | { type: "route"; route: RouteName };

const CLASSIFY_SYSTEM = `Classify the user's message for a study-notes coach.
note: they only want something saved.
question: they ask about their notes or study topics.
quiz: they want to be quizzed or to practice with flashcards.
other: anything else.
If a message does more than one of these, or you're unsure, answer question.`;

export async function* runRouted(
  deps: AgentDeps,
  request: AgentRequest,
): AsyncGenerator<CoachEvent> {
  const last = request.messages.at(-1);
  const message = typeof last?.content === "string" ? last.content : "";

  // Step 1: classify. Native JSON, so the route is always one of the four.
  const cls = await deps.client.messages.create(
    {
      model: deps.model,
      max_tokens: 256,
      thinking: { type: "disabled" },
      system: CLASSIFY_SYSTEM,
      messages: [{ role: "user", content: message }],
      output_config: { format: zodOutputFormat(Route) },
    },
    { signal: request.signal },
  );
  const text = cls.content.find((b) => b.type === "text")?.text ?? "";
  const { route, note } = Route.parse(JSON.parse(text));
  yield { type: "route", route };

  // Step 2a: open-ended → the agent loop decides the steps.
  if (route === "question") {
    yield* runAgent(deps, request);
    return;
  }

  // Step 2b: predictable → plain code, no second model call.
  let reply: string;
  if (route === "note" && note.trim()) {
    const saved = await deps.ctx.notes.add(deps.ctx.userId, note.trim());
    reply = `Saved: "${saved.text}"`;
  } else if (route === "quiz") {
    reply = "Quizzes live on the Practice page: /practice.";
  } else {
    reply = "I help with your study notes: save one, or ask me about them.";
  }
  yield { type: "text", delta: reply };
  yield {
    type: "done",
    model: deps.model,
    stop_reason: cls.stop_reason,
    turns: 0, //no agent turns; the classify call was the only one
    usage: {
      input_tokens: cls.usage?.input_tokens ?? 0,
      output_tokens: cls.usage?.output_tokens ?? 0,
      thinking_tokens: 0,
    },
  };
}
