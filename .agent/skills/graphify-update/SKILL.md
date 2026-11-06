---
name: graphify-update
description: Fast semantic Graphify refresh for Electron Canvas. Extracts changed documents and names new communities with the repo's deterministic pipeline, without orientation or inline Python.
---

# `/graphify-update` — Semantic Graph Refresh

This is a fast path:
- Skip the `AGENTS.md` §9 orientation and daemon check. Do not read `GRAPH_REPORT.md`, run `graphify query`, or check the daemon.
- Never run inline `python -c`, `$()` subshells, `graphify extract` or `graphify label`.
- Read and write only inside this repository. In Antigravity, run each `npm run graph:semantic -- --step` command with `BypassSandbox: true`, because Graphify's Python lives under `~/.local`. The **Extract** and **Label** sections need no commands.

`npm run graph:semantic` normally runs this for you: it does all the deterministic steps and starts a headless session for the **Extract** and **Label** sections below. That session runs no commands.

## Extract

Read `graphify-out/.graphify_uncached.txt` and extract every listed file:
- Follow `.agent/skills/graphify-update/references/extraction-spec.md`, with `FILE_LIST` set to the files of the chunk, and `CHUNK_PATH` set to `graphify-out/.graphify_chunk_NN.json`, numbered from `01`.
- Put at most 20 files and about 6000 lines in one chunk. Read each file to its last line, and record the lines you read in the chunk's `coverage` object.
- Write each chunk with the file-write tool, as JSON with no markdown fences.

Reply with one line: `extracted <files> files`.

## Label

Read `graphify-out/.graphify_unlabeled.json`. For each entry, choose a 2–5 word plain-language name from its `sample` labels. Write `graphify-out/.graphify_labels_new.json` with the file-write tool, as a JSON object mapping each `id` to its name, such as `{"12": "Bond Dynamics"}`.

Reply with one line: `labelled <count> communities`.

## Running by hand

Use only these commands. They stop on their own when `.mutation-lock.json` exists.

1. Run `npm run graph:semantic -- --step prepare`, then read `graphify-out/.graphify_update_status.json`.
2. If `state` is `prepared`, do **Extract**, run `npm run graph:semantic -- --step merge`, and read the status again.
3. If `state` is `finalized`, reply `graph current` and stop.
4. Do **Label**, then run `npm run graph:semantic -- --step finalize`.

If a command fails, reply with one line naming the step and the error, and stop. Do not fix the graph by hand.
