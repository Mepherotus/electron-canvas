#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/export-lessons.ts — CLI entry point (`npm run export:lessons`) that regenerates the lesson corpus `lessons/*.json` and `lessons/index.json` from `STAGE1_EXPERIMENTS`.
 * @scope Thin wrapper that calls `exportAllLessonsToDirectory` (`src/ui/lessonExport.ts`) for the repository `lessons/` directory and prints the written paths.
 * @anti-scope Must never hand-edit or patch individual lesson JSON files; the only source of lesson content is `src/ui/experiments.ts`.
 * @invariants
 * - WHEN run, THE export-lessons script SHALL rewrite every lesson file and `index.json` so the corpus matches `STAGE1_EXPERIMENTS` byte for byte (checked by `tests/ui/lessons.test.ts`).
 */

import { exportAllLessonsToDirectory } from '../src/ui/lessonExport.js';

const outDir = 'lessons';
console.log(`[export-lessons] Exporting classroom lesson presets to "${outDir}"...`);

const result = exportAllLessonsToDirectory(outDir);

console.log(`[export-lessons] Successfully exported ${result.manifest.count} lessons to "${outDir}":`);
for (const file of result.writtenFiles) {
  console.log(`  - ${file}`);
}
