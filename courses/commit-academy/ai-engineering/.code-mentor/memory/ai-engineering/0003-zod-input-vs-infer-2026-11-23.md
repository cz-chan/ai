---
status: done
topic: Lab 04 — z.input vs z.infer at the client/adapter boundary
concepts:
  [
    zod,
    z-input,
    z-infer,
    default,
    optional,
    parse-boundary,
    adapter-factory,
    closure,
    types-vs-runtime,
  ]
level: mid
mode: explain
updated: 2026-11-23
---

## Summary

Understood that one zod schema yields two types: `z.input` (before `parse`,
`.default()` fields may be missing) and `z.infer` (after `parse`, defaults filled).
`InputLLMRequest` types the client's public function; `LLMRequest` types `LLMAdapter`.
No code written (user only wanted the concept); reviewed whiteboard and type notes.

## Log

### 1. input vs infer in LLMRequest — 2026-11-23

- Did: located why a single `LLMRequest = z.input` broke the adapter contract;
  mapped each type to the function that lives on that side of `parse`.
- Stuck on: (a) tried `llmRequest.parse(llmRequest)` + `z.infer<typeof parsedData>`
  to get the post-parse type; (b) put the adapter factory
  (`return (model, request) => ...`) inside the client, so it returned
  `[Function (anonymous)]` and shadowed the parsed `request`;
  (c) notes said "all LLMRequest fields have values", "adapters consume
  LLMResponse" and "each layer has different validations".
- Solved by: types vs runtime explanation; ran `tmp-input-infer.ts` to show the
  unexecuted function; two-phase diagram (build adapter once / call it per request);
  table of which fields `parse` fills.
- Lesson: a type never runs anything, so it cannot apply a default: only
  `schema.parse(data)` does, at runtime, once per request, in the client. Both
  types come straight from the schema (`z.input<typeof s>` / `z.infer<typeof s>`),
  never from parsed data. Put each type where the data has that shape: client
  parameter = input, adapter parameter = infer. Only `.default()` fields become
  guaranteed after parse; `.optional()` ones can still be `undefined`, so the
  adapter must check them. There is one validation (one parse); the two types are
  two views of it. Adapters produce `LLMResponse`; the client consumes it.

## Where it lives in the repo

- `src/labs/04/llm-contract.types.ts` (types + notes), `src/labs/04/tmp-input-infer.ts`
  (temporary demo, delete when done), `src/labs/04/llm-client.ts` (empty, will hold the parse)
