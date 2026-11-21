# LEARNING

Decision rules ("use X when…, not Y") from each day of this run. Scenario questions test exactly these.

- Write them yourself, at the end of each day.
- Add "seen: …" only for results you observed, with the model and date.

## Day 1: Foundations, Step 1, first streaming chat

### Messages API

- Rule: find the text block in `content` (`find(b => b.type === "text")`), not `content[0].text`. `content` is a list of blocks.
- Rule: check `stop_reason` after every call. Hitting `max_tokens` is a 200 with a cut-off answer, not an error.
- Rule: the API is stateless, so resend the whole history every turn. If a call fails, pop the user turn you just pushed.

### Sampling and prompting

- Rule: test answers for a property (names a fruit, parses as JSON), not an exact string. The same prompt can give different answers.
  seen: claude-haiku-5-5: 5 runs of extra-repeats -> 2x Apple, 3x Banana, 27-043 output tokens.
- Rule use few-shot examples when the format or labels matter, and cover every label. A single example can pull answers toward its own label.

### Streaming and errors

- Rule: stream when a person is watching the answer. Use a plain call for short or background jobs. Register `.on("text")` before `await finalMessage()`.
- Rule: validate input before the stream starts, while a real 4xx status is still possible. After the stream starts, the status is fixed at 200, so send failures as an `error` event in the stream.
- Rule: `fetch` doesn't throw on 4xx/5xx; it throws only on network failure. Check `res.ok` (true for 200–299). It catches every non-2xx, not only your own 400.
- Rule: catch SDK errors with `instanceof APIError`, not `err: any`. Expect `status` to be missing (a connection error has none).

## Day 2: Prompting craft and extended thinking

### Structured output: prompt-only JSON (Lab 3a)

- Rule: treat model text as untrusted input. Check it in three layers: `stop_reason` → `JSON.parse` in try/catch (into `unknown`, not `any`) → Zod `safeParse`. Only `result.data` goes downstream.
- Rule: with prompt-only JSON, the format instruction ("only a JSON array, no prose, no code fences") is what makes `JSON.parse` work. Keep it in `system`; don't rely on the example alone.
  seen: claude-haiku-5-5, 2026-11-09, extra-repeats 10× each: normal → 10/10 ok; system line removed → 10/10 parse failures; `<example>` removed (domains still listed in `<fields>`) → 10/10 ok.
- Rule: valid JSON can still have the wrong shape. Zod catches the content rules the parser can't (length, enum, missing fields).
  seen: claude-haiku-5-5, 2026-11-09, 3a with `question` at `.min(500)`: JSON parsed, Zod rejected it ("Too small: expected string to have >=500 characters"); 138 input / 356 output tokens.
- Rule: measure reliability with first-attempt counts over many runs, with no retry. A retry turns failures into passes and hides them.

### Structured output: native JSON (Lab 3b)

- Rule: use `output_config.format` (JSON schema) when the output must parse, not a format instruction in the prompt. The API generates within the schema, so fences and prose can't appear.
  seen: claude-haiku-5-5, 2026-11-09, 3b with no system line: parsed and passed Zod (single run).
  seen: claude-haiku-5-5, 2026-11-11, extra-repeats 10×, no system line: native → 10/10 ok (304–562 output tokens); 3a → 10/10 parse failures.
- Rule: the schema root must be an object. Wrap a list in a field (`{ cards: [...] }`), not a top-level array.
- Rule: when the prompt's example and the schema disagree, the schema wins. Keep the example consistent with the schema anyway.
  seen: claude-haiku-5-5, 2026-11-09, 3b: the prompt's example was an array, the output was `{ cards: [...] }`.
- Rule: keep Zod after native JSON. It guarantees the shape, not every rule: `zodOutputFormat` (SDK 1.4.0) turns `min(5)` and `z.enum` into description text only.
  seen: SDK 1.4.0, 2026-11-09, local converter check (no API call): `question` → `"{minLength: 5}"`, `domain` → `"{enum: [...]}"` as descriptions.
- Rule: native JSON doesn't switch off thinking. Find the text block by `type`, not `content[0]`.
  seen: claude-haiku-5-5, 2026-11-09, 3b: a thinking block was still in `res.content`.
- Rule: expect extra latency on the first call with a new schema (it gets compiled).
  seen: claude-haiku-5-5, 2026-11-09, 3b: the first call was around 25% slower than the next ones; times without `output_config` were generally faster than with it.

### Structured output in the app (`/practice`)

- Rule: with native JSON, treat Zod length/enum limits as hints the model reads (they become description text), so the model usually meets them instead of Zod catching them. Use `.refine` (never sent to the model) or a check after the call for rules the model must not see or game.
  seen: claude-haiku-5-5, 2026-11-10, `/practice` with `question` at `.min(500)`: stop_reason ✓ · parse ✓ · Zod ✓, and the questions grew into long word problems. In 3a (no schema sent) the same rule failed Zod.
  seen: SDK 1.4.0, 2026-11-10, local converter check (no API call): `.min(500)` → description `"{minLength: 500}"`; a `.refine` doesn't appear in the schema at all.
- Rule: keep HTTP statuses for request failures (400 bad input, the upstream status, 502 when the upstream never answered). Report failed checks on the model's output as 200 + data, not 4xx/5xx.
- Rule: share server types with client components through `import type`, never a value import. Types are erased at compile time, so `server-only` never reaches the browser bundle.

### Thinking (Lab 10 + coach)

- Rule: on Haiku 5.5, control thinking with `thinking: { type: "adaptive" }` + `output_config.effort`, not `budget_tokens`.
  seen: claude-haiku-5-5, 2026-11-11, coach with `{ type: "enabled", budget_tokens: 1024 }` → 400 "thinking type enabled is not supported for this model"; HTTP stayed 200, it arrived as the `error` event.
- Rule: `thinking: { type: "disabled" }` works only with effort low/medium/high. `xhigh`/`max` need thinking on.
  seen: claude-haiku-5-5, 2026-11-10, Lab 10 `off + max` → 400.
- Rule: with thinking on, size `max_tokens` for thinking + answer. Thinking spends the budget first, and a cut-off answer still ends with `done`, so check `stop_reason`.
  seen: claude-haiku-5-5, 2026-11-11, coach, think on, `max_tokens: 300`, Alice/Bob puzzle → stop_reason max_tokens, thinking shown, answer cut, stream ended with done.

## Day 3: Tools, schemas and streaming

### Tools and the agentic loop (Lab 2a–2b)

- Rule: loop while `stop_reason === "tool_use"` and stop on anything else, with a turn cap. Don't hard-code how many calls a task takes; Claude decides that.
  seen: claude-haiku-5-5, 2026-11-12, 2a–2b "remember… then tell me": 3 turns (save → search → answer), turn 1 blocks thinking,tool_use, last turn end_turn.
- Rule: send every `tool_result` in the very next user message, all results in one message and before any text. A `tool_use` without its result is a 400; splitting results discourages parallel calls.
- Rule: let Claude make parallel calls for independent work, not `disable_parallel_tool_use`. Each extra turn resends the whole transcript.
  seen: claude-haiku-5-5, 2026-11-12, save + search task: parallel → 2 turns, in=1351 / out=134; `disable_parallel_tool_use` → 3 turns, in=1967 / out=135 (+46% input).
- Rule: report a tool failure as a `tool_result` with `is_error: true` and a readable message, not a crash. Claude reads it and explains or recovers.
  seen: claude-haiku-5-5, 2026-11-16, search_notes throwing "Notes database is offline.": no retry, the answer reported the failure.
- Rule: write tool descriptions that say what it does, when to use it and when not to. The name helps too, but the description is the main signal.
  seen: claude-haiku-5-5, 2026-11-16, "When is my exam?" with a saved note and the clear description: search_notes on turn 1, correct answer.
- Rule: keep `tool_choice` on `auto` in an agent loop, not `any`/`tool` on every turn. A forced call means every reply ends with `tool_use`, so only the turn cap stops it. Force only the first turn (`turn === 1 ? forced : auto`).
- Rule: after `tool_choice: none`, handle an empty answer, not just `stop_reason`.
  seen: claude-haiku-5-5, 2026-11-16, "When is my exam?" with `none`: 1 turn, end_turn, only a thinking block, so the final text was an empty string.

### Forced tool and strict (Lab 3c)

- Rule: on Haiku 5.5, use a forced tool for structured output when you don't need reasoning, not when you do. A forced `tool_choice` skips thinking (Opus 5.5 / Sonnet 5.5 reject it with a 400).
  seen: claude-haiku-5-5, 2026-11-12, 3c: only a tool_use block, no thinking or text; out=162/220 vs 3b's 364/522, in=765 vs 574 (the tool definition counts as input).
- Rule: `strict: true` guarantees the shape of `tool_use.input` (already an object, no `JSON.parse`), not your rules. Keep Zod or checks in code for lengths, counts and empty strings; strict mode doesn't support `minLength`/`minimum`.
  seen: claude-haiku-5-5, 2026-11-12, 3c: `typeof call.input` → "object", Zod passed.

### The agent in the app

- Rule: push the assistant turn only after `finalMessage()`, not while streaming. Stop or a dropped connection throws before that line, so a partial turn never enters history; tool side effects that already ran don't roll back.
  seen: claude-haiku-5-5, 2026-11-16, coach: Stop mid-answer → half answer kept on screen, "Stopped" shown, no server error.
- Rule: check `signal.aborted` before `instanceof APIError` in a catch. `APIUserAbortError` extends `APIError`, so an abort would otherwise be handled as an API error.
- Rule: generate a tool's `input_schema` from its Zod schema (`z.toJSONSchema`, then delete `$schema`), not by hand, so the two can't drift.
  seen: zod 4, 2026-11-12, local check (no API call): the generated schemas matched the hand-written 2a–2b ones exactly.

## Day 4: Context engineering and agent construction

### Context management (Lab 8a–8d)

- Rule: measure context with `client.messages.countTokens(...)` before a call (same params as `create`, minus `max_tokens`; no model run), not by guessing. Tool results are what make it grow.
  seen: claude-haiku-5-5, 2026-11-18, 8a, 10 questions on one history: 17 calls, final context 6,328 tokens, billed input 52,278; the biggest jumps were tool results (October list +1,056).
- Rule: judge a context strategy by billed input over the whole session, not by the final context size. Every call resends the history, so billed input is the sum of every call's context.
  seen: claude-haiku-5-5, 2026-11-18, `--prune --compact`: final context −52% (6,328 → 3,067) but billed input only −16% (52,278 → 43,929).
- Rule: prune old tool results by replacing their content with a placeholder, not by deleting the block. The `tool_use_id` must stay paired, or it's a 400. Prune a copy you send; keep the full history.
  seen: claude-haiku-5-5, 2026-11-18, 8b `keepLast = 3`: final context 6,214 → 4,656, billed input 52,170 → 44,660; some calls showed negative jumps.
- Rule: use compaction when a session must keep going past a budget, and expect it to lose details and to cost a summary call each time. What the summary drops is gone for good.
  seen: claude-haiku-5-5, 2026-11-18, `--prune --compact`, budget 3,000: 4 compactions; Q8 had to search "exam" again because no summary kept the exam date.
- Rule: isolate a big sub-task in a fresh `messages` array and return only its final answer, when the sub-task doesn't need the conversation. Its tool results never enter the main context, but it can't see earlier turns.
  seen: claude-haiku-5-5, 2026-11-18, 8d `--isolate` on the October analysis: sub-task peaked at 1,691 tokens vs 4,459 in the main context; the isolated answer missed the 11-06 note the main run knew.
- Rule: with thinking on (Haiku 5.5), keep the history append-only. Don't prune or compact, because an edited prefix invalidates the thinking blocks (a 400).

### Workflow vs agent (Lab 7a–7b)

- Rule: use a workflow (classify, then a fixed handler) when the steps are known in advance, and an agent loop when they aren't. The workflow is cheaper, faster and testable (the route is an enum you can assert).
  seen: claude-haiku-5-5, 2026-11-18, 8 inputs: workflow 1 wrong, 13 calls, 4,385 input tokens, 17.3 s; agent 2 wrong, 14 calls, 10,283 input tokens, 25.1 s.
- Rule: send mixed or unclear requests to the agent, not to a fixed route. A router picks exactly one handler, so "save this and tell me…" can't be right in a workflow.
  seen: claude-haiku-5-5, 2026-11-18, "Note that MCP transports… and tell me what I wrote about MCP": the workflow only answered (route question); the agent also skipped `save_note`.
- Rule: phrase a question so it's clearly about the user's data when a tool should answer it. Claude may treat "what are the X options?" as a question about itself and skip the tool.
  seen: claude-haiku-5-5, 2026-11-18, "Where do tool_result blocks have to go?" (Lab 8, every run) and "the tool_choice options" (Lab 7b): no search, answered as a question about Claude's own API.
- Rule: check a tool's `input_schema` nesting by eye or by test. `required`, `additionalProperties` and `strict` placed inside `properties` still type-check, and the API accepts them, but strict mode is silently off.
  seen: 2026-11-18, Lab 7b `search_notes`: tsc and lint passed with the misplaced fields.

### Context and routing in the app

- Rule: in an async-generator agent, report context size as an event before each call, not only in the final usage. The Inspector can then show the growth turn by turn.
- Rule: let a cheap classify call (native JSON, thinking off) take the predictable messages with plain code, and hand only the open-ended ones to the agent loop.
