---
name: graphify-update
description: Fast semantic Graphify refresh for Electron Canvas. Extracts changed documents and names new communities with the repo's deterministic pipeline, without orientation or inline Python.
---

# `/graphify-update` — Semantic Graph Refresh

Run this procedure exactly. It is a fast path:
- Skip `AGENTS.md` §9.0 and §9.1 orientation. Do not read `GRAPH_REPORT.md`, run `graphify query`, or check the daemon.
- Never run inline `python -c`, `$()` subshells, `graphify extract` or `graphify label`.
- Read and write only inside this repository. The sandbox is enough: `BypassSandbox` is not needed.
- Use only the three commands below. They stop on their own when `.mutation-lock.json` exists.

## Steps

1. Read `graphify-out/.graphify_update_status.json`.
   - If it is missing, or its `state` is not `prepared`, run `npm run graph:semantic -- --step prepare`, then read it again.
   - If `state` is `finalized`, report `graph current` and stop.
2. If `state` is `labels`, go to step 5.
3. If `uncached` is above 0, read `graphify-out/.graphify_uncached.txt` and extract every listed file:
   - Follow `.agent/skills/graphify-update/references/extraction-spec.md`, with `FILE_LIST` set to the files of the chunk, and `CHUNK_PATH` set to `graphify-out/.graphify_chunk_NN.json`, numbered from `01`.
   - Put at most 20 files and about 6000 lines in one chunk. Read each file to its last line, and record the lines you read in the chunk's `coverage` object.
   - Write each chunk with the file-write tool, as JSON with no markdown fences.
4. Run `npm run graph:semantic -- --step merge`, then read `graphify-out/.graphify_update_status.json` again. If `state` is `finalized`, go to step 7.
5. Read `graphify-out/.graphify_unlabeled.json`. For each entry, choose a 2–5 word plain-language name from its `sample` labels.
6. Write `graphify-out/.graphify_labels_new.json` with the file-write tool, as a JSON object mapping each `id` to its name, such as `{"12": "Bond Dynamics"}`. Then run `npm run graph:semantic -- --step finalize`.
7. Reply with one line: `graph refreshed: <files> files, <labels> labels`.

If a command fails, reply with one line naming the step and the error, and stop. Do not fix the graph by hand.
