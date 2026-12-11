---
status: done
topic: Lab 07 — keyword search over own metadata (tags) + vector search with Qdrant filters in 02.ts
concepts: [keyword-search, tokenization, stopwords, unicode-normalization, regex-char-class, metadata-filtering, qdrant-filter, match-any, pre-filtering]
level: junior
mode: guided-feature
updated: 2026-12-10
---

## Agreement

Goal: in src/labs/07/example/02/02.ts, take keywords from the user's question, match them against metadata the user placed on chunks (keywords/tags per file), build a Qdrant filter, and run vector search inside that filter. BM25 postponed to another session (user's choice; concept already explained).
User: all the code.
Me: explain with traced examples, hints, review.
Done: run 02.ts → same questions with and without keyword filter; filtered results only from matching tags; no-match question falls back to plain vector search.

    question ─▶ tokenize ─▶ build filter (match any on metadata.keywords) ─▶ similaritySearch(q, k, filter)
    files[] + keywords ─▶ createDocuments metadata ─▶ Qdrant payload              (all USER)

## Plan

- [x] 1. tokenize(text): lowercase, strip accents (keep ñ), split words, drop stopwords — function named `normalize` in code
- [x] 2. Add keywords (tags) per file in `files` and store them in chunk metadata, normalized like the query
- [x] 3. Build filter from query tokens (match any on metadata.keywords); no tokens matched → no filter
- [x] 4. Run vector search with that filter; compare with/without on same questions

## Summary

Keyword search over own metadata: tokenize(question) → Qdrant filter `match any` on metadata.keywords (payload index required on Qdrant Cloud strict mode) → vector search inside it; distance threshold on both paths; fallback to unfiltered search; returns { result, usedFilter }.
BM25 explained but not implemented (postponed by user).

## Log

### 1. tokenize — 2026-12-10

- Did: STOPWORDS Set (I wrote it on request) + normalize(text): lowercase → NFD → strip marks except U+0303 → NFC → split /[^a-z0-9ñ]+/ → filter empty & stopwords. Logic verified in isolation with node.
- Stuck on: regex char classes (negation, ranges + single chars), recomposing ñ, removing empty strings, missing return (TS2355).
- Solved by: traced examples on other strings (vowel split, "ç" NFD/NFC, filter positives).
- Lesson: NFD splits ñ into n + U+0303; to keep ñ strip only the other marks, then NFC recomposes it, and the split class must include ñ or words get cut ("años" → "a","os"). Splitting on a non-word class leaves "" when text starts/ends with punctuation, so filter empties. A function typed string[] must return; tsc TS2355 flags it. Tags and query must go through the same normalization or exact matches fail.

### 2. Tags per chunk — 2026-12-10

- Did: moved STOPWORDS + tokenize above the loop (TDZ); I wrote keywords per file on request; user added `keywords: keywords.flatMap((key) => tokenize(key))` to createDocuments metadata. tsc clean. Output of docs[0].metadata not pasted.
- Stuck on: map returns string[][]; chose flatMap.
- Lesson: a function returning an array, mapped over an array, gives an array of arrays; Qdrant `match any` compares top-level elements, so flatten (`flatMap` = map + flat(1)). Metadata object is created once per file, so every chunk of that file inherits the same tags. Keyword matching is exact, so tags need variants (factura/facturas/facturacion) — vocabulary mismatch is the main weakness vs embeddings.

### 3-4. keywordSearch + printing — 2026-12-10

- Did: keywordSearch(question, k) with filter, threshold on both paths, fallback, { result, usedFilter }; payload index (I gave the code); printing loop (I gave it on request). tsc clean. "me devuelven el dinero?" not added to questions, run output not pasted.
- Stuck on: match { value: any } vs { any: tokens }; return inside a for exits the function; fallback computed but never returned; mixed return types (string vs array) broke destructuring/for...of (TS2339).
- Solved by: restaurant fallback pattern (hint 4), side-by-side top/bottom mirror, final loop given (hint 5).
- Lesson: vector search always returns k results however far they are, so "no match" only exists if you apply a distance threshold — on every path, including the fallback. Keywords narrow WHERE to search, the threshold drops WHAT is too far. A function should return one shape on every path ({ result: [], usedFilter: false } instead of a string), or callers must type-check. `return` inside a loop ends the whole function, so loop outside and keep the function to one item. Qdrant Cloud strict mode needs a payload index (field_schema "keyword") on any filtered field, created after the collection exists.

## Where it lives in the repo

src/labs/07/example/02/02.ts
